import type {
  DeleteBookRatingDto,
  RatingStars,
  SetBookRatingDto,
} from "@library-flow/shared";

export interface RatingValidationError {
  code: "VALIDATION_ERROR";
  message: string;
  field: "stars" | "revision";
}

export type RatingValidationResult<T> =
  | { valid: true; data: T }
  | { valid: false; error: RatingValidationError };

export function isValidRatingStars(value: unknown): value is RatingStars {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 5
  );
}

export function isValidRatingRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

export function validateSetBookRatingInput(
  input: { stars: unknown; revision?: unknown },
  requireRevision = false,
): RatingValidationResult<SetBookRatingDto> {
  if (!isValidRatingStars(input.stars)) {
    return {
      valid: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Select an integer rating between 1 and 5 stars.",
        field: "stars",
      },
    };
  }

  if (requireRevision || input.revision !== undefined) {
    if (!isValidRatingRevision(input.revision)) {
      return {
        valid: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "A valid positive integer revision is required to update this rating.",
          field: "revision",
        },
      };
    }

    return {
      valid: true,
      data: {
        stars: input.stars,
        revision: input.revision,
      },
    };
  }

  return {
    valid: true,
    data: {
      stars: input.stars,
    },
  };
}

export function validateDeleteBookRatingInput(
  input: { revision: unknown },
): RatingValidationResult<DeleteBookRatingDto> {
  if (!isValidRatingRevision(input.revision)) {
    return {
      valid: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "A valid positive integer revision is required to delete this rating.",
        field: "revision",
      },
    };
  }

  return {
    valid: true,
    data: {
      revision: input.revision,
    },
  };
}
