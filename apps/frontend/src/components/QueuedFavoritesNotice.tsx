import type { QueuedFavoriteMutation } from "../repositories/favorite-mutation-queue";

interface QueuedFavoritesNoticeProps {
  entries: QueuedFavoriteMutation[];
}

export function QueuedFavoritesNotice({ entries }: QueuedFavoritesNoticeProps) {
  if (entries.length === 0) return null;
  return (
    <section aria-label="Unsent favorite changes" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3">
      <p role="status">These favorite changes are saved on this device and have not yet been confirmed by the server.</p>
      <ol className="list-inside list-decimal">
        {entries.map(entry => (
          <li key={entry.mutationId}>
            {entry.payload.action === "add" ? "Add" : "Remove"} {entry.payload.book.title} — unsent
          </li>
        ))}
      </ol>
    </section>
  );
}
