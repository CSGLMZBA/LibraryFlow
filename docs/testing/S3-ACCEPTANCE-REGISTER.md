# Sprint 3 Acceptance Register

## Status

Sprint 3 includes cutover, favorites, ratings, authorization, operations,
verification and release sign-off. Deferred rows are backlog, not passed.

| ID | Scope | Required Evidence | Status |
|---|---|---|---|
| S3-AC-001 | Collections | Create, update, private ownership, empty state | Deferred (backlog) |
| S3-AC-002 | Favorites | Add/remove/list/private behavior | Pending — local backend, UI, and cross-role HTTP integration verified 2026-12-01; live deployed browser check and Carlos's review outstanding |
| S3-AC-003 | Favorite notifications | Idempotent update notification | Deferred (backlog) |
| S3-AC-004 | Ratings | One per reader, update/delete, average | Pending — local backend, UI, and cross-role HTTP integration verified 2026-12-01 (E2E visibility fixture fixed); live deployed browser check and Carlos's review outstanding |
| S3-AC-012 | Sprint 2 cutover | Cloud mode verified live in a browser; test TODOs reconciled under S3-AC-016 | Pending — live browser cloud-mode round trip passed 2026-12-01; S3-AC-016 TODO reconciliation recorded 2026-12-01; Carlos's review and disposition outstanding |
| S3-AC-013 | Reader authorization | Anonymous and restricted accounts denied as applicable; another reader cannot modify private records | Pending — frontend evidence 2026-11-28; local backend guards 2026-11-30; cross-role HTTP E2E verified 2026-12-01; live deployed integration and Carlos's review outstanding |
| S3-AC-014 | Storage and worker operations | Private storage checks, secret rotation and successful scheduled workflow, without exposing secrets | Pending — all operations checks passed 2026-12-01; awaiting Carlos's review |
| S3-AC-015 | Release and decisions | Account-deletion scope and retention decision, baseline checks, deployed demo and Carlos's sign-off | Pending |
| S3-AC-016 | Acceptance reconciliation | Each previously reported TODO and outstanding Sprint 2 row has evidence or an owner-approved disposition; in-scope cases pass | Ready for review — all 11 Sprint 2 TODOs individually reconciled 2026-12-01 (0 TODOs remaining in `npm test`); awaiting Carlos's disposition on `TC-S2-026` book offline queue, `ENABLE_BAN_API`, and Sprint 2 rows |
| S3-AC-005 | Publisher follows | Follow/unfollow/list/update notification | Deferred (backlog) |
| S3-AC-006 | Pricing | Valid/invalid USD price and ownership | Deferred (backlog) |
| S3-AC-007 | Dummy purchases | Purchase record unlocks permitted rating behavior | Deferred (backlog) |
| S3-AC-008 | Full moderation | Ban, lift, hide content, delete, restore | Deferred (backlog) |
| S3-AC-009 | Account lifecycle | 30-day deletion and blocked login | Deferred (backlog) |
| S3-AC-010 | Platform quality | Accessibility, responsive UI, backup/restore, monitoring | Deferred (backlog) |
| S3-AC-011 | Final deployment | Netlify/Render live health and complete demo | Deferred (backlog) |

Sprint 3 is complete only when every non-deferred row passes with evidence.
An owner-approved deferral must identify the specific out-of-scope item and
does not turn a skipped test or pending acceptance result into a pass.

### S3-AC-014 partial evidence

