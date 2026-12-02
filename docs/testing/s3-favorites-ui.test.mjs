/**
 * S3-T03 — Favorites API, reader UI and read-only IndexedDB cache.
 * Covers US-REA-008 and SPEC-003-CONTRACTS sections 1, 3, 8 and 9.
 * Run: npm exec -- tsx --tsconfig apps/frontend/tsconfig.json --test docs/testing/s3-favorites-ui.test.mjs
 */
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { beforeEach, describe, test } from "node:test";
import { createElement as element, Fragment } from "react";
import { act, create } from "react-test-renderer";
import "fake-indexeddb/auto";

import App from "../../apps/frontend/src/App.tsx";
import { FavoriteButton } from "../../apps/frontend/src/components/FavoriteButton.tsx";
import { listApprovedBooksForFavorites, useFavorites } from "../../apps/frontend/src/hooks/useFavorites.ts";
import MyFavoritesPage from "../../apps/frontend/src/pages/MyFavoritesPage.tsx";
import {
  clearFavoriteCache,
  getFavoriteCache,
  saveFavoriteCache,
} from "../../apps/frontend/src/repositories/favorite-cache.ts";
import { authService } from "../../apps/frontend/src/services/auth-service.ts";
import { bookService } from "../../apps/frontend/src/services/book-service.ts";
import { createCloudContentApi } from "../../apps/frontend/src/services/cloud-content-api.ts";
import { createFavoriteService, favoriteService } from "../../apps/frontend/src/services/favorite-service.ts";
import { commentService } from "../../apps/frontend/src/services/comment-service.ts";
import { publisherApplicationService } from "../../apps/frontend/src/services/publisher-application-service.ts";
import { ratingService } from "../../apps/frontend/src/services/rating-service.ts";
import { AuthError } from "../../apps/frontend/src/types/auth.ts";

const reader = "reader-a";
const otherReader = "reader-b";
const savedAt = "2026-11-30T10:00:00.000Z";
const orbit = { id: "orbit", title: "Orbit", author: "Ada Author" };
const archive = { id: "archive", title: "Archive", author: "Ellis Writer" };

function favorite(bookId, readerUid = reader) {
  return { id: readerUid + "_" + bookId, readerUid, bookId, createdAt: savedAt };
}

function snapshot(books, readerUid = reader) {
  return { readerUid, savedAt, books };
}

function approvedBook(book) {
  return {
    ...book, status: "approved", createdAt: savedAt, ownerId: "publisher-uid", ownerDisplayName: "Publisher",
    categoryId: "", genreId: "",
  };
}

function success(data) {
  return Response.json({ success: true, data });
}

function failure(status, code, message = code) {
  return Response.json({ success: false, error: { code, message } }, { status });
}

function deferred() {
  let resolve;
  const promise = new Promise((finish) => { resolve = finish; });
  return { promise, resolve };
}

function createApiFixture() {
  const calls = [];
  const fixture = {
    readerUid: reader,
    role: "reader",
    sessionError: null,
    respond: () => success([]),
  };
  const auth = {
    async getCurrentSession() {
      if (fixture.sessionError) throw fixture.sessionError;
      return fixture.readerUid ? {
        user: { id: fixture.readerUid, displayName: fixture.readerUid, role: fixture.role },
        authenticatedAt: savedAt,
      } : null;
    },
    getAccessToken: () => fixture.readerUid,
  };
  const api = createCloudContentApi(auth, "https://api.example.test/", async (url, init) => {
    const request = { path: new URL(url).pathname, ...init };
    calls.push(request);
    return fixture.respond(request);
  });

  return { fixture, auth, calls, service: createFavoriteService(api) };
}

function installBrowserFixture(t, api, { online = true } = {}) {
  const browserWindow = new EventTarget();
  const navigatorState = { onLine: online };
  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const renderers = [];
  Object.defineProperty(globalThis, "window", { configurable: true, value: browserWindow });
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: navigatorState });

  for (const method of ["listFavorites", "addFavorite", "removeFavorite"]) {
    t.mock.method(favoriteService, method, api.service[method]);
  }
  t.after(async () => {
    await act(async () => { for (const renderer of renderers) renderer.unmount(); });
    if (windowDescriptor) Object.defineProperty(globalThis, "window", windowDescriptor);
    else delete globalThis.window;
    if (navigatorDescriptor) Object.defineProperty(globalThis, "navigator", navigatorDescriptor);
    else delete globalThis.navigator;
  });

  return {
    async render(node, options) {
      let renderer;
      await act(async () => { renderer = create(node, options); });
      renderers.push(renderer);
      return renderer;
    },
    async setOnline(value) {
      await act(async () => {
        navigatorState.onLine = value;
        browserWindow.dispatchEvent(new Event(value ? "online" : "offline"));
      });
    },
  };
}

