/**
 * Sprint 3 — Ratings UI, Validation, Local/Cloud Services & Offline Contract Tests (S3-T06)
 *
 * Covers: US-REA-016 (CA-001 through CA-007 under reduced Sprint 3 scope without purchase gate)
 *         SPEC-003-CONTRACTS.md (§1, §4, §8, §9)
 *         S3-AC-004 (frontend & contract layer; live S3-T02 backend integration pending)
 *
 * Owner: Dante Uriel Juárez Tolentino (Agent: Yuki)
 * Run: node --import tsx --test docs/testing/s3-ratings-ui.test.mjs
 */

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { beforeEach, describe, test } from "node:test";
import "fake-indexeddb/auto";

import {
  isValidRatingRevision,
  isValidRatingStars,
  validateDeleteBookRatingInput,
  validateSetBookRatingInput,
} from "../../apps/frontend/src/schemas/rating-schema.ts";
import {
  ratingRepository,
  roundRatingAverage,
} from "../../apps/frontend/src/repositories/rating-repository.ts";
import { createCloudContentApi } from "../../apps/frontend/src/services/cloud-content-api.ts";
import { createCloudRatingService } from "../../apps/frontend/src/services/cloud-rating-service.ts";
import { createLocalRatingService } from "../../apps/frontend/src/services/rating-service.ts";

const RATINGS_DB_NAME = "LibraryFlowRatingsDB";

function deleteRatingsDatabase() {
  return new Promise((resolvePromise, rejectPromise) => {
    const request = indexedDB.deleteDatabase(RATINGS_DB_NAME);
    request.onsuccess = () => resolvePromise();
    request.onerror = () => rejectPromise(request.error);
    request.onblocked = () =>
      rejectPromise(new Error("LibraryFlowRatingsDB delete was blocked."));
  });
}

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function createMockAuth(token) {
  return {
    async getCurrentSession() {
      return null;
    },
    getAccessToken() {
      return token;
    },
  };
}

beforeEach(async () => {
  await deleteRatingsDatabase();
});

// ===========================================================================
// 1. Input Validation (rating-schema.ts)
// ===========================================================================

describe("S3-T06 Input Validation (SPEC-003-CONTRACTS §4 & FIELD_RULES)", () => {
  test("accepts integer stars from 1 to 5 and positive integer revisions", () => {
    for (const star of [1, 2, 3, 4, 5]) {
      assert.equal(isValidRatingStars(star), true);
      const res = validateSetBookRatingInput({ stars: star });
      assert.equal(res.valid, true);
      if (res.valid) {
        assert.equal(res.data.stars, star);
      }
    }

    assert.equal(isValidRatingRevision(1), true);
    assert.equal(isValidRatingRevision(4), true);

    const updateRes = validateSetBookRatingInput({ stars: 5, revision: 2 }, true);
    assert.deepEqual(updateRes, {
      valid: true,
      data: { stars: 5, revision: 2 },
    });

    const deleteRes = validateDeleteBookRatingInput({ revision: 3 });
    assert.deepEqual(deleteRes, {
      valid: true,
      data: { revision: 3 },
    });
  });

  test("rejects 0, 6, negative values, decimals, strings, and invalid revisions", () => {
    for (const invalidStar of [0, 6, -1, 3.5, NaN, "5", null, undefined]) {
      assert.equal(isValidRatingStars(invalidStar), false);
      const result = validateSetBookRatingInput({ stars: invalidStar });
      assert.equal(result.valid, false);
      if (!result.valid) {
        assert.equal(result.error.code, "VALIDATION_ERROR");
        assert.equal(result.error.field, "stars");
      }
    }

    for (const invalidRevision of [0, -2, 1.5, "1", null, undefined]) {
      assert.equal(isValidRatingRevision(invalidRevision), false);
      const updateResult = validateSetBookRatingInput(
        { stars: 4, revision: invalidRevision },
        true,
      );
      assert.equal(updateResult.valid, false);
      if (!updateResult.valid) {
        assert.equal(updateResult.error.code, "VALIDATION_ERROR");
        assert.equal(updateResult.error.field, "revision");
      }

      const deleteResult = validateDeleteBookRatingInput({
        revision: invalidRevision,
      });
      assert.equal(deleteResult.valid, false);
      if (!deleteResult.valid) {
        assert.equal(deleteResult.error.code, "VALIDATION_ERROR");
        assert.equal(deleteResult.error.field, "revision");
      }
    }
  });
});

