import type {
  DeleteBookRatingDto,
  RatingResponse,
  RevisionConflictData,
  SetBookRatingDto,
} from "@library-flow/shared";
import {
  buildEmptyRatingSummary,
  ratingRepository,
} from "../repositories/rating-repository";
import {
  validateDeleteBookRatingInput,
  validateSetBookRatingInput,
} from "../schemas/rating-schema";
import {
  cloudContentApi,
  ContentApiError,
  type CloudContentApi,
} from "./cloud-content-api";
import type {
  BookRatingsSnapshot,
  PendingRatingMutation,
  RatingOperationError,
  RatingOperationResult,
  RatingServicePort,
} from "./rating-service-port";

type RatingStorePort = Pick<
  typeof ratingRepository,
  | "saveCachedSnapshot"
  | "getCachedSnapshot"
  | "savePendingMutation"
  | "getPendingMutation"
  | "clearPendingMutation"
>;

function extractConflictDetails(
  data: unknown,
): { serverRevision?: number; serverValue?: RatingResponse } {
  if (!data || typeof data !== "object") {
    return {};
  }
  const conflict = data as Partial<RevisionConflictData<RatingResponse>>;
  if (
    typeof conflict.serverRevision === "number" &&
    conflict.serverValue &&
    typeof conflict.serverValue === "object"
  ) {
    return {
      serverRevision: conflict.serverRevision,
      serverValue: conflict.serverValue,
    };
  }
  const direct = data as Partial<RatingResponse>;
  if (typeof direct.revision === "number" && typeof direct.stars === "number") {
    return {
      serverRevision: direct.revision,
      serverValue: direct as RatingResponse,
    };
  }
  return {};
}

function mapApiError(error: unknown): RatingOperationError {
  if (error instanceof ContentApiError) {
    if (error.code === "AUTH_REQUIRED" || error.code === "AUTH_INVALID") {
      return {
        code: error.code,
        message: "Sign in as an authenticated reader to rate this book.",
        field: "general",
      };
    }
    if (error.code === "ACCOUNT_RESTRICTED") {
      return {
        code: "ACCOUNT_RESTRICTED",
        message:
          "Your account is restricted or pending deletion and cannot modify ratings.",
        field: "general",
      };
    }
    if (error.code === "FORBIDDEN") {
      return {
        code: "FORBIDDEN",
        message: "You are not authorized to modify this rating.",
        field: "general",
      };
    }
    if (error.code === "DUPLICATE_RESOURCE") {
      const details = extractConflictDetails(error.data);
      return {
        code: "DUPLICATE_RESOURCE",
        message:
          "You have already rated this book. Update or delete your existing rating instead.",
        field: "general",
        ...details,
      };
    }
    if (error.code === "REVISION_CONFLICT") {
      const details = extractConflictDetails(error.data);
      return {
        code: "REVISION_CONFLICT",
        message:
          "Your rating changed elsewhere. Reload the latest version and try again.",
        field: "revision",
        ...details,
      };
    }
    if (error.code === "VALIDATION_ERROR") {
      return {
        code: "VALIDATION_ERROR",
        message: error.message || "Enter a valid rating between 1 and 5 stars.",
        field: "stars",
      };
    }
    return {
      code: error.code,
      message: error.message,
      field: "general",
    };
  }

  return {
    code: "SERVICE_UNAVAILABLE",
    message: "Cannot reach the LibraryFlow server. Try again.",
    field: "general",
  };
}

function createPendingMutation(
  bookId: string,
  readerUid: string,
  action: "set" | "delete",
  payload: PendingRatingMutation["payload"],
  baseRevision?: number,
): PendingRatingMutation {
  return {
    id: `${readerUid}_${bookId}`,
    mutationId: crypto.randomUUID(),
    resourceType: "rating",
    resourceId: `${readerUid}_${bookId}`,
    bookId,
    readerUid,
    action,
    ...(baseRevision !== undefined ? { baseRevision } : {}),
    payload,
    createdAt: new Date().toISOString(),
    status: "pending",
  };
}

