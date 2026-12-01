import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { accountFixture } from "./helpers/s3-auth-fixture.mjs";

process.env.ENABLE_CLOUD_CONTENT = "false";
process.env.ENABLE_CLOUD_PUBLISHER_APPLICATIONS = "false";
const [
  { bookRepository, BookStoreError },
  { favoriteRepository },
  { ratingRepository },
  { commentRepository },
  { publisherApplicationRepository },
  { favoriteRouter },
  { ratingRouter },
  { bookRouter },
  { publisherApplicationRouter },
  { accountSessionPolicy },
  { bookFileService },
] = await Promise.all([
  import("../../apps/backend/src/repositories/book-repository.ts"),
  import("../../apps/backend/src/repositories/favorite-repository.ts"),
  import("../../apps/backend/src/repositories/rating-repository.ts"),
  import("../../apps/backend/src/repositories/comment-repository.ts"),
  import("../../apps/backend/src/repositories/publisher-application-repository.ts"),
  import("../../apps/backend/src/routes/favorite-routes.ts"),
  import("../../apps/backend/src/routes/rating-routes.ts"),
  import("../../apps/backend/src/routes/book-routes.ts"),
  import("../../apps/backend/src/routes/publisher-application-routes.ts"),
  import("../../apps/backend/src/services/account-session-policy.ts"),
  import("../../apps/backend/src/services/book-file-service.ts"),
]);

const bookId = "s3-authorization-book";
let fixture;
beforeEach(async (t) => {
  fixture = await accountFixture(t);
  favoriteRepository.clear();
  ratingRepository.clear();
  await bookRepository.save({
    id: bookId, ownerId: "publisher", title: "Authorization", author: "Test publisher",
    status: "approved", categoryIds: [], genreIds: [], revision: 1,
    fileObjectPath: `books/${bookId}/file.pdf`, fileType: "pdf", fileSizeBytes: 1,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  });
});

function call(router, method, url, token, body = {}, headers = {}) {
  return new Promise((resolve, reject) => {
    const response = {
      statusCode: 200, locals: {},
      status(code) { this.statusCode = code; return this; },
      json(payload) { this.body = payload; resolve(this); return this; },
    };
    router.handle({ method, url, body, headers: { ...headers, ...(token ? { authorization: `Bearer ${token}` } : {}) } },
      response, (error) => reject(error ?? new Error("Route not handled")));
  });
}
const readerRoutes = [
  [favoriteRouter, "GET", "/favorites"],
  [favoriteRouter, "PUT", `/books/${bookId}/favorite`],
  [favoriteRouter, "DELETE", `/books/${bookId}/favorite`],
  [ratingRouter, "PUT", `/books/${bookId}/rating`],
  [ratingRouter, "DELETE", `/books/${bookId}/rating`],
  [publisherApplicationRouter, "POST", "/"],
  [publisherApplicationRouter, "GET", "/me"],
  [publisherApplicationRouter, "POST", "/other-application/withdraw"],
  [bookRouter, "POST", `/${bookId}/comments`],
];
const download = [bookRouter, "GET", `/${bookId}/file/download-url`];
async function snapshot() {
  return {
    favorites: await Promise.all(["alice", "bob"].map(uid => favoriteRepository.findByReaderId(uid))),
    ratings: await ratingRepository.findByBookId(bookId),
    summary: await ratingRepository.getSummary(bookId),
    comments: await commentRepository.findByBookId(bookId),
    applications: await Promise.all(["alice", "bob"].map(uid => publisherApplicationRepository.findByApplicant(uid))),
    book: await bookRepository.findById(bookId),
  };
}

for (const [token, status, code] of [
  [undefined, 401, "AUTH_REQUIRED"],
  ["invalid", 401, "AUTH_INVALID"],
  ["revoked", 401, "AUTH_INVALID"],
  ["expired", 401, "AUTH_INVALID"],
  ["disabled", 401, "AUTH_INVALID"],
  ["banned", 403, "ACCOUNT_RESTRICTED"],
  ["deleting", 403, "ACCOUNT_RESTRICTED"],
  ["provider-outage", 503, "AUTH_UNAVAILABLE"],
]) {
  test(`S3-AC-013 real route guards: ${token ?? "anonymous"} is denied without domain writes`, async () => {
    const before = await snapshot();
    for (const route of [...readerRoutes, download]) {
      const result = await call(...route, token, { stars: 5, revision: 1, content: "Injected", uid: "alice", role: "reader" },
        { "x-user-id": "alice", "x-user-role": "reader" });
      assert.equal(result.statusCode, status, `${route[1]} ${route[2]}`);
      assert.equal(result.body.error.code, code);
    }
    assert.deepEqual(await snapshot(), before);
  });
}