// ===========================================================================
// 2. Local Mode Flow (createLocalRatingService + IndexedDB ratingRepository)
// ===========================================================================

describe("S3-T06 Local Mode Persistence, Average Rounding & Revision Control", () => {
  test("creates ratings, calculates 2-decimal rounded averages across readers, and blocks duplicates", async () => {
    const service = createLocalRatingService(
      ratingRepository,
      async (bookId) => (bookId === "book-1" ? { status: "approved" } : null),
    );

    const r1 = await service.submitRating(
      "book-1",
      { id: "reader-1", displayName: "Alice" },
      { stars: 5 },
    );
    assert.equal(r1.success, true);
    if (r1.success) {
      assert.equal(r1.data.id, "reader-1_book-1");
      assert.equal(r1.data.revision, 1);
      assert.equal(r1.summary?.count, 1);
      assert.equal(r1.summary?.average, 5);
    }

    const r2 = await service.submitRating(
      "book-1",
      { id: "reader-2", displayName: "Bob" },
      { stars: 4 },
    );
    assert.equal(r2.success, true);

    const r3 = await service.submitRating(
      "book-1",
      { id: "reader-3", displayName: "Charlie" },
      { stars: 4 },
    );
    assert.equal(r3.success, true);
    if (r3.success) {
      // (5 + 4 + 4) / 3 = 4.3333... -> rounded to 2 decimal places: 4.33
      assert.equal(r3.summary?.count, 3);
      assert.equal(r3.summary?.average, 4.33);
      assert.equal(roundRatingAverage(13, 3), 4.33);
    }

    // Duplicate creation without revision must fail with DUPLICATE_RESOURCE
    const dup = await service.submitRating(
      "book-1",
      { id: "reader-1", displayName: "Alice" },
      { stars: 2 },
    );
    assert.equal(dup.success, false);
    if (!dup.success) {
      assert.equal(dup.error.code, "DUPLICATE_RESOURCE");
      assert.equal(dup.error.serverRevision, 1);
      assert.equal(dup.error.serverValue?.stars, 5);
    }

    const listed = await service.getBookRatings("book-1", "reader-1");
    assert.equal(listed.success, true);
    if (listed.success) {
      assert.equal(listed.data.summary.count, 3);
      assert.equal(listed.data.summary.average, 4.33);
      assert.equal(listed.data.ratings.length, 3);
    }
  });

  test("updates with matching revision, rejects stale revision with REVISION_CONFLICT, and deletes atomically", async () => {
    const service = createLocalRatingService(
      ratingRepository,
      async () => ({ status: "approved" }),
    );

    await service.submitRating("book-2", { id: "reader-a", displayName: "Ana" }, { stars: 2 });
    await service.submitRating("book-2", { id: "reader-b", displayName: "Ben" }, { stars: 4 });

    const updated = await service.submitRating(
      "book-2",
      { id: "reader-a", displayName: "Ana" },
      { stars: 5, revision: 1 },
    );
    assert.equal(updated.success, true);
    if (updated.success) {
      assert.equal(updated.data.revision, 2);
      assert.equal(updated.data.stars, 5);
      // (5 + 4) / 2 = 4.5
      assert.equal(updated.summary?.average, 4.5);
      assert.equal(updated.summary?.count, 2);
    }

    // Stale revision on update -> REVISION_CONFLICT with serverValue
    const staleUpdate = await service.submitRating(
      "book-2",
      { id: "reader-a", displayName: "Ana" },
      { stars: 1, revision: 1 },
    );
    assert.equal(staleUpdate.success, false);
    if (!staleUpdate.success) {
      assert.equal(staleUpdate.error.code, "REVISION_CONFLICT");
      assert.equal(staleUpdate.error.serverRevision, 2);
      assert.equal(staleUpdate.error.serverValue?.stars, 5);
    }

    // Stale revision on delete -> REVISION_CONFLICT
    const staleDelete = await service.deleteRating("book-2", "reader-a", {
      revision: 1,
    });
    assert.equal(staleDelete.success, false);
    if (!staleDelete.success) {
      assert.equal(staleDelete.error.code, "REVISION_CONFLICT");
    }

    // Matching revision deletes rating and recalculates summary
    const deleted = await service.deleteRating("book-2", "reader-a", {
      revision: 2,
    });
    assert.equal(deleted.success, true);
    if (deleted.success) {
      assert.equal(deleted.data.deleted, true);
      assert.equal(deleted.summary?.count, 1);
      assert.equal(deleted.summary?.average, 4);
    }
  });

  test("rejects ratings for missing or unapproved books in local mode", async () => {
    const service = createLocalRatingService(
      ratingRepository,
      async (bookId) =>
        bookId === "pending-book" ? { status: "pending-approval" } : null,
    );

    const missing = await service.submitRating(
      "missing-book",
      { id: "reader-1" },
      { stars: 4 },
    );
    assert.equal(missing.success, false);
    if (!missing.success) {
      assert.equal(missing.error.code, "NOT_FOUND");
    }

    const pending = await service.submitRating(
      "pending-book",
      { id: "reader-1" },
      { stars: 4 },
    );
    assert.equal(pending.success, false);
    if (!pending.success) {
      assert.equal(pending.error.code, "NOT_FOUND");
    }
  });
});

