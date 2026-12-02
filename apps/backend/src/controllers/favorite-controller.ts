import type { Request, Response } from "express";
import { favoriteService, FavoriteMutationError } from "../services/favorite-service.js";
import { sendStoreUnavailable } from "./store-errors.js";
import { PublicVisibilityUnavailableError } from "../services/public-content-visibility.js";

function sendError(response: Response, error: unknown): void {
  if (sendStoreUnavailable(response, error)) return;
  if (error instanceof FavoriteMutationError) {
    response.status(error.code === "DUPLICATE_RESOURCE" ? 409 : 400).json({
      success: false,
      error: { code: error.code, message: error.message, ...(error.code === "VALIDATION_ERROR" ? { field: "mutationId" } : {}) },
    });
    return;
  }
  if (error instanceof PublicVisibilityUnavailableError) {
    response.status(503).json({
      success: false,
      error: { code: "VISIBILITY_UNAVAILABLE", message: error.message },
    });
    return;
  }
  const message = error instanceof Error ? error.message : "Invalid request.";
  const notFound = /not found|not available/i.test(message);
  response.status(notFound ? 404 : 400).json({
    success: false,
    error: {
      code: notFound ? "NOT_FOUND" : "VALIDATION_ERROR",
      message,
    },
  });
}

export async function addFavorite(
  request: Request,
  response: Response,
): Promise<void> {
  try {
    const readerUid = response.locals.auth?.uid as string;
    const bookId = request.params.bookId as string;
    const favorite = await favoriteService.addFavorite(readerUid, bookId, request.body?.mutationId);
    response.status(200).json({ success: true, data: favorite });
  } catch (error) {
    sendError(response, error);
  }
}

export async function removeFavorite(
  request: Request,
  response: Response,
): Promise<void> {
  try {
    const readerUid = response.locals.auth?.uid as string;
    const bookId = request.params.bookId as string;
    await favoriteService.removeFavorite(readerUid, bookId, request.body?.mutationId);
    response.status(200).json({ success: true, data: { removed: true } });
  } catch (error) {
    sendError(response, error);
  }
}

export async function listFavorites(
  _request: Request,
  response: Response,
): Promise<void> {
  try {
    const readerUid = response.locals.auth?.uid as string;
    const favorites = await favoriteService.getFavorites(readerUid);
    response.status(200).json({ success: true, data: favorites });
  } catch (error) {
    sendError(response, error);
  }
}
