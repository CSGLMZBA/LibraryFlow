import {
  listQueuedFavorites,
  removeQueuedFavorite,
  type QueuedFavoriteMutation,
} from "../repositories/favorite-mutation-queue";

interface FavoriteReplayDependencies {
  verifiedReaderUid(): Promise<string | null>;
  send(entry: QueuedFavoriteMutation): Promise<void>;
}

export async function replayQueuedFavorites(
  readerUid: string,
  dependencies: FavoriteReplayDependencies,
): Promise<number> {
  if (!readerUid.trim()) throw new Error("A reader is required.");
  if (await dependencies.verifiedReaderUid() !== readerUid) {
    throw new Error("The reader session changed. Sign in again to sync favorites.");
  }
  const entries = await listQueuedFavorites(readerUid);
  let completed = 0;
  for (const entry of entries) {
    if (await dependencies.verifiedReaderUid() !== readerUid) {
      throw new Error("The reader session changed. Sign in again to sync favorites.");
    }
    await dependencies.send(entry);
    if (await dependencies.verifiedReaderUid() !== readerUid) {
      throw new Error("The reader session changed. Sign in again to sync favorites.");
    }
    await removeQueuedFavorite(readerUid, entry);
    completed++;
  }
  return completed;
}
