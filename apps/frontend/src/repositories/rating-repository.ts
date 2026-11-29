import type {
  RatingResponse,
  RatingStars,
  RatingSummary,
} from "@library-flow/shared";
import type { PendingRatingMutation } from "../services/rating-service-port";

const DB_NAME = "LibraryFlowRatingsDB";
const DB_VERSION = 1;
const RATINGS_STORE = "ratings";
const SUMMARIES_STORE = "ratingSummaries";
const SNAPSHOTS_STORE = "ratingSnapshots";
const PENDING_MUTATIONS_STORE = "pendingRatingMutations";

export interface CachedBookRatingsSnapshot {
  bookId: string;
  savedAt: string;
  summary: RatingSummary;
  ratings: RatingResponse[];
}

export type RepositoryMutationOutcome =
  | { kind: "saved"; rating: RatingResponse; summary: RatingSummary }
  | { kind: "deleted"; summary: RatingSummary }
  | { kind: "duplicate"; existing: RatingResponse }
  | { kind: "conflict"; serverRevision: number; serverValue: RatingResponse }
  | { kind: "not_found" };

export function roundRatingAverage(sum: number, count: number): number {
  if (count <= 0) {
    return 0;
  }
  return Math.round((sum / count) * 100) / 100;
}

export function buildEmptyRatingSummary(bookId: string): RatingSummary {
  return {
    bookId,
    count: 0,
    average: 0,
    updatedAt: new Date(0).toISOString(),
  };
}

function buildRatingId(readerUid: string, bookId: string): string {
  return `${readerUid}_${bookId}`;
}

function sortRatingsNewestFirst(ratings: RatingResponse[]): RatingResponse[] {
  return [...ratings].sort((left, right) => {
    const updatedOrder = right.updatedAt.localeCompare(left.updatedAt);
    return updatedOrder !== 0
      ? updatedOrder
      : right.createdAt.localeCompare(left.createdAt);
  });
}

function computeSummaryFromRatings(
  bookId: string,
  ratings: RatingResponse[],
  updatedAt: string,
): RatingSummary {
  const count = ratings.length;
  const sum = ratings.reduce((total, entry) => total + entry.stars, 0);
  return {
    bookId,
    count,
    average: roundRatingAverage(sum, count),
    updatedAt,
  };
}

function openRatingsDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable in this environment."));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(RATINGS_STORE)) {
        const store = db.createObjectStore(RATINGS_STORE, { keyPath: "id" });
        store.createIndex("bookId", "bookId", { unique: false });
        store.createIndex("readerUid", "readerUid", { unique: false });
      }
      if (!db.objectStoreNames.contains(SUMMARIES_STORE)) {
        db.createObjectStore(SUMMARIES_STORE, { keyPath: "bookId" });
      }
      if (!db.objectStoreNames.contains(SNAPSHOTS_STORE)) {
        db.createObjectStore(SNAPSHOTS_STORE, { keyPath: "bookId" });
      }
      if (!db.objectStoreNames.contains(PENDING_MUTATIONS_STORE)) {
        const queueStore = db.createObjectStore(PENDING_MUTATIONS_STORE, {
          keyPath: "id",
        });
        queueStore.createIndex("bookId", "bookId", { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Failed to open ratings IndexedDB."));
  });
}

function isValidCachedSnapshot(
  value: unknown,
  bookId: string,
): value is CachedBookRatingsSnapshot {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Partial<CachedBookRatingsSnapshot>;
  return (
    candidate.bookId === bookId &&
    typeof candidate.savedAt === "string" &&
    Number.isFinite(Date.parse(candidate.savedAt)) &&
    Boolean(candidate.summary) &&
    typeof candidate.summary?.count === "number" &&
    typeof candidate.summary?.average === "number" &&
    Array.isArray(candidate.ratings)
  );
}

