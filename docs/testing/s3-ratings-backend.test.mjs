import assert from "node:assert/strict";
import { test } from "node:test";
import { accountFixture } from "./helpers/s3-auth-fixture.mjs";

const previousCloudContent = process.env.ENABLE_CLOUD_CONTENT;
process.env.ENABLE_CLOUD_CONTENT = "false";
const [
  { BookRepository, bookRepository },
  { InMemoryRatingRepository, ratingRepository },
  { RatingService },
  { createRatingRouter },
] = await Promise.all([
  import("../../apps/backend/src/repositories/book-repository.ts"),
  import("../../apps/backend/src/repositories/rating-repository.ts"),
  import("../../apps/backend/src/services/rating-service.ts"),
  import("../../apps/backend/src/routes/rating-routes.ts"),
]);
if (previousCloudContent === undefined) {
  delete process.env.ENABLE_CLOUD_CONTENT;
} else {
  process.env.ENABLE_CLOUD_CONTENT = previousCloudContent;
}

function book(id, status = "approved") {
  return {
    id,
    title: "Test book",
    author: "Test author",
    ownerId: "publisher-1",
    description: "A test book",
    status,
    accessKey: `key-${id}`,
    shareableUrl: `/books/${id}`,
    fileUrl: "",
    fileType: "pdf",
    fileSizeBytes: 1,
    categoryIds: [],
    genreIds: [],
    createdAt: "2026-11-28T00:00:00.000Z",
    updatedAt: "2026-11-28T00:00:00.000Z",
    revision: 1,
  };
}

function readerGuard(readerUid, displayName) {
  return (_request, response, next) => {
    response.locals.auth = { uid: readerUid, role: "reader", displayName };
    next();
  };
}

function call(router, method, url, body) {
  return new Promise((resolve, reject) => {
    const response = {
      locals: {},
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(data) {
        this.body = data;
        resolve(this);
        return this;
      },
    };
    router.handle(
      { method, url, headers: {}, body },
      response,
      (error) => reject(error ?? new Error("Route not handled")),
    );
  });
}

test("in-memory rating repository stores deterministic IDs and returns defensive copies", async () => {
  const repository = new InMemoryRatingRepository();
  const rating = {
    id: "ignored",
    readerUid: "reader-a",
    bookId: "book-a",
    stars: 4,
    createdAt: "2026-11-28T00:00:00.000Z",
    updatedAt: "2026-11-28T00:00:00.000Z",
    revision: 1,
  };
  const saved = await repository.saveRating(rating);
  saved.stars = 1;
  assert.equal(saved.id, "reader-a_book-a");
  assert.equal((await repository.findByReaderAndBook("reader-a", "book-a")).stars, 4);

  const summary = {
    bookId: "book-a",
    count: 1,
    average: 4,
    updatedAt: "2026-11-28T00:00:00.000Z",
  };
  const savedSummary = await repository.saveSummary(summary);
  savedSummary.count = 10;
  assert.deepEqual(await repository.getSummary("book-a"), summary);
  assert.equal((await repository.findByBookId("book-a")).length, 1);
  assert.equal(await repository.deleteRating("reader-a", "book-a"), true);
  assert.equal(await repository.deleteRating("reader-a", "book-a"), false);
  repository.clear();
  assert.deepEqual(await repository.findByBookId("book-a"), []);
  assert.equal(await repository.getSummary("book-a"), null);
});

test("in-memory rating mutation IDs replay and reject conflicting reuse across books", async () => {
  const repository = new InMemoryRatingRepository();
  const books = new BookRepository();
  await books.save(book("rated"));
  await books.save(book("other"));
  const first = new RatingService(repository, books, async () => true);
  const second = new RatingService(repository, books, async () => true);
  const id = "e426c457-c996-460b-8de0-94c59aeb1001";
  const [created, replay] = await Promise.all([
    first.setRating("reader", "rated", { stars: 4, mutationId: id }),
    second.setRating("reader", "rated", { stars: 4, mutationId: id }),
  ]);
  assert.deepEqual(created, replay);
  await assert.rejects(second.setRating("reader", "other", { stars: 4, mutationId: id }), { code: "DUPLICATE_RESOURCE" });
  await assert.rejects(second.deleteRating("reader", "rated", { revision: 1, mutationId: id }), { code: "DUPLICATE_RESOURCE" });
  assert.equal((await second.setRating("other-reader", "other", { stars: 4, mutationId: id })).readerUid, "other-reader");
  repository.clear();
  assert.equal(await repository.findMutation("reader", id), null);
});