// ===========================================================================
// 3. Cloud Mode Flow (createCloudRatingService + mocked fetch & auth)
// ===========================================================================

describe("S3-T06 Cloud Mode API Contract, Errors & Offline Queue", () => {
  test("calls GET /books/:bookId/ratings, PUT /books/:bookId/rating, and DELETE /books/:bookId/rating", async () => {
    const calls = [];
    const transport = async (url, init) => {
      calls.push({
        url: String(url),
        method: init?.method,
        auth: init?.headers?.Authorization ?? null,
        body: init?.body ? JSON.parse(String(init.body)) : null,
      });

      if (init?.method === "GET") {
        return jsonResponse(200, {
          success: true,
          data: {
            summary: {
              bookId: "cloud-book-1",
              count: 1,
              average: 4,
              updatedAt: "2026-11-28T10:00:00.000Z",
            },
            ratings: [
              {
                id: "reader-1_cloud-book-1",
                readerUid: "reader-1",
                bookId: "cloud-book-1",
                stars: 4,
                readerDisplayName: "Dante",
                createdAt: "2026-11-28T10:00:00.000Z",
                updatedAt: "2026-11-28T10:00:00.000Z",
                revision: 1,
              },
            ],
          },
        });
      }

      if (init?.method === "PUT") {
        const parsed = JSON.parse(String(init.body));
        return jsonResponse(200, {
          success: true,
          data: {
            id: "reader-1_cloud-book-1",
            readerUid: "reader-1",
            bookId: "cloud-book-1",
            stars: parsed.stars,
            readerDisplayName: "Dante",
            createdAt: "2026-11-28T10:00:00.000Z",
            updatedAt: "2026-11-28T10:05:00.000Z",
            revision: parsed.revision ? parsed.revision + 1 : 1,
          },
        });
      }

      if (init?.method === "DELETE") {
        return jsonResponse(200, {
          success: true,
          data: { deleted: true },
        });
      }

      return jsonResponse(500, { success: false });
    };

    const api = createCloudContentApi(
      createMockAuth("firebase-id-token-123"),
      "https://api.example.test",
      transport,
    );
    const service = createCloudRatingService(api, ratingRepository);

    const fetched = await service.getBookRatings("cloud-book-1", "reader-1");
    assert.equal(fetched.success, true);
    if (fetched.success) {
      assert.equal(fetched.data.summary.average, 4);
      assert.equal(fetched.data.ratings[0].readerDisplayName, "Dante");
      assert.equal(fetched.data.fromCache, false);
    }

    const created = await service.submitRating(
      "cloud-book-1",
      { id: "reader-1", displayName: "Dante" },
      { stars: 4 },
    );
    assert.equal(created.success, true);

    const updated = await service.submitRating(
      "cloud-book-1",
      { id: "reader-1", displayName: "Dante" },
      { stars: 5, revision: 1 },
    );
    assert.equal(updated.success, true);
    if (updated.success) {
      assert.equal(updated.data.revision, 2);
      assert.equal(updated.data.stars, 5);
    }

    const deleted = await service.deleteRating("cloud-book-1", "reader-1", {
      revision: 2,
    });
    assert.equal(deleted.success, true);

    assert.deepEqual(
      calls.map((c) => [c.method, c.url, c.auth, c.body]),
      [
        [
          "GET",
          "https://api.example.test/api/v1/books/cloud-book-1/ratings",
          "Bearer firebase-id-token-123",
          null,
        ],
        [
          "PUT",
          "https://api.example.test/api/v1/books/cloud-book-1/rating",
          "Bearer firebase-id-token-123",
          { stars: 4 },
        ],
        [
          "PUT",
          "https://api.example.test/api/v1/books/cloud-book-1/rating",
          "Bearer firebase-id-token-123",
          { stars: 5, revision: 1 },
        ],
        [
          "DELETE",
          "https://api.example.test/api/v1/books/cloud-book-1/rating",
          "Bearer firebase-id-token-123",
          { revision: 2 },
        ],
      ],
    );
  });

  test("blocks unauthenticated writes with AUTH_REQUIRED and surfaces ACCOUNT_RESTRICTED, DUPLICATE_RESOURCE, and REVISION_CONFLICT", async () => {
    // 1. No token -> AUTH_REQUIRED before network call
    let networkCalled = false;
    const unauthApi = createCloudContentApi(
      createMockAuth(null),
      "https://api.example.test",
      async () => {
        networkCalled = true;
        return jsonResponse(200, { success: true, data: {} });
      },
    );
    const unauthService = createCloudRatingService(unauthApi, ratingRepository);
    const noAuthResult = await unauthService.submitRating(
      "book-x",
      { id: "reader-1" },
      { stars: 5 },
    );
    assert.equal(networkCalled, false);
    assert.equal(noAuthResult.success, false);
    if (!noAuthResult.success) {
      assert.equal(noAuthResult.error.code, "AUTH_REQUIRED");
    }

    // 2. Server returns 403 ACCOUNT_RESTRICTED, 409 DUPLICATE_RESOURCE, and 409 REVISION_CONFLICT
    let mode = "restricted";
    const errorApi = createCloudContentApi(
      createMockAuth("token-abc"),
      "https://api.example.test",
      async () => {
        if (mode === "restricted") {
          return jsonResponse(403, {
            success: false,
            error: {
              code: "ACCOUNT_RESTRICTED",
              message: "This account is restricted.",
            },
          });
        }
        if (mode === "duplicate") {
          return jsonResponse(409, {
            success: false,
            error: {
              code: "DUPLICATE_RESOURCE",
              message: "Rating already exists.",
            },
            data: {
              id: "reader-1_book-x",
              readerUid: "reader-1",
              bookId: "book-x",
              stars: 3,
              createdAt: "2026-11-28T09:00:00.000Z",
              updatedAt: "2026-11-28T09:00:00.000Z",
              revision: 1,
            },
          });
        }
        return jsonResponse(409, {
          success: false,
          error: {
            code: "REVISION_CONFLICT",
            message: "Revision mismatch.",
          },
          data: {
            resourceId: "reader-1_book-x",
            serverRevision: 4,
            serverValue: {
              id: "reader-1_book-x",
              readerUid: "reader-1",
              bookId: "book-x",
              stars: 5,
              createdAt: "2026-11-28T09:00:00.000Z",
              updatedAt: "2026-11-28T09:30:00.000Z",
              revision: 4,
            },
          },
        });
      },
    );
    const service = createCloudRatingService(errorApi, ratingRepository);

    const restricted = await service.submitRating(
      "book-x",
      { id: "reader-1" },
      { stars: 4 },
    );
    assert.equal(restricted.success, false);
    if (!restricted.success) {
      assert.equal(restricted.error.code, "ACCOUNT_RESTRICTED");
    }

    mode = "duplicate";
    const duplicate = await service.submitRating(
      "book-x",
      { id: "reader-1" },
      { stars: 4 },
    );
    assert.equal(duplicate.success, false);
    if (!duplicate.success) {
      assert.equal(duplicate.error.code, "DUPLICATE_RESOURCE");
      assert.equal(duplicate.error.serverRevision, 1);
      assert.equal(duplicate.error.serverValue?.stars, 3);
    }

    mode = "conflict";
    const conflict = await service.submitRating(
      "book-x",
      { id: "reader-1" },
      { stars: 2, revision: 2 },
    );
    assert.equal(conflict.success, false);
    if (!conflict.success) {
      assert.equal(conflict.error.code, "REVISION_CONFLICT");
      assert.equal(conflict.error.serverRevision, 4);
      assert.equal(conflict.error.serverValue?.stars, 5);
    }
  });

  test("serves cached ratings when offline, queues unsent mutations, and syncs on reconnect", async () => {
    let online = true;
    const syncedPayloads = [];

    const transport = async (_url, init) => {
      if (!online) {
        throw new Error("Network offline");
      }
      if (init?.method === "GET") {
        return jsonResponse(200, {
          success: true,
          data: {
            summary: {
              bookId: "offline-book",
              count: syncedPayloads.length > 0 ? 1 : 0,
              average: syncedPayloads.length > 0 ? 5 : 0,
              updatedAt: "2026-11-28T11:00:00.000Z",
            },
            ratings:
              syncedPayloads.length > 0
                ? [
                    {
                      id: "reader-off_offline-book",
                      readerUid: "reader-off",
                      bookId: "offline-book",
                      stars: 5,
                      createdAt: "2026-11-28T11:00:00.000Z",
                      updatedAt: "2026-11-28T11:00:00.000Z",
                      revision: 1,
                    },
                  ]
                : [],
          },
        });
      }
      if (init?.method === "PUT") {
        const body = JSON.parse(String(init.body));
        syncedPayloads.push(body);
        return jsonResponse(200, {
          success: true,
          data: {
            id: "reader-off_offline-book",
            readerUid: "reader-off",
            bookId: "offline-book",
            stars: body.stars,
            createdAt: "2026-11-28T11:00:00.000Z",
            updatedAt: "2026-11-28T11:00:00.000Z",
            revision: 1,
          },
        });
      }
      return jsonResponse(500, { success: false });
    };

    const api = createCloudContentApi(
      createMockAuth("offline-token"),
      "https://api.example.test",
      transport,
    );
    const service = createCloudRatingService(api, ratingRepository);

    // Warm the cache while online
    const initial = await service.getBookRatings("offline-book", "reader-off");
    assert.equal(initial.success, true);
    if (initial.success) {
      assert.equal(initial.data.fromCache, false);
    }

    // Go offline and submit rating -> queued as unsent mutation
    online = false;
    const queued = await service.submitRating(
      "offline-book",
      { id: "reader-off" },
      { stars: 5 },
    );
    assert.equal(queued.success, false);
    if (!queued.success) {
      assert.equal(queued.error.code, "OFFLINE_QUEUED");
      assert.equal(queued.error.queuedOffline, true);
    }

    // Reading while offline returns cached snapshot + pending unsent mutation
    const offlineRead = await service.getBookRatings("offline-book", "reader-off");
    assert.equal(offlineRead.success, true);
    if (offlineRead.success) {
      assert.equal(offlineRead.data.fromCache, true);
      assert.ok(offlineRead.data.cachedAt);
      assert.equal(offlineRead.data.pendingMutation?.status, "pending");
      assert.equal(offlineRead.data.pendingMutation?.payload.stars, 5);
    }

    // Reconnect and sync pending mutation
    online = true;
    const synced = await service.syncPendingMutation("offline-book", "reader-off");
    assert.ok(synced);
    assert.equal(synced.success, true);
    if (synced.success) {
      assert.equal(syncedPayloads.length, 1);
      assert.equal(synced.data.pendingMutation, null);
      assert.equal(synced.data.summary.average, 5);
      assert.equal(synced.data.ratings[0].stars, 5);
    }
  });
});