for (const role of ["publisher", "moderator"]) {
  test(`S3-AC-013 ${role} cannot perform reader-only actions or spoof its role`, async () => {
    const before = await snapshot();
    for (const route of readerRoutes) {
      const result = await call(...route, role, { uid: "alice", readerUid: "alice", role: "reader", stars: 5, content: "Hello" },
        { "x-user-role": "reader", "x-user-id": "alice" });
      assert.equal(result.statusCode, 403, `${route[1]} ${route[2]}`);
      assert.equal(result.body.error.code, "FORBIDDEN");
    }
    assert.deepEqual(await snapshot(), before);
  });
}

test("S3-AC-013 favorites and rating writes derive ownership only from the verified token", async () => {
  const spoof = { uid: "bob", readerUid: "bob", role: "moderator", stars: 4 };
  const headers = { "x-user-id": "bob", "x-user-role": "moderator", "x-user-display-name": "Spoofed" };
  const favorite = await call(favoriteRouter, "PUT", `/books/${bookId}/favorite`, "alice", spoof, headers);
  assert.equal(favorite.statusCode, 200);
  assert.equal(favorite.body.data.readerUid, "alice");
  const rating = await call(ratingRouter, "PUT", `/books/${bookId}/rating`, "alice", spoof, headers);
  assert.equal(rating.statusCode, 200);
  assert.equal(rating.body.data.readerUid, "alice");
  const original = await snapshot();
  assert.deepEqual((await call(favoriteRouter, "GET", "/favorites?uid=alice", "bob")).body.data, []);
  await call(favoriteRouter, "DELETE", `/books/${bookId}/favorite`, "bob", { uid: "alice" });
  const removed = await call(ratingRouter, "DELETE", `/books/${bookId}/rating`, "bob", { readerUid: "alice", revision: 1 });
  assert.equal(removed.statusCode, 404);
  assert.deepEqual(await snapshot(), original);
  // An attempted update from Bob can only create Bob's rating; Alice's record stays intact.
  const other = await call(ratingRouter, "PUT", `/books/${bookId}/rating`, "bob", { ...spoof, readerUid: "alice", revision: 1, stars: 1 });
  assert.equal(other.body.data.readerUid, "bob");
  assert.deepEqual(await ratingRepository.findByReaderAndBook("alice", bookId), rating.body.data);
  const listed = await call(ratingRouter, "GET", `/books/${bookId}/ratings`);
  assert.equal(listed.body.data.ratings.find(r => r.readerUid === "alice").readerDisplayName, "Verified alice");
});

test("S3-AC-013 comments use verified identity and application withdrawal enforces ownership", async () => {
  const comment = await call(bookRouter, "POST", `/${bookId}/comments`, "alice",
    { content: "Hello", uid: "bob", authorId: "bob", authorDisplayName: "Spoofed" }, { "x-user-display-name": "Spoofed" });
  assert.equal(comment.statusCode, 201);
  assert.equal(comment.body.data.authorId, "alice");
  assert.equal(comment.body.data.authorDisplayName, "Verified alice");
  const id = "s3-owned-application";
  await publisherApplicationRepository.save({ id, applicantUid: "alice", status: "pending", revision: 1 });
  const before = await publisherApplicationRepository.findById(id);
  const denied = await call(publisherApplicationRouter, "POST", `/${id}/withdraw`, "bob", { uid: "alice", revision: 1 });
  assert.equal(denied.statusCode, 403);
  assert.equal(denied.body.error.code, "FORBIDDEN");
  assert.deepEqual(await publisherApplicationRepository.findById(id), before);
});

test("S3-AC-013 session revocation and inactivity deny subsequent route access", async () => {
  await accountSessionPolicy.revoke("alice");
  for (const route of [...readerRoutes, download]) {
    const response = await call(...route, "alice", { stars: 5, revision: 1 });
    assert.equal(response.statusCode, 401);
    assert.equal(response.body.error.code, "AUTH_INVALID");
  }
  for (const [path, state] of fixture.data) {
    if (path.startsWith("authSessions/") && state.uid === "bob") {
      fixture.data.set(path, { ...state, lastActivityAt: Date.now() - 30 * 60 * 1000 });
    }
  }
  const expired = await call(favoriteRouter, "GET", "/favorites", "bob");
  assert.equal(expired.statusCode, 401);
  assert.equal(expired.body.error.code, "AUTH_INVALID");
});