test("rating service validates, creates once, updates revisions, and maintains summaries", async () => {
  const repository = new InMemoryRatingRepository();
  const books = new BookRepository();
  const service = new RatingService(repository, books, async () => true);
  await books.save(book("rated"));
  await books.save(book("rejected", "rejected"));

  for (const stars of [0, 1.5, 6, "5"]) {
    await assert.rejects(
      service.setRating("reader", "rated", { stars }),
      (error) => error.code === "VALIDATION_ERROR" && error.field === "stars",
    );
  }
  await assert.rejects(
    service.setRating(" ", "rated", { stars: 4 }),
    (error) => error.code === "VALIDATION_ERROR",
  );
  await assert.rejects(
    service.setRating("reader", "rejected", { stars: 4 }),
    (error) => error.code === "NOT_FOUND",
  );

  const created = await service.setRating("reader-a", "rated", { stars: 4 }, "Reader A");
  assert.deepEqual(
    { id: created.id, revision: created.revision, stars: created.stars },
    { id: "reader-a_rated", revision: 1, stars: 4 },
  );
  await assert.rejects(
    service.setRating("reader-a", "rated", { stars: 3 }),
    (error) => error.code === "DUPLICATE_RESOURCE",
  );
  await assert.rejects(
    service.setRating("reader-a", "rated", { stars: 3, revision: 9 }),
    (error) =>
      error.code === "REVISION_CONFLICT" &&
      error.serverRevision === 1 &&
      error.serverValue.id === created.id,
  );

  const updated = await service.setRating(
    "reader-a",
    "rated",
    { stars: 5, revision: 1 },
    "Reader A",
  );
  assert.deepEqual(
    { createdAt: updated.createdAt, revision: updated.revision, stars: updated.stars },
    { createdAt: created.createdAt, revision: 2, stars: 5 },
  );
  await service.setRating("reader-b", "rated", { stars: 2 });
  const result = await service.getBookRatings("rated");
  assert.deepEqual(
    { count: result.summary.count, average: result.summary.average },
    { count: 2, average: 3.5 },
  );
  assert.equal(result.ratings.find((rating) => rating.readerUid === "reader-a").readerDisplayName, "Reader A");

  await assert.rejects(
    service.deleteRating("reader-a", "rated", { revision: 1 }),
    (error) => error.code === "REVISION_CONFLICT",
  );
  await assert.rejects(
    service.deleteRating("reader-a", "rated", {}),
    (error) => error.code === "VALIDATION_ERROR" && error.field === "revision",
  );
  assert.equal(await service.deleteRating("reader-a", "rated", { revision: 2 }), true);
  assert.deepEqual(
    (({ count, average }) => ({ count, average }))(await repository.getSummary("rated")),
    { count: 1, average: 2 },
  );
  assert.equal(await service.deleteRating("reader-b", "rated", { revision: 1 }), true);
  assert.deepEqual(
    (({ count, average }) => ({ count, average }))(await repository.getSummary("rated")),
    { count: 0, average: 0 },
  );
  await assert.rejects(
    service.deleteRating("reader-b", "rated", { revision: 1 }),
    (error) => error.code === "NOT_FOUND",
  );
});

test("concurrent rating mutations serialize summary recalculation", async () => {
  const repository = new InMemoryRatingRepository();
  const books = new BookRepository();
  const service = new RatingService(repository, books, async () => true);
  await books.save(book("concurrent"));

  await Promise.all(
    [1, 1, 2].map((stars, index) =>
      service.setRating(`reader-${index}`, "concurrent", { stars }),
    ),
  );
  const result = await service.getBookRatings("concurrent");
  assert.equal(result.summary.count, 3);
  assert.equal(result.summary.average, 1.33);
  assert.equal(result.ratings.length, 3);
});