function FavoritesWorkspace({ readerUid, onOpenBook = () => {} }) {
  const favorites = useFavorites(readerUid);
  return element(Fragment, null,
    element(FavoriteButton, { book: orbit, favorites }),
    element(MyFavoritesPage, { favorites, onOpenBook }),
  );
}

function findButton(root, label) {
  return root.findAllByType("button").find(({ props }) =>
    props["aria-label"] === label || props.children === label
  );
}

function click(root, label) {
  const button = findButton(root, label);
  assert.ok(button, "Expected button: " + label);
  assert.equal(Boolean(button.props.disabled), false, "Expected an enabled button: " + label);
  button.props.onClick();
}

function visibleText(renderer) {
  function textContent(node) {
    if (Array.isArray(node)) return node.map(textContent).join("");
    if (typeof node === "string") return node;
    return node?.children ? textContent(node.children) : "";
  }
  return textContent(renderer.toJSON());
}

async function waitFor(assertion) {
  const deadline = Date.now() + 3000;
  for (;;) {
    try { return await assertion(); }
    catch (error) {
      if (Date.now() >= deadline) throw error;
      // IndexedDB events can require more than one React act flush.
      await act(async () => { await delay(5); });
    }
  }
}

async function accessRawCache(mode, operation) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open("LibraryFlowFavoriteCache");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction("favoritesByReader", mode);
      const request = operation(transaction.objectStore("favoritesByReader"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

describe("S3-T03 favorites API", () => {
  test("lists favorites and uses the same authenticated contract for add and remove", async () => {
    const { fixture, calls, service } = createApiFixture();
    const bookId = "book/1 space";
    const record = favorite(bookId);
    fixture.respond = ({ method }) =>
      success(method === "GET" ? [record] : method === "PUT" ? record : { removed: true });

    assert.deepEqual(await service.listFavorites(reader), { success: true, data: [record] });
    assert.deepEqual(await service.addFavorite(bookId, reader), { success: true, data: record });
    assert.deepEqual(await service.removeFavorite(bookId, reader), { success: true, data: { removed: true } });
    assert.deepEqual(calls.map(({ method, path }) => [method, path]), [
      ["GET", "/api/v1/favorites"],
      ["PUT", "/api/v1/books/book%2F1%20space/favorite"],
      ["DELETE", "/api/v1/books/book%2F1%20space/favorite"],
    ]);
    for (const request of calls) {
      assert.deepEqual(request.headers, { Authorization: "Bearer " + reader });
      assert.equal(request.cache, "no-store");
      assert.equal(request.body, undefined);
    }
  });

  test("blocks signed-out, changed-UID and non-reader sessions before sending a request", async () => {
    const { fixture, calls, service } = createApiFixture();
    fixture.readerUid = null;
    assert.equal((await service.listFavorites(reader)).error.code, "AUTH_REQUIRED");

    fixture.readerUid = otherReader;
    assert.equal((await service.addFavorite(orbit.id, reader)).error.code, "AUTH_REQUIRED");
    assert.equal((await service.removeFavorite(orbit.id, reader)).error.code, "AUTH_REQUIRED");
    fixture.readerUid = reader;
    fixture.role = "publisher";
    assert.equal((await service.removeFavorite(orbit.id, reader)).error.code, "FORBIDDEN");
    assert.deepEqual(calls, []);
  });

  test("preserves the error code and message for 401, 403 and 404 responses", async () => {
    const { fixture, service } = createApiFixture();
    const errors = [
      [401, "AUTH_INVALID", "Sign in again."],
      [403, "FORBIDDEN", "Only readers can use favorites."],
      [403, "ACCOUNT_RESTRICTED", "Account restricted."],
      [404, "NOT_FOUND", "Book no longer available."],
    ];
    for (const [status, code, message] of errors) {
      fixture.respond = () => failure(status, code, message);
      assert.deepEqual(await service.addFavorite(orbit.id, reader), { success: false, error: { code, message } });
    }
  });

  test("distinguishes content connection failures from authentication connection failures", async () => {
    const { fixture, calls, service } = createApiFixture();
    fixture.respond = () => { throw new TypeError("Failed to fetch"); };
    assert.equal((await service.listFavorites(reader)).error.code, "SERVICE_UNAVAILABLE");
    fixture.sessionError = new AuthError("AUTH_UNAVAILABLE", "Cannot connect to the authentication server.");
    assert.equal((await service.listFavorites(reader)).error.code, "AUTH_UNAVAILABLE");
    fixture.sessionError = Object.assign(new Error("SDK network error"), { code: "auth/network-request-failed" });
    assert.equal((await service.listFavorites(reader)).error.code, "AUTH_UNAVAILABLE");
    assert.equal(calls.length, 1);
  });
});

describe("S3-T03 IndexedDB and reader UI", () => {
  beforeEach(async () => {
    await clearFavoriteCache(reader);
    await clearFavoriteCache(otherReader);
  });

  test("saves and reads minimal snapshots independently for each reader UID", async () => {
    await saveFavoriteCache({
      ...snapshot([{ ...orbit, accessKey: "private" }]),
      token: "private",
    });
    await saveFavoriteCache(snapshot([archive], otherReader));
    assert.deepEqual(await accessRawCache("readonly", (store) => store.get(reader)), snapshot([orbit]));
    assert.deepEqual(await getFavoriteCache(reader), snapshot([orbit]));
    assert.deepEqual(await getFavoriteCache(otherReader), snapshot([archive], otherReader));
    assert.equal(await getFavoriteCache("unknown-reader"), null);
  });

  test("rejects invalid writes and ignores corrupt records recovered from IndexedDB", async () => {
    const malformed = [
      { ...snapshot([orbit]), savedAt: "not a date" },
      { ...snapshot([orbit]), books: [{ ...orbit, author: 42 }] },
      { ...snapshot([orbit]), books: [{ ...orbit, id: " " }] },
      { ...snapshot([orbit]), books: null },
      snapshot([orbit, orbit]),
    ];
    for (const record of malformed) {
      await assert.rejects(saveFavoriteCache(record), /Invalid favorites snapshot/);
      await accessRawCache("readwrite", (store) => store.put(record));
      assert.equal(await getFavoriteCache(reader), null);
    }
  });

  test("clearing one UID runs after an earlier save and leaves the other UID untouched", async () => {
    await saveFavoriteCache(snapshot([archive], otherReader));
    const save = saveFavoriteCache(snapshot([orbit]));
    const clear = clearFavoriteCache(reader);
    await Promise.all([save, clear]);
    assert.equal(await getFavoriteCache(reader), null);
    assert.deepEqual(await getFavoriteCache(otherReader), snapshot([archive], otherReader));
  });

  test("lists only available favorites, shares an in-flight catalog read and opens the public book", async (t) => {
    const api = createApiFixture();
    api.fixture.respond = () => success([
      favorite(orbit.id), favorite("missing"), favorite("rejected"),
    ]);
    const browser = installBrowserFixture(t, api);
    const loadingCatalog = deferred();
    const publicBooks = t.mock.method(bookService, "listApprovedBooks", () => loadingCatalog.promise);
    const onOpenBook = t.mock.fn();
    const renderer = await browser.render(element(FavoritesWorkspace, { readerUid: reader, onOpenBook }));

    assert.match(visibleText(renderer), /Loading favorites/);
    const activeCatalogRead = listApprovedBooksForFavorites();
    assert.equal(listApprovedBooksForFavorites(), activeCatalogRead);
    assert.equal(publicBooks.mock.callCount(), 1);
    assert.equal(api.calls.filter(({ method }) => method === "GET").length, 1);

    await act(async () => {
      loadingCatalog.resolve([
        approvedBook(orbit), approvedBook(archive),
        { ...approvedBook({ id: "rejected", title: "Rejected book", author: "Reader" }), status: "rejected" },
      ]);
      await activeCatalogRead;
    });
    assert.match(visibleText(renderer), /Author: Ada Author/);
    assert.doesNotMatch(visibleText(renderer), /Archive|Rejected book|missing/);
    const open = findButton(renderer.root, "View details for Orbit");
    assert.ok(open);
    open.props.onClick();
    assert.equal(onOpenBook.mock.callCount(), 1);
    assert.deepEqual(onOpenBook.mock.calls[0].arguments, [orbit.id]);
    assert.deepEqual((await getFavoriteCache(reader)).books, [orbit]);
  });

  test("confirms add and remove before changing the shared list and blocks duplicate requests", async (t) => {
    const api = createApiFixture();
    const browser = installBrowserFixture(t, api);
    t.mock.method(bookService, "listApprovedBooks", async () => [approvedBook(orbit)]);
    const add = deferred();
    const remove = deferred();
    api.fixture.respond = ({ method }) =>
      method === "GET" ? success([]) : method === "PUT" ? add.promise : remove.promise;
    const renderer = await browser.render(element(FavoritesWorkspace, { readerUid: reader }));

    await waitFor(() => assert.ok(findButton(renderer.root, "Add to favorites Orbit")));
    const firstClick = findButton(renderer.root, "Add to favorites Orbit").props.onClick;
    await act(async () => { firstClick(); firstClick(); });
    assert.equal(findButton(renderer.root, "Adding... Orbit").props.disabled, true);
    assert.equal(api.calls.filter(({ method }) => method === "PUT").length, 1);
    assert.match(visibleText(renderer), /You have no available favorites yet/);
    assert.deepEqual((await getFavoriteCache(reader)).books, []);

    await act(async () => { add.resolve(success(favorite(orbit.id))); });
    assert.equal(findButton(renderer.root, "Remove from favorites Orbit").props.disabled, false);
    assert.match(visibleText(renderer), /Author: Ada Author/);
    assert.deepEqual((await getFavoriteCache(reader)).books, [orbit]);

    const removeClick = findButton(renderer.root, "Remove from favorites Orbit").props.onClick;
    await act(async () => { removeClick(); removeClick(); });
    assert.equal(findButton(renderer.root, "Removing... Orbit").props.disabled, true);
    assert.match(visibleText(renderer), /Author: Ada Author/);
    assert.deepEqual((await getFavoriteCache(reader)).books, [orbit]);
    await act(async () => { remove.resolve(success({ removed: true })); });
    assert.match(visibleText(renderer), /You have no available favorites yet/);
    assert.deepEqual((await getFavoriteCache(reader)).books, []);
    assert.equal(api.calls.filter(({ method }) => method === "DELETE").length, 1);
  });

  test("shows a book-not-found error without saving it and allows another attempt", async (t) => {
    const api = createApiFixture();
    const browser = installBrowserFixture(t, api);
    t.mock.method(bookService, "listApprovedBooks", async () => [approvedBook(orbit)]);
    api.fixture.respond = ({ method }) => method === "GET"
      ? success([])
      : failure(404, "NOT_FOUND", "Book unavailable.");
    const renderer = await browser.render(element(FavoritesWorkspace, { readerUid: reader }));
    await act(async () => click(renderer.root, "Add to favorites Orbit"));

    assert.match(visibleText(renderer), /This book is no longer available/);
    assert.match(visibleText(renderer), /You have no available favorites yet/);
    assert.deepEqual((await getFavoriteCache(reader)).books, []);
    api.fixture.respond = () => success(favorite(orbit.id));
    await act(async () => click(renderer.root, "Add to favorites Orbit"));
    assert.match(visibleText(renderer), /Author: Ada Author/);
  });

  test("retries a failed list and renders the confirmed data", async (t) => {
    const api = createApiFixture();
    const browser = installBrowserFixture(t, api);
    t.mock.method(bookService, "listApprovedBooks", async () => [approvedBook(orbit)]);
    api.fixture.respond = () => failure(500, "INTERNAL_ERROR");
    const renderer = await browser.render(element(FavoritesWorkspace, { readerUid: reader }));
    assert.ok(renderer.root.findByProps({ role: "alert" }));
    assert.match(visibleText(renderer), /Could not load your favorites. Try again/);

    api.fixture.respond = () => success([favorite(orbit.id)]);
    await act(async () => click(renderer.root, "Retry favorites"));
    assert.match(visibleText(renderer), /Author: Ada Author/);
    assert.equal(api.calls.length, 2);
  });

  for (const [status, code, message] of [
    [401, "AUTH_INVALID", /Sign in again/],
    [403, "ACCOUNT_RESTRICTED", /This account is restricted/],
  ]) {
    test("clears private cached data after " + status + " and prevents offline fallback", async (t) => {
      await saveFavoriteCache(snapshot([orbit]));
      const api = createApiFixture();
      const browser = installBrowserFixture(t, api);
      t.mock.method(bookService, "listApprovedBooks", async () => [approvedBook(orbit)]);
      api.fixture.respond = () => failure(status, code);
      const renderer = await browser.render(element(FavoritesWorkspace, { readerUid: reader }));
      assert.match(visibleText(renderer), message);
      assert.doesNotMatch(visibleText(renderer), /Author: Ada Author/);
      assert.equal(await getFavoriteCache(reader), null);

      await browser.setOnline(false);
      assert.match(visibleText(renderer), message);
      assert.doesNotMatch(visibleText(renderer), /Showing last saved copy/);
    });
  }

  test("loads only the current UID's offline copy and replaces it with available favorites on reconnect", async (t) => {
    await saveFavoriteCache(snapshot([orbit]));
    await saveFavoriteCache(snapshot([{ id: "private", title: "Other reader book", author: "Other Author" }], otherReader));
    const api = createApiFixture();
    const browser = installBrowserFixture(t, api, { online: false });
    const publicBooks = t.mock.method(bookService, "listApprovedBooks", async () => [approvedBook(archive)]);
    api.fixture.respond = () => success([favorite(orbit.id), favorite(archive.id)]);
    const renderer = await browser.render(element(FavoritesWorkspace, { readerUid: reader }));

    await waitFor(() => assert.match(visibleText(renderer), /Showing last saved copy/));
    const offlinePage = renderer.root.findByType(MyFavoritesPage);
    assert.match(visibleText(renderer), /Author: Ada Author/);
    assert.doesNotMatch(visibleText(renderer), /Other reader book/);
    assert.equal(offlinePage.findByType("time").props.dateTime, savedAt);
    assert.equal(findButton(offlinePage, "View details for Orbit"), undefined);
    assert.equal(findButton(offlinePage, "Remove from favorites Orbit"), undefined);
    assert.equal(findButton(renderer.root, "Remove from favorites Orbit").props.disabled, true);
    await act(async () => findButton(renderer.root, "Remove from favorites Orbit").props.onClick());
    assert.deepEqual(api.calls, []);
    assert.equal(publicBooks.mock.callCount(), 0);

    await browser.setOnline(true);
    assert.ok(findButton(offlinePage, "View details for Archive"));
    assert.doesNotMatch(visibleText(renderer), /Author: Ada Author|Showing last saved copy/);
    assert.deepEqual(api.calls.map(({ method }) => method), ["GET"]);
    assert.deepEqual((await getFavoriteCache(reader)).books, [archive]);
  });

  test("keeps a failed write unconfirmed and refreshes without replaying it", async (t) => {
    const api = createApiFixture();
    const browser = installBrowserFixture(t, api);
    t.mock.method(bookService, "listApprovedBooks", async () => [approvedBook(orbit)]);
    api.fixture.respond = ({ method }) => {
      if (method === "PUT") throw new TypeError("Failed to fetch");
      return success([]);
    };
    const renderer = await browser.render(element(FavoritesWorkspace, { readerUid: reader }));
    await act(async () => click(renderer.root, "Add to favorites Orbit"));
    assert.match(visibleText(renderer), /The change could not be confirmed/);
    assert.doesNotMatch(visibleText(renderer), /Author: Ada Author/);
    assert.deepEqual((await getFavoriteCache(reader)).books, []);

    await browser.setOnline(false);
    await browser.setOnline(true);
    assert.match(visibleText(renderer), /You have no available favorites yet/);
    assert.deepEqual(api.calls.map(({ method }) => method), ["GET", "PUT", "GET"]);
  });

  test("discards a delayed mutation and its cache write after switching readers", async (t) => {
    const api = createApiFixture();
    const browser = installBrowserFixture(t, api);
    t.mock.method(bookService, "listApprovedBooks", async () => [approvedBook(orbit), approvedBook(archive)]);
    const pending = deferred();
    api.fixture.respond = ({ method, headers }) => {
      if (method === "PUT") return pending.promise;
      return success(headers.Authorization === "Bearer " + otherReader ? [favorite(archive.id, otherReader)] : []);
    };
    const renderer = await browser.render(element(FavoritesWorkspace, { readerUid: reader }));
    await act(async () => click(renderer.root, "Add to favorites Orbit"));
    assert.equal(findButton(renderer.root, "Adding... Orbit").props.disabled, true);
    assert.deepEqual((await getFavoriteCache(reader)).books, []);

    api.fixture.readerUid = otherReader;
    await act(async () => { renderer.update(element(FavoritesWorkspace, { readerUid: otherReader })); });
    assert.match(visibleText(renderer), /Author: Ellis Writer/);
    await act(async () => { pending.resolve(success(favorite(orbit.id))); });
    assert.doesNotMatch(visibleText(renderer), /Author: Ada Author/);
    assert.equal(await getFavoriteCache(reader), null);
    assert.deepEqual((await getFavoriteCache(otherReader)).books, [archive]);
  });

  test("does not publish or cache a delayed list from a previous reader", async (t) => {
    const api = createApiFixture();
    const browser = installBrowserFixture(t, api);
    t.mock.method(bookService, "listApprovedBooks", async () => [approvedBook(orbit), approvedBook(archive)]);
    const pending = deferred();
    api.fixture.respond = ({ headers }) => headers.Authorization === "Bearer " + reader
      ? pending.promise
      : success([favorite(archive.id, otherReader)]);
    const renderer = await browser.render(element(FavoritesWorkspace, { readerUid: reader }));
    assert.match(visibleText(renderer), /Loading favorites/);
    assert.equal(api.calls[0].headers.Authorization, "Bearer " + reader);

    api.fixture.readerUid = otherReader;
    await act(async () => { renderer.update(element(FavoritesWorkspace, { readerUid: otherReader })); });
    assert.match(visibleText(renderer), /Author: Ellis Writer/);
    await act(async () => { pending.resolve(success([favorite(orbit.id)])); });
    assert.doesNotMatch(visibleText(renderer), /Author: Ada Author/);
    assert.equal(await getFavoriteCache(reader), null);
    assert.deepEqual((await getFavoriteCache(otherReader)).books, [archive]);
  });

  test("log out in the app clears the reader cache and hides private navigation", async (t) => {
    const api = createApiFixture();
    api.fixture.respond = () => success([favorite(orbit.id)]);
    const browser = installBrowserFixture(t, api);
    t.mock.method(bookService, "listApprovedBooks", async () => [approvedBook(orbit)]);
    t.mock.method(authService, "getCurrentSession", api.auth.getCurrentSession);
    const logout = t.mock.method(authService, "logout", async () => { api.fixture.readerUid = null; });
    const renderer = await browser.render(element(App));

    await waitFor(() => assert.ok(findButton(renderer.root, "My Favorites")));
    await act(async () => click(renderer.root, "My Favorites"));
    await waitFor(() => assert.ok(findButton(renderer.root, "View details for Orbit")));
    assert.deepEqual((await getFavoriteCache(reader)).books, [orbit]);
    await act(async () => click(renderer.root, "Log out"));
    assert.equal(logout.mock.callCount(), 1);
    assert.equal(await getFavoriteCache(reader), null);
    assert.equal(findButton(renderer.root, "My Favorites"), undefined);
    assert.doesNotMatch(visibleText(renderer), /Author: Ada Author/);
    assert.ok(findButton(renderer.root, "Browse catalog without signing in"));
  });
});

describe("Catalog access for publisher and moderator accounts", () => {
  for (const role of ["moderator", "publisher", "reader"]) {
    test(`${role} can browse approved books with appropriate comment controls`, async (t) => {
      const api = createApiFixture();
      const browser = installBrowserFixture(t, api);
      const user = { id: `${role}-1`, displayName: role, email: `${role}@example.test`, role };
      t.mock.method(authService, "getCurrentSession", async () => ({ user, authenticatedAt: savedAt }));
      t.mock.method(authService, "logout", async () => {});
      t.mock.method(bookService, "listApprovedBooks", async () => [{
        ...approvedBook(orbit), description: "An approved book", fileFormat: "pdf", fileSizeBytes: 123,
      }]);
      t.mock.method(bookService, "listPendingBooks", async () => []);
      t.mock.method(bookService, "listPublisherBooks", async () => []);
      t.mock.method(commentService, "listAllForModeration", async () => []);
      t.mock.method(publisherApplicationService, "listPendingApplications", async () => ({ success: true, data: [] }));
      t.mock.method(commentService, "listBookComments", async () => [{
        id: "comment-1", bookId: orbit.id, content: "Visible review", authorId: "reader-2",
        authorDisplayName: "Reader", createdAt: savedAt, isDeleted: false,
      }]);
      t.mock.method(ratingService, "getBookRatings", async (bookId) => ({
        success: true, data: {
          summary: { bookId, count: 0, average: 0, updatedAt: savedAt },
          ratings: [], fromCache: false, pendingMutation: null,
        },
      }));
      const renderer = await browser.render(element(App));
      if (role === "moderator") {
        assert.match(visibleText(renderer), /Moderation workspace/);
        assert.doesNotMatch(visibleText(renderer), /Book catalog/);
        await act(async () => click(renderer.root, "Browse catalog"));
      }
      await waitFor(() => assert.ok(findButton(renderer.root, "View details for Orbit")));
      assert.match(visibleText(renderer), /Book catalog/);
      await act(async () => click(renderer.root, "View details for Orbit"));
      await waitFor(() => assert.match(visibleText(renderer), /Visible review/));
      assert.equal(Boolean(findButton(renderer.root, "Post")), role === "reader");
      assert.equal(Boolean(findButton(renderer.root, "My Favorites")), role === "reader");
      assert.equal(renderer.root.findAllByProps({ role: "radiogroup" }).length, role === "reader" ? 1 : 0);
      assert.equal(Boolean(findButton(renderer.root, "Delete comment by Reader")), role === "moderator");
      assert.equal(Boolean(findButton(renderer.root, "Revoke publisher access for Orbit")), role === "moderator");
      if (role === "moderator") {
        await act(async () => click(renderer.root, "Back to moderation"));
        assert.match(visibleText(renderer), /Moderation workspace/);
        assert.doesNotMatch(visibleText(renderer), /Book catalog/);
        await act(async () => click(renderer.root, "Browse catalog"));
        await act(async () => click(renderer.root, "Log out"));
        assert.ok(findButton(renderer.root, "Browse catalog without signing in"));
        assert.equal(findButton(renderer.root, "Back to moderation"), undefined);
      }
      if (role === "publisher") {
        await act(async () => click(renderer.root, "My publications"));
        assert.match(visibleText(renderer), /My Published & Submitted Books/);
        await act(async () => click(renderer.root, "Back to catalog"));
        assert.match(visibleText(renderer), /Book catalog/);
      }
    });
  }

  test("catalog comment load failures are visible instead of appearing empty", async (t) => {
    const api = createApiFixture();
    const browser = installBrowserFixture(t, api);
    const user = { id: "publisher-1", displayName: "Publisher", role: "publisher" };
    t.mock.method(authService, "getCurrentSession", async () => ({ user, authenticatedAt: savedAt }));
    t.mock.method(bookService, "listApprovedBooks", async () => [{
      ...approvedBook(orbit), description: "An approved book", fileFormat: "pdf", fileSizeBytes: 123,
    }]);
    t.mock.method(commentService, "listBookComments", async () => { throw new Error("offline"); });
    t.mock.method(ratingService, "getBookRatings", async (bookId) => ({
      success: true, data: {
        summary: { bookId, count: 0, average: 0, updatedAt: savedAt },
        ratings: [], fromCache: false, pendingMutation: null,
      },
    }));
    const renderer = await browser.render(element(App));
    await waitFor(() => assert.ok(findButton(renderer.root, "View details for Orbit")));
    await act(async () => click(renderer.root, "View details for Orbit"));
    await waitFor(() => assert.match(visibleText(renderer), /Could not load comments/));
    assert.doesNotMatch(visibleText(renderer), /No comments yet/);
  });

  test("moderator confirms a reason, handles failure and removes only the chosen comment", async (t) => {
    const api = createApiFixture();
    const browser = installBrowserFixture(t, api);
    const moderator = { id: "moderator-1", displayName: "Moderator", role: "moderator" };
    t.mock.method(authService, "getCurrentSession", async () => ({ user: moderator, authenticatedAt: savedAt }));
    t.mock.method(bookService, "listApprovedBooks", async () => [{
      ...approvedBook(orbit), description: "An approved book", fileFormat: "pdf", fileSizeBytes: 123,
    }]);
    t.mock.method(bookService, "listPendingBooks", async () => []);
    t.mock.method(commentService, "listAllForModeration", async () => []);
    t.mock.method(publisherApplicationService, "listPendingApplications", async () => ({ success: true, data: [] }));
    t.mock.method(commentService, "listBookComments", async () => [
      { id: "comment-1", bookId: orbit.id, content: "First comment", authorId: "reader-1", authorDisplayName: "First", createdAt: savedAt, isDeleted: false },
      { id: "comment-2", bookId: orbit.id, content: "Second comment", authorId: "reader-2", authorDisplayName: "Second", createdAt: savedAt, isDeleted: false },
    ]);
    t.mock.method(ratingService, "getBookRatings", async (bookId) => ({
      success: true, data: {
        summary: { bookId, count: 0, average: 0, updatedAt: savedAt },
        ratings: [], fromCache: false, pendingMutation: null,
      },
    }));
    const pending = deferred();
    const remove = t.mock.method(commentService, "moderateComment", async () => pending.promise);
    const renderer = await browser.render(element(App), {
      createNodeMock: (node) => node.type === "dialog" ? {
        open: false, showModal() { this.open = true; }, close() { this.open = false; },
      } : null,
    });
    await act(async () => click(renderer.root, "Browse catalog"));
    await waitFor(() => assert.ok(findButton(renderer.root, "View details for Orbit")));
    await act(async () => click(renderer.root, "View details for Orbit"));
    await waitFor(() => assert.ok(findButton(renderer.root, "Delete comment by First")));
    await act(async () => click(renderer.root, "Delete comment by First"));
    assert.match(visibleText(renderer), /Delete this comment\?/);
    await act(async () => click(renderer.root, "Cancel"));
    assert.equal(remove.mock.callCount(), 0);
    assert.match(visibleText(renderer), /First comment/);

    await act(async () => click(renderer.root, "Delete comment by First"));
    let escapePrevented = false;
    await act(async () => renderer.root.findByType("dialog").props.onCancel({ preventDefault() { escapePrevented = true; } }));
    assert.equal(escapePrevented, true);
    assert.equal(renderer.root.findAllByType("dialog").length, 0);
    assert.equal(remove.mock.callCount(), 0);
    await act(async () => click(renderer.root, "Delete comment by First"));
    await act(async () => renderer.root.findByType("form").props.onSubmit({ preventDefault() {} }));
    assert.equal(remove.mock.callCount(), 0);
    assert.match(visibleText(renderer), /Removal reason must contain/);
    await act(async () => renderer.root.findByProps({ id: "comment-removal-reason" }).props.onChange({ target: { value: "  Rule violation  " } }));
    const submit = renderer.root.findByType("form").props.onSubmit;
    await act(async () => { submit({ preventDefault() {} }); submit({ preventDefault() {} }); });
    assert.equal(remove.mock.callCount(), 1);
    assert.deepEqual(remove.mock.calls[0].arguments, [moderator, "comment-1", "Rule violation"]);
    assert.equal(findButton(renderer.root, "Cancel").props.disabled, true);
    await act(async () => renderer.root.findByType("dialog").props.onCancel({ preventDefault() {} }));
    assert.equal(renderer.root.findAllByType("dialog").length, 1);
    await act(async () => pending.resolve({ success: false, error: { code: "SERVICE_UNAVAILABLE", message: "Try again later." } }));
    assert.match(visibleText(renderer), /Try again later/);
    assert.match(visibleText(renderer), /First comment/);
    remove.mock.mockImplementation(async () => ({ success: true, data: { id: "comment-1", isDeleted: true } }));
    await act(async () => renderer.root.findByType("form").props.onSubmit({ preventDefault() {} }));
    assert.equal(remove.mock.callCount(), 2);
    assert.doesNotMatch(visibleText(renderer), /First comment/);
    assert.match(visibleText(renderer), /Second comment/);
    assert.match(visibleText(renderer), /Comment removed/);
    assert.equal(renderer.root.findAllByType("dialog").length, 0);
  });

  test("moderator confirms publisher identity and reason before revocation", async (t) => {
    const api = createApiFixture();
    const browser = installBrowserFixture(t, api);
    const moderator = { id: "moderator-1", displayName: "Moderator", role: "moderator" };
    t.mock.method(authService, "getCurrentSession", async () => ({ user: moderator, authenticatedAt: savedAt }));
    t.mock.method(bookService, "listApprovedBooks", async () => [orbit, archive].map(book => ({
      ...approvedBook(book), description: "An approved book", fileFormat: "pdf", fileSizeBytes: 123,
    })));
    t.mock.method(bookService, "listPendingBooks", async () => []);
    t.mock.method(commentService, "listAllForModeration", async () => []);
    t.mock.method(publisherApplicationService, "listPendingApplications", async () => ({ success: true, data: [] }));
    const pending = deferred();
    const revoke = t.mock.method(publisherApplicationService, "revokePublisher", async () => pending.promise);
    const renderer = await browser.render(element(App), {
      createNodeMock: (node) => node.type === "dialog" ? {
        open: false, showModal() { this.open = true; }, close() { this.open = false; },
      } : null,
    });
    await act(async () => click(renderer.root, "Browse catalog"));
    await waitFor(() => assert.ok(findButton(renderer.root, "Revoke publisher access for Orbit")));
    await act(async () => click(renderer.root, "Revoke publisher access for Orbit"));
    assert.match(visibleText(renderer), /Account ID: publisher-uid/);
    assert.match(visibleText(renderer), /Book: Orbit/);
    await act(async () => click(renderer.root, "Cancel"));
    assert.equal(revoke.mock.callCount(), 0);
    await act(async () => click(renderer.root, "Revoke publisher access for Orbit"));
    await act(async () => renderer.root.findByType("form").props.onSubmit({ preventDefault() {} }));
    assert.equal(revoke.mock.callCount(), 0);
    assert.match(visibleText(renderer), /Revocation reason must contain/);
    await act(async () => renderer.root.findByProps({ id: "publisher-revocation-reason" }).props.onChange({ target: { value: "  Policy violation  " } }));
    const submit = renderer.root.findByType("form").props.onSubmit;
    await act(async () => { submit({ preventDefault() {} }); submit({ preventDefault() {} }); });
    assert.equal(revoke.mock.callCount(), 1);
    assert.deepEqual(revoke.mock.calls[0].arguments, ["publisher-uid", "Policy violation"]);
    assert.equal(findButton(renderer.root, "Cancel").props.disabled, true);
    await act(async () => pending.resolve({ success: false, error: { code: "FORBIDDEN", message: "Not authorized." } }));
    assert.match(visibleText(renderer), /Not authorized/);
    assert.equal(findButton(renderer.root, "Revoke publisher access for Orbit").props.disabled, false);
    revoke.mock.mockImplementation(async () => ({ success: true, data: { uid: "publisher-uid", role: "reader" } }));
    await act(async () => renderer.root.findByType("form").props.onSubmit({ preventDefault() {} }));
    assert.equal(revoke.mock.callCount(), 2);
    assert.equal(renderer.root.findAllByType("dialog").length, 0);
    assert.match(visibleText(renderer), /Publisher access revoked for account publisher-uid/);
    assert.equal(findButton(renderer.root, "Revoke publisher access for Orbit").props.disabled, true);
    assert.equal(findButton(renderer.root, "Revoke publisher access for Archive").props.disabled, true);
  });
});