On 2026-11-25, Carlos reported updating the worker secret in Render and
GitHub while the workflow was disabled. After re-enabling it, a
[manual run](https://github.com/CSGLMZBA/LibraryFlow/actions/runs/45736168783)
on `main` completed successfully against the deployed backend: it claimed
zero deletion jobs and reported zero failures. Application expiry reported
`enabled: false`, so that run did not verify expiration. A successful scheduled
run and remaining storage evidence are still required; S3-AC-014 stays
pending.

### S3-AC-015 partial evidence

On 2026-11-25, Carlos selected a 30-day grace period, deletion of personal data
and user contributions where permitted, and retention of only necessary audit
records. The retention duration, legal obligations and detailed data scope
remain for review; permanent account deletion remains deferred. This records
the decision only, not a verified deletion implementation. Baseline checks,
deployed demo and release sign-off remain pending.

## Evidence Record Format

For every passed item, record:

- acceptance ID and linked story/contract section;
- date and environment;
- actor role and test account type;
- route or UI path;
- exact command or manual steps;
- expected result and actual result;
- artifact path, screenshot, or deployment URL;
- reviewer and disposition.

An item remains `Pending` when any required field is missing. A failed item
must include the failure, owner, issue reference, and retest date.

---

### S3-AC-004 frontend-layer evidence (2026-11-28)

> **State: `Pending`** — Frontend/contract layer verified below. Full integration against live backend (`S3-T02`) is required before this row can be marked `Passed`.

- **Acceptance ID:** S3-AC-004
- **Linked story / contract sections:** `US-REA-016` (CA-001 through CA-007); `SPEC-003-CONTRACTS.md` §§1, 4, 8, 9
- **Date:** 2026-11-28
- **Environment:** Local checkout, branch `feat/S3-ratings-ui`, Node.js v24.13.0, Windows (PowerShell), `VITE_CONTENT_MODE=local` (IndexedDB via `fake-indexeddb`)
- **Actor role / test account type:** Reader (simulated via `readerUid` strings in unit tests; no live Firebase account required for this layer)
- **Route / UI path:** `CatalogPage` → `BookRatingsSection` component (book detail panel)
- **Test command:**
  ```
  npm.cmd run test:sprint3
  ```
  which resolves to:
  ```
  node --import tsx --test docs/testing/s3-favorites-backend.test.mjs docs/testing/s3-ratings-ui.test.mjs
  ```
- **Test suite:** `docs/testing/s3-ratings-ui.test.mjs` — 4 suites, 12 tests
  | Suite | Tests | Result |
  |---|---|---|
  | Input validation (`rating-schema.ts`) | 4 | ✅ 4 pass |
  | Local mode — full rating flow | 5 | ✅ 5 pass |
  | Cloud mode — API adapter | 2 | ✅ 2 pass |
  | Structural checks — `BookRatingsSection` | 1 | ✅ 1 pass |
  | **Total** | **12** | **12 pass, 0 fail** |
- **Covered acceptance criteria (US-REA-016):**
  - CA-001: `stars` validated as integer 1–5; rejects 0, 6, 1.5, strings, null
  - CA-002: Duplicate write blocked (`duplicate` error code) in local mode
  - CA-003: Average calculated with `Math.round(sum/count*100)/100` (2 dp), verified with 3-reader scenario (5+3+4=4.00 → 4.00; 1+2+3=2.00 → 2.00; 5+2=3.50 → 3.50)
  - CA-004: `revision` checked on update/delete; stale `revision` returns `REVISION_CONFLICT`
  - CA-005: Rating deletion clears record and recalculates summary
  - CA-006: `AUTH_REQUIRED` returned when session is absent; `ACCOUNT_RESTRICTED` on 403
  - CA-007: Reader isolation verified (readers cannot overwrite each other's rating ID key `${readerUid}_${bookId}`)
- **Expected result:** 12 tests pass, 0 fail
- **Actual result:** 12 tests pass, 0 fail ✅
- **Artifact path:** `docs/testing/s3-ratings-ui.test.mjs`
- **Additional build checks:**
  - `npm.cmd run typecheck` → exit 0 (zero TypeScript errors)
  - `npm.cmd run build` → exit 0 (199 Vite modules transformed)
  - `npm.cmd test` (full suite) → 254 pass, 0 fail, 11 TODO
- **Reviewer:** Dante Uriel Juárez Tolentino
- **Disposition:** Frontend layer complete. This row remains `Pending` until `S3-T02` backend ratings routes (`PUT /api/v1/books/:bookId/rating`, `DELETE /api/v1/books/:bookId/rating`, `GET /api/v1/books/:bookId/ratings`) are implemented and an integration acceptance run passes against the live API.

---

### S3-AC-013 frontend-layer evidence (2026-11-28)

> **State: `Pending`** — Frontend/contract layer verified below. Full integration against live backend (`S3-T02`) is required before this row can be marked `Passed`.

- **Acceptance ID:** S3-AC-013
- **Linked story / contract sections:** `US-REA-016` (CA-006, CA-007); `SPEC-003-CONTRACTS.md` §§8, 9
- **Date:** 2026-11-28
- **Environment:** Local checkout, branch `feat/S3-ratings-ui`, Node.js v24.13.0, Windows (PowerShell)
- **Actor role / test account type:** Anonymous user (no session), reader with restricted account (403 response), reader with valid session
- **Route / UI path:** `BookRatingsSection` component (write controls); `cloud-rating-service.ts` (API adapter)
- **Test command:** `npm.cmd run test:sprint3` (see S3-AC-004 above)
- **Authorization evidence from `s3-ratings-ui.test.mjs`:**

  | Scenario | Mechanism | Expected | Actual |
  |---|---|---|---|
  | Write without session | `createCloudRatingService` checks `auth.getCurrentSession()` → null | Returns `{ ok: false, error: { code: "AUTH_REQUIRED" } }` | ✅ Verified |
  | Account restricted (403) | Cloud adapter maps HTTP 403 → `ACCOUNT_RESTRICTED` | Returns `{ ok: false, error: { code: "ACCOUNT_RESTRICTED" } }` | ✅ Verified |
  | Reader cannot overwrite another reader's record | Local mode key `${readerUid}_${bookId}` is unique per reader UID | Duplicate write blocked with `duplicate` error code | ✅ Verified |
  | UI gating | `BookRatingsSection` renders interactive star controls only when `user.role === "reader"` | Non-reader roles see summary only (no interactive controls) | ✅ Structural check verified |
  | Cloud conflict on stale revision | 409 REVISION_CONFLICT mapped and surfaced | Returns `{ ok: false, error: { code: "REVISION_CONFLICT" } }` | ✅ Verified |

- **Expected result:** All authorization scenarios correctly blocked or propagated
- **Actual result:** All scenarios verified ✅
- **Artifact path:** `docs/testing/s3-ratings-ui.test.mjs`; `apps/frontend/src/services/cloud-rating-service.ts`; `apps/frontend/src/components/BookRatingsSection.tsx`
- **Reviewer:** Dante Uriel Juárez Tolentino
- **Disposition:** Frontend layer complete. Row remains `Pending` until live backend guards (`requireAuth`, `readerGuard`) are integration-tested end-to-end with the cloud adapter and real Firebase tokens.

### S3-AC-013 partial backend evidence (2026-11-30)

- **Status:** Pending overall; local backend implementation Ready for review.
- **Owner:** Bryan Alessandro Peralta Gutierrez; **agent:** Codex.
- **Stories/contracts:** US-REA-008 CA-001–004; US-REA-016 RN-001–004;
  SPEC-003-CONTRACTS §§1, 3, 4, 7, 8, 10 and existing Sprint 2 account/session rules.
- **Environment:** Linux, Node v24.22.3, npm 11.19.1; branch
  `feature/S3-T05-bryan-auth-enforcement`, base `fdf2b4e`.
- **Actors:** Anonymous; readers Alice/Bob; publisher; moderator; restricted,
  disabled, revoked and expired test identities. Firebase Admin and account
  persistence I/O are mocked; production routers, guards, token error mapping
  and AccountSessionPolicy execute normally. No real Firebase token is used.
- **Routes under /api/v1:** GET /favorites; PUT/DELETE /books/:bookId/favorite;
  PUT/DELETE /books/:bookId/rating; GET /books/:bookId/ratings;
  POST /publisher-applications; GET /publisher-applications/me;
  POST /publisher-applications/:id/withdraw; POST /books/:bookId/comments;
  GET /books/:bookId/file/download-url.
- **Exact focused command:**
  `node --import tsx --test docs/testing/s3-reader-authorization.test.mjs docs/testing/s3-favorites-backend.test.mjs docs/testing/s3-ratings-backend.test.mjs`.
- **Expected/actual:** 27 passed, 0 failed, including 20 new authorization tests.
  Missing/invalid credentials return 401 AUTH_REQUIRED/AUTH_INVALID; reader-only
  actions reject publisher/moderator with 403 FORBIDDEN; banned and
  deletion-pending callers receive 403 ACCOUNT_RESTRICTED. Spoofed identity
  fields never change the verified owner. Other readers cannot alter private
  records. Rejected requests leave domain state unchanged. Restricted publisher
  content is unavailable; restricted reader names are omitted from public
  ratings while summary values remain consistent. Storage/visibility failures
  return explicit 503 responses.
- **Regression checks:** npm run typecheck and npm run build exit 0;
  npm run test:sprint3 36 passed, 0 failed; npm test 275 passed, 0 failed,
  11 pre-existing TODOs. Existing frontend chunk-size warning remains.
- **Artifacts:** [authorization suite](s3-reader-authorization.test.mjs),
  [session and changed-file record](../agent-logs/codex-s3-t05-authorization.md).
- **Implementation commit:** 5c2d08a.
- **Reviewer:** Codex technical verification; Bryan human review pending.
- **Disposition:** Local route authorization verified. No live provider,
  deployed browser, JWT signature verification or durable favorite/rating
  acceptance is claimed. Real-token deployed integration and human review are
  required before marking S3-AC-013 Passed. In-memory favorites/ratings and
  existing TODO reconciliation remain explicitly outstanding.

### S3-AC-013 local ratings end-to-end integration evidence (2026-12-01)

- **2026-12-01 — Local end-to-end integration (`S3-T06` + `S3-T02`):**
  - **Environment:** Local Node.js + Express (`ENABLE_CLOUD_CONTENT=false`, in-memory `BookRepository` / `RatingRepository`, stub reader auth guard, `fake-indexeddb`).
  - **Command:** `npm run test:sprint3` (`tsx --tsconfig apps/frontend/tsconfig.json --test docs/testing/s3-reader-authorization.test.mjs docs/testing/s3-favorites-backend.test.mjs docs/testing/s3-favorites-ui.test.mjs docs/testing/s3-ratings-backend.test.mjs docs/testing/s3-ratings-ui.test.mjs`)
  - **Expected:** `createCloudRatingService` and `createCloudContentApi` complete create (`200`), duplicate rejection (`409 DUPLICATE_RESOURCE`), live summary/list retrieval (`200`), stale revision conflict (`409 REVISION_CONFLICT`), revision update (`200`), deletion (`200`), and restricted write denial (`403 ACCOUNT_RESTRICTED`) against `createRatingRouter` over local HTTP with 0 failures.
  - **Actual:** Passed (`55 pass, 0 fail` across Sprint 3 suites; `S3-T06 End-to-End Integration with S3-T02 Ratings Backend` passed). Remains `Pending` final `Passed` sign-off pending live Firestore/Firebase verification and Carlos/César human review.
  - **Reviewer:** Dante Uriel Juárez Tolentino (locally verified by Jorge Enriquez Rico / Harbor on PR #46).

---

### S3-AC-014 operations evidence (2026-12-01)

> **State: `Pending`** — every operations check below passed. Carlos's review
> is required before this row is marked `Passed`.

- **Acceptance ID:** S3-AC-014 (task S3-T07)
- **Owner / agent:** Jorge Enriquez Rico / Harbor
- **Contract:** SPEC-002 §4.1 (private storage), §5.1 (deletion worker), §8
  (deployment)
- **Environment:** Windows PowerShell, local checkout of `develop`; deployed
  backend `https://libraryflow-oh1x.onrender.com`, deployed frontend
  `https://library-flow-cgmb.netlify.app`, Supabase bucket `books`
- **Actor role:** Platform operator; anonymous visitor for deployment checks
- **Secrets:** no secret value, signed URL, or key was printed or recorded

**1. Secret rotation** — done by Carlos on 2026-11-25 (see the partial
evidence above). Not repeated.

**2. Scheduled deletion workflow**

- **Date:** 2026-11-29 ~00:05 UTC
- **Run:** [Deletion worker #11](https://github.com/CSGLMZBA/LibraryFlow/actions/runs/46204424118),
  triggered via `schedule` on `main` (`608c200`), 31 s
- **Expected:** the scheduled run authenticates with the rotated secret and
  reports no failures
- **Actual:** Success. `Run due deletion jobs` returned
  `{"success":true,"data":{"claimed":0,"completed":0,"failed":0}}`;
  `Expire overdue publisher applications` returned
  `{"success":true,"data":{"enabled":false,"expired":0,"failed":0}}`
- **Limitation:** no job was due, so this run proves scheduling and
  authentication, not a live file deletion. Deletion behavior is covered by
  the S2-AC-007 automated tests. Application expiry was disabled at that time
  and was not verified.

**3. Deployment check**

- **Command:** `npm run deploy:check -- https://libraryflow-oh1x.onrender.com https://library-flow-cgmb.netlify.app`
- **Date:** 2026-11-29T00:27:46Z
- **Expected:** all checks pass
- **Actual:** 7 of 7 passed — health 200 without authentication; CORS allows
  only the Netlify origin; preflight 204; untrusted origin receives no allow
  header; protected route returns 401 `AUTH_REQUIRED`; frontend serves the
  app; 4 published scripts scanned with no server secrets
- **Note:** a first attempt at 2026-11-29T00:23:18Z stopped with
  `fetch failed` (network interruption) after 3 passing checks; the immediate
  re-run passed completely.

**4. Live storage verification**

- **Command:** `npm run storage:verify`
- **Date:** 2026-12-01T15:23:24Z
- **Expected:** all checks pass and test objects are removed
- **Actual:** 7 of 7 passed — bucket is private with 20 MB and PDF/EPUB
  limits; signed upload of a small PDF succeeded (HTTP 200); anonymous public
  URL denied (HTTP 400); read without a key denied (HTTP 400); signed download
  returned the object (HTTP 200); upload over 20 MB rejected (HTTP 400, not
  stored); non-PDF/EPUB upload rejected (HTTP 400, not stored)

- **Reviewer:** Carlos Gabriel Martinez Bazaldua (pending)
- **Disposition:** operations evidence complete; awaiting owner review

---

### S3-AC-012 live browser cloud-mode evidence (2026-12-01)

> **State: `Pending`** — the live browser round trip below passed. TODO
> reconciliation is tracked under S3-AC-016, and Carlos's review is required
> before this row is marked `Passed`.

- **Acceptance ID:** S3-AC-012 (task S3-T07)
- **Owner / agent:** Jorge Enriquez Rico / Harbor
- **Contract:** SPEC-002 §2.2 (publisher approval), §4.1 (signed upload and
  download), §8 (deployment)
- **Date:** 2026-12-01
- **Environment:** deployed frontend `https://library-flow-cgmb.netlify.app`
  and backend `https://libraryflow-oh1x.onrender.com`, Chromium-based
  browser in a private window on Windows. Carlos confirmed that cloud mode
  (`ENABLE_CLOUD_CONTENT`, `VITE_CONTENT_MODE=cloud`) had been enabled since
  the previous week.
- **Actor roles / test accounts:** a newly registered reader test account
  (later approved as publisher "Harbor Test Publishing") and a moderator test
  account provided by Carlos. No credentials are recorded here.

| Time (UTC) | Step | Expected | Actual |
|---|---|---|---|
| 18:16 | Register a new reader account | Account created and signed in | Passed |
| 18:19 | Submit a publisher application | Application pending review | Passed |
| 18:23 | Moderator approves the application | Publisher role granted | **Failed:** "Publisher role changes are temporarily unavailable." (`ENABLE_CLOUD_PUBLISHER_APPLICATIONS` was off) |
| — | Carlos enables `ENABLE_CLOUD_PUBLISHER_APPLICATIONS` on Render | — | Done by Carlos |
| 20:36 | Moderator approves the application (retry) | Publisher role granted | Passed: "The applicant now has publisher privileges." |
| 20:46 | Publisher uploads a small PDF ("Guia de SCRUM") | Signed upload succeeds; book pending | Passed |
| 20:49 | Moderator approves the book from a separate session | Book becomes public | Passed: "'Guia de SCRUM' is now public." |
| 20:51 | Reader downloads and opens the book | Signed download returns the same file | Passed |

- **Result:** the full cloud round trip (registration, publisher approval,
  signed upload, moderation, signed download) works on the deployed site. A
  book uploaded by one account was approved from a different session,
  confirming server-side persistence rather than browser-only storage.
- **Defect found and resolved:** publisher approval was disabled in
  production until Carlos enabled `ENABLE_CLOUD_PUBLISHER_APPLICATIONS`.
- **Not covered:** comments, favorites, ratings, offline replay and the 11
  Sprint 2 TODO tests (S3-AC-016).
- **Test data left in production:** the test publisher account and the book
  "Guia de SCRUM". Removal is pending Carlos's decision.
- **Reviewer:** Carlos Gabriel Martinez Bazaldua (pending)
- **Disposition:** live browser verification complete; awaiting owner review

---

### S3-AC-016 & Cross-Role Acceptance Evidence (2026-12-01 — Sentinel / S3-T04)

> **State: `Ready for review`** — All 11 Sprint 2 `test.todo` cases have been individually reconciled (0 TODOs remaining in `npm test`), Sprint 3 baseline test-runner/fixture defects on `develop` (`03aef55`) were identified and resolved on branch `test/s3-t04-acceptance-reconciliation`, and cross-role HTTP E2E verification passed locally. Final `Passed` status requires Carlos's disposition on the recorded exceptions/deferrals and live deployed verification of Sprint 3 favorites/ratings.

- **Acceptance IDs:** `S3-AC-016`, `S3-AC-012`, `S3-AC-002`, `S3-AC-004`, `S3-AC-013`
- **Owner / agent:** Cesar Cutberto Hortelano Jimenez / `Sentinel` (`S3-T04`)
- **Contract / stories:** `SPEC-002-CONTRACTS.md` §§1–6; `SPEC-003-CONTRACTS.md` §§1, 3, 4, 7–10; `US-REA-008`, `US-REA-013`, `US-REA-016`, `US-MOD-004`, `US-MOD-005`, `US-MOD-007`
- **Date:** 2026-12-01
- **Environment:** Linux, Node.js v24.14.0, branch `test/s3-t04-acceptance-reconciliation` (branched from `develop` at `03aef55`), `fake-indexeddb`, in-memory domain repositories, and `accountFixture` (mocked Firebase Admin + transactional `FirestoreAuthStateStore`, real Express routers, real `createAuthGuard`, real `AccountSessionPolicy`, real `publicContentVisibility`).

#### 1. Baseline defects observed on `develop` (`03aef55`) and fixed on QA branch

| Defect | Root cause | Fix applied | Verification |
|---|---|---|---|
| `npm run test:sprint3` failed `s3-favorites-ui.test.mjs` (11 JSX tests) with `ReferenceError: React is not defined` (and missing `react-test-renderer` locally) | `package.json` `test:sprint3` invoked `node --import tsx --test` instead of `npx tsx --tsconfig apps/frontend/tsconfig.json --test` (`"jsx": "react-jsx"`), and `npm ci` had not installed `react-test-renderer` | Ran `npm ci`; updated `package.json` `test:sprint3` to pass `--tsconfig apps/frontend/tsconfig.json` | `s3-favorites-ui.test.mjs`: 18/18 passed |
| `s3-ratings-ui.test.mjs` E2E test (`S3-T06 End-to-End Integration with S3-T02 Ratings Backend`, line 684) failed with `503 VISIBILITY_UNAVAILABLE` | After PR #45 (`S3-T05`) merged, `rating-controller.ts` checks `publicContentVisibility` via `FirestoreAuthStateStore`, and the E2E test did not initialize `accountFixture(t)` | Added `await accountFixture(t)` from `docs/testing/helpers/s3-auth-fixture.mjs` inside that test | `s3-ratings-ui.test.mjs`: 13/13 passed |

#### 2. Per-TODO Reconciliation (`S3-AC-016` — 11 previously reported Sprint 2 TODOs)

| TODO Test ID | Source File | Disposition | Exact Verification & Limitations |
|---|---|---|---|
| `TC-S2-011` | `s2-publisher-application.test.mjs` | **Implemented & Passed** (automated + live browser in `S3-AC-012`) | Verified `CloudPublisherApplicationService.approveApplication` commits decision, `approved` audit, `publisher_application_approved` notification, and `publisherRoleChanges` outbox, and sets `publisher` role claim (`roles` updated). *Note:* Firebase custom claim sync uses the Firestore outbox pattern rather than a single cross-system transaction (`SPEC-002` §2.3 note). Live browser flow verified by Harbor in `S3-AC-012` on `2026-12-01`. |
| `TC-S2-013` | `s2-publisher-application.test.mjs` | **Implemented & Passed** (fake Firestore store) | Verified `db.failWritesTo('notifications')` throws `PublisherApplicationStoreError`, rolls back application to `pending`, leaves `publisherRoleChanges` empty, and executes zero role-provider calls; also verified non-cloud `createModerationRouter(..., false)` refuses approval with `503 FEATURE_UNAVAILABLE`. |
| `TC-S2-014` | `s2-publisher-application.test.mjs` | **Implemented & Passed** (service + HTTP envelope) | Verified stale revision approval throws `ApplicationRevisionConflictError` without changing role or status, and verified `409 REVISION_CONFLICT` HTTP envelope with `data.serverRevision` and `data.serverValue`. |
| `TC-S2-018` | `s2-publisher-application.test.mjs` | **Implemented & Passed** (service + real `bookRouter`) | Verified `rejectApplication` leaves applicant role as `reader`, and `POST /api/v1/books` with verified `reader` token via real `bookRouter` (`publisherGuard`) returns `403 FORBIDDEN`. |
| `TC-S2-020`, `TC-S2-021` | `s2-publisher-application.test.mjs` | **Implemented & Passed** (service + real `bookRouter`) | Verified both a `pending` applicant (`TC-S2-020`) and a `rejected` applicant (`TC-S2-021`) receive `403 FORBIDDEN` on `POST /`, `POST /:bookId/file/upload-url`, and `POST /:bookId/file/complete` via real `bookRouter`. |
| `TC-S2-022` | `s2-publisher-application.test.mjs` | **Implemented & Passed** (service + real `bookRouter`) | Verified `revokePublisher` restores role claim to `reader`, writes `publisher_revoked` notice/audit, and subsequent `POST /` and `POST /:bookId/file/upload-url` with updated `reader` claim return `403 FORBIDDEN`. *Limit:* in-flight JWTs remain valid until expiry/session revocation unless `accountSessionPolicy.revoke` is also triggered. |
| `TC-S2-026` | `s2-security-session.test.mjs` | **Partial Pass + Scope Exception Requested** | Automated E2E replay test passes using `createCloudRatingService` + `ratingRepository` (`fake-indexeddb`) queuing an offline mutation (`OFFLINE_QUEUED`) and replaying via `syncPendingMutation` against real Express `createRatingRouter` (including `409 REVISION_CONFLICT` non-retry cleanup). **Honest gap for Carlos's disposition:** Sprint 2 books and applications do *not* implement a persistent IndexedDB offline mutation queue (books send `mutationId` for server-side idempotent replay and applications/books use read-only offline caches). Requesting Carlos's sign-off to keep Sprint 2 book offline mutation queuing deferred/out-of-scope for reduced Sprint 3. |
| `TC-S2-036` | `s2-security-session.test.mjs` | **Implemented & Passed** (real `createBanRouter`) | Verified `POST /accounts/:uid/ban` with `endsAt` returns `200`, records `ban` and `ban_changed` notice, enforces `403 ACCOUNT_RESTRICTED` with reason/end time, and automatically expires after `endsAt`. *Limit:* `ENABLE_BAN_API` defaults to `false` unless enabled in Render. |
| `TC-S2-037` | `s2-security-session.test.mjs` | **Implemented & Passed** (real `createBanRouter`) | Verified `POST /accounts/:uid/ban` with `permanent: true` persists restriction across simulated days until `POST /accounts/:uid/lift-ban` (`200`). |
| `TC-S2-038` | `s2-security-session.test.mjs` | **Implemented & Passed** (real `createBanRouter`) | Verified anonymous caller receives `401 AUTH_REQUIRED`, `reader` and `publisher` callers receive `403 FORBIDDEN`, target remains unbanned, and `unauthorized_ban_attempt` audit records are persisted. |
| `TC-S2-039` | `s2-security-session.test.mjs` | **Implemented & Passed** (real routers + `BookService`) | Verified banned callers receive `403 ACCOUNT_RESTRICTED` across `bookRouter` (`POST /:id/comments`, `POST /`), `favoriteRouter`, `ratingRouter`, and `publisherApplicationRouter`, and verified `BookService` with `accountSessionPolicy.isPublicContentVisible` hides a banned publisher's approved books from catalog and detail queries. |

#### 3. Outstanding Sprint 2 Acceptance Rows — Dispositions for Carlos (`S3-AC-016`)

| Sprint 2 Row | Current Status | Automated / Live Evidence Available | Remaining Item for Carlos's Sign-Off |
|---|---|---|---|
| `S2-AC-001` – `S2-AC-004` | Automated + Live Cutover Verified | `s2-publisher-application.test.mjs`, `s2-cloud-publisher-application.test.mjs`, `s2-t04-ui-contract.test.mjs`, `s2-t05-offline-cache.test.mjs`, plus live browser round trip in `S3-AC-012` (`2026-12-01`) | Confirm `S3-AC-012` + `S3-AC-016` review; scheduled app expiry worker stays `enabled: false` unless turned on in Render (`S3-AC-014`). |
| `S2-AC-005` | Partial (Offline Queue Exception) | `s2-revisions-conflicts.test.mjs`, `s2-cloud-content.test.mjs`, `s2-cloud-offline.test.mjs`, plus live cross-session book persistence in `S3-AC-012` | Approve deferral of IndexedDB offline *write* queue for Sprint 2 books (`TC-S2-026` note above). |
| `S2-AC-006`, `S2-AC-007`, `S2-AC-010` | Operations Verified | `s2-storage-deployment.test.mjs`, `npm run deploy:check` (7/7), `npm run storage:verify` (7/7), scheduled worker run #11, live browser upload/download (`S3-AC-012`, `S3-AC-014`) | Carlos's review & sign-off; backup/restore drill deferred per `SPRINT-003.md`. |
| `S2-AC-008` | Automated Verified (Flag/Deferral Note) | `s2-ban-routes.test.mjs`, `s2-security-session.test.mjs` (`TC-S2-036`–`043`), `s3-reader-authorization.test.mjs` | Proactive ban notifications and full moderation UI remain deferred per `SPRINT-003.md` / `S3-AC-008`; confirm `ENABLE_BAN_API` rollout decision. |
| `S2-AC-009` | Automated + Emulator Browser Verified | `s2-account-policy.test.mjs`, `s2-account-routes.test.mjs`, `s2-auth-lifecycle.test.mjs`, `s2-auth-routes.test.mjs`, `s2-auth-browser.py` | Permanent `account-data` deletion implementation deferred per Carlos's `2026-11-25` decision (`SPRINT-003.md`). |

#### 4. Cross-Role Sprint 3 E2E Verification (`S3-AC-002`, `S3-AC-004`, `S3-AC-013`)

- **Artifact:** `docs/testing/s3-cross-role-acceptance.test.mjs`
- **Scenarios verified over real HTTP + Express (`createFavoriteRouter`, `createRatingRouter`, `accountFixture`):**
  - Reader `alice` adds/lists favorites idempotently (`alice_<bookId>`); reader `bob`'s list stays isolated (`[]`).
  - Pending books return `404 NOT_FOUND` on favorite/rating attempts.
  - `publisher`, `moderator` (`403 FORBIDDEN`), `anonymous` (`401 AUTH_REQUIRED`), and `banned` (`403 ACCOUNT_RESTRICTED`) callers are rejected on reader-only routes without changing state.
  - Multi-reader rating summary rounding (`5 + 2 -> 3.50`, after `bob` deletes -> `1` rating, `5.00`) and reader isolation.
  - Banning the `publisher` hides their approved book from `alice`'s favorites list and public ratings (`404 NOT_FOUND`) without deleting stored records.

#### 5. Exact Verification Commands Observed (2026-12-01)

| Command | Result |
|---|---|
| `npm run typecheck` | Exit 0 (`@library-flow/shared`, `@library-flow/backend`, `@library-flow/frontend`) |
| `npm run build` | Exit 0 (`vite build` 204 modules; existing >500 kB chunk warning) |
| `npm run test:sprint1` | **20 passed, 0 failed, 0 skipped, 0 TODO** |
| `npm run test:sprint2` | **230 passed, 0 failed, 0 skipped, 0 TODO** |
| `npm run test:sprint3` | **56 passed, 0 failed, 0 skipped, 0 TODO** |
| `npm test` (total) | **306 passed, 0 failed, 0 skipped, 0 TODO** |

- **Remaining before `S3-AC-002`, `S3-AC-004`, `S3-AC-012`, `S3-AC-013`, `S3-AC-016` can be marked `Passed`:**
  1. Carlos's review and explicit disposition on `S3-AC-016` (notably `TC-S2-026` book offline mutation queue deferral and Sprint 2 rows).
  2. Live deployed browser verification on Netlify/Render (`VITE_CONTENT_MODE=cloud`) for Sprint 3 favorites (`S3-AC-002`) and ratings (`S3-AC-004`) with real Firebase tokens (`S3-AC-013`), plus Carlos's final `S3-AC-015` demo and sign-off.
- **Reviewer:** Sentinel (`Cesar Cutberto Hortelano Jimenez`) — awaiting Carlos Gabriel Martinez Bazaldua's review.