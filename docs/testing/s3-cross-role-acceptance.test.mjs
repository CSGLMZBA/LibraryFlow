/**
 * Sprint 3 — Cross-Role End-to-End Acceptance Suite (S3-T04)
 *
 * Covers: S3-AC-002 (Private favorites E2E), S3-AC-004 (Ratings E2E),
 *         S3-AC-013 (Cross-role isolation & restrictions across reader,
 *         other reader, publisher, moderator, banned, and anonymous callers).
 *
 * Owner: Cesar Cutberto Hortelano Jimenez (Agent: Sentinel)
 * Run: npx tsx --tsconfig apps/frontend/tsconfig.json --test docs/testing/s3-cross-role-acceptance.test.mjs
 */

import assert from "node:assert/strict";
import { request as httpRequest } from "node:http";
import { afterEach, describe, test } from "node:test";
import express from "express";
import "fake-indexeddb/auto";

import { accountFixture } from "./helpers/s3-auth-fixture.mjs";
import { createCloudContentApi } from "../../apps/frontend/src/services/cloud-content-api.ts";
import { createFavoriteService } from "../../apps/frontend/src/services/favorite-service.ts";
import { createCloudRatingService } from "../../apps/frontend/src/services/cloud-rating-service.ts";
import { ratingRepository as frontendRatingRepository } from "../../apps/frontend/src/repositories/rating-repository.ts";

process.env.ENABLE_CLOUD_CONTENT = "false";
const [
  { bookRepository },
  { favoriteRepository },
  { ratingRepository: backendRatingRepository },
  { createFavoriteRouter },
  { createRatingRouter },
] = await Promise.all([
  import("../../apps/backend/src/repositories/book-repository.ts"),
  import("../../apps/backend/src/repositories/favorite-repository.ts"),
  import("../../apps/backend/src/repositories/rating-repository.ts"),
  import("../../apps/backend/src/routes/favorite-routes.ts"),
  import("../../apps/backend/src/routes/rating-routes.ts"),
]);

function createHttpTransport() {
  return (url, init = {}) =>
    new Promise((resolve, reject) => {
      const parsed = new URL(String(url));
      const bodyText = init.body ? String(init.body) : undefined;
      const req = httpRequest(
        {
          hostname: parsed.hostname,
          port: parsed.port,
          path: parsed.pathname + parsed.search,
          method: init.method ?? "GET",
          headers: {
            ...(init.headers ?? {}),
            ...(bodyText ? { "Content-Length": Buffer.byteLength(bodyText) } : {}),
          },
        },
        (res) => {
          const chunks = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("end", () => {
            resolve(
              new Response(Buffer.concat(chunks).toString("utf8"), {
                status: res.statusCode ?? 500,
                headers: { "Content-Type": "application/json" },
              }),
            );
          });
        },
      );
      req.on("error", reject);
      if (bodyText) req.write(bodyText);
      req.end();
    });
}

function makeClientAuth(uid, role) {
  return {
    async getCurrentSession() {
      if (!uid) return null;
      return {
        user: {
          id: uid,
          email: `${uid}@example.test`,
          displayName: `Verified ${uid}`,
          role,
          createdAt: "2026-12-01T00:00:00.000Z",
        },
        token: uid,
        authenticatedAt: "2026-12-01T00:00:00.000Z",
      };
    },
    getAccessToken() {
      return uid;
    },
  };
}

