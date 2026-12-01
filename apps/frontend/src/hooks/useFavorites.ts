import { useCallback, useEffect, useRef, useState } from "react";
import type { Favorite } from "@library-flow/shared";
import {
  clearFavoriteCache,
  getFavoriteCache,
  saveFavoriteCache,
  type FavoriteBook,
  type FavoriteSnapshot,
} from "../repositories/favorite-cache";
import { bookService } from "../services/book-service";
import { favoriteService } from "../services/favorite-service";
import type { BookRecord } from "../types/book";

interface FavoritesView {
  status: "signed-out" | "loading" | "ready" | "offline" | "error";
  snapshot: FavoriteSnapshot | null;
  message?: string;
  pendingBookId?: string;
  changeError?: { bookId: string; message: string };
}

interface FavoritesSession {
  readerUid: string;
  view: FavoritesView;
  busy: boolean;
  refreshWhenIdle: boolean;
  canReadCache: boolean;
}

const SIGNED_OUT: FavoritesView = { status: "signed-out", snapshot: null };
const LOADING: FavoritesView = { status: "loading", snapshot: null };
const OFFLINE_MESSAGE = "Favorites are offline. Changes are available when you reconnect.";
const LOAD_ERROR = "Could not load your favorites. Try again.";

const SESSION_ERRORS = new Set(["AUTH_REQUIRED", "AUTH_INVALID", "FORBIDDEN", "ACCOUNT_RESTRICTED"]);
const CONNECTION_ERRORS = new Set(["SERVICE_UNAVAILABLE", "AUTH_UNAVAILABLE", "auth/network-request-failed"]);

let approvedBooksRequest: Promise<BookRecord[]> | undefined;

// The catalog and favorites can share an in-flight read of the public books.
export function listApprovedBooksForFavorites(): Promise<BookRecord[]> {
  return approvedBooksRequest ??= bookService.listApprovedBooks().finally(() => { approvedBooksRequest = undefined; });
}

function isOffline(): boolean {
  return navigator.onLine === false;
}

function isConnectionError(error: unknown): boolean {
  return error !== null && typeof error === "object" && "code" in error &&
    typeof error.code === "string" && CONNECTION_ERRORS.has(error.code);
}

function isReaderFavorite(value: unknown, readerUid: string): value is Favorite {
  if (!value || typeof value !== "object") return false;
  const favorite = value as Partial<Favorite>;
  return favorite.readerUid === readerUid && typeof favorite.bookId === "string" && favorite.bookId.trim().length > 0;
}

function sessionMessage(code: string): string {
  switch (code) {
    case "FORBIDDEN": return "Only readers can manage favorites.";
    case "ACCOUNT_RESTRICTED": return "This account is restricted and cannot access favorites.";
    default: return "Sign in again to access your favorites.";
  }
}