// ===========================================================================
// 4. Structural UI & CatalogPage Integration Verification
// ===========================================================================

describe("S3-T06 BookRatingsSection UI Contract & CatalogPage Integration", () => {
  test("exposes accessible star radiogroup, required states, and CatalogPage integration", async () => {
    const componentSource = await readFile(
      resolve("apps/frontend/src/components/BookRatingsSection.tsx"),
      "utf8",
    );
    const catalogSource = await readFile(
      resolve("apps/frontend/src/pages/CatalogPage.tsx"),
      "utf8",
    );

    assert.match(componentSource, /role="radiogroup"/);
    assert.match(componentSource, /role="radio"/);
    assert.match(componentSource, /aria-checked=/);
    assert.match(componentSource, /handleStarKeyDown/);
    assert.match(componentSource, /Loading ratings\.\.\./);
    assert.match(componentSource, /No ratings yet/);
    assert.match(componentSource, /Sign in as a reader to submit, update, or delete/);
    assert.match(componentSource, /Offline cache:/);
    assert.match(componentSource, /Unsent local change queued/);
    assert.match(componentSource, /Retry/);
    assert.match(componentSource, /Retry sync/);
    assert.match(componentSource, /Reload latest/);
    assert.match(componentSource, /Delete rating/);
    assert.match(componentSource, /REVISION_CONFLICT/);
    assert.match(componentSource, /DUPLICATE_RESOURCE/);

    assert.match(catalogSource, /BookRatingsSection/);
    assert.match(catalogSource, /<BookRatingsSection[\s\S]*bookId=\{selectedBook\.id\}/);
  });
});

