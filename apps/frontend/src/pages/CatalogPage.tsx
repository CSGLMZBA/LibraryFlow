import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { COMMENT_MAX_LENGTH, type BookComment } from "@library-flow/shared";
import BookCard from "../components/BookCard";
import { BookRatingsSection } from "../components/BookRatingsSection";
import BookReader from "../components/BookReader";
import { FavoriteButton, FavoritesFeedback } from "../components/FavoriteButton";
import { ModerateCommentDialog } from "../components/ModerateCommentDialog";
import { RevokePublisherDialog } from "../components/RevokePublisherDialog";
import { useClassifications } from "../hooks/use-classifications";
import { listApprovedBooksForFavorites, type Favorites } from "../hooks/useFavorites";
import { bookService } from "../services/book-service";
import {
  downloadBookForOffline,
  getOfflineBook,
  listOfflineBookIds,
  type DownloadState,
  type OfflineBook,
} from "../services/offline-book-service";
import { filterCatalogBooks } from "../utils/filter-catalog-books";
import { genreMatchesCategory } from "../utils/classification";
import type { BookRecord } from "../types/book";
import { useAuth } from "../contexts/AuthContext";
import { commentService } from "../services/comment-service";

interface CatalogPageProps {
  favorites?: Favorites;
  initialBookId?: string;
}

