import type { Favorite } from "@library-flow/shared";
import { createHash } from "node:crypto";
import { getFirestore } from "firebase-admin/firestore";
import { authAdmin } from "../services/firebase-auth-service.js";
import { readerStorage } from "./reader-store-error.js";

export type FavoriteMutation =
  | { readerUid: string; bookId: string; action: "add"; result: Favorite; createdAt: string }
  | { readerUid: string; bookId: string; action: "remove"; result: { removed: true }; createdAt: string };

export type FavoriteMutationResult =
  | { kind: "saved"; mutation: FavoriteMutation }
  | { kind: "conflict" };

const mutationKey = (readerUid: string, mutationId: string) =>
  createHash("sha256").update(JSON.stringify([readerUid, mutationId])).digest("hex");

function storedMutation(value: unknown, readerUid: string): FavoriteMutation {
  if (!value || typeof value !== "object") throw new Error("Invalid favorite mutation.");
  const entry = value as Partial<FavoriteMutation>;
  if (entry.readerUid !== readerUid || typeof entry.bookId !== "string" ||
      typeof entry.createdAt !== "string" || !entry.result || typeof entry.result !== "object") {
    throw new Error("Invalid favorite mutation.");
  }
  if (entry.action === "remove" && "removed" in entry.result && entry.result.removed === true) {
    return entry as FavoriteMutation;
  }
  if (entry.action === "add" && "readerUid" in entry.result && "bookId" in entry.result &&
      entry.result.readerUid === readerUid && entry.result.bookId === entry.bookId &&
      "id" in entry.result && entry.result.id === `${readerUid}_${entry.bookId}` &&
      "createdAt" in entry.result && typeof entry.result.createdAt === "string") {
    return entry as FavoriteMutation;
  }
  throw new Error("Invalid favorite mutation.");
}

export interface FavoriteRepository {
  save(favorite: Favorite): Promise<Favorite>;
  findByReaderAndBook(readerUid: string, bookId: string): Promise<Favorite | null>;
  findByReaderId(readerUid: string): Promise<Favorite[]>;
  delete(readerUid: string, bookId: string): Promise<boolean>;
  findMutation(readerUid: string, mutationId: string): Promise<FavoriteMutation | null>;
  mutate(readerUid: string, bookId: string, mutationId: string, action: "add" | "remove"): Promise<FavoriteMutationResult>;
  clear(): void;
}

export class InMemoryFavoriteRepository implements FavoriteRepository {
  private favorites = new Map<string, Favorite>();
  private mutations = new Map<string, FavoriteMutation>();

  async save(favorite: Favorite): Promise<Favorite> {
    const id = `${favorite.readerUid}_${favorite.bookId}`;
    const storedFavorite = { ...favorite, id };
    this.favorites.set(id, storedFavorite);
    return { ...storedFavorite };
  }

  async findByReaderAndBook(
    readerUid: string,
    bookId: string,
  ): Promise<Favorite | null> {
    const favorite = this.favorites.get(`${readerUid}_${bookId}`);
    return favorite ? { ...favorite } : null;
  }

  async findByReaderId(readerUid: string): Promise<Favorite[]> {
    return Array.from(this.favorites.values())
      .filter((favorite) => favorite.readerUid === readerUid)
      .map((favorite) => ({ ...favorite }));
  }

  async delete(readerUid: string, bookId: string): Promise<boolean> {
    return this.favorites.delete(`${readerUid}_${bookId}`);
  }

  async findMutation(readerUid: string, mutationId: string): Promise<FavoriteMutation | null> {
    const mutation = this.mutations.get(mutationKey(readerUid, mutationId));
    return mutation ? structuredClone(mutation) : null;
  }

  async mutate(readerUid: string, bookId: string, mutationId: string, action: "add" | "remove"): Promise<FavoriteMutationResult> {
    const key = mutationKey(readerUid, mutationId);
    const previous = this.mutations.get(key);
    if (previous) return previous.readerUid === readerUid && previous.bookId === bookId && previous.action === action
      ? { kind: "saved", mutation: structuredClone(previous) }
      : { kind: "conflict" };
    const id = `${readerUid}_${bookId}`;
    const existing = this.favorites.get(id);
    if (existing && (existing.readerUid !== readerUid || existing.bookId !== bookId)) {
      throw new Error("Favorite ID collision.");
    }
    const now = new Date().toISOString();
    const mutation: FavoriteMutation = action === "add"
      ? { readerUid, bookId, action, result: existing ?? { id, readerUid, bookId, createdAt: now }, createdAt: now }
      : { readerUid, bookId, action, result: { removed: true }, createdAt: now };
    if (mutation.action === "add") this.favorites.set(id, mutation.result);
    else this.favorites.delete(id);
    this.mutations.set(key, mutation);
    return { kind: "saved", mutation: structuredClone(mutation) };
  }

