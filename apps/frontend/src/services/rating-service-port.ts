import type {
  DeleteBookRatingDto,
  RatingResponse,
  RatingStars,
  RatingSummary,
  SetBookRatingDto,
} from "@library-flow/shared";

export interface PendingRatingMutation {
  id: string;
  mutationId: string;
  resourceType: "rating";
  resourceId: string;
  bookId: string;
  readerUid: string;
  action: "set" | "delete";
  baseRevision?: number;
  payload: {
    stars?: RatingStars;
    revision?: number;
  };
  createdAt: string;
  status: "pending";
}

export interface BookRatingsSnapshot {
  summary: RatingSummary;
  ratings: RatingResponse[];
  fromCache: boolean;
  cachedAt?: string;
  pendingMutation?: PendingRatingMutation | null;
}

export interface RatingOperationError {
  code: string;
  message: string;
  field?: "stars" | "revision" | "general";
  serverValue?: RatingResponse;
  serverRevision?: number;
  queuedOffline?: boolean;
}

export type RatingOperationResult<T> =
  | { success: true; data: T; summary?: RatingSummary; message?: string }
  | { success: false; error: RatingOperationError };

export interface RatingServicePort {
  getBookRatings(
    bookId: string,
    viewerUid?: string,
  ): Promise<RatingOperationResult<BookRatingsSnapshot>>;
  submitRating(
    bookId: string,
    reader: { id: string; displayName?: string },
    dto: SetBookRatingDto,
  ): Promise<RatingOperationResult<RatingResponse>>;
  deleteRating(
    bookId: string,
    readerUid: string,
    dto: DeleteBookRatingDto,
  ): Promise<RatingOperationResult<{ deleted: boolean }>>;
  syncPendingMutation(
    bookId: string,
    readerUid: string,
  ): Promise<RatingOperationResult<BookRatingsSnapshot> | null>;
}