export default function CatalogPage({ favorites, initialBookId }: CatalogPageProps) {
  const { user } = useAuth();
  const loadApprovedBooks = favorites ? listApprovedBooksForFavorites : bookService.listApprovedBooks;
  const bookToOpen = useRef(initialBookId);
  const detailsHeading = useRef<HTMLHeadingElement>(null);
  const [requestedBookUnavailable, setRequestedBookUnavailable] = useState(false);
  const [books, setBooks] = useState<BookRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [genreId, setGenreId] = useState("");
  const [selectedBook, setSelectedBook] = useState<BookRecord | null>(null);
  const [readingBook, setReadingBook] = useState<OfflineBook | null>(null);
  const [downloadStates, setDownloadStates] = useState<Record<string, DownloadState>>({});
  const [downloadErrors, setDownloadErrors] = useState<Record<string, string>>({});
  const [comments, setComments] = useState<BookComment[]>([]);
  const [commentText, setCommentText] = useState("");
  const [commentError, setCommentError] = useState<string | null>(null);
  const [commentLoadError, setCommentLoadError] = useState<string | null>(null);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentToRemove, setCommentToRemove] = useState<BookComment | null>(null);
  const [moderationNotice, setModerationNotice] = useState<string | null>(null);
  const [publisherToRevoke, setPublisherToRevoke] = useState<BookRecord | null>(null);
  const [revokedPublishers, setRevokedPublishers] = useState<Set<string>>(() => new Set());
  const [revocationNotice, setRevocationNotice] = useState<string | null>(null);

  const { categories, genres } = useClassifications();
  const visibleGenres = useMemo(
    () => categoryId ? genres.filter((genre) => genreMatchesCategory(genre, categoryId)) : genres,
    [genres, categoryId]
  );

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [approved, offlineIds] = await Promise.all([
        loadApprovedBooks(),
        listOfflineBookIds(),
      ]);
      setBooks(approved);
      if (bookToOpen.current) {
        const requested = approved.find((book) => book.id === bookToOpen.current && book.status === "approved");
        setSelectedBook(requested ?? null);
        setRequestedBookUnavailable(!requested);
        bookToOpen.current = undefined;
      }
      const saved: Record<string, DownloadState> = {};
      offlineIds.forEach((id) => { saved[id] = "Completed"; });
      setDownloadStates(saved);
    } catch {
      setError("Could not load the catalog. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, [loadApprovedBooks]);

  useEffect(() => { void loadCatalog(); }, [loadCatalog]);

  useEffect(() => {
    if (selectedBook && selectedBook.id === initialBookId) detailsHeading.current?.focus();
  }, [initialBookId, selectedBook]);

  useEffect(() => {
    let active = true;
    setComments([]);
    setCommentLoadError(null);
    setCommentsLoading(false);
    setCommentToRemove(null);
    setModerationNotice(null);
    if (!selectedBook) {
      setCommentText("");
      setCommentError(null);
      return;
    }
    setCommentsLoading(true);
    void commentService.listBookComments(selectedBook.id)
      .then((items) => { if (active) setComments(items); })
      .catch(() => { if (active) setCommentLoadError("Could not load comments. Close and reopen the book details to try again."); })
      .finally(() => { if (active) setCommentsLoading(false); });
    return () => { active = false; };
  }, [selectedBook]);

  async function postComment() {
    if (!selectedBook || !user) return;
    setCommentError(null);
    const result = await commentService.addReaderComment(
      selectedBook.id,
      { id: user.id, displayName: user.displayName },
      { content: commentText },
    );
    if (!result.success) {
      setCommentError(result.error.message);
      return;
    }
    setCommentText("");
    try {
      setComments(await commentService.listBookComments(selectedBook.id));
      setCommentLoadError(null);
    } catch {
      setCommentLoadError("Comment posted, but comments could not be refreshed. Close and reopen the book details to try again.");
    }
  }

  const filteredBooks = useMemo(
    () => filterCatalogBooks(books, { search, categoryId, genreId }),
    [books, search, categoryId, genreId]
  );

  const selectedState: DownloadState = selectedBook
    ? downloadStates[selectedBook.id] ?? "Not Started"
    : "Not Started";

  const hasFilters = Boolean(search.trim() || categoryId || genreId);

  function changeCategory(id: string) {
    setCategoryId(id);
    if (genreId && id && !genres.some((genre) => genre.id === genreId && genreMatchesCategory(genre, id))) {
      setGenreId("");
    }
  }

  async function handleDownload(book: BookRecord) {
    setDownloadStates((previous) => ({ ...previous, [book.id]: "In Progress" }));
    setDownloadErrors((previous) => ({ ...previous, [book.id]: "" }));
    try {
      await downloadBookForOffline(book);
      setDownloadStates((previous) => ({ ...previous, [book.id]: "Completed" }));
    } catch (cause) {
      setDownloadStates((previous) => ({ ...previous, [book.id]: "Failed" }));
      setDownloadErrors((previous) => ({
        ...previous,
        [book.id]: cause instanceof Error ? cause.message : "Could not save the file. Try again.",
      }));
    }
  }

  async function handleRead(book: BookRecord) {
    try {
      if (book.status !== "approved") {
        throw new Error("This book is not approved for public reading.");
      }
      const saved = await getOfflineBook(book.id);
      if (!saved || saved.fileBlob.size === 0) {
        throw new Error("Download a complete copy of the book first.");
      }
      setReadingBook(saved);
    } catch (cause) {
      setDownloadErrors((previous) => ({
        ...previous,
        [book.id]: cause instanceof Error ? cause.message : "Could not open the book.",
      }));
    }
  }

  async function handleSaveFile(book: BookRecord) {
    try {
      const saved = await getOfflineBook(book.id);
      if (!saved) throw new Error("Complete the offline download first.");
      const url = URL.createObjectURL(saved.fileBlob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = saved.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (cause) {
      setDownloadErrors((previous) => ({
        ...previous,
        [book.id]: cause instanceof Error ? cause.message : "Could not save the file.",
      }));
    }
  }

  if (readingBook) {
    return <BookReader book={readingBook} onClose={() => setReadingBook(null)} />;
  }

  return (
    <section aria-labelledby="catalog-title" className="space-y-6">
      {user?.role === "moderator" && publisherToRevoke && (
        <RevokePublisherDialog
          key={publisherToRevoke.id}
          publisherId={publisherToRevoke.ownerId}
          publisherName={publisherToRevoke.ownerDisplayName}
          bookTitle={publisherToRevoke.title}
          onCancel={() => setPublisherToRevoke(null)}
          onRevoked={(publisherId) => {
            setRevokedPublishers((previous) => new Set(previous).add(publisherId));
            setPublisherToRevoke(null);
            setRevocationNotice(`Publisher access revoked for account ${publisherId}.`);
          }}
        />
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="catalog-title" className="text-2xl font-bold text-slate-900">Book catalog</h2>
          <p className="mt-1 text-slate-600">Search approved books, view details, and save them for offline reading.</p>
        </div>
        <button type="button" onClick={() => { void loadCatalog(); void favorites?.refresh(); }} className="rounded-lg border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50">
          Refresh catalog
        </button>
      </div>

      {favorites && <FavoritesFeedback favorites={favorites} />}
      {revocationNotice && <p role="status" className="text-sm text-emerald-800">{revocationNotice}</p>}
      {!user && <p className="text-sm text-slate-600">Sign in as a reader to save favorites.</p>}
      {requestedBookUnavailable && <p role="status" className="text-sm text-slate-600">This favorite book is no longer publicly available.</p>}

      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="sm:col-span-2 lg:col-span-1">
          <label htmlFor="book-search" className="mb-1 block text-sm font-medium">Search</label>
          <input id="book-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Title, author, or publisher..." className="w-full rounded-lg border border-slate-300 p-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-400" />
        </div>
        <div>
          <label htmlFor="book-category" className="mb-1 block text-sm font-medium">Category</label>
          <select id="book-category" value={categoryId} onChange={(e) => changeCategory(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white p-2.5">
            <option value="">All categories</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="book-genre" className="mb-1 block text-sm font-medium">Genre</label>
          <select id="book-genre" value={genreId} onChange={(e) => setGenreId(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white p-2.5">
            <option value="">All genres</option>
            {visibleGenres.map((genre) => <option key={genre.id} value={genre.id}>{genre.name}</option>)}
          </select>
        </div>
        {hasFilters && (
          <div className="sm:col-span-2 lg:col-span-3">
            <button type="button" onClick={() => { setSearch(""); setCategoryId(""); setGenreId(""); }} className="text-sm font-medium text-indigo-600 hover:underline">Clear filters</button>
          </div>
        )}
      </div>

      {loading ? <p role="status">Loading catalog...</p> : error ? (
        <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-700">{error}</p>
      ) : (
        <>
          <p role="status" aria-live="polite" className="text-sm text-slate-600">{filteredBooks.length} books found</p>
          {selectedBook && (
            <section aria-labelledby="book-details-title" className="rounded-xl border border-indigo-200 bg-indigo-50 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 ref={detailsHeading} id="book-details-title" tabIndex={-1} className="text-xl font-bold text-slate-900">{selectedBook.title}</h3>
                  <p className="text-slate-600">Author: {selectedBook.author}</p>
                  <p className="text-sm text-slate-600">Publisher: {selectedBook.ownerDisplayName}</p>
                  {user?.role === "moderator" && (
                    <button type="button" disabled={revokedPublishers.has(selectedBook.ownerId)}
                      onClick={() => { setRevocationNotice(null); setPublisherToRevoke(selectedBook); }}
                      className="mt-2 rounded-lg border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">
                      {revokedPublishers.has(selectedBook.ownerId) ? "Publisher access revoked" : "Revoke publisher access"}
                    </button>
                  )}
                </div>
                <button type="button" onClick={() => setSelectedBook(null)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm">Close details</button>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-slate-700">{selectedBook.description}</p>
              <p className="mt-3 text-sm text-slate-600">File: {selectedBook.fileFormat.toUpperCase()} · {(selectedBook.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB</p>
              <p role="status" aria-live="polite" className="mt-2 text-sm">Download: <strong>{selectedState}</strong></p>
              {downloadErrors[selectedBook.id] && <p role="alert" className="mt-2 text-sm text-red-700">{downloadErrors[selectedBook.id]}</p>}
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" disabled={selectedState === "In Progress"} onClick={() => void handleDownload(selectedBook)}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                  {selectedState === "In Progress" ? "Saving..." : selectedState === "Failed" ? "Retry download" : selectedState === "Completed" ? "Update offline copy" : "Download for offline reading"}
                </button>
                <button type="button" disabled={selectedState !== "Completed"} onClick={() => void handleRead(selectedBook)}
                  className="rounded-lg border border-indigo-500 bg-white px-4 py-2 text-sm text-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
                  Read offline
                </button>
                <button type="button" disabled={selectedState !== "Completed"} onClick={() => void handleSaveFile(selectedBook)}
                  className="rounded-lg border border-slate-400 bg-white px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50">
                  Save file to device
                </button>
              </div>
              <BookRatingsSection
                bookId={selectedBook.id}
                bookTitle={selectedBook.title}
                user={user}
              />
              {user && (
                <div className="mt-5 border-t border-indigo-200 pt-5">
                  <h4 className="font-semibold text-slate-900">Reader comments</h4>
                  {moderationNotice && <p role="status" className="mt-2 text-sm text-emerald-800">{moderationNotice}</p>}
                  {user.role === "reader" && (
                    <>
                      {commentError && <p role="alert" className="mt-2 text-sm text-red-700">{commentError}</p>}
                      <div className="mt-3 flex gap-2">
                        <input
                          value={commentText}
                          onChange={(event) => setCommentText(event.target.value)}
                          maxLength={COMMENT_MAX_LENGTH}
                          placeholder="Share an opinion..."
                          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => void postComment()}
                          disabled={!commentText.trim()}
                          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                        >
                          Post
                        </button>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">{commentText.length}/{COMMENT_MAX_LENGTH}</p>
                    </>
                  )}
                  {commentLoadError ? (
                    <p role="alert" className="mt-3 text-sm text-red-700">{commentLoadError}</p>
                  ) : commentsLoading ? (
                    <p role="status" className="mt-3 text-sm text-slate-500">Loading comments...</p>
                  ) : comments.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">No comments yet.</p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {comments.map((comment) => (
                        <li key={comment.id} className="rounded-lg bg-white p-3">
                          <p className="text-sm text-slate-800">{comment.content}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {comment.authorDisplayName} · {new Date(comment.createdAt).toLocaleString()}
                          </p>
                          {user.role === "moderator" && (
                            <button type="button" onClick={() => { setModerationNotice(null); setCommentToRemove(comment); }}
                              aria-label={`Delete comment by ${comment.authorDisplayName}`}
                              className="mt-2 rounded-lg border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50">
                              Delete comment
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {user.role === "moderator" && commentToRemove && (
                    <ModerateCommentDialog
                      key={commentToRemove.id}
                      comment={commentToRemove}
                      moderator={user}
                      onCancel={() => setCommentToRemove(null)}
                      onRemoved={(commentId) => {
                        setComments((previous) => previous.filter((comment) => comment.id !== commentId));
                        setCommentToRemove(null);
                        setModerationNotice("Comment removed.");
                      }}
                    />
                  )}
                </div>
              )}
            </section>
          )}
          {filteredBooks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-600">
              {hasFilters ? "No books matched these filters." : "No approved books are available yet."}
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filteredBooks.map((book) => (
                <li key={book.id} className="min-w-0 space-y-2 break-words">
                  <button type="button" onClick={() => { setRequestedBookUnavailable(false); setSelectedBook(book); setDownloadErrors((previous) => ({ ...previous, [book.id]: "" })); }}
                    aria-label={`View details for ${book.title}`} className="block w-full rounded-xl text-left focus:outline-none focus:ring-2 focus:ring-indigo-500">
                    <BookCard title={book.title} author={book.author} />
                  </button>
                  {user?.role === "moderator" && (
                    <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                      <span>Publisher: {book.ownerDisplayName}</span>
                      <button type="button" disabled={revokedPublishers.has(book.ownerId)}
                        onClick={() => { setRevocationNotice(null); setPublisherToRevoke(book); }}
                        aria-label={`Revoke publisher access for ${book.title}`}
                        className="rounded-lg border border-red-300 px-3 py-1.5 font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">
                        {revokedPublishers.has(book.ownerId) ? "Access revoked" : "Revoke access"}
                      </button>
                    </div>
                  )}
                  {favorites && book.status === "approved" && <FavoriteButton book={book} favorites={favorites} />}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