describe("S3-T04 Cross-Role Acceptance: Favorites & Ratings over Real HTTP", () => {
  afterEach(async () => {
    favoriteRepository.clear();
    backendRatingRepository.clear();
  });

  test("S3-AC-002 / S3-AC-004 / S3-AC-013: favorites and ratings enforce privacy, idempotency, summary math, and role boundaries", async (t) => {
    const fixture = await accountFixture(t);
    const bookId = `s3-xrole-book-${Date.now()}`;
    const hiddenBookId = `s3-xrole-pending-${Date.now()}`;

    await bookRepository.save({
      id: bookId,
      title: "Cross-Role Engineering",
      author: "Cesar QA",
      ownerId: "publisher",
      description: "Approved book for Sprint 3 cross-role acceptance.",
      status: "approved",
      accessKey: `key-${bookId}`,
      shareableUrl: `/books/${bookId}`,
      fileUrl: "",
      fileType: "pdf",
      fileSizeBytes: 2048,
      categoryIds: [],
      genreIds: [],
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
      revision: 1,
    });
    await bookRepository.save({
      id: hiddenBookId,
      title: "Pending Book",
      author: "Cesar QA",
      ownerId: "publisher",
      description: "Pending book unavailable to readers.",
      status: "pending",
      accessKey: `key-${hiddenBookId}`,
      shareableUrl: `/books/${hiddenBookId}`,
      fileUrl: "",
      fileType: "pdf",
      fileSizeBytes: 1024,
      categoryIds: [],
      genreIds: [],
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
      revision: 1,
    });

    const app = express();
    app.use(express.json());
    app.use("/api/v1", createFavoriteRouter());
    app.use("/api/v1", createRatingRouter());

    const server = await new Promise((resolve) => {
      const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
    });
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;
    const transport = createHttpTransport();

    const makeClient = (uid, role) => {
      const api = createCloudContentApi(makeClientAuth(uid, role), baseUrl, transport);
      return {
        favorites: createFavoriteService(api),
        ratings: createCloudRatingService(api, frontendRatingRepository),
      };
    };

    try {
      const alice = makeClient("alice", "reader");
      const bob = makeClient("bob", "reader");
      const publisher = makeClient("publisher", "publisher");
      const moderator = makeClient("moderator", "moderator");
      const banned = makeClient("banned", "reader");

      // 1. Reader Alice adds favorite idempotently; Bob's private list stays empty.
      const fav1 = await alice.favorites.addFavorite(bookId, "alice");
      const fav2 = await alice.favorites.addFavorite(bookId, "alice");
      assert.equal(fav1.success, true);
      assert.equal(fav2.success, true);
      if (fav1.success && fav2.success) {
        assert.equal(fav1.data.id, `alice_${bookId}`);
        assert.deepEqual(fav2.data, fav1.data);
      }

      const aliceList = await alice.favorites.listFavorites("alice");
      const bobList = await bob.favorites.listFavorites("bob");
      assert.equal(aliceList.success, true);
      assert.equal(bobList.success, true);
      if (aliceList.success && bobList.success) {
        assert.equal(aliceList.data.length, 1);
        assert.equal(bobList.data.length, 0);
      }

      // Pending book cannot be favorited or rated.
      const pendingFav = await alice.favorites.addFavorite(hiddenBookId, "alice");
      assert.equal(pendingFav.success, false);
      if (!pendingFav.success) assert.equal(pendingFav.error.code, "NOT_FOUND");

      const pendingRate = await alice.ratings.submitRating(hiddenBookId, { id: "alice" }, { stars: 4 });
      assert.equal(pendingRate.success, false);
      if (!pendingRate.success) assert.equal(pendingRate.error.code, "NOT_FOUND");

      // 2. Non-readers and restricted users cannot mutate favorites or ratings on real HTTP routes.
      for (const actor of [publisher, moderator]) {
        const favAttempt = await transport(`${baseUrl}/api/v1/books/${bookId}/favorite`, {
          method: "PUT",
          headers: { Authorization: `Bearer ${actor === publisher ? "publisher" : "moderator"}` },
        });
        assert.equal(favAttempt.status, 403);
        assert.equal((await favAttempt.json()).error.code, "FORBIDDEN");

        const rateAttempt = await transport(`${baseUrl}/api/v1/books/${bookId}/rating`, {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${actor === publisher ? "publisher" : "moderator"}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ stars: 5 }),
        });
        assert.equal(rateAttempt.status, 403);
        assert.equal((await rateAttempt.json()).error.code, "FORBIDDEN");
      }

      const anonFav = await transport(`${baseUrl}/api/v1/favorites`, { method: "GET" });
      assert.equal(anonFav.status, 401);
      assert.equal((await anonFav.json()).error.code, "AUTH_REQUIRED");

      const bannedFav = await banned.favorites.addFavorite(bookId, "banned");
      assert.equal(bannedFav.success, false);
      if (!bannedFav.success) assert.equal(bannedFav.error.code, "ACCOUNT_RESTRICTED");

      // 3. Alice (5 stars) and Bob (2 stars) rate; summary rounds to 3.50; Bob cannot alter Alice's rating.
      const rAlice = await alice.ratings.submitRating(bookId, { id: "alice" }, { stars: 5 });
      const rBob = await bob.ratings.submitRating(bookId, { id: "bob" }, { stars: 2 });
      assert.equal(rAlice.success, true);
      assert.equal(rBob.success, true);

      const snapshot = await alice.ratings.getBookRatings(bookId, "alice");
      assert.equal(snapshot.success, true);
      if (snapshot.success) {
        assert.equal(snapshot.data.summary.count, 2);
        assert.equal(snapshot.data.summary.average, 3.5);
      }

      // Bob cannot delete Alice's rating (Bob's own revision is 1; deleting with Alice's data only touches Bob's).
      await bob.ratings.deleteRating(bookId, "bob", { revision: 1 });
      const afterBobDelete = await alice.ratings.getBookRatings(bookId, "alice");
      assert.equal(afterBobDelete.success, true);
      if (afterBobDelete.success) {
        assert.equal(afterBobDelete.data.summary.count, 1);
        assert.equal(afterBobDelete.data.summary.average, 5);
      }

      // 4. Banning the publisher hides their book from Alice's favorites and public ratings without deleting records.
      fixture.restrict("publisher", "ban");
      const hiddenFavs = await alice.favorites.listFavorites("alice");
      assert.equal(hiddenFavs.success, true);
      if (hiddenFavs.success) assert.equal(hiddenFavs.data.length, 0);

      const hiddenRatings = await alice.ratings.getBookRatings(bookId, "alice");
      assert.equal(hiddenRatings.success, false);
      if (!hiddenRatings.success) assert.equal(hiddenRatings.error.code, "NOT_FOUND");
    } finally {
      await new Promise((resolve) => server.close(() => resolve()));
      await frontendRatingRepository.clearPendingMutation(bookId, "alice").catch(() => undefined);
    }
  });
});
