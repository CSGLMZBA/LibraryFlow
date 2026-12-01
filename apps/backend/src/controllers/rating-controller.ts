import type { Request, Response } from "express";
import { ratingService } from "../services/rating-service.js";
import { sendStoreUnavailable } from "./store-errors.js";
import { PublicVisibilityUnavailableError } from "../services/public-content-visibility.js";

type RatingError = {
  code?: string;
  message?: string;
  field?: string;
  serverRevision?: number;
  serverValue?: unknown;
};

function sendError(response: Response, error: unknown): void {
  if (sendStoreUnavailable(response, error)) return;
  if (error instanceof PublicVisibilityUnavailableError) {
    response.status(503).json({
      success: false,
      error: { code: "VISIBILITY_UNAVAILABLE", message: error.message },
    });
    return;
  }
  const ratingError = error as RatingError;
  const message =
    typeof ratingError?.message === "string"
      ? ratingError.message
      : "Invalid request.";

  if (ratingError?.code === "REVISION_CONFLICT") {
    response.status(409).json({
      success: false,
      error: { code: "REVISION_CONFLICT", message },
      data: {
        serverRevision: ratingError.serverRevision,
        serverValue: ratingError.serverValue,
      },
    });
    return;
  }
  if (ratingError?.code === "DUPLICATE_RESOURCE") {
    response.status(409).json({
      success: false,
      error: { code: "DUPLICATE_RESOURCE", message },
    });
    return;
  }
  if (ratingError?.code === "NOT_FOUND") {
    response.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message },
    });
    return;
  }
  if (ratingError?.code === "VALIDATION_ERROR") {
    response.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message,
        ...(ratingError.field ? { field: ratingError.field } : {}),
      },
    });
    return;
  }

  response.status(400).json({
    success: false,
    error: { code: "VALIDATION_ERROR", message },
  });
}

export async function setRating(
  request: Request,
  response: Response,
): Promise<void> {
  try {
    const readerUid = response.locals.auth?.uid as string;
    const displayName = response.locals.auth?.displayName as
      | string
      | undefined;
    const bookId = request.params.bookId as string;
    const rating = await ratingService.setRating(
      readerUid,
      bookId,
      request.body,
      displayName,
    );
    response.status(200).json({ success: true, data: rating });
  } catch (error) {
    sendError(response, error);
  }
}

export async function deleteRating(
  request: Request,
  response: Response,
): Promise<void> {
  try {
    const readerUid = response.locals.auth?.uid as string;
    const bookId = request.params.bookId as string;
    await ratingService.deleteRating(readerUid, bookId, request.body);
    response.status(200).json({ success: true, data: { removed: true } });
  } catch (error) {
    sendError(response, error);
  }
}

export async function getBookRatings(
  request: Request,
  response: Response,
): Promise<void> {
  try {
    const bookId = request.params.bookId as string;
    const data = await ratingService.getBookRatings(bookId);
    response.status(200).json({ success: true, data });
  } catch (error) {
    sendError(response, error);
  }
}
