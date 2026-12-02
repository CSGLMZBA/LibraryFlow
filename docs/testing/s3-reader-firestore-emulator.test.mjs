import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { test } from "node:test";
import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { FirestoreFavoriteRepository } from "../../apps/backend/src/repositories/favorite-repository.ts";
import { FirestoreRatingRepository } from "../../apps/backend/src/repositories/rating-repository.ts";

test("Firestore emulator preserves reader data and serializes concurrent rating mutations", async (t) => {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:8080");
  assert.equal(process.env.FIREBASE_PROJECT_ID, "demo-libraryflow");
  const app = getApps()[0] ?? initializeApp({ projectId: "demo-libraryflow" });
  const db = getFirestore(app);
  const suffix = randomUUID();
  const bookId = `persistence-${suffix}`;
  const readers = ["alice", "bob", "carol"].map(name => `${name}-${suffix}`);
  const addId = randomUUID();
  const removeId = randomUUID();
  const ratingId = randomUUID();
  const ratingDeleteId = randomUUID();
  t.after(async () => {
    const batch = db.batch();
    for (const reader of readers) {
      batch.delete(db.collection("ratings").doc(`${reader}_${bookId}`));
      batch.delete(db.collection("favorites").doc(`${reader}_${bookId}`));
    }
    batch.delete(db.collection("ratingSummaries").doc(bookId));
    for (const mutationId of [addId, removeId]) {
      const key = createHash("sha256").update(JSON.stringify([readers[0], mutationId])).digest("hex");
      batch.delete(db.collection("favoriteMutations").doc(key));
    }
    for (const mutationId of [ratingId, ratingDeleteId]) {
      const key = createHash("sha256").update(JSON.stringify([readers[0], mutationId])).digest("hex");
      batch.delete(db.collection("ratingMutations").doc(key));
    }
    await batch.commit();
  });
  const favorite1 = new FirestoreFavoriteRepository(() => db);
  const favorite2 = new FirestoreFavoriteRepository(() => db);
  const favorites = await Promise.all(readers.map(readerUid => favorite1.save({
    id: "", readerUid, bookId, createdAt: new Date().toISOString(),
  })));
  assert.deepEqual(await favorite2.findByReaderId(readers[0]), [favorites[0]]);
  const [firstAdd, duplicateAdd] = await Promise.all([
    favorite1.mutate(readers[0], bookId, addId, "add"),
    favorite2.mutate(readers[0], bookId, addId, "add"),
  ]);
  assert.deepEqual(firstAdd, duplicateAdd);
  assert.equal((await favorite2.mutate(readers[0], bookId, removeId, "remove")).kind, "saved");
  assert.deepEqual(await favorite1.mutate(readers[0], bookId, addId, "add"), firstAdd);
  assert.equal(await favorite1.findByReaderAndBook(readers[0], bookId), null);
  assert.equal((await favorite2.mutate(readers[0], bookId, addId, "remove")).kind, "conflict");
  const ratings1 = new FirestoreRatingRepository(() => db);
  const ratings2 = new FirestoreRatingRepository(() => db);
  const results = await Promise.all([
    ratings1.setRating(readers[0], bookId, 1, undefined, ratingId),
    ratings2.setRating(readers[1], bookId, 1),
    ratings1.setRating(readers[2], bookId, 2),
    ratings2.setRating(readers[0], bookId, 1, undefined, ratingId),
  ]);
  assert.ok(results.every(result => result.kind === "saved"));
  assert.deepEqual(results[3], results[0]);
  assert.deepEqual(await ratings2.setRating(readers[0], bookId, 1, undefined, ratingId), results[0]);
  assert.equal((await ratings1.setRating(readers[0], bookId, 5, undefined, ratingId)).kind, "mutation_conflict");
  let state = await ratings2.readBook(bookId);
  assert.deepEqual([state.summary.count, state.summary.average, state.ratings.length], [3, 1.33, 3]);
  const competing = await Promise.all([
    ratings1.setRating(readers[0], bookId, 4, 1),
    ratings2.setRating(readers[0], bookId, 5, 1),
  ]);
  assert.deepEqual(competing.map(result => result.kind).sort(), ["conflict", "saved"]);
  const saved = competing.find(result => result.kind === "saved");
  assert.equal((await ratings1.removeRating(readers[0], bookId, saved.rating.revision, ratingDeleteId)).kind, "deleted");
  assert.equal((await ratings2.removeRating(readers[0], bookId, saved.rating.revision, ratingDeleteId)).kind, "deleted");
  assert.deepEqual(await ratings1.setRating(readers[0], bookId, 1, undefined, ratingId), results[0]);
  state = await ratings2.readBook(bookId);
  assert.deepEqual([state.summary.count, state.summary.average, state.ratings.length], [2, 1.5, 2]);
  await db.collection("ratingSummaries").doc(bookId).update({ average: 1 });
  await assert.rejects(ratings1.setRating(readers[1], bookId, 5, 1), { name: "ReaderStoreError" });
  const unchanged = await db.collection("ratings").doc(`${readers[1]}_${bookId}`).get();
  assert.deepEqual([unchanged.data().stars, unchanged.data().revision], [1, 1]);
});
