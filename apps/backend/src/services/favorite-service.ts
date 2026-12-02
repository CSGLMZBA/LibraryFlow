import type { Favorite } from "@library-flow/shared";
import {
  favoriteRepository,
  type FavoriteMutation,
  type FavoriteRepository,
} from "../repositories/favorite-repository.js";
import {
  bookRepository,
  type BookRepository,
} from "../repositories/book-repository.js";
import {
  publicContentVisibility,
  type PublicContentVisibility,
} from "./public-content-visibility.js";

export class FavoriteMutationError extends Error {
  constructor(readonly code: "VALIDATION_ERROR" | "DUPLICATE_RESOURCE", message: string) {
    super(message);
    this.name = "FavoriteMutationError";
  }
}

function validateMutationId(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new FavoriteMutationError("VALIDATION_ERROR", "mutationId must be a version 4 UUID.");
  }
  return value.toLowerCase();
}

export class FavoriteService {
  constructor(
    private readonly repository: FavoriteRepository = favoriteRepository,
    private readonly bookRepo: BookRepository = bookRepository,
    private readonly visible: PublicContentVisibility = publicContentVisibility,
  ) {}

  private matchingMutation(mutation: FavoriteMutation, bookId: string, action: "add" | "remove"): FavoriteMutation {
    if (mutation.bookId !== bookId || mutation.action !== action) {
      throw new FavoriteMutationError("DUPLICATE_RESOURCE", "mutationId was already used for a different favorite action.");
    }
    return mutation;
  }

  async addFavorite(readerUid: string, bookId: string, rawMutationId?: unknown): Promise<Favorite> {
    if (!readerUid?.trim() || !bookId?.trim()) {
      throw new Error("Validation error: readerUid and bookId are required.");
    }

    const mutationId = validateMutationId(rawMutationId);
    if (mutationId) {
      const previous = await this.repository.findMutation(readerUid, mutationId);
      if (previous) {
        const mutation = this.matchingMutation(previous, bookId, "add");
        if (mutation.action !== "add") throw new Error("Unexpected favorite action.");
        return mutation.result;
      }
    }
    const book = await this.bookRepo.findById(bookId);
    if (!book || book.status !== "approved" || !await this.visible(book.ownerId)) {
      throw new Error("Book not found or not available.");
    }

    if (mutationId) {
      const result = await this.repository.mutate(readerUid, bookId, mutationId, "add");
      if (result.kind === "conflict") throw new FavoriteMutationError("DUPLICATE_RESOURCE", "mutationId was already used for a different favorite action.");
      if (result.mutation.action !== "add") throw new Error("Unexpected favorite action.");
      return result.mutation.result;
    }

    const existing = await this.repository.findByReaderAndBook(
      readerUid,
      bookId,
    );
    if (existing) {
      return existing;
    }

    const newFavorite: Favorite = {
      id: `${readerUid}_${bookId}`,
      readerUid,
      bookId,
      createdAt: new Date().toISOString(),
    };
    return this.repository.save(newFavorite);
  }

  async removeFavorite(readerUid: string, bookId: string, rawMutationId?: unknown): Promise<boolean> {
    if (!readerUid?.trim() || !bookId?.trim()) {
      throw new Error("Validation error: readerUid and bookId are required.");
    }
    const mutationId = validateMutationId(rawMutationId);
    if (mutationId) {
      const result = await this.repository.mutate(readerUid, bookId, mutationId, "remove");
      if (result.kind === "conflict") throw new FavoriteMutationError("DUPLICATE_RESOURCE", "mutationId was already used for a different favorite action.");
      return true;
    }
    return this.repository.delete(readerUid, bookId);
  }

  async getFavorites(readerUid: string): Promise<Favorite[]> {
    if (!readerUid?.trim()) {
      throw new Error("Validation error: readerUid is required.");
    }

    const favorites = await this.repository.findByReaderId(readerUid);
    const availableFavorites = await Promise.all(
      favorites.map(async (favorite) => {
        const book = await this.bookRepo.findById(favorite.bookId);
        return book?.status === "approved" && await this.visible(book.ownerId)
          ? favorite
          : null;
      }),
    );
    return availableFavorites.filter(
      (favorite): favorite is Favorite => favorite !== null,
    );
  }
}

export const favoriteService = new FavoriteService();
