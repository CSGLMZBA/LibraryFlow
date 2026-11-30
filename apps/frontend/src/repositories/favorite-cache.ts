export interface FavoriteBook {
  id: string;
  title: string;
  author: string;
}

export interface FavoriteSnapshot {
  readerUid: string;
  savedAt: string;
  books: FavoriteBook[];
}

const DB_NAME = "LibraryFlowFavoriteCache";
const STORE_NAME = "favoritesByReader";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME, { keyPath: "readerUid" });
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) db.close();
      else resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error("The favorites cache is blocked."));
    };
  });
}

async function transact<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, mode);
      const request = operation(transaction.objectStore(STORE_NAME));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error ?? new Error("The favorites cache transaction was aborted."));
    });
  } finally {
    db.close();
  }
}

// A logout deletion must run after every save that was queued before it.
let pendingWrite = Promise.resolve();

function write(operation: (store: IDBObjectStore) => IDBRequest): Promise<void> {
  const result = pendingWrite.then(async () => { await transact("readwrite", operation); });
  pendingWrite = result.catch(() => undefined);
  return result;
}

function isFavoriteBook(value: unknown): value is FavoriteBook {
  if (!value || typeof value !== "object") return false;
  const book = value as Partial<FavoriteBook>;
  return [book.id, book.title, book.author].every((field) => typeof field === "string" && field.trim().length > 0);
}

function readSnapshot(value: unknown, readerUid: string): FavoriteSnapshot | null {
  if (!value || typeof value !== "object") return null;
  const snapshot = value as Partial<FavoriteSnapshot>;
  const { books, savedAt } = snapshot;
  if (
    snapshot.readerUid !== readerUid ||
    typeof savedAt !== "string" || !Number.isFinite(Date.parse(savedAt)) ||
    !Array.isArray(books) || !books.every(isFavoriteBook) ||
    new Set(books.map((book) => book.id)).size !== books.length
  ) return null;

  return {
    readerUid,
    savedAt,
    books: books.map(({ id, title, author }) => ({ id, title, author })),
  };
}

export async function getFavoriteCache(readerUid: string): Promise<FavoriteSnapshot | null> {
  await pendingWrite;
  const value: unknown = await transact("readonly", (store) => store.get(readerUid));
  return readSnapshot(value, readerUid);
}

export function saveFavoriteCache(snapshot: FavoriteSnapshot): Promise<void> {
  const minimalSnapshot = readSnapshot(snapshot, snapshot.readerUid);
  if (!minimalSnapshot) return Promise.reject(new Error("Invalid favorites snapshot."));
  return write((store) => store.put(minimalSnapshot));
}

export function clearFavoriteCache(readerUid: string): Promise<void> {
  return write((store) => store.delete(readerUid));
}
