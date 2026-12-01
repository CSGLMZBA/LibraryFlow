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
  type RatingRepository,
} from "../repositories/rating-repository.js";
import {
  bookRepository,
  type BookRepository,
} from "../repositories/book-repository.js";
import {
  publicContentVisibility,
  type PublicContentVisibility,
} from "./public-content-visibility.js";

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
    private readonly repository: RatingRepository = ratingRepository,
    private readonly bookRepo: BookRepository = bookRepository,
    private readonly visible: PublicContentVisibility = publicContentVisibility,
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

    return serializeBookMutation(this.repository, bookId, async () => {
      const existing = await this.repository.findByReaderAndBook(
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

      const savedRating = await this.repository.saveRating(rating);
      if (displayName?.trim()) {
        this.readerDisplayNames.set(savedRating.id, displayName);
      } else {
        this.readerDisplayNames.delete(savedRating.id);
      }
      await this.recalculateSummary(bookId);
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

    return serializeBookMutation(this.repository, bookId, async () => {
      const existing = await this.repository.findByReaderAndBook(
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

      await this.repository.deleteRating(readerUid, bookId);
      this.readerDisplayNames.delete(existing.id);
      await this.recalculateSummary(bookId);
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

    return serializeBookMutation(this.repository, bookId, async () => {
      const summary =
        (await this.repository.getSummary(bookId)) ??
        ({
          bookId,
          count: 0,
          average: 0,
          updatedAt: new Date().toISOString(),
        } satisfies RatingSummary);
      const ratings = await this.repository.findByBookId(bookId);
      return {
        summary,
        ratings: await Promise.all(ratings.map(async (rating) => {
          const readerDisplayName = this.readerDisplayNames.get(rating.id);
          return readerDisplayName && await this.visible(rating.readerUid)
            ? { ...rating, readerDisplayName }
            : { ...rating };
        })),
      };
    });
  }

  private async recalculateSummary(bookId: string): Promise<RatingSummary> {
    const ratings = await this.repository.findByBookId(bookId);
    const count = ratings.length;
    const average =
      count === 0
        ? 0
        : Number(
            (
              ratings.reduce((sum, rating) => sum + rating.stars, 0) / count
            ).toFixed(2),
          );
    return this.repository.saveSummary({
      bookId,
      count,
      average,
      updatedAt: new Date().toISOString(),
    });
  }
}

export const ratingService = new RatingService();