test("rating routes use direct ApiResponse data and leave book ratings readable", async (t) => {
  await accountFixture(t);
  ratingRepository.clear();
  const bookId = `rating-route-${Date.now()}`;
  await bookRepository.save(book(bookId));

  const router = createRatingRouter(readerGuard("rating-reader", "Reader Name"));
  const created = await call(
    router,
    "PUT",
    `/books/${bookId}/rating`,
    { stars: 5 },
  );
  assert.equal(created.statusCode, 200);
  assert.deepEqual(created.body.data, {
    id: `rating-reader_${bookId}`,
    readerUid: "rating-reader",
    bookId,
    stars: 5,
    createdAt: created.body.data.createdAt,
    updatedAt: created.body.data.updatedAt,
    revision: 1,
  });
  assert.equal("rating" in created.body.data, false);

  const listed = await call(
    createRatingRouter(),
    "GET",
    `/books/${bookId}/ratings`,
  );
  assert.equal(listed.statusCode, 200);
  assert.equal(listed.body.data.summary.average, 5);
  assert.equal(listed.body.data.ratings[0].readerDisplayName, "Reader Name");
  assert.equal("data" in listed.body.data, false);

  const duplicate = await call(
    router,
    "PUT",
    `/books/${bookId}/rating`,
    { stars: 4 },
  );
  assert.equal(duplicate.statusCode, 409);
  assert.equal(duplicate.body.error.code, "DUPLICATE_RESOURCE");
  const invalidStars = await call(
    router,
    "PUT",
    `/books/${bookId}/rating`,
    { stars: 7 },
  );
  assert.equal(invalidStars.statusCode, 400);
  assert.deepEqual(invalidStars.body.error, {
    code: "VALIDATION_ERROR",
    message: "Rating must be an integer between 1 and 5.",
    field: "stars",
  });

  const conflict = await call(
    router,
    "PUT",
    `/books/${bookId}/rating`,
    { stars: 4, revision: 8 },
  );
  assert.equal(conflict.statusCode, 409);
  assert.equal(conflict.body.error.code, "REVISION_CONFLICT");
  assert.equal(conflict.body.data.serverRevision, 1);
  assert.equal(conflict.body.data.serverValue.id, `rating-reader_${bookId}`);

  const updated = await call(
    router,
    "PUT",
    `/books/${bookId}/rating`,
    { stars: 4, revision: 1 },
  );
  assert.equal(updated.body.data.revision, 2);

  const removed = await call(
    router,
    "DELETE",
    `/books/${bookId}/rating`,
    { revision: 2 },
  );
  assert.deepEqual(removed.body, {
    success: true,
    data: { removed: true },
  });
  const missing = await call(
    createRatingRouter(),
    "GET",
    "/books/no-such-book/ratings",
  );
  assert.equal(missing.statusCode, 404);
  assert.equal(missing.body.error.code, "NOT_FOUND");
  const mutationId = "e426c457-c996-460b-8de0-94c59aeb1001";
  const replayCreate = await call(router, "PUT", `/books/${bookId}/rating`, { stars: 2, mutationId });
  const replayAgain = await call(router, "PUT", `/books/${bookId}/rating`, { stars: 2, mutationId });
  assert.equal(replayCreate.statusCode, 200);
  assert.deepEqual(replayAgain.body, replayCreate.body);
  const reuse = await call(router, "PUT", `/books/${bookId}/rating`, { stars: 3, mutationId });
  assert.equal(reuse.statusCode, 409);
  assert.equal(reuse.body.error.code, "DUPLICATE_RESOURCE");
  const invalidId = await call(router, "PUT", `/books/${bookId}/rating`, { stars: 3, mutationId: "bad" });
  assert.equal(invalidId.statusCode, 400);
  assert.equal(invalidId.body.error.field, "mutationId");
  ratingRepository.clear();
});
