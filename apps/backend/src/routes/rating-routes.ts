import { Router, type RequestHandler } from "express";
import {
  deleteRating,
  getBookRatings,
  setRating,
} from "../controllers/rating-controller.js";
import { requireAuth } from "../middleware/identity.js";

export function createRatingRouter(
  guard: RequestHandler = requireAuth,
): Router {
  const router = Router();
  router.put("/books/:bookId/rating", guard, setRating);
  router.delete("/books/:bookId/rating", guard, deleteRating);
  router.get("/books/:bookId/ratings", getBookRatings);
  return router;
}

export const ratingRouter = createRatingRouter();
