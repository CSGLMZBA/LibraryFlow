import type { Rating, RatingStars, RatingSummary } from "@library-flow/shared";
import { getFirestore } from "firebase-admin/firestore";
import { authAdmin } from "../services/firebase-auth-service.js";
import { readerStorage } from "./reader-store-error.js";

type RatingMutationResult =
  | { kind: "saved"; rating: Rating }
  | { kind: "deleted" }
  | { kind: "not_found" }
  | { kind: "duplicate"; rating: Rating }
  | { kind: "conflict"; rating: Rating };

export interface AtomicRatingRepository {
  setRating(readerUid: string, bookId: string, stars: RatingStars, revision?: number): Promise<RatingMutationResult>;
  removeRating(readerUid: string, bookId: string, revision: number): Promise<RatingMutationResult>;
  readBook(bookId: string): Promise<{ summary: RatingSummary; ratings: Rating[] }>;
}

export interface RatingRepository {
  saveRating(rating: Rating): Promise<Rating>;
  findByReaderAndBook(readerUid: string, bookId: string): Promise<Rating | null>;
  findByBookId(bookId: string): Promise<Rating[]>;
  deleteRating(readerUid: string, bookId: string): Promise<boolean>;
  getSummary(bookId: string): Promise<RatingSummary | null>;
  saveSummary(summary: RatingSummary): Promise<RatingSummary>;
  clear(): void;
}

export class InMemoryRatingRepository implements RatingRepository {
  private readonly ratings = new Map<string, Rating>();
  private readonly summaries = new Map<string, RatingSummary>();

  async saveRating(rating: Rating): Promise<Rating> {
    const id = `${rating.readerUid}_${rating.bookId}`;
    const storedRating = { ...rating, id };
    this.ratings.set(id, storedRating);
    return { ...storedRating };
  }

  async findByReaderAndBook(
    readerUid: string,
    bookId: string,
  ): Promise<Rating | null> {
    const rating = this.ratings.get(`${readerUid}_${bookId}`);
    return rating ? { ...rating } : null;
  }

  async findByBookId(bookId: string): Promise<Rating[]> {
    return Array.from(this.ratings.values())
      .filter((rating) => rating.bookId === bookId)
      .map((rating) => ({ ...rating }));
  }

  async deleteRating(readerUid: string, bookId: string): Promise<boolean> {
    return this.ratings.delete(`${readerUid}_${bookId}`);
  }

  async getSummary(bookId: string): Promise<RatingSummary | null> {
    const summary = this.summaries.get(bookId);
    return summary ? { ...summary } : null;
  }

  async saveSummary(summary: RatingSummary): Promise<RatingSummary> {
    const storedSummary = { ...summary };
    this.summaries.set(summary.bookId, storedSummary);
    return { ...storedSummary };
  }

  clear(): void {
    this.ratings.clear();
    this.summaries.clear();
  }
}

type StoredSummary = RatingSummary & { sum: number };

export class FirestoreRatingRepository implements AtomicRatingRepository {
  constructor(private readonly database: () => FirebaseFirestore.Firestore = () => {
    authAdmin();
    return getFirestore();
  }) {}

