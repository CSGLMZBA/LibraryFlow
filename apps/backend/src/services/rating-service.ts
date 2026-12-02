import type {
  DeleteBookRatingDto,
  Rating,
  RatingResponse,
  RatingStars,
  RatingSummary,
  SetBookRatingDto,
} from "@library-flow/shared";
import {
  ratingRepository,
  type AtomicRatingRepository,
  type RatingRepository,
} from "../repositories/rating-repository.js";
import {
  bookRepository,
  type BookRepository,
} from "../repositories/book-repository.js";
import {
  publicContentVisibility,
  PublicVisibilityUnavailableError,
  type PublicContentVisibility,
} from "./public-content-visibility.js";
import { authAdmin } from "./firebase-auth-service.js";

type RatingErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "DUPLICATE_RESOURCE"
  | "REVISION_CONFLICT";

export class ValidationError extends Error {
  readonly code = "VALIDATION_ERROR" satisfies RatingErrorCode;

  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = "ValidationError";
  }
}

export class NotFoundError extends Error {
  readonly code = "NOT_FOUND" satisfies RatingErrorCode;

  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

export class DuplicateRatingError extends Error {
  readonly code = "DUPLICATE_RESOURCE" satisfies RatingErrorCode;

  constructor(message: string) {
    super(message);
    this.name = "DuplicateRatingError";
  }
}

export class RevisionConflictError extends Error {
  readonly code = "REVISION_CONFLICT" satisfies RatingErrorCode;

  constructor(
    message: string,
    readonly serverRevision: number,
    readonly serverValue: unknown,
  ) {
    super(message);
    this.name = "RevisionConflictError";
  }
}

// Keep in-process rating writes and summary reads consistent per book.
const repositoryBookLocks = new WeakMap<
  RatingRepository,
  Map<string, Promise<void>>
>();

function isRatingStars(value: unknown): value is RatingStars {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 5
  );
}

async function serializeBookMutation<T>(
  repository: RatingRepository,
  bookId: string,
  operation: () => Promise<T>,
): Promise<T> {
  let locks = repositoryBookLocks.get(repository);
  if (!locks) {
    locks = new Map();
    repositoryBookLocks.set(repository, locks);
  }

  const previous = locks.get(bookId) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  locks.set(bookId, current);
  await previous;

  try {
    return await operation();
  } finally {
    release();
    if (locks.get(bookId) === current) {
      locks.delete(bookId);
    }
  }
}

export class RatingService {
  private readonly readerDisplayNames = new Map<string, string>();

  constructor(
    private readonly repository: RatingRepository | AtomicRatingRepository = ratingRepository,
    private readonly bookRepo: BookRepository = bookRepository,
    private readonly visible: PublicContentVisibility = publicContentVisibility,
    private readonly publicDisplayName: (uid: string) => Promise<string | undefined> = async uid => {
      try {
        const user = await authAdmin().getUser(uid);
        return user.displayName?.trim() || undefined;
      } catch (error) {
        if (error && typeof error === "object" && "code" in error && error.code === "auth/user-not-found") return undefined;
        console.error(`[ratings] Display-name lookup failed: ${error instanceof Error ? error.name : typeof error}`);
        throw new PublicVisibilityUnavailableError(error);
      }
    },
  ) {}

  async setRating(
    readerUid: string,
    bookId: string,
    dto: SetBookRatingDto,
    displayName?: string,
  ): Promise<Rating> {
    const stars = dto?.stars;
    if (typeof readerUid !== "string" || !readerUid.trim()) {
      throw new ValidationError("readerUid is required.", "readerUid");
    }
    if (typeof bookId !== "string" || !bookId.trim()) {
      throw new ValidationError("bookId is required.", "bookId");
    }
    if (!isRatingStars(stars)) {
      throw new ValidationError(
        "Rating must be an integer between 1 and 5.",
        "stars",
      );
    }

    const book = await this.bookRepo.findById(bookId);
    if (!book || book.status !== "approved" || !await this.visible(book.ownerId)) {
      throw new NotFoundError("Book not found or not available.");
    }

    if ("setRating" in this.repository) {
      const result = await this.repository.setRating(readerUid, bookId, stars, dto.revision);
      if (result.kind === "duplicate") {
        throw new DuplicateRatingError("A rating already exists for this book. Provide revision to update.");
      }
      if (result.kind === "conflict") {
        throw new RevisionConflictError("The record changed. Reload it before retrying.", result.rating.revision, result.rating);
      }
      if (result.kind !== "saved") throw new Error("Unexpected rating mutation result.");
      if (displayName?.trim()) this.readerDisplayNames.set(result.rating.id, displayName);
      else this.readerDisplayNames.delete(result.rating.id);
      return result.rating;
    }

    const repository = this.repository;
    return serializeBookMutation(repository, bookId, async () => {
      const existing = await repository.findByReaderAndBook(
        readerUid,
        bookId,
      );
      if (existing && dto.revision === undefined) {
        throw new DuplicateRatingError(
          "A rating already exists for this book. Provide revision to update.",
        );
      }
      if (existing && existing.revision !== dto.revision) {
        throw new RevisionConflictError(
          "The record changed. Reload it before retrying.",
          existing.revision,
          existing,
        );
      }

      const now = new Date().toISOString();
      const rating: Rating = existing
        ? {
            ...existing,
            stars,
            updatedAt: now,
            revision: existing.revision + 1,
          }
        : {
            id: `${readerUid}_${bookId}`,
            readerUid,
            bookId,
            stars,
            createdAt: now,
            updatedAt: now,
            revision: 1,
          };

      const savedRating = await repository.saveRating(rating);
      if (displayName?.trim()) {
        this.readerDisplayNames.set(savedRating.id, displayName);
      } else {
        this.readerDisplayNames.delete(savedRating.id);
      }
      await this.recalculateSummary(repository, bookId);
      return savedRating;
    });
  }