export const ratingRepository = {
  async getBookRatingsAndSummary(
    bookId: string,
  ): Promise<{ summary: RatingSummary; ratings: RatingResponse[] }> {
    const db = await openRatingsDatabase();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction([RATINGS_STORE, SUMMARIES_STORE], "readonly");
        const ratingsStore = tx.objectStore(RATINGS_STORE);
        const summariesStore = tx.objectStore(SUMMARIES_STORE);
        const ratingsRequest = ratingsStore
          .index("bookId")
          .getAll(IDBKeyRange.only(bookId));
        const summaryRequest = summariesStore.get(bookId);

        let ratings: RatingResponse[] = [];
        let storedSummary: RatingSummary | undefined;

        ratingsRequest.onsuccess = () => {
          ratings = (ratingsRequest.result as RatingResponse[]) ?? [];
        };
        summaryRequest.onsuccess = () => {
          storedSummary = summaryRequest.result as RatingSummary | undefined;
        };
        tx.oncomplete = () => {
          const sorted = sortRatingsNewestFirst(ratings);
          const summary =
            storedSummary ??
            (sorted.length > 0
              ? computeSummaryFromRatings(bookId, sorted, sorted[0].updatedAt)
              : buildEmptyRatingSummary(bookId));
          resolve({ summary, ratings: sorted });
        };
        tx.onerror = () =>
          reject(tx.error ?? new Error("Failed to load ratings from IndexedDB."));
      });
    } finally {
      db.close();
    }
  },

  async createOrUpdateRating(params: {
    bookId: string;
    readerUid: string;
    readerDisplayName?: string;
    stars: RatingStars;
    revision?: number;
  }): Promise<RepositoryMutationOutcome> {
    const { bookId, readerUid, readerDisplayName, stars, revision } = params;
    const ratingId = buildRatingId(readerUid, bookId);
    const now = new Date().toISOString();
    const db = await openRatingsDatabase();

    try {
      return await new Promise<RepositoryMutationOutcome>((resolve, reject) => {
        const tx = db.transaction([RATINGS_STORE, SUMMARIES_STORE], "readwrite");
        const ratingsStore = tx.objectStore(RATINGS_STORE);
        const summariesStore = tx.objectStore(SUMMARIES_STORE);
        let outcome: RepositoryMutationOutcome | null = null;

        const existingRequest = ratingsStore.get(ratingId);
        existingRequest.onsuccess = () => {
          const existing = existingRequest.result as RatingResponse | undefined;

          if (revision === undefined) {
            if (existing) {
              outcome = { kind: "duplicate", existing: { ...existing } };
              return;
            }
          } else {
            if (!existing) {
              outcome = { kind: "not_found" };
              return;
            }
            if (existing.revision !== revision) {
              outcome = {
                kind: "conflict",
                serverRevision: existing.revision,
                serverValue: { ...existing },
              };
              return;
            }
          }

          const trimmedName = readerDisplayName?.trim();
          const nextRating: RatingResponse = {
            id: ratingId,
            readerUid,
            bookId,
            stars,
            ...(trimmedName
              ? { readerDisplayName: trimmedName }
              : existing?.readerDisplayName
                ? { readerDisplayName: existing.readerDisplayName }
                : {}),
            createdAt: existing?.createdAt ?? now,
            updatedAt: now,
            revision: existing ? existing.revision + 1 : 1,
          };

          const putRequest = ratingsStore.put(nextRating);
          putRequest.onsuccess = () => {
            const listRequest = ratingsStore
              .index("bookId")
              .getAll(IDBKeyRange.only(bookId));
            listRequest.onsuccess = () => {
              const allForBook = (listRequest.result as RatingResponse[]) ?? [];
              const summary = computeSummaryFromRatings(bookId, allForBook, now);
              const summaryPut = summariesStore.put(summary);
              summaryPut.onsuccess = () => {
                outcome = { kind: "saved", rating: nextRating, summary };
              };
            };
          };
        };

        tx.oncomplete = () => {
          resolve(outcome ?? { kind: "not_found" });
        };
        tx.onerror = () =>
          reject(tx.error ?? new Error("Failed to save rating to IndexedDB."));
      });
    } finally {
      db.close();
    }
  },

  async deleteRating(params: {
    bookId: string;
    readerUid: string;
    revision: number;
  }): Promise<RepositoryMutationOutcome> {
    const { bookId, readerUid, revision } = params;
    const ratingId = buildRatingId(readerUid, bookId);
    const now = new Date().toISOString();
    const db = await openRatingsDatabase();

    try {
      return await new Promise<RepositoryMutationOutcome>((resolve, reject) => {
        const tx = db.transaction([RATINGS_STORE, SUMMARIES_STORE], "readwrite");
        const ratingsStore = tx.objectStore(RATINGS_STORE);
        const summariesStore = tx.objectStore(SUMMARIES_STORE);
        let outcome: RepositoryMutationOutcome | null = null;

        const existingRequest = ratingsStore.get(ratingId);
        existingRequest.onsuccess = () => {
          const existing = existingRequest.result as RatingResponse | undefined;
          if (!existing) {
            outcome = { kind: "not_found" };
            return;
          }
          if (existing.revision !== revision) {
            outcome = {
              kind: "conflict",
              serverRevision: existing.revision,
              serverValue: { ...existing },
            };
            return;
          }

          const deleteRequest = ratingsStore.delete(ratingId);
          deleteRequest.onsuccess = () => {
            const listRequest = ratingsStore
              .index("bookId")
              .getAll(IDBKeyRange.only(bookId));
            listRequest.onsuccess = () => {
              const remaining = (listRequest.result as RatingResponse[]) ?? [];
              const summary = computeSummaryFromRatings(bookId, remaining, now);
              const summaryPut = summariesStore.put(summary);
              summaryPut.onsuccess = () => {
                outcome = { kind: "deleted", summary };
              };
            };
          };
        };

        tx.oncomplete = () => {
          resolve(outcome ?? { kind: "not_found" });
        };
        tx.onerror = () =>
          reject(tx.error ?? new Error("Failed to delete rating from IndexedDB."));
      });
    } finally {
      db.close();
    }
  },

  async saveCachedSnapshot(snapshot: CachedBookRatingsSnapshot): Promise<void> {
    try {
      const db = await openRatingsDatabase();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(SNAPSHOTS_STORE, "readwrite");
          tx.objectStore(SNAPSHOTS_STORE).put({
            ...snapshot,
            ratings: sortRatingsNewestFirst(snapshot.ratings),
          });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      } finally {
        db.close();
      }
    } catch {
      // Cache persistence is best-effort and must not block online views.
    }
  },

  async getCachedSnapshot(
    bookId: string,
  ): Promise<CachedBookRatingsSnapshot | null> {
    try {
      const db = await openRatingsDatabase();
      try {
        return await new Promise<CachedBookRatingsSnapshot | null>(
          (resolve) => {
            const tx = db.transaction(SNAPSHOTS_STORE, "readonly");
            const request = tx.objectStore(SNAPSHOTS_STORE).get(bookId);
            request.onsuccess = () => {
              const raw = request.result as unknown;
              resolve(isValidCachedSnapshot(raw, bookId) ? raw : null);
            };
            request.onerror = () => resolve(null);
          },
        );
      } finally {
        db.close();
      }
    } catch {
      return null;
    }
  },

  async savePendingMutation(mutation: PendingRatingMutation): Promise<void> {
    try {
      const db = await openRatingsDatabase();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(PENDING_MUTATIONS_STORE, "readwrite");
          tx.objectStore(PENDING_MUTATIONS_STORE).put(mutation);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      } finally {
        db.close();
      }
    } catch {
      // Ignore storage failures when offline queue cannot be opened.
    }
  },

  async getPendingMutation(
    bookId: string,
    readerUid?: string,
  ): Promise<PendingRatingMutation | null> {
    if (!readerUid) {
      return null;
    }
    try {
      const db = await openRatingsDatabase();
      try {
        return await new Promise<PendingRatingMutation | null>((resolve) => {
          const tx = db.transaction(PENDING_MUTATIONS_STORE, "readonly");
          const request = tx
            .objectStore(PENDING_MUTATIONS_STORE)
            .get(buildRatingId(readerUid, bookId));
          request.onsuccess = () => {
            const entry = request.result as PendingRatingMutation | undefined;
            resolve(entry && entry.status === "pending" ? entry : null);
          };
          request.onerror = () => resolve(null);
        });
      } finally {
        db.close();
      }
    } catch {
      return null;
    }
  },

  async clearPendingMutation(bookId: string, readerUid: string): Promise<void> {
    try {
      const db = await openRatingsDatabase();
      try {
        await new Promise<void>((resolve) => {
          const tx = db.transaction(PENDING_MUTATIONS_STORE, "readwrite");
          tx.objectStore(PENDING_MUTATIONS_STORE).delete(
            buildRatingId(readerUid, bookId),
          );
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      } finally {
        db.close();
      }
    } catch {
      // Best-effort queue cleanup.
    }
  },
};
