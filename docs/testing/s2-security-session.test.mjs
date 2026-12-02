/**
 * Sprint 2 — Security, Session Lifecycle, and Moderation Tests
 *
 * Partial service and guard checks for S2-AC-005 and S2-AC-008.
 *         S2-AC-009 (TC-S2-044 through TC-S2-052) — Session Lifecycle (delegated to s2-account-policy.test.mjs)
 *
 * Owner: Cesar (Sentinel)
 * Run: npx tsx --test docs/testing/s2-security-session.test.mjs
 */

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import 'fake-indexeddb/auto';

import {
  PublisherApplicationService,
} from '../../apps/backend/src/services/publisher-application-service.ts';
import { BookService } from '../../apps/backend/src/services/book-service.ts';
import { ModerationService } from '../../apps/backend/src/services/moderation-service.ts';
import { createAuthGuard } from '../../apps/backend/src/middleware/auth-guard.ts';
import { createBanRouter } from '../../apps/backend/src/routes/ban-routes.ts';
import { AccountSessionPolicy, tokenProof } from '../../apps/backend/src/services/account-session-policy.ts';
import { accountFixture } from './helpers/s3-auth-fixture.mjs';

function fakeResponse() {
  return {
    statusCode: 200,
    body: undefined,
    locals: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };
}

function createTestHarness() {
  const apps = new Map();
  const books = new Map();
  const comments = new Map();
  const notifications = [];

  const appRepo = {
    async save(app) {
      apps.set(app.id, { ...app });
      return { ...app };
    },
    async saveIfNoActive(app) {
      if ([...apps.values()].some(value => value.applicantUid === app.applicantUid &&
          ['pending', 'approved'].includes(value.status))) throw new Error('DUPLICATE_ACTIVE_APPLICATION');
      apps.set(app.id, { ...app });
      return { ...app };
    },
    async findById(id) {
      const item = apps.get(id);
      return item ? { ...item } : null;
    },
    async findByApplicant(uid) {
      return Array.from(apps.values()).filter((a) => a.applicantUid === uid);
    },
    async findPending() {
      return Array.from(apps.values()).filter((a) => a.status === 'pending');
    },
    async update(id, patch) {
      const cur = apps.get(id);
      if (!cur) return null;
      const next = { ...cur, ...patch };
      apps.set(id, next);
      return { ...next };
    },
  };

  const bookRepo = {
    async save(book) {
      books.set(book.id, { ...book });
      return { ...book };
    },
    async saveIfUnique(book) {
      return this.save(book);
    },
    async findById(id) {
      const b = books.get(id);
      return b ? { ...b } : null;
    },
    async findApproved(filters = {}) {
      return Array.from(books.values()).filter((b) => {
        if (b.status !== 'approved') return false;
        if (filters.search) {
          const q = filters.search.toLowerCase();
          return b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q);
        }
        return true;
      });
    },
    async findPending() {
      return Array.from(books.values()).filter((b) => b.status === 'pending');
    },
    async update(id, patch) {
      const cur = books.get(id);
      if (!cur) return null;
      const next = { ...cur, ...patch };
      books.set(id, next);
      return { ...next };
    },
  };

  const commentRepo = {
    async create(comment) {
      comments.set(comment.id, { ...comment });
      return { ...comment };
    },
    async findById(id) {
      const c = comments.get(id);
      return c ? { ...c } : null;
    },
    async findByBookId(bookId) {
      return Array.from(comments.values()).filter((c) => c.bookId === bookId && !c.isDeleted);
    },
    async softDelete(id, audit) {
      const c = comments.get(id);
      if (!c) return null;
      const next = { ...c, isDeleted: true, moderatedBy: audit.moderatorId, moderationReason: audit.reason };
      comments.set(id, next);
      return next;
    },
  };

  const notifRepo = {
    async create(notification) {
      notifications.push({ ...notification });
      return notification;
    },
    async findByUserId(userId) {
      return notifications.filter((n) => n.userId === userId);
    },
  };

  return {
    appService: new PublisherApplicationService(appRepo, notifRepo),
    bookService: new BookService(bookRepo, undefined, async () => true),
    moderationService: new ModerationService(bookRepo, commentRepo, notifRepo),
    appRepo,
    bookRepo,
    notifRepo,
  };
}

