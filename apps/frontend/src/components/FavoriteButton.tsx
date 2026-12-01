import type { Favorites } from "../hooks/useFavorites";
import type { FavoriteBook } from "../repositories/favorite-cache";

interface FavoriteButtonProps {
  book: FavoriteBook;
  favorites: Favorites;
  onRemoved?: () => void;
}

export function FavoriteButton({ book, favorites, onRemoved }: FavoriteButtonProps) {
  const { view, toggleFavorite } = favorites;
  if (view.status === "signed-out") return null;

  const saved = view.snapshot?.books.some(({ id }) => id === book.id) ?? false;
  const pending = view.pendingBookId === book.id;
  const disabled = view.status !== "ready" || view.pendingBookId !== undefined;
  const action = saved ? "Remove from favorites" : "Add to favorites";
  const label = pending ? (saved ? "Removing..." : "Adding...") : action;
  const error = view.changeError?.bookId === book.id ? view.changeError.message : null;

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          aria-label={`${label} ${book.title}`}
          aria-disabled={disabled}
          aria-busy={pending}
          disabled={disabled}
          onClick={() => {
            if (disabled) return;
            void toggleFavorite(book).then((confirmed) => { if (confirmed && saved) onRemoved?.(); });
          }}
          className="rounded-lg border border-indigo-500 bg-white px-3 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
        >
          {label}
        </button>
        {saved && <span className="text-sm text-slate-600">Saved</span>}
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  );
}

export function FavoritesFeedback({ favorites }: { favorites: Favorites }) {
  const { view, refresh } = favorites;
  if (view.status === "loading") return <p role="status" className="text-sm text-slate-600">Loading favorites...</p>;
  if (view.status !== "error" && view.status !== "offline") return null;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-700">
      <p role={view.status === "error" ? "alert" : "status"}>
        {view.message}
        {view.status === "offline" && view.snapshot && (
          <> Showing last saved copy from <time dateTime={view.snapshot.savedAt}>{new Date(view.snapshot.savedAt).toLocaleString()}</time>.</>
        )}
      </p>
      <button
        type="button"
        onClick={() => void refresh()}
        className="rounded-lg border border-slate-400 px-3 py-1.5 font-medium hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
      >
        Retry favorites
      </button>
    </div>
  );
}