export function useFavorites(readerUid: string | null) {
  const activeSession = useRef<FavoritesSession | null>(null);
  const previousUid = useRef<string | null>(null);
  const [published, setPublished] = useState<{ session: FavoritesSession; view: FavoritesView } | null>(null);
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);

  const publish = useCallback((session: FavoritesSession, view: FavoritesView) => {
    if (activeSession.current !== session) return;
    session.view = view;
    setPublished({ session, view });
  }, []);

  const deleteCache = useCallback(async (uid: string) => {
    try {
      await clearFavoriteCache(uid);
    } catch {
      setCacheNotice("The saved favorites copy could not be cleared on this device.");
    }
  }, []);

  const endSession = useCallback((uid: string) => {
    if (activeSession.current?.readerUid === uid) activeSession.current = null;
    if (previousUid.current === uid) previousUid.current = null;
    setPublished(null);
    return deleteCache(uid);
  }, [deleteCache]);

  const rejectSession = useCallback((session: FavoritesSession, code: string) => {
    if (activeSession.current !== session) return;
    session.canReadCache = false;
    publish(session, { status: "error", snapshot: null, message: sessionMessage(code) });
    void deleteCache(session.readerUid);
  }, [deleteCache, publish]);

  const showOffline = useCallback(async (session: FavoritesSession, message = OFFLINE_MESSAGE) => {
    if (!session.canReadCache) return;
    let snapshot = session.view.snapshot;
    if (!snapshot) {
      try {
        snapshot = await getFavoriteCache(session.readerUid);
      } catch {
        message = "Favorites are offline and the saved copy could not be opened.";
      }
    }
    publish(session, { status: "offline", snapshot, message });
  }, [publish]);

  const confirm = useCallback((session: FavoritesSession, books: FavoriteBook[]) => {
    if (activeSession.current !== session) return;
    const snapshot = { readerUid: session.readerUid, savedAt: new Date().toISOString(), books };
    session.canReadCache = true;
    publish(session, { status: "ready", snapshot });
    void saveFavoriteCache(snapshot).catch(() => {
      if (activeSession.current === session && session.view.snapshot === snapshot) {
        setCacheNotice("Could not save an offline copy of your favorites on this device.");
      }
    });
  }, [publish]);

  const refresh = useCallback(async function refreshFavorites(session: FavoritesSession) {
    if (activeSession.current !== session || session.busy) return;
    if (isOffline() && !session.canReadCache) return;
    session.busy = true;
    publish(session, { status: "loading", snapshot: session.view.snapshot });
    try {
      if (isOffline()) {
        await showOffline(session);
        return;
      }
      const publicBooks = listApprovedBooksForFavorites().then(
        (books) => ({ books }),
        (error: unknown) => ({ error }),
      );
      const result = await favoriteService.listFavorites(session.readerUid);
      if (activeSession.current !== session) return;
      if (!result.success) {
        if (SESSION_ERRORS.has(result.error.code)) rejectSession(session, result.error.code);
        else if (session.canReadCache && isConnectionError(result.error)) await showOffline(session);
        else publish(session, { status: "error", snapshot: null, message: LOAD_ERROR });
        return;
      }
      if (!Array.isArray(result.data) || !result.data.every((favorite) => isReaderFavorite(favorite, session.readerUid))) {
        publish(session, { status: "error", snapshot: null, message: LOAD_ERROR });
        return;
      }
      const catalog = await publicBooks;
      if (activeSession.current !== session) return;
      if ("error" in catalog) {
        if (session.canReadCache && (isOffline() || isConnectionError(catalog.error))) await showOffline(session);
        else publish(session, { status: "error", snapshot: null, message: "Could not check which favorite books are available. Try again." });
        return;
      }
      const favoriteIds = new Set(result.data.map((favorite) => favorite.bookId));
      const books = catalog.books
        .filter((book) => book.status === "approved" && favoriteIds.has(book.id))
        .map(({ id, title, author }) => ({ id, title, author }));
      confirm(session, books);
    } finally {
      session.busy = false;
      if (session.refreshWhenIdle) {
        session.refreshWhenIdle = false;
        void refreshFavorites(session);
      }
    }
  }, [confirm, publish, rejectSession, showOffline]);

  useEffect(() => {
    if (previousUid.current && previousUid.current !== readerUid) void deleteCache(previousUid.current);
    previousUid.current = readerUid;
    if (!readerUid) return;
    setCacheNotice(null);

    const session: FavoritesSession = {
      readerUid, view: LOADING, busy: false, refreshWhenIdle: false, canReadCache: true,
    };
    activeSession.current = session;
    publish(session, LOADING);
    // Run once after the development effect setup/cleanup cycle as well.
    queueMicrotask(() => { void refresh(session); });

    function onConnectivityChange() {
      if (activeSession.current !== session) return;
      if (session.busy) {
        session.refreshWhenIdle = true;
        if (isOffline() && session.canReadCache) {
          publish(session, { status: "offline", snapshot: session.view.snapshot, message: OFFLINE_MESSAGE });
        }
      } else {
        void refresh(session);
      }
    }

    window.addEventListener("online", onConnectivityChange);
    window.addEventListener("offline", onConnectivityChange);
    return () => {
      if (activeSession.current === session) activeSession.current = null;
      window.removeEventListener("online", onConnectivityChange);
      window.removeEventListener("offline", onConnectivityChange);
    };
  }, [readerUid, deleteCache, publish, refresh]);

  async function toggleFavorite(book: FavoriteBook): Promise<boolean> {
    const session = activeSession.current;
    if (!session || session.readerUid !== readerUid || session.busy || isOffline()) return false;
    const before = session.view;
    if (before.status !== "ready" || !before.snapshot) return false;

    session.busy = true;
    const { books } = before.snapshot;
    const removing = books.some(({ id }) => id === book.id);
    publish(session, { ...before, pendingBookId: book.id, changeError: undefined });
    try {
      const result = removing
        ? await favoriteService.removeFavorite(book.id, session.readerUid)
        : await favoriteService.addFavorite(book.id, session.readerUid);
      if (activeSession.current !== session) return false;
      if (!result.success) {
        const { code } = result.error;
        if (SESSION_ERRORS.has(code)) rejectSession(session, code);
        else if (isConnectionError(result.error) || isOffline()) {
          await showOffline(session, "The change could not be confirmed. Reconnect and refresh your favorites.");
        } else {
          const message = code === "NOT_FOUND"
            ? "This book is no longer available."
            : "Could not update your favorites. Try again.";
          publish(session, { ...before, changeError: { bookId: book.id, message } });
        }
        return false;
      }
      const data = result.data;
      const confirmed = removing
        ? data && typeof data === "object" && "removed" in data && data.removed === true
        : isReaderFavorite(data, session.readerUid) && data.bookId === book.id;
      if (!confirmed) {
        publish(session, { ...before, changeError: { bookId: book.id, message: "The change could not be confirmed. Refresh your favorites and try again." } });
        return false;
      }
      confirm(session, removing ? books.filter(({ id }) => id !== book.id) : [...books, book]);
      return true;
    } finally {
      session.busy = false;
      if (session.refreshWhenIdle) {
        session.refreshWhenIdle = false;
        void refresh(session);
      }
    }
  }

  return {
    view: readerUid && published?.session.readerUid === readerUid && published.session === activeSession.current
      ? published.view
      : readerUid ? LOADING : SIGNED_OUT,
    cacheNotice,
    refresh: () => {
      const session = activeSession.current;
      if (session?.readerUid !== readerUid || !session) return;
      if (session.view.pendingBookId) session.refreshWhenIdle = true;
      else return refresh(session);
    },
    toggleFavorite,
    endSession,
  };
}

export type Favorites = ReturnType<typeof useFavorites>;
