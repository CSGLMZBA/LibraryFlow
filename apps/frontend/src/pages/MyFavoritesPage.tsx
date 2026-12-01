import { useEffect, useRef } from "react";
import { FavoriteButton, FavoritesFeedback } from "../components/FavoriteButton";
import type { Favorites } from "../hooks/useFavorites";

interface MyFavoritesPageProps {
  favorites: Favorites;
  onOpenBook: (bookId: string) => void;
}

export default function MyFavoritesPage({ favorites, onOpenBook }: MyFavoritesPageProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { view } = favorites;
  const books = view.snapshot?.books ?? [];
  const canBrowse = view.status === "ready";

  useEffect(() => { heading.current?.focus(); }, []);

  return (
    <section aria-labelledby="favorites-title" className="space-y-4">
      <h2 ref={heading} id="favorites-title" tabIndex={-1} className="text-2xl font-bold text-slate-900">
        My Favorites
      </h2>
      <FavoritesFeedback favorites={favorites} />
      {view.status === "signed-out" && <p>Sign in as a reader to view your favorites.</p>}
      {view.status === "offline" && !view.snapshot && <p>No saved favorites copy is available on this device.</p>}
      {view.snapshot && (canBrowse || view.status === "offline") && (books.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-slate-600">
          {canBrowse ? "You have no available favorites yet." : "Your saved copy has no favorites."}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {books.map((book) => (
            <li key={book.id} className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="break-words">
                <h3 className="font-semibold text-slate-900">{book.title}</h3>
                <p className="text-sm text-slate-600">Author: {book.author}</p>
              </div>
              {canBrowse && (
                <button
                  type="button"
                  aria-label={`View details for ${book.title}`}
                  onClick={() => onOpenBook(book.id)}
                  className="rounded-lg px-2 py-1.5 text-sm font-medium text-indigo-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                >
                  View details
                </button>
              )}
              {canBrowse && <FavoriteButton book={book} favorites={favorites} onRemoved={() => heading.current?.focus()} />}
            </li>
          ))}
        </ul>
      ))}
    </section>
  );
}