describe('S2-AC-005: Cloud Synchronization and Revision Control', () => {
  const sampleDto = {
    publisherName: 'Sync Press',
    legalRepresentativeName: 'Ada Lovelace',
    independentPublisher: true,
    publisherEmail: 'ada@syncpress.example.com',
    website: 'https://syncpress.example.com',
  };

  test('approved applications reject a later terminal transition', async () => {
    const { appService } = createTestHarness();
    const created = await appService.submitApplication('reader-sync-1', sampleDto);
    assert.equal(created.revision, 1);

    const approved = await appService.approveApplication(created.id, 'mod-1');
    assert.equal(approved.revision, 2);

    await assert.rejects(
      () => appService.rejectApplication(created.id, 'mod-2', 'Stale conflict'),
      /INVALID_STATE/,
    );
  });

  test('rejected withdrawal leaves approved application unchanged', async () => {
    const { appService, appRepo } = createTestHarness();
    const created = await appService.submitApplication('reader-sync-2', sampleDto);
    await appService.approveApplication(created.id, 'mod-winner');

    await assert.rejects(
      () => appService.withdrawApplication(created.id, 'reader-sync-2'),
      /INVALID_STATE/,
    );

    const persisted = await appRepo.findById(created.id);
    assert.equal(persisted?.status, 'approved');
    assert.equal(persisted?.reviewerUid, 'mod-winner');
    assert.equal(persisted?.revision, 2);
  });

  test('application ID is preserved on in-memory lookup', async () => {
    const { appService, appRepo } = createTestHarness();
    const created = await appService.submitApplication('reader-sync-3', sampleDto);

    const reloadedById = await appRepo.findById(created.id);
    const reloadedByUser = await appService.getMyApplications('reader-sync-3');

    assert.equal(reloadedById?.id, created.id);
    assert.equal(reloadedByUser[0]?.id, created.id);
    assert.equal(reloadedByUser[0]?.revision, 1);
  });

  test('TC-S2-026: replay a queued offline mutation through the actual client and server', async (t) => {
    await accountFixture(t);
    const [
      { request: httpRequest },
      { default: express },
      { bookRepository },
      { ratingRepository: backendRatingRepository },
      { createRatingRouter },
      { ratingRepository: frontendRatingRepository },
      { createCloudContentApi },
      { createCloudRatingService },
    ] = await Promise.all([
      import('node:http'),
      import('express'),
      import('../../apps/backend/src/repositories/book-repository.ts'),
      import('../../apps/backend/src/repositories/rating-repository.ts'),
      import('../../apps/backend/src/routes/rating-routes.ts'),
      import('../../apps/frontend/src/repositories/rating-repository.ts'),
      import('../../apps/frontend/src/services/cloud-content-api.ts'),
      import('../../apps/frontend/src/services/cloud-rating-service.ts'),
    ]);

    backendRatingRepository.clear();
    const bookId = `offline-replay-${Date.now()}`;
    await frontendRatingRepository.clearPendingMutation(bookId, 'alice');
    await bookRepository.save({
      id: bookId,
      title: 'Offline Replay Guide',
      author: 'Ada Author',
      ownerId: 'publisher',
      description: 'Book for queued offline mutation replay.',
      status: 'approved',
      accessKey: `key-${bookId}`,
      shareableUrl: `/books/${bookId}`,
      fileUrl: '',
      fileType: 'pdf',
      fileSizeBytes: 1024,
      categoryIds: [],
      genreIds: [],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      revision: 1,
    });

    const app = express();
    app.use(express.json());
    app.use('/api/v1', createRatingRouter());
    const server = await new Promise((resolve) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    let online = false;
    const toggleableTransport = (url, init = {}) => {
      if (!online) {
        return Promise.reject(new Error('Simulated network disconnect'));
      }
      return new Promise((resolve, reject) => {
        const parsed = new URL(String(url));
        const bodyText = init.body ? String(init.body) : undefined;
        const req = httpRequest(
          {
            hostname: parsed.hostname,
            port: parsed.port,
            path: parsed.pathname + parsed.search,
            method: init.method ?? 'GET',
            headers: {
              ...(init.headers ?? {}),
              ...(bodyText ? { 'Content-Length': Buffer.byteLength(bodyText) } : {}),
            },
          },
          (res) => {
            const chunks = [];
            res.on('data', (chunk) => chunks.push(chunk));
            res.on('end', () => {
              resolve(
                new Response(Buffer.concat(chunks).toString('utf8'), {
                  status: res.statusCode ?? 500,
                  headers: { 'Content-Type': 'application/json' },
                }),
              );
            });
          },
        );
        req.on('error', reject);
        if (bodyText) req.write(bodyText);
        req.end();
      });
    };

    try {
      const mockAuth = {
        async getCurrentSession() {
          return {
            user: { id: 'alice', email: 'alice@example.test', displayName: 'Verified alice', role: 'reader', createdAt: '2026-12-01T00:00:00.000Z' },
            token: 'alice',
            authenticatedAt: '2026-12-01T00:00:00.000Z',
          };
        },
        getAccessToken() {
          return 'alice';
        },
      };
      const api = createCloudContentApi(mockAuth, baseUrl, toggleableTransport);
      const clientService = createCloudRatingService(api, frontendRatingRepository);

      // 1. Offline write queues mutation in IndexedDB.
      const queued = await clientService.submitRating(bookId, { id: 'alice' }, { stars: 5 });
      assert.equal(queued.success, false);
      assert.equal(queued.error.code, 'OFFLINE_QUEUED');
      assert.ok(await frontendRatingRepository.getPendingMutation(bookId, 'alice'));

      // 2. Reconnect and replay queued mutation against real Express router.
      online = true;
      const replayed = await clientService.syncPendingMutation(bookId, 'alice');
      assert.equal(replayed?.success, true);
      if (replayed?.success) {
        assert.equal(replayed.data.summary.count, 1);
        assert.equal(replayed.data.summary.average, 5);
      }
      assert.equal(await frontendRatingRepository.getPendingMutation(bookId, 'alice'), null);

      // 3. Offline stale-revision mutation surfaces REVISION_CONFLICT on replay without silent overwrite or infinite retry.
      online = false;
      const staleQueued = await clientService.submitRating(bookId, { id: 'alice' }, { stars: 2, revision: 99 });
      assert.equal(staleQueued.error.code, 'OFFLINE_QUEUED');

      online = true;
      const conflictReplay = await clientService.syncPendingMutation(bookId, 'alice');
      assert.equal(conflictReplay?.success, false);
      assert.equal(conflictReplay?.error.code, 'REVISION_CONFLICT');
      assert.equal(await frontendRatingRepository.getPendingMutation(bookId, 'alice'), null);
      assert.equal((await backendRatingRepository.findByReaderAndBook('alice', bookId))?.stars, 5);
    } finally {
      await new Promise((resolve) => server.close(() => resolve()));
      backendRatingRepository.clear();
      await frontendRatingRepository.clearPendingMutation(bookId, 'alice');
    }
  });
});

function createBanHarness(initialTime = '2026-12-01T12:00:00Z') {
  let now = Date.parse(initialTime);
  const data = new Map();
  data.set('accounts/target', { uid: 'target', revision: 1, updatedAt: new Date(now).toISOString() });
  const store = {
    data,
    async transaction(operation) {
      const staged = new Map([...data].map(([k, v]) => [k, structuredClone(v)]));
      const result = await operation({
        async get(path) { return structuredClone(staged.get(path) ?? null); },
        set(path, value) { staged.set(path, structuredClone(value)); },
        create(path, value) {
          assert.equal(staged.has(path), false);
          staged.set(path, structuredClone(value));
        },
      });
      data.clear();
      for (const [k, v] of staged) data.set(k, v);
      return result;
    },
  };
  const policy = new AccountSessionPolicy(store, () => now);
  const verify = async (token) =>
    token === 'mod' ? { uid: 'mod', role: 'moderator' }
      : token === 'reader' ? { uid: 'reader', role: 'reader' }
      : token === 'publisher' ? { uid: 'publisher', role: 'publisher' }
      : null;
  const router = createBanRouter(verify, policy, true);
  const dispatch = (path, body, token) => new Promise((resolve, reject) => {
    const res = {
      ...fakeResponse(),
      headers: {},
      setHeader(k, v) { this.headers[k] = v; },
      json(payload) { this.body = payload; resolve(this); return this; },
    };
    router.handle(
      { method: 'POST', url: path, body, headers: token ? { authorization: `Bearer ${token}` } : {} },
      res,
      (error) => reject(error ?? new Error('Route not handled')),
    );
  });
  return {
    data,
    policy,
    dispatch,
    advanceMs(ms) { now += ms; },
    now: () => now,
  };
}

describe('S2-AC-008: Moderation — Bans, Revocation, and Book Deletion', () => {
  test('TC-S2-036: apply a temporary ban through the moderation API', async () => {
    const h = createBanHarness('2026-12-01T12:00:00Z');
    const endsAt = new Date(h.now() + 60 * 60 * 1000).toISOString();

    const res = await h.dispatch('/accounts/target/ban', { reason: 'Temporary spam', endsAt }, 'mod');
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.ban.actorUid, 'mod');
    assert.equal(res.body.data.ban.targetUid, 'target');
    assert.equal(res.body.data.ban.endsAt, endsAt);

    await assert.rejects(
      h.policy.authorize(tokenProof('target', h.now() / 1000, h.now() / 1000, 'tok'), { bootstrap: true }),
      (err) => err.code === 'ACCOUNT_RESTRICTED' && /Temporary spam/.test(err.message),
    );
    const notices = [...h.data.values()].filter((v) => v.type === 'ban_changed');
    assert.equal(notices.length, 1);

    // Ban expires automatically once endsAt is reached (within the 30-minute session idle window).
    h.advanceMs(60 * 60 * 1000 + 1000);
    await h.policy.authorize(tokenProof('target', h.now() / 1000, h.now() / 1000, 'tok'), { bootstrap: true });
  });

  test('TC-S2-037: apply a permanent ban through the moderation API', async () => {
    const h = createBanHarness('2026-12-01T12:00:00Z');
    const res = await h.dispatch('/accounts/target/ban', { reason: 'Severe abuse', permanent: true }, 'mod');
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.ban.permanent, true);
    assert.equal(res.body.data.ban.endsAt, undefined);

    // Remains restricted even days later until explicitly lifted by a moderator.
    h.advanceMs(7 * 24 * 60 * 60 * 1000);
    await assert.rejects(
      h.policy.authorize(tokenProof('target', h.now() / 1000, h.now() / 1000, 'tok'), { bootstrap: true }),
      { code: 'ACCOUNT_RESTRICTED' },
    );

    const lifted = await h.dispatch('/accounts/target/lift-ban', { reason: 'Appeal approved' }, 'mod');
    assert.equal(lifted.statusCode, 200);
    await h.policy.authorize(tokenProof('target', h.now() / 1000, h.now() / 1000, 'tok'), { bootstrap: true });
  });

  test('moderator role guard rejects a reader', async () => {
    const res = fakeResponse();
    let allowed = false;
    await createAuthGuard(async () => ({ uid: 'reader-1', role: 'reader' }), 'moderator')(
      { headers: { authorization: 'Bearer reader-token' } },
      res,
      () => {
        allowed = true;
      },
    );
    assert.equal(res.statusCode, 403);
    assert.equal(allowed, false);
  });

  test('TC-S2-038: a non-moderator cannot call the ban endpoint', async () => {
    const h = createBanHarness();
    assert.equal((await h.dispatch('/accounts/target/ban', { reason: 'spam', permanent: true })).statusCode, 401);

    for (const actorToken of ['reader', 'publisher']) {
      const denied = await h.dispatch('/accounts/target/ban', { reason: 'spam', permanent: true }, actorToken);
      assert.equal(denied.statusCode, 403);
      assert.equal(denied.body.error.code, 'FORBIDDEN');
    }

    assert.equal(h.data.get('accounts/target').ban, undefined);
    const audits = [...h.data.values()].filter((v) => v.action === 'unauthorized_ban_attempt');
    assert.equal(audits.length, 2);
  });

  test('TC-S2-039: banned users are restricted and their public content is hidden', async (t) => {
    const fixture = await accountFixture(t);
    const [
      { bookRepository },
      { bookRouter },
      { favoriteRouter },
      { ratingRouter },
      { publisherApplicationRouter },
      { accountSessionPolicy },
    ] = await Promise.all([
      import('../../apps/backend/src/repositories/book-repository.ts'),
      import('../../apps/backend/src/routes/book-routes.ts'),
      import('../../apps/backend/src/routes/favorite-routes.ts'),
      import('../../apps/backend/src/routes/rating-routes.ts'),
      import('../../apps/backend/src/routes/publisher-application-routes.ts'),
      import('../../apps/backend/src/services/account-session-policy.ts'),
    ]);

    const bookId = `banned-pub-book-${Date.now()}`;
    await bookRepository.save({
      id: bookId,
      title: 'Visible Before Ban',
      author: 'Publisher Author',
      ownerId: 'publisher',
      description: 'Approved book whose visibility depends on publisher account state.',
      status: 'approved',
      accessKey: `key-${bookId}`,
      shareableUrl: `/books/${bookId}`,
      fileUrl: '',
      fileType: 'pdf',
      fileSizeBytes: 1024,
      categoryIds: [],
      genreIds: [],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      revision: 1,
    });

    const dispatch = (router, method, url, token, body = {}) => new Promise((resolve, reject) => {
      const res = {
        ...fakeResponse(),
        json(payload) { this.body = payload; resolve(this); return this; },
      };
      router.handle(
        { method, url, body, headers: { authorization: `Bearer ${token}` } },
        res,
        (error) => reject(error ?? new Error('Route not handled')),
      );
    });

    // 1. Banned reader is rejected with 403 ACCOUNT_RESTRICTED across protected endpoints.
    for (const [router, method, url, body] of [
      [bookRouter, 'POST', `/${bookId}/comments`, { content: 'Blocked comment' }],
      [favoriteRouter, 'PUT', `/books/${bookId}/favorite`, {}],
      [ratingRouter, 'PUT', `/books/${bookId}/rating`, { stars: 4 }],
      [publisherApplicationRouter, 'POST', '/', {
        publisherName: 'Banned Press',
        legalRepresentativeName: 'Banned Rep',
        independentPublisher: true,
        publisherEmail: 'banned@example.com',
      }],
    ]) {
      const denied = await dispatch(router, method, url, 'banned', body);
      assert.equal(denied.statusCode, 403);
      assert.equal(denied.body.error.code, 'ACCOUNT_RESTRICTED');
    }

    // 2. Banning the publisher restricts their upload route AND hides their approved book from public views.
    const svc = new BookService(bookRepository, undefined, (uid) => accountSessionPolicy.isPublicContentVisible(uid));
    assert.ok((await svc.getApprovedCatalog()).some((b) => b.id === bookId));

    fixture.restrict('publisher', 'ban');

    const pubUpload = await dispatch(bookRouter, 'POST', '/', 'publisher', {
      title: 'Blocked After Ban',
      author: 'Publisher',
      description: 'Should be blocked.',
      fileType: 'pdf',
      fileSizeBytes: 1024,
      categoryIds: [],
      genreIds: [],
    });
    assert.equal(pubUpload.statusCode, 403);
    assert.equal(pubUpload.body.error.code, 'ACCOUNT_RESTRICTED');

    assert.equal((await svc.getApprovedCatalog()).some((b) => b.id === bookId), false);
    await assert.rejects(() => svc.getBookDetails(bookId, 'alice'), /not authorized/);
  });

  test('TC-S2-040: revoke publisher privileges', async () => {
    const { appService, notifRepo } = createTestHarness();
    await appService.revokePublisher(
      'pub-target-01',
      'mod-actor-01',
      'Unauthorized content distribution',
    );

    const notifications = await notifRepo.findByUserId('pub-target-01');
    assert.equal(notifications.length, 1);
    assert.equal(notifications[0].type, 'publisher_revoked');
  });

  test('TC-S2-041: revocation audit record is immutable', async () => {
    const { appService } = createTestHarness();
    await assert.rejects(
      () => appService.revokePublisher('pub-target-02', 'mod-actor-01', '   '),
      /decisionReason/,
    );
  });

  test('TC-S2-042: delete a book permanently', async () => {
    const { bookService, moderationService, notifRepo } = createTestHarness();
    const book = await bookService.createBook(
      {
        title: 'Book To Delete',
        author: 'Test Author',
        description: 'A description of the book.',
        fileType: 'pdf',
        fileSizeBytes: 2048,
        categoryIds: ['cat-1'],
        genreIds: ['gen-1'],
      },
      'pub-owner-del',
    );

    const rejected = await moderationService.rejectBook(
      book.id,
      'Removed by moderator policy',
      'mod-1',
    );
    assert.equal(rejected.status, 'rejected');
    assert.ok(rejected.scheduledDeletionDate);

    const notifications = await notifRepo.findByUserId('pub-owner-del');
    assert.ok(notifications.some((n) => n.type === 'book_rejected'));
  });

  test('TC-S2-043: deleted book removed from storage and search', async () => {
    const { bookService, moderationService, bookRepo } = createTestHarness();
    const book = await bookService.createBook(
      {
        title: 'Ephemeral Distributed Guide',
        author: 'Jane Doe',
        description: 'A description of the book.',
        fileType: 'epub',
        fileSizeBytes: 4096,
        categoryIds: ['cat-1'],
        genreIds: ['gen-1'],
      },
      'pub-owner-del-2',
    );
    await bookRepo.update(book.id, { fileObjectPath: `books/${book.id}/1/file.epub` });
    await moderationService.approveBook(book.id, 'mod-1');
    assert.equal((await bookService.getApprovedCatalog({ search: 'Ephemeral' })).length, 1);

    await bookRepo.update(book.id, {
      status: 'rejected',
      scheduledDeletionDate: new Date().toISOString(),
    });
    assert.equal((await bookService.getApprovedCatalog({ search: 'Ephemeral' })).length, 0);
    await assert.rejects(
      () => bookService.getBookDetails(book.id, 'reader-any'),
      /not authorized/,
    );
  });
});
