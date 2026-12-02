import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { FirestoreFavoriteRepository } from "../../apps/backend/src/repositories/favorite-repository.ts";
import { FirestoreRatingRepository } from "../../apps/backend/src/repositories/rating-repository.ts";
import { BookRepository } from "../../apps/backend/src/repositories/book-repository.ts";
import { FavoriteService } from "../../apps/backend/src/services/favorite-service.ts";
import { RatingService } from "../../apps/backend/src/services/rating-service.ts";
import { sendStoreUnavailable } from "../../apps/backend/src/controllers/store-errors.ts";
import { ReaderStoreError } from "../../apps/backend/src/repositories/reader-store-error.ts";

function fakeFirestore() {
  let records = new Map();
  let pending = Promise.resolve();
  let failingCollection = "";
  let failingWrites = "";
  const snapshot = (data) => ({
    exists: data !== undefined,
    data: () => structuredClone(data),
  });
  const db = {
    fail(collection) { failingCollection = collection; },
    failWrites(collection) { failingWrites = collection; },
    put(path, data) { records.set(path, structuredClone(data)); },
    collection(name) {
      return {
        doc(id) {
          const path = `${name}/${id}`;
          return {
            path,
            async get() {
              if (name === failingCollection) throw new Error("storage failure");
              return snapshot(records.get(path));
            },
          };
        },
        where(field, operator, value) {
          assert.equal(operator, "==");
          return {
            name, field, value,
            async get() {
              if (name === failingCollection) throw new Error("storage failure");
              const docs = [...records].filter(([key, item]) =>
                key.startsWith(`${name}/`) && item[field] === value)
                .map(([, item]) => snapshot(item));
              return { docs, empty: docs.length === 0 };
            },
          };
        },
      };
    },
    runTransaction(operation) {
      const task = pending.then(async () => {
        const staged = structuredClone(records);
        let written = false;
        const transaction = {
          async get(ref) {
            assert.equal(written, false, "Firestore reads must precede writes");
            if (ref.path) {
              if (ref.path.startsWith(`${failingCollection}/`)) throw new Error("storage failure");
              return snapshot(staged.get(ref.path));
            }
            if (ref.name === failingCollection) throw new Error("storage failure");
            const docs = [...staged].filter(([key, item]) =>
              key.startsWith(`${ref.name}/`) && item[ref.field] === ref.value)
              .map(([, item]) => snapshot(item));
            return { docs, empty: docs.length === 0 };
          },
          set(ref, data) {
            written = true;
            if (ref.path.startsWith(`${failingCollection}/`) || ref.path.startsWith(`${failingWrites}/`)) {
              throw new Error("storage failure");
            }
            staged.set(ref.path, structuredClone(data));
          },
          create(ref, data) {
            assert.equal(staged.has(ref.path), false);
            this.set(ref, data);
          },
          delete(ref) {
            written = true;
            if (ref.path.startsWith(`${failingCollection}/`) || ref.path.startsWith(`${failingWrites}/`)) {
              throw new Error("storage failure");
            }
            staged.delete(ref.path);
          },
        };
        const result = await operation(transaction);
        records = staged;
        return result;
      });
      pending = task.then(() => undefined, () => undefined);
      return task;
    },
  };
  return db;
}

test("reader storage failures produce safe unavailable responses", () => {
  let status;
  let body;
  const response = {
    status(value) { status = value; return this; },
    json(value) { body = value; return this; },
  };
  assert.equal(sendStoreUnavailable(response, new ReaderStoreError()), true);
  assert.equal(status, 503);
  assert.deepEqual(body, {
    success: false,
    error: { code: "STORAGE_UNAVAILABLE", message: "Reader data storage is temporarily unavailable." },
  });
  assert.equal(sendStoreUnavailable(response, new Error("unrelated")), false);
});

async function setup() {
  const db = fakeFirestore();
  const books = new BookRepository();
  await books.save({
    id: "book", ownerId: "publisher", title: "Test", author: "Author",
    description: "Test", status: "approved", accessKey: "test", shareableUrl: "/books/book",
    fileUrl: "", fileType: "pdf", fileSizeBytes: 1, categoryIds: [], genreIds: [],
    createdAt: "2026-12-02T00:00:00.000Z", updatedAt: "2026-12-02T00:00:00.000Z", revision: 1,
  });
  const favorites = () => new FavoriteService(new FirestoreFavoriteRepository(() => db), books, async () => true);
  const ratings = () => new RatingService(new FirestoreRatingRepository(() => db), books, async () => true, async uid => `Name ${uid}`);
  return { db, favorites, ratings };
}

