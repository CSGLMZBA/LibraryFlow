import assert from "node:assert/strict";
import { randomUUID, webcrypto } from "node:crypto";
import { test } from "node:test";
import { createElement } from "react";
import { create } from "react-test-renderer";
import "fake-indexeddb/auto";
import {
  enqueueFavorite,
  listQueuedFavorites,
  removeQueuedFavorite,
} from "../../apps/frontend/src/repositories/favorite-mutation-queue.ts";
import { replayQueuedFavorites } from "../../apps/frontend/src/services/favorite-mutation-replay.ts";
import { QueuedFavoritesNotice } from "../../apps/frontend/src/components/QueuedFavoritesNotice.tsx";

if (!globalThis.crypto) globalThis.crypto = webcrypto;
const book = { id: "book", title: "Test Book", author: "Test Author" };
const reader = () => `reader-${randomUUID()}`;

test("favorite queue persists reader-scoped changes in insertion order", async () => {
  const alice = reader();
  const bob = reader();
  const first = await enqueueFavorite(alice, book, "add");
  const second = await enqueueFavorite(alice, book, "remove");
  const other = await enqueueFavorite(bob, book, "add");
  assert.deepEqual(await listQueuedFavorites(alice), [first, second]);
  assert.deepEqual(await listQueuedFavorites(bob), [other]);
  assert.notEqual(first.mutationId, second.mutationId);
  await assert.rejects(removeQueuedFavorite(bob, first), /Invalid queued/);
  assert.deepEqual(await listQueuedFavorites(alice), [first, second]);
  await removeQueuedFavorite(alice, first);
  await removeQueuedFavorite(alice, second);
  await removeQueuedFavorite(bob, other);
});

test("replay stops at an error and keeps that change and later changes", async () => {
  const uid = reader();
  const first = await enqueueFavorite(uid, book, "add");
  const second = await enqueueFavorite(uid, book, "remove");
  const third = await enqueueFavorite(uid, book, "add");
  const sent = [];
  await assert.rejects(replayQueuedFavorites(uid, {
    verifiedReaderUid: async () => uid,
    async send(entry) {
      sent.push(entry.mutationId);
      if (entry.mutationId === second.mutationId) throw new Error("Offline");
    },
  }), /Offline/);
  assert.deepEqual(sent, [first.mutationId, second.mutationId]);
  assert.deepEqual(await listQueuedFavorites(uid), [second, third]);
  assert.equal(await replayQueuedFavorites(uid, {
    verifiedReaderUid: async () => uid,
    send: async entry => { sent.push(entry.mutationId); },
  }), 2);
  assert.deepEqual(sent, [first.mutationId, second.mutationId, second.mutationId, third.mutationId]);
  assert.deepEqual(await listQueuedFavorites(uid), []);
});

test("account switching after a send retains its mutation for the original reader", async () => {
  const uid = reader();
  const entry = await enqueueFavorite(uid, book, "add");
  let current = uid;
  await assert.rejects(replayQueuedFavorites(uid, {
    verifiedReaderUid: async () => current,
    async send() { current = "another-reader"; },
  }), /session changed/);
  assert.deepEqual(await listQueuedFavorites(uid), [entry]);
  assert.deepEqual(await listQueuedFavorites(current), []);
  await removeQueuedFavorite(uid, entry);
});

test("pending changes are explicitly displayed as unsent", async () => {
  const uid = reader();
  const entry = await enqueueFavorite(uid, book, "remove");
  const renderer = create(createElement(QueuedFavoritesNotice, { entries: [entry] }));
  const text = JSON.stringify(renderer.toJSON());
  assert.match(text, /not yet been confirmed/);
  assert.match(text, /Remove/);
  assert.match(text, /unsent/);
  renderer.unmount();
  await removeQueuedFavorite(uid, entry);
});
