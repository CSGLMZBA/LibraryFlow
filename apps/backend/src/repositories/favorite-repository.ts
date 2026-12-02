import type { Favorite } from "@library-flow/shared";
import { getFirestore } from "firebase-admin/firestore";
import { authAdmin } from "../services/firebase-auth-service.js";
import { readerStorage } from "./reader-store-error.js";

export interface FavoriteRepository {
  save(favorite: Favorite): Promise<Favorite>;
  findByReaderAndBook(readerUid: string, bookId: string): Promise<Favorite | null>;
  findByReaderId(readerUid: string): Promise<Favorite[]>;
  delete(readerUid: string, bookId: string): Promise<boolean>;
  clear(): void;
}

export class InMemoryFavoriteRepository implements FavoriteRepository {
  private favorites = new Map<string, Favorite>();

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

  clear(): void {
    this.favorites.clear();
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

  clear(): void {
    throw new Error("Cannot clear durable favorites.");
  }
}

export const favoriteRepository: FavoriteRepository = process.env.ENABLE_CLOUD_CONTENT === "true"
  ? new FirestoreFavoriteRepository()
  : new InMemoryFavoriteRepository();