test("durable favorites remain private, idempotent and available across service instances", async () => {
  const { db, favorites } = await setup();
  const first = favorites();
  const second = favorites();
  const results = await Promise.all([
    first.addFavorite("reader", "book"),
    second.addFavorite("reader", "book"),
  ]);
  assert.deepEqual(results[0], results[1]);
  assert.deepEqual(await second.getFavorites("reader"), [results[0]]);
  assert.deepEqual(await second.getFavorites("other"), []);
  assert.equal(await second.removeFavorite("reader", "book"), true);
  assert.deepEqual(await first.getFavorites("reader"), []);
  db.fail("favorites");
  await assert.rejects(first.addFavorite("reader", "book"), { name: "ReaderStoreError" });
});

test("favorite mutation replay is private, atomic and does not undo later actions", async () => {
  const { db, favorites } = await setup();
  const first = favorites();
  const second = favorites();
  const addId = "e426c457-c996-460b-8de0-94c59aeb1001";
  const removeId = "e426c457-c996-460b-8de0-94c59aeb1002";
  const [added, repeated] = await Promise.all([
    first.addFavorite("reader", "book", addId),
    second.addFavorite("reader", "book", addId),
  ]);
  assert.deepEqual(added, repeated);
  assert.equal(await first.removeFavorite("reader", "book", removeId), true);
  assert.deepEqual(await second.addFavorite("reader", "book", addId), added);
  assert.deepEqual(await second.getFavorites("reader"), []);
  await assert.rejects(first.removeFavorite("reader", "book", addId), { code: "DUPLICATE_RESOURCE" });
  assert.equal((await second.addFavorite("other", "book", addId)).readerUid, "other");
  await assert.rejects(first.addFavorite("reader", "book", "bad"), { code: "VALIDATION_ERROR" });
  db.failWrites("favoriteMutations");
  await assert.rejects(first.addFavorite("reader", "book", "e426c457-c996-460b-8de0-94c59aeb1003"), { name: "ReaderStoreError" });
  db.failWrites("");
  assert.deepEqual(await first.getFavorites("reader"), []);
  const key = createHash("sha256").update(JSON.stringify(["reader", addId])).digest("hex");
  db.put(`favoriteMutations/${key}`, { readerUid: "other", bookId: "book", action: "add" });
  await assert.rejects(first.addFavorite("reader", "book", addId), { name: "ReaderStoreError" });
});

test("rating mutation replay is private, atomic and returns the original success", async () => {
  const { db, ratings } = await setup();
  const first = ratings();
  const second = ratings();
  const createId = "e426c457-c996-460b-8de0-94c59aeb1001";
  const updateId = "e426c457-c996-460b-8de0-94c59aeb1002";
  const deleteId = "e426c457-c996-460b-8de0-94c59aeb1003";
  const [created, replay] = await Promise.all([
    first.setRating("reader", "book", { stars: 4, mutationId: createId }),
    second.setRating("reader", "book", { stars: 4, mutationId: createId }),
  ]);
  assert.deepEqual(replay, created);
  const updated = await second.setRating("reader", "book", { stars: 5, revision: 1, mutationId: updateId });
  assert.equal(updated.revision, 2);
  assert.deepEqual(await first.setRating("reader", "book", { stars: 4, mutationId: createId }), created);
  await assert.rejects(first.setRating("reader", "book", { stars: 3, mutationId: createId }), { code: "DUPLICATE_RESOURCE" });
  await assert.rejects(first.deleteRating("reader", "book", { revision: 2, mutationId: createId }), { code: "DUPLICATE_RESOURCE" });
  assert.equal(await first.deleteRating("reader", "book", { revision: 2, mutationId: deleteId }), true);
  assert.equal(await second.deleteRating("reader", "book", { revision: 2, mutationId: deleteId }), true);
  assert.deepEqual(await second.setRating("reader", "book", { stars: 5, revision: 1, mutationId: updateId }), updated);
  assert.equal((await first.getBookRatings("book")).summary.count, 0);
  assert.equal((await second.setRating("other", "book", { stars: 4, mutationId: createId })).readerUid, "other");
  await assert.rejects(first.setRating("reader", "book", { stars: 4, mutationId: "invalid" }), { code: "VALIDATION_ERROR" });
  const failedId = "e426c457-c996-460b-8de0-94c59aeb1004";
  db.failWrites("ratingMutations");
  await assert.rejects(first.setRating("reader", "book", { stars: 3, mutationId: failedId }), { name: "ReaderStoreError" });
  db.failWrites("");
  assert.deepEqual((await first.getBookRatings("book")).ratings.map(rating => rating.readerUid), ["other"]);
  const key = createHash("sha256").update(JSON.stringify(["reader", createId])).digest("hex");
  db.put(`ratingMutations/${key}`, { readerUid: "other", bookId: "book" });
  await assert.rejects(first.setRating("reader", "book", { stars: 4, mutationId: createId }), { name: "ReaderStoreError" });
});

