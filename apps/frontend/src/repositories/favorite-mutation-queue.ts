import type { FavoriteBook } from "./favorite-cache";

export interface QueuedFavoriteMutation {
  sequence: number;
  mutationId: string;
  resourceType: "favorite";
  resourceId: string;
  readerUid: string;
  baseRevision: null;
  payload: { book: FavoriteBook; action: "add" | "remove" };
  createdAt: string;
  status: "pending";
}

type NewFavoriteMutation = Omit<QueuedFavoriteMutation, "sequence">;

const DATABASE = "LibraryFlowFavoriteMutations";
const STORE = "mutations";

function openQueue(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: "sequence", autoIncrement: true });
      store.createIndex("readerUid", "readerUid");
      store.createIndex("readerMutation", ["readerUid", "mutationId"], { unique: true });
    };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error ?? new Error("Could not open the favorite queue."));
    request.onblocked = () => {
      blocked = true;
      reject(new Error("The favorite queue is blocked."));
    };
  });
}

function validate(value: unknown, readerUid: string): asserts value is QueuedFavoriteMutation {
  if (!value || typeof value !== "object") throw new Error("Invalid queued favorite change.");
  const entry = value as Partial<QueuedFavoriteMutation>;
  if (!Number.isSafeInteger(entry.sequence) || (entry.sequence ?? 0) < 1 ||
      entry.readerUid !== readerUid || entry.resourceType !== "favorite" || entry.status !== "pending" ||
      typeof entry.mutationId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(entry.mutationId) ||
      entry.baseRevision !== null || !entry.payload ||
      (entry.payload.action !== "add" && entry.payload.action !== "remove") ||
      typeof entry.createdAt !== "string" || !Number.isFinite(Date.parse(entry.createdAt)) ||
      !entry.payload.book || ![entry.payload.book.id, entry.payload.book.title, entry.payload.book.author].every(item => typeof item === "string" && item.trim()) ||
      entry.resourceId !== `${readerUid}_${entry.payload.book.id}`) {
    throw new Error("Invalid queued favorite change.");
  }
}

export async function enqueueFavorite(readerUid: string, book: FavoriteBook, action: "add" | "remove"): Promise<QueuedFavoriteMutation> {
  if (!readerUid.trim() || ![book.id, book.title, book.author].every(item => item.trim()) ||
      (action !== "add" && action !== "remove")) {
    throw new Error("A reader, book and favorite action are required.");
  }
  const entry: NewFavoriteMutation = {
    mutationId: crypto.randomUUID(), resourceType: "favorite",
    resourceId: `${readerUid}_${book.id}`, readerUid, baseRevision: null,
    payload: { book: { ...book }, action },
    createdAt: new Date().toISOString(), status: "pending",
  };
  const db = await openQueue();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, "readwrite");
      const request = transaction.objectStore(STORE).add(entry);
      transaction.oncomplete = () => resolve({ ...entry, sequence: Number(request.result) });
      transaction.onabort = () => reject(transaction.error ?? new Error("Could not queue the favorite change."));
    });
  } finally { db.close(); }
}

export async function listQueuedFavorites(readerUid: string): Promise<QueuedFavoriteMutation[]> {
  if (!readerUid.trim()) throw new Error("A reader is required.");
  const db = await openQueue();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, "readonly");
      const request = transaction.objectStore(STORE).index("readerUid").getAll(readerUid);
      transaction.oncomplete = () => {
        try {
          const entries: unknown[] = request.result;
          entries.forEach(entry => validate(entry, readerUid));
          resolve((entries as QueuedFavoriteMutation[]).sort((a, b) => a.sequence - b.sequence));
        } catch (error) { reject(error); }
      };
      transaction.onabort = () => reject(transaction.error ?? new Error("Could not read the favorite queue."));
    });
  } finally { db.close(); }
}

export async function removeQueuedFavorite(readerUid: string, entry: QueuedFavoriteMutation): Promise<void> {
  validate(entry, readerUid);
  const db = await openQueue();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, "readwrite");
      const store = transaction.objectStore(STORE);
      const request = store.get(entry.sequence);
      request.onsuccess = () => {
        if (request.result === undefined) return;
        try {
          validate(request.result, readerUid);
          if (request.result.mutationId !== entry.mutationId) throw new Error("The queued favorite changed.");
          store.delete(entry.sequence);
        } catch {
          transaction.abort();
        }
      };
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new Error("Could not remove the queued favorite."));
    });
  } finally { db.close(); }
}
