import type {
  DeleteBookRatingDto,
  RatingResponse,
  SetBookRatingDto,
} from "@library-flow/shared";
import { bookRepository } from "../repositories/book-repository";
import { ratingRepository } from "../repositories/rating-repository";
import {
  validateDeleteBookRatingInput,
  validateSetBookRatingInput,
} from "../schemas/rating-schema";
import { CLOUD_CONTENT } from "../utils/content-mode";
import { createCloudRatingService } from "./cloud-rating-service";
import type {
  BookRatingsSnapshot,
  RatingOperationResult,
  RatingServicePort,
} from "./rating-service-port";

export type {
  BookRatingsSnapshot,
  PendingRatingMutation,
  RatingOperationError,
  RatingOperationResult,
  RatingServicePort,
} from "./rating-service-port";

type LocalBookLookup = (bookId: string) => Promise<{ status: string } | null>;

export function createLocalRatingService(
  store: Pick<
    typeof ratingRepository,
    "getBookRatingsAndSummary" | "createOrUpdateRating" | "deleteRating"
  > = ratingRepository,
  findBook: LocalBookLookup = (bookId) => bookRepository.getStoredEntryById(bookId),
): RatingServicePort {
  return {
    async getBookRatings(
      bookId: string,
    ): Promise<RatingOperationResult<BookRatingsSnapshot>> {
      if (!bookId.trim()) {
        return {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Book identifier is required.",
            field: "general",
          },
        };
      }

      try {
        const { summary, ratings } = await store.getBookRatingsAndSummary(bookId);
        return {
          success: true,
          data: {
            summary,
            ratings,
            fromCache: false,
            pendingMutation: null,
          },
        };
      } catch {
        return {
          success: false,
          error: {
            code: "STORAGE_ERROR",
            message: "Could not load ratings from local browser storage. Try again.",
            field: "general",
          },
        };
      }
    },

    async submitRating(
      bookId: string,
      reader: { id: string; displayName?: string },
      dto: SetBookRatingDto,
    ): Promise<RatingOperationResult<RatingResponse>> {
      if (!reader.id.trim()) {
        return {
          success: false,
          error: {
            code: "AUTH_REQUIRED",
            message: "Sign in as a reader to rate this book.",
            field: "general",
          },
        };
      }

      const validation = validateSetBookRatingInput(dto, false);
      if (!validation.valid) {
        return { success: false, error: validation.error };
      }

      const book = await findBook(bookId);
      if (!book || book.status !== "approved") {
        return {
          success: false,
          error: {
            code: "NOT_FOUND",
            message: "Book not found or not available for rating.",
            field: "general",
          },
        };
      }

      try {
        const outcome = await store.createOrUpdateRating({
          bookId,
          readerUid: reader.id,
          readerDisplayName: reader.displayName,
          stars: validation.data.stars,
          revision: validation.data.revision,
        });

        if (outcome.kind === "duplicate") {
          return {
            success: false,
            error: {
              code: "DUPLICATE_RESOURCE",
              message:
                "You have already rated this book. Update or delete your existing rating instead.",
              field: "general",
              serverValue: outcome.existing,
              serverRevision: outcome.existing.revision,
            },
          };
        }

        if (outcome.kind === "conflict") {
          return {
            success: false,
            error: {
              code: "REVISION_CONFLICT",
              message:
                "Your rating changed elsewhere. Reload the latest version and try again.",
              field: "revision",
              serverRevision: outcome.serverRevision,
              serverValue: outcome.serverValue,
            },
          };
        }

        if (outcome.kind === "not_found") {
          return {
            success: false,
            error: {
              code: "NOT_FOUND",
              message: "Your rating could not be found. Reload and try again.",
              field: "general",
            },
          };
        }

        if (outcome.kind !== "saved") {
          return {
            success: false,
            error: {
              code: "INTERNAL_ERROR",
              message: "Could not save your rating.",
              field: "general",
            },
          };
        }

        return {
          success: true,
          data: outcome.rating,
          summary: outcome.summary,
          message:
            validation.data.revision !== undefined
              ? "Your rating was updated."
              : "Your rating was saved.",
        };
      } catch {
        return {
          success: false,
          error: {
            code: "STORAGE_ERROR",
            message: "Could not save your rating locally. Try again.",
            field: "general",
          },
        };
      }
    },

    async deleteRating(
      bookId: string,
      readerUid: string,
      dto: DeleteBookRatingDto,
    ): Promise<RatingOperationResult<{ deleted: boolean }>> {
      if (!readerUid.trim()) {
        return {
          success: false,
          error: {
            code: "AUTH_REQUIRED",
            message: "Sign in as a reader to delete your rating.",
            field: "general",
          },
        };
      }

      const validation = validateDeleteBookRatingInput(dto);
      if (!validation.valid) {
        return { success: false, error: validation.error };
      }

      try {
        const outcome = await store.deleteRating({
          bookId,
          readerUid,
          revision: validation.data.revision,
        });

        if (outcome.kind === "conflict") {
          return {
            success: false,
            error: {
              code: "REVISION_CONFLICT",
              message:
                "Your rating changed elsewhere. Reload the latest version and try again.",
              field: "revision",
              serverRevision: outcome.serverRevision,
              serverValue: outcome.serverValue,
            },
          };
        }

        if (outcome.kind !== "deleted") {
          return {
            success: false,
            error: {
              code: "NOT_FOUND",
              message: "Your rating could not be found.",
              field: "general",
            },
          };
        }

        return {
          success: true,
          data: { deleted: true },
          summary: outcome.summary,
          message: "Your rating was deleted.",
        };
      } catch {
        return {
          success: false,
          error: {
            code: "STORAGE_ERROR",
            message: "Could not delete your rating locally. Try again.",
            field: "general",
          },
        };
      }
    },

    async syncPendingMutation(): Promise<null> {
      return null;
    },
  };
}

/** The ratings backend for this build: IndexedDB by default, REST API when VITE_CONTENT_MODE=cloud. */
export const ratingService: RatingServicePort = CLOUD_CONTENT
  ? createCloudRatingService()
  : createLocalRatingService();