// ===========================================================================
// 5. End-to-End Integration with S3-T02 Backend Router (Real HTTP + Express)
// ===========================================================================

describe("S3-T06 End-to-End Integration with S3-T02 Ratings Backend", () => {
  test("integrates createCloudRatingService against real S3-T02 createRatingRouter end-to-end", async (t) => {
    const { accountFixture } = await import("./helpers/s3-auth-fixture.mjs");
    await accountFixture(t);
    const previousCloudContent = process.env.ENABLE_CLOUD_CONTENT;
    process.env.ENABLE_CLOUD_CONTENT = "false";
    const [
      { request: httpRequest },
      { default: express },
      { bookRepository },
      { ratingRepository: backendRatingRepository },
      { createRatingRouter },
    ] = await Promise.all([
      import("node:http"),
      import("express"),
      import("../../apps/backend/src/repositories/book-repository.ts"),
      import("../../apps/backend/src/repositories/rating-repository.ts"),
      import("../../apps/backend/src/routes/rating-routes.ts"),
    ]);
    if (previousCloudContent === undefined) {
      delete process.env.ENABLE_CLOUD_CONTENT;
    } else {
      process.env.ENABLE_CLOUD_CONTENT = previousCloudContent;
    }

    backendRatingRepository.clear();
    const bookId = `e2e-rating-book-${Date.now()}`;
    await bookRepository.save({
      id: bookId,
      title: "Integration Book",
      author: "Author Name",
      ownerId: "publisher-1",
      description: "Approved book for end-to-end rating integration.",
      status: "approved",
      accessKey: `key-${bookId}`,
      shareableUrl: `/books/${bookId}`,
      fileUrl: "",
      fileType: "pdf",
      fileSizeBytes: 1024,
      categoryIds: [],
      genreIds: [],
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
      revision: 1,
    });

    const guard = (request, response, next) => {
      const authHeader = request.header("authorization");
      if (!authHeader) {
        response.status(401).json({
          success: false,
          error: { code: "AUTH_REQUIRED", message: "Authentication required." },
        });
        return;
      }
      if (authHeader === "Bearer restricted-token") {
        response.status(403).json({
          success: false,
          error: { code: "ACCOUNT_RESTRICTED", message: "Account is restricted." },
        });
        return;
      }
      const uid = authHeader === "Bearer token-reader-2" ? "reader-e2e-2" : "reader-e2e-1";
      const displayName = uid === "reader-e2e-2" ? "Reader Two" : "Dante E2E";
      response.locals.auth = { uid, role: "reader", displayName };
      next();
    };

    const app = express();
    app.use(express.json());
    app.use("/api/v1", createRatingRouter(guard));

    const server = await new Promise((resolvePromise) => {
      const instance = app.listen(0, "127.0.0.1", () => resolvePromise(instance));
    });

    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    const nodeHttpTransport = (url, init = {}) =>
      new Promise((resolvePromise, rejectPromise) => {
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
              const raw = Buffer.concat(chunks).toString("utf8");
              resolvePromise(
                new Response(raw, {
                  status: res.statusCode ?? 500,
                  headers: { "Content-Type": "application/json" },
                }),
              );
            });
          },
        );
        req.on("error", rejectPromise);
        if (bodyText) req.write(bodyText);
        req.end();
      });

    try {
      const reader1Service = createCloudRatingService(
        createCloudContentApi(createMockAuth("token-reader-1"), baseUrl, nodeHttpTransport),
        ratingRepository,
      );
      const reader2Service = createCloudRatingService(
        createCloudContentApi(createMockAuth("token-reader-2"), baseUrl, nodeHttpTransport),
        ratingRepository,
      );
      const restrictedService = createCloudRatingService(
        createCloudContentApi(createMockAuth("restricted-token"), baseUrl, nodeHttpTransport),
        ratingRepository,
      );

      // 1. Create rating by reader 1 through real backend HTTP server
      const created1 = await reader1Service.submitRating(
        bookId,
        { id: "reader-e2e-1", displayName: "Dante E2E" },
        { stars: 5 },
      );
      assert.equal(created1.success, true, JSON.stringify(created1));
      if (created1.success) {
        assert.equal(created1.data.revision, 1);
        assert.equal(created1.data.stars, 5);
      }

      // 2. Duplicate create blocked with DUPLICATE_RESOURCE from backend
      const dup = await reader1Service.submitRating(
        bookId,
        { id: "reader-e2e-1", displayName: "Dante E2E" },
        { stars: 3 },
      );
      assert.equal(dup.success, false);
      if (!dup.success) {
        assert.equal(dup.error.code, "DUPLICATE_RESOURCE");
      }

      // 3. Create rating by reader 2 and read live summary + list
      const created2 = await reader2Service.submitRating(
        bookId,
        { id: "reader-e2e-2", displayName: "Reader Two" },
        { stars: 4 },
      );
      assert.equal(created2.success, true);

      const listResult = await reader1Service.getBookRatings(bookId, "reader-e2e-1");
      assert.equal(listResult.success, true);
      if (listResult.success) {
        assert.equal(listResult.data.summary.count, 2);
        assert.equal(listResult.data.summary.average, 4.5);
        assert.equal(listResult.data.ratings.length, 2);
       const ownRating = listResult.data.ratings.find((r) => r.readerUid === "reader-e2e-1");
        assert.equal(ownRating?.stars, 5);
      }

      // 4. Stale revision update rejected by real backend with REVISION_CONFLICT
      const stale = await reader1Service.submitRating(
        bookId,
        { id: "reader-e2e-1", displayName: "Dante E2E" },
        { stars: 2, revision: 99 },
      );
      assert.equal(stale.success, false);
      if (!stale.success) {
        assert.equal(stale.error.code, "REVISION_CONFLICT");
        assert.equal(stale.error.serverRevision, 1);
      }

      // 5. Valid revision update + delete against real backend
      const updated = await reader1Service.submitRating(
        bookId,
        { id: "reader-e2e-1", displayName: "Dante E2E" },
        { stars: 4, revision: 1 },
      );
      assert.equal(updated.success, true);
      if (updated.success) {
        assert.equal(updated.data.revision, 2);
      }

      const removed = await reader1Service.deleteRating(bookId, "reader-e2e-1", { revision: 2 });
      assert.equal(removed.success, true);

      const afterDelete = await reader2Service.getBookRatings(bookId, "reader-e2e-2");
      assert.equal(afterDelete.success, true);
      if (afterDelete.success) {
        assert.equal(afterDelete.data.summary.count, 1);
        assert.equal(afterDelete.data.summary.average, 4);
      }

      // 6. Restricted account denied with ACCOUNT_RESTRICTED
      const restrictedAttempt = await restrictedService.submitRating(
        bookId,
        { id: "restricted-uid" },
        { stars: 5 },
      );
      assert.equal(restrictedAttempt.success, false);
      if (!restrictedAttempt.success) {
        assert.equal(restrictedAttempt.error.code, "ACCOUNT_RESTRICTED");
      }
    } finally {
      await new Promise((resolvePromise) => server.close(() => resolvePromise()));
      backendRatingRepository.clear();
    }
  });
});