  clear(): void {
    this.favorites.clear();
    this.mutations.clear();
  }
}

export class FirestoreFavoriteRepository implements FavoriteRepository {
  constructor(private readonly database: () => FirebaseFirestore.Firestore = () => {
    authAdmin();
    return getFirestore();
  }) {}

  async save(favorite: Favorite): Promise<Favorite> {
    return readerStorage("favorites", () => {
      const db = this.database();
      const stored = { ...favorite, id: `${favorite.readerUid}_${favorite.bookId}` };
      const ref = db.collection("favorites").doc(stored.id);
      return db.runTransaction(async tx => {
        const snapshot = await tx.get(ref);
        if (snapshot.exists) {
          const existing = snapshot.data() as Favorite;
          if (existing.readerUid !== stored.readerUid || existing.bookId !== stored.bookId) {
            throw new Error("Favorite ID collision.");
          }
          return existing;
        }
        tx.create(ref, stored);
        return stored;
      });
    });
  }

  async findByReaderAndBook(readerUid: string, bookId: string): Promise<Favorite | null> {
    return readerStorage("favorites", async () => {
      const snapshot = await this.database().collection("favorites").doc(`${readerUid}_${bookId}`).get();
      if (!snapshot.exists) return null;
      const favorite = snapshot.data() as Favorite;
      if (favorite.readerUid !== readerUid || favorite.bookId !== bookId) {
        throw new Error("Favorite ID collision.");
      }
      return favorite;
    });
  }

  async findByReaderId(readerUid: string): Promise<Favorite[]> {
    return readerStorage("favorites", async () => {
      const snapshot = await this.database().collection("favorites").where("readerUid", "==", readerUid).get();
      return snapshot.docs.map(doc => doc.data() as Favorite);
    });
  }

  async delete(readerUid: string, bookId: string): Promise<boolean> {
    return readerStorage("favorites", () => {
      const db = this.database();
      const ref = db.collection("favorites").doc(`${readerUid}_${bookId}`);
      return db.runTransaction(async tx => {
        const snapshot = await tx.get(ref);
        if (!snapshot.exists) return false;
        const favorite = snapshot.data() as Favorite;
        if (favorite.readerUid !== readerUid || favorite.bookId !== bookId) {
          throw new Error("Favorite ID collision.");
        }
        tx.delete(ref);
        return true;
      });
    });
  }

  async findMutation(readerUid: string, mutationId: string): Promise<FavoriteMutation | null> {
    return readerStorage("favorites", async () => {
      const snapshot = await this.database().collection("favoriteMutations").doc(mutationKey(readerUid, mutationId)).get();
      if (!snapshot.exists) return null;
      return storedMutation(snapshot.data(), readerUid);
    });
  }

  async mutate(readerUid: string, bookId: string, mutationId: string, action: "add" | "remove"): Promise<FavoriteMutationResult> {
    return readerStorage("favorites", () => {
      const db = this.database();
      const id = `${readerUid}_${bookId}`;
      const favoriteRef = db.collection("favorites").doc(id);
      const mutationRef = db.collection("favoriteMutations").doc(mutationKey(readerUid, mutationId));
      return db.runTransaction(async tx => {
        const [mutationSnapshot, favoriteSnapshot] = await Promise.all([tx.get(mutationRef), tx.get(favoriteRef)]);
        if (mutationSnapshot.exists) {
          const previous = storedMutation(mutationSnapshot.data(), readerUid);
          return previous.bookId === bookId && previous.action === action
            ? { kind: "saved", mutation: previous }
            : { kind: "conflict" };
        }
        const existing = favoriteSnapshot.exists ? favoriteSnapshot.data() as Favorite : null;
        if (existing && (existing.readerUid !== readerUid || existing.bookId !== bookId)) {
          throw new Error("Favorite ID collision.");
        }
        const now = new Date().toISOString();
        const mutation: FavoriteMutation = action === "add"
          ? { readerUid, bookId, action, result: existing ?? { id, readerUid, bookId, createdAt: now }, createdAt: now }
          : { readerUid, bookId, action, result: { removed: true }, createdAt: now };
        if (mutation.action === "add" && !existing) tx.create(favoriteRef, mutation.result);
        if (mutation.action === "remove" && existing) tx.delete(favoriteRef);
        tx.create(mutationRef, mutation);
        return { kind: "saved", mutation };
      });
    });
  }

  clear(): void {
    throw new Error("Cannot clear durable favorites.");
  }
}

export const favoriteRepository: FavoriteRepository = process.env.ENABLE_CLOUD_CONTENT === "true"
  ? new FirestoreFavoriteRepository()
  : new InMemoryFavoriteRepository();