test("durable ratings atomically maintain exact totals across instances and revisions", async () => {
  const { db, ratings } = await setup();
  const first = ratings();
  const second = ratings();
  await Promise.all([
    first.setRating("alice", "book", { stars: 1 }),
    second.setRating("bob", "book", { stars: 1 }),
    first.setRating("carol", "book", { stars: 2 }),
  ]);
  let data = await second.getBookRatings("book");
  assert.deepEqual([data.summary.count, data.summary.average, data.ratings.length], [3, 1.33, 3]);
  assert.equal(data.ratings.find(rating => rating.readerUid === "alice").readerDisplayName, "Name alice");
  const outcomes = await Promise.allSettled([
    first.setRating("alice", "book", { stars: 5, revision: 1 }),
    second.setRating("alice", "book", { stars: 4, revision: 1 }),
  ]);
  assert.equal(outcomes.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(outcomes.find(result => result.status === "rejected").reason.code, "REVISION_CONFLICT");
  const alice = (await second.getBookRatings("book")).ratings.find(rating => rating.readerUid === "alice");
  await assert.rejects(first.deleteRating("alice", "book", { revision: 1 }), { code: "REVISION_CONFLICT" });
  await first.deleteRating("alice", "book", { revision: alice.revision });
  data = await ratings().getBookRatings("book");
  assert.deepEqual([data.summary.count, data.summary.average], [2, 1.5]);
  db.failWrites("ratings");
  await assert.rejects(first.setRating("dave", "book", { stars: 5 }), { name: "ReaderStoreError" });
  db.failWrites("");
  data = await second.getBookRatings("book");
  assert.deepEqual([data.summary.count, data.ratings.length], [2, 2]);
});

test("ambiguous deterministic IDs fail closed across readers", async () => {
  const { db } = await setup();
  const favorites = new FirestoreFavoriteRepository(() => db);
  await favorites.save({ id: "", readerUid: "a_b", bookId: "c", createdAt: "now" });
  await assert.rejects(favorites.findByReaderAndBook("a", "b_c"), { name: "ReaderStoreError" });
  await assert.rejects(favorites.delete("a", "b_c"), { name: "ReaderStoreError" });
  const ratings = new FirestoreRatingRepository(() => db);
  await ratings.setRating("a_b", "c", 3);
  await assert.rejects(ratings.setRating("a", "b_c", 4), { name: "ReaderStoreError" });
});

test("inconsistent summaries and malformed existing ratings fail closed without writes", async () => {
  const { db } = await setup();
  const repository = new FirestoreRatingRepository(() => db);
  await repository.setRating("reader", "book", 4);
  db.put("ratingSummaries/book", {
    bookId: "book", count: 1, sum: 4, average: 3, updatedAt: "now",
  });
  await assert.rejects(repository.setRating("reader", "book", 5, 1), { name: "ReaderStoreError" });
  await assert.rejects(repository.readBook("book"), { name: "ReaderStoreError" });
  db.put("ratingSummaries/book", {
    bookId: "book", count: 1, sum: 4, average: 4, updatedAt: "now",
  });
  assert.equal((await repository.readBook("book")).ratings[0].stars, 4);
  db.put("ratings/reader_book", {
    id: "reader_book", readerUid: "reader", bookId: "book", stars: 4,
    createdAt: "now", updatedAt: "now", revision: 0,
  });
  await assert.rejects(repository.removeRating("reader", "book", 0), { name: "ReaderStoreError" });
  assert.deepEqual((await repository.readBook("book")).summary, {
    bookId: "book", count: 1, average: 4, updatedAt: "now",
  });
});

test("durable rating display names respect visibility and propagate provider failures", async () => {
  const { db } = await setup();
  const books = new BookRepository();
  await books.save({
    id: "book", ownerId: "publisher", title: "Test", author: "Author",
    description: "Test", status: "approved", accessKey: "test", shareableUrl: "/books/book",
    fileUrl: "", fileType: "pdf", fileSizeBytes: 1, categoryIds: [], genreIds: [],
    createdAt: "2026-12-02T00:00:00.000Z", updatedAt: "2026-12-02T00:00:00.000Z", revision: 1,
  });
  const repository = new FirestoreRatingRepository(() => db);
  const first = new RatingService(repository, books, async () => true, async () => "Public name");
  await first.setRating("reader", "book", { stars: 4 });
  assert.equal((await first.getBookRatings("book")).ratings[0].readerDisplayName, "Public name");
  const hidden = new RatingService(repository, books, async uid => uid !== "reader", async () => {
    throw new Error("Should not look up a restricted reader.");
  });
  assert.equal((await hidden.getBookRatings("book")).ratings[0].readerDisplayName, undefined);
  const unavailable = new RatingService(repository, books, async () => true, async () => {
    throw new Error("identity provider unavailable");
  });
  await assert.rejects(unavailable.getBookRatings("book"), /identity provider unavailable/);
});