  async deleteRating(
    readerUid: string,
    bookId: string,
    dto: DeleteBookRatingDto,
  ): Promise<boolean> {
    if (typeof readerUid !== "string" || !readerUid.trim()) {
      throw new ValidationError("readerUid is required.", "readerUid");
    }
    if (typeof bookId !== "string" || !bookId.trim()) {
      throw new ValidationError("bookId is required.", "bookId");
    }
    if (typeof dto?.revision !== "number") {
      throw new ValidationError(
        "Revision is required to delete a rating.",
        "revision",
      );
    }

    if ("removeRating" in this.repository) {
      const result = await this.repository.removeRating(readerUid, bookId, dto.revision);
      if (result.kind === "not_found") throw new NotFoundError("Rating not found.");
      if (result.kind === "conflict") {
        throw new RevisionConflictError("The record changed. Reload it before retrying.", result.rating.revision, result.rating);
      }
      if (result.kind !== "deleted") throw new Error("Unexpected rating mutation result.");
      this.readerDisplayNames.delete(`${readerUid}_${bookId}`);
      return true;
    }

    const repository = this.repository;
    return serializeBookMutation(repository, bookId, async () => {
      const existing = await repository.findByReaderAndBook(
        readerUid,
        bookId,
      );
      if (!existing) {
        throw new NotFoundError("Rating not found.");
      }
      if (existing.revision !== dto.revision) {
        throw new RevisionConflictError(
          "The record changed. Reload it before retrying.",
          existing.revision,
          existing,
        );
      }

      await repository.deleteRating(readerUid, bookId);
      this.readerDisplayNames.delete(existing.id);
      await this.recalculateSummary(repository, bookId);
      return true;
    });
  }

  async getBookRatings(
    bookId: string,
  ): Promise<{ summary: RatingSummary; ratings: RatingResponse[] }> {
    const book = await this.bookRepo.findById(bookId);
    if (!book || book.status !== "approved" || !await this.visible(book.ownerId)) {
      throw new NotFoundError("Book not found or not available.");
    }

    if ("readBook" in this.repository) {
      const result = await this.repository.readBook(bookId);
      return { summary: result.summary, ratings: await this.withVisibleNames(result.ratings, true) };
    }

    const repository = this.repository;
    return serializeBookMutation(repository, bookId, async () => {
      const summary =
        (await repository.getSummary(bookId)) ??
        ({
          bookId,
          count: 0,
          average: 0,
          updatedAt: new Date().toISOString(),
        } satisfies RatingSummary);
      const ratings = await repository.findByBookId(bookId);
      return {
        summary,
        ratings: await this.withVisibleNames(ratings),
      };
    });
  }

  private async withVisibleNames(ratings: Rating[], durable = false): Promise<RatingResponse[]> {
    return Promise.all(ratings.map(async rating => {
      const cachedName = this.readerDisplayNames.get(rating.id);
      if (!durable && !cachedName) return { ...rating };
      if (!await this.visible(rating.readerUid)) return { ...rating };
      const readerDisplayName = durable
        ? await this.publicDisplayName(rating.readerUid)
        : cachedName;
      return readerDisplayName
        ? { ...rating, readerDisplayName }
        : { ...rating };
    }));
  }

  private async recalculateSummary(repository: RatingRepository, bookId: string): Promise<RatingSummary> {
    const ratings = await repository.findByBookId(bookId);
    const count = ratings.length;
    const average =
      count === 0
        ? 0
        : Number(
            (
              ratings.reduce((sum, rating) => sum + rating.stars, 0) / count
            ).toFixed(2),
          );
    return repository.saveSummary({
      bookId,
      count,
      average,
      updatedAt: new Date().toISOString(),
    });
  }
}

export const ratingService = new RatingService();
