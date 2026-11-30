import type { ApiResponse } from "@library-flow/shared";
import { AuthError } from "../types/auth";
import { cloudContentApi, ContentApiError, type CloudContentApi } from "./cloud-content-api";

type FavoriteApi = Pick<CloudContentApi, "listFavorites" | "addFavorite" | "removeFavorite">;

export function createFavoriteService(api: FavoriteApi = cloudContentApi) {
  async function run<T>(operation: () => Promise<T>): Promise<ApiResponse<T>> {
    try {
      return { success: true, data: await operation() };
    } catch (error) {
      if (error instanceof ContentApiError || error instanceof AuthError) {
        return { success: false, error: { code: error.code, message: error.message } };
      }
      if (error && typeof error === "object" && "code" in error && error.code === "auth/network-request-failed") {
        return {
          success: false,
          error: { code: "AUTH_UNAVAILABLE", message: "Cannot connect to the authentication server. Try again." },
        };
      }
      return {
        success: false,
        error: { code: "REQUEST_FAILED", message: "The favorites request could not be completed. Try again." },
      };
    }
  }

  return {
    listFavorites: (readerUid?: string) => run(() => api.listFavorites(readerUid)),
    addFavorite: (bookId: string, readerUid?: string) => run(() => api.addFavorite(bookId, readerUid)),
    removeFavorite: (bookId: string, readerUid?: string) => run(() => api.removeFavorite(bookId, readerUid)),
  };
}

export const favoriteService = createFavoriteService();