/** Ratings service backed by the Sprint 3 REST endpoints with IndexedDB cache and offline queue. */
export function createCloudRatingService(
  api: Pick<
    CloudContentApi,
    "getBookRatings" | "setBookRating" | "deleteBookRating"
  > = cloudContentApi,
  store: RatingStorePort = ratingRepository,
): RatingServicePort {
  return {
    async getBookRatings(
      bookId: string,
      viewerUid?: string,
    ): Promise<RatingOperationResult<BookRatingsSnapshot>> {
      const pendingMutation = await store.getPendingMutation(bookId, viewerUid);

      try {
        const response = await api.getBookRatings(bookId);
        const summary = response.summary ?? buildEmptyRatingSummary(bookId);
        const ratings = Array.isArray(response.ratings)
          ? [...response.ratings].sort((left, right) =>
              right.updatedAt.localeCompare(left.updatedAt),
            )
          : [];
        const savedAt = new Date().toISOString();

        await store.saveCachedSnapshot({
          bookId,
          savedAt,
          summary,
          ratings,
        });

        return {
          success: true,
          data: {
            summary,
            ratings,
            fromCache: false,
            pendingMutation,
          },
        };
      } catch (error) {
        if (
          error instanceof ContentApiError &&
          error.code === "SERVICE_UNAVAILABLE"
        ) {
          const cached = await store.getCachedSnapshot(bookId);
          if (cached) {
            return {
              success: true,
              data: {
                summary: cached.summary,
                ratings: cached.ratings,
                fromCache: true,
                cachedAt: cached.savedAt,
                pendingMutation,
              },
            };
          }
        }

        return {
          success: false,
          error: mapApiError(error),
        };
      }
    },

    async submitRating(
      bookId: string,
      reader: { id: string; displayName?: string },
      dto: SetBookRatingDto,
    ): Promise<RatingOperationResult<RatingResponse>> {
      const validation = validateSetBookRatingInput(dto, false);
      if (!validation.valid) {
        return { success: false, error: validation.error };
      }

      try {
        const saved = await api.setBookRating(bookId, validation.data);
        await store.clearPendingMutation(bookId, reader.id);
        return {
          success: true,
          data: saved,
          message:
            validation.data.revision !== undefined
              ? "Your rating was updated."
              : "Your rating was saved.",
        };
      } catch (error) {
        if (
          error instanceof ContentApiError &&
          error.code === "SERVICE_UNAVAILABLE"
        ) {
          const pending = createPendingMutation(
            bookId,
            reader.id,
            "set",
            validation.data,
            validation.data.revision,
          );
          await store.savePendingMutation(pending);
          return {
            success: false,
            error: {
              code: "OFFLINE_QUEUED",
              message:
                "You appear to be offline. Your rating was saved locally as an unsent change and has not reached the server yet.",
              field: "general",
              queuedOffline: true,
            },
          };
        }

        return {
          success: false,
          error: mapApiError(error),
        };
      }
    },

    async deleteRating(
      bookId: string,
      readerUid: string,
      dto: DeleteBookRatingDto,
    ): Promise<RatingOperationResult<{ deleted: boolean }>> {
      const validation = validateDeleteBookRatingInput(dto);
      if (!validation.valid) {
        return { success: false, error: validation.error };
      }

      try {
        await api.deleteBookRating(bookId, validation.data);
        await store.clearPendingMutation(bookId, readerUid);
        return {
          success: true,
          data: { deleted: true },
          message: "Your rating was deleted.",
        };
      } catch (error) {
        if (
          error instanceof ContentApiError &&
          error.code === "SERVICE_UNAVAILABLE"
        ) {
          const pending = createPendingMutation(
            bookId,
            readerUid,
            "delete",
            { revision: validation.data.revision },
            validation.data.revision,
          );
          await store.savePendingMutation(pending);
          return {
            success: false,
            error: {
              code: "OFFLINE_QUEUED",
              message:
                "You appear to be offline. Your rating deletion was saved locally as an unsent change and has not reached the server yet.",
              field: "general",
              queuedOffline: true,
            },
          };
        }

        return {
          success: false,
          error: mapApiError(error),
        };
      }
    },

    async syncPendingMutation(
      bookId: string,
      readerUid: string,
    ): Promise<RatingOperationResult<BookRatingsSnapshot> | null> {
      const pending = await store.getPendingMutation(bookId, readerUid);
      if (!pending) {
        return null;
      }

      try {
        if (pending.action === "set" && pending.payload.stars !== undefined) {
          await api.setBookRating(bookId, {
            stars: pending.payload.stars,
            ...(pending.payload.revision !== undefined
              ? { revision: pending.payload.revision }
              : {}),
          });
        } else if (
          pending.action === "delete" &&
          pending.payload.revision !== undefined
        ) {
          await api.deleteBookRating(bookId, {
            revision: pending.payload.revision,
          });
        }
        await store.clearPendingMutation(bookId, readerUid);
        return this.getBookRatings(bookId, readerUid);
      } catch (error) {
        if (
          error instanceof ContentApiError &&
          (error.code === "REVISION_CONFLICT" ||
            error.code === "DUPLICATE_RESOURCE")
        ) {
          await store.clearPendingMutation(bookId, readerUid);
        }
        return {
          success: false,
          error: mapApiError(error),
        };
      }
    },
  };
}