for (const kind of ["ban", "deletion"]) {
  test(`S3-AC-013 ${kind} hides publisher books from favorites and ratings without deleting records`, async () => {
    await call(favoriteRouter, "PUT", `/books/${bookId}/favorite`, "alice");
    await call(ratingRouter, "PUT", `/books/${bookId}/rating`, "alice", { stars: 5 });
    const before = await snapshot();
    fixture.restrict("publisher", kind);
    assert.deepEqual((await call(favoriteRouter, "GET", "/favorites", "alice")).body.data, []);
    for (const [router, method, path, body] of [
      [favoriteRouter, "PUT", `/books/${bookId}/favorite`, {}],
      [ratingRouter, "PUT", `/books/${bookId}/rating`, { stars: 1, revision: 1 }],
      [ratingRouter, "GET", `/books/${bookId}/ratings`, {}],
      download,
    ]) {
      const response = await call(router, method, path, "alice", body);
      assert.equal(response.statusCode, 404);
    }
    assert.deepEqual(await snapshot(), before);
  });
  test(`S3-AC-013 ${kind} removes public rating display names while preserving aggregates`, async () => {
    await call(ratingRouter, "PUT", `/books/${bookId}/rating`, "alice", { stars: 5 });
    await call(ratingRouter, "PUT", `/books/${bookId}/rating`, "bob", { stars: 3 });
    fixture.restrict("alice", kind);
    const response = await call(ratingRouter, "GET", `/books/${bookId}/ratings`);
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.data.summary.count, 2);
    assert.equal(response.body.data.summary.average, 4);
    assert.equal("readerDisplayName" in response.body.data.ratings.find(r => r.readerUid === "alice"), false);
    assert.equal(response.body.data.ratings.find(r => r.readerUid === "bob").readerDisplayName, "Verified bob");
  });
}

test("S3-AC-013 domain storage failures return 503 STORAGE_UNAVAILABLE without writes", async (t) => {
  const before = await snapshot();
  const original = bookRepository.findById;
  const mocked = t.mock.method(bookRepository, "findById", async () => { throw new BookStoreError(); });
  for (const route of [readerRoutes[1], readerRoutes[3], [ratingRouter, "GET", `/books/${bookId}/ratings`], readerRoutes[0]]) {
    // Seed one favorite so list must read the book store too.
    await favoriteRepository.save({ id: `alice_${bookId}`, readerUid: "alice", bookId, createdAt: "2026-11-30" });
    const response = await call(...route, "alice", { stars: 5 });
    assert.equal(response.statusCode, 503);
    assert.equal(response.body.error.code, "STORAGE_UNAVAILABLE");
  }
  mocked.mock.restore();
  assert.equal(bookRepository.findById, original);
  await favoriteRepository.delete("alice", bookId);
  assert.deepEqual(await snapshot(), before);
});

test("S3-AC-013 visibility and auth state outages fail closed with explicit 503 errors", async () => {
  await call(ratingRouter, "PUT", `/books/${bookId}/rating`, "alice", { stars: 5 });
  const before = await snapshot();
  fixture.failStorage();
  const publicRead = await call(ratingRouter, "GET", `/books/${bookId}/ratings`);
  assert.equal(publicRead.statusCode, 503);
  assert.equal(publicRead.body.error.code, "VISIBILITY_UNAVAILABLE");
  const privateRead = await call(favoriteRouter, "GET", "/favorites", "alice");
  assert.equal(privateRead.statusCode, 503);
  assert.equal(privateRead.body.error.code, "AUTH_UNAVAILABLE");
  assert.deepEqual(await snapshot(), before);
});

test("S3-AC-013 downloads retain authenticated reader, publisher and moderator access", async (t) => {
  // Only the storage signer is replaced; download authorization and book visibility stay real.
  const storage = { async createSignedDownloadUrl() { return "https://storage.example.test/signed"; } };
  // The service's existing adapter is a TypeScript-private field, injectable in this JS fixture.
  const previous = bookFileService.storage;
  bookFileService.storage = storage;
  t.after(() => { bookFileService.storage = previous; });
  for (const role of ["alice", "publisher", "moderator"]) {
    const response = await call(...download, role);
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.data.downloadUrl, "https://storage.example.test/signed");
  }
});