  private mutate(
    readerUid: string,
    bookId: string,
    change: { kind: "set"; stars: RatingStars; revision?: number } | { kind: "delete"; revision: number },
  ): Promise<RatingMutationResult> {
    return readerStorage("ratings", () => {
      const db = this.database();
      const id = `${readerUid}_${bookId}`;
      const ratingRef = db.collection("ratings").doc(id);
      const summaryRef = db.collection("ratingSummaries").doc(bookId);
      return db.runTransaction(async tx => {
        const [ratingSnapshot, summarySnapshot] = await Promise.all([
          tx.get(ratingRef),
          tx.get(summaryRef),
        ]);
        const existing = ratingSnapshot.exists ? ratingSnapshot.data() as Rating : null;
        if (existing && (existing.readerUid !== readerUid || existing.bookId !== bookId)) {
          throw new Error("Rating ID collision.");
        }
        if (existing && (!Number.isInteger(existing.stars) || existing.stars < 1 ||
            existing.stars > 5 || !Number.isInteger(existing.revision) || existing.revision < 1)) {
          throw new Error("Invalid rating.");
        }
        if (change.kind === "delete" && !existing) return { kind: "not_found" };
        if (change.kind === "set" && existing && change.revision === undefined) {
          return { kind: "duplicate", rating: existing };
        }
        if (existing && existing.revision !== change.revision) {
          return { kind: "conflict", rating: existing };
        }

        const summary = summarySnapshot.exists ? summarySnapshot.data() as StoredSummary : null;
        if ((existing && !summary) || (summary && (!Number.isInteger(summary.count) ||
            summary.count < 0 || !Number.isInteger(summary.sum) ||
            summary.sum < summary.count || summary.sum > summary.count * 5 ||
            summary.bookId !== bookId ||
            summary.average !== (summary.count ? Number((summary.sum / summary.count).toFixed(2)) : 0)))) {
          throw new Error("Invalid rating summary.");
        }
        const count = (summary?.count ?? 0) + (change.kind === "delete" ? -1 : existing ? 0 : 1);
        const sum = (summary?.sum ?? 0) - (existing?.stars ?? 0) +
          (change.kind === "set" ? change.stars : 0);
        if (count < 0 || sum < count || sum > count * 5) throw new Error("Invalid rating totals.");
        const now = new Date().toISOString();
        tx.set(summaryRef, { bookId, count, sum, average: count ? Number((sum / count).toFixed(2)) : 0, updatedAt: now });
        if (change.kind === "delete") {
          tx.delete(ratingRef);
          return { kind: "deleted" };
        }
        const rating: Rating = existing
          ? { ...existing, stars: change.stars, updatedAt: now, revision: existing.revision + 1 }
          : { id, readerUid, bookId, stars: change.stars, createdAt: now, updatedAt: now, revision: 1 };
        tx.set(ratingRef, rating);
        return { kind: "saved", rating };
      });
    });
  }

  setRating(readerUid: string, bookId: string, stars: RatingStars, revision?: number): Promise<RatingMutationResult> {
    return this.mutate(readerUid, bookId, { kind: "set", stars, revision });
  }

  removeRating(readerUid: string, bookId: string, revision: number): Promise<RatingMutationResult> {
    return this.mutate(readerUid, bookId, { kind: "delete", revision });
  }

  readBook(bookId: string): Promise<{ summary: RatingSummary; ratings: Rating[] }> {
    return readerStorage("ratings", () => {
      const db = this.database();
      return db.runTransaction(async tx => {
        const [summarySnapshot, ratingsSnapshot] = await Promise.all([
          tx.get(db.collection("ratingSummaries").doc(bookId)),
          tx.get(db.collection("ratings").where("bookId", "==", bookId)),
        ]);
        const stored = summarySnapshot.exists ? summarySnapshot.data() as StoredSummary : null;
        const ratings = ratingsSnapshot.docs.map(doc => doc.data() as Rating);
        const sum = ratings.reduce((total, rating) => {
          if (!Number.isInteger(rating.stars) || rating.stars < 1 || rating.stars > 5 || rating.bookId !== bookId) {
            throw new Error("Invalid rating.");
          }
          return total + rating.stars;
        }, 0);
        if ((!stored && ratings.length !== 0) || (stored &&
          (stored.bookId !== bookId || stored.count !== ratings.length || stored.sum !== sum ||
           stored.average !== (ratings.length ? Number((sum / ratings.length).toFixed(2)) : 0)))) {
          throw new Error("Invalid rating summary.");
        }
        const summary: RatingSummary = stored
          ? { bookId: stored.bookId, count: stored.count, average: stored.average, updatedAt: stored.updatedAt }
          : { bookId, count: 0, average: 0, updatedAt: new Date().toISOString() };
        return { summary, ratings };
      });
    });
  }
}

export const ratingRepository: RatingRepository | AtomicRatingRepository = process.env.ENABLE_CLOUD_CONTENT === "true"
  ? new FirestoreRatingRepository()
  : new InMemoryRatingRepository();
