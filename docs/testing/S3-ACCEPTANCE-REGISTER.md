# Sprint 3 Acceptance Register

## Status

Sprint 3 includes cutover, favorites, ratings, authorization, operations,
verification and release sign-off. Deferred rows are backlog, not passed.

On 2026-12-02, Carlos Gabriel Martinez Bazaldua decided to close Sprint 3
administratively with limitations. This is a management status decision, not
evidence that pending checks passed or that the technical completion gate was
met. The pending and deferred results below retain their existing dispositions
and require follow-up.

| ID | Scope | Required Evidence | Status |
|---|---|---|---|
| S3-AC-001 | Collections | Create, update, private ownership, empty state | Deferred (backlog) — Carlos approved 2026-12-01 |
| S3-AC-002 | Favorites | Add/remove/list/private behavior | Pending — local backend, UI, and cross-role HTTP integration verified 2026-12-01; live deployed browser check and Carlos's review outstanding |
| S3-AC-003 | Favorite notifications | Idempotent update notification | Deferred (backlog) |
| S3-AC-004 | Ratings | One per reader, update/delete, average | Pending — local backend, UI, and cross-role HTTP integration verified 2026-12-01 (E2E visibility fixture fixed); live deployed browser check and Carlos's review outstanding |
| S3-AC-012 | Sprint 2 cutover | Cloud mode verified live in a browser; test TODOs reconciled under S3-AC-016 | Pending — Carlos approved live browser cloud-mode round trip 2026-12-01; S3-AC-016 reconciliation and Carlos's final disposition outstanding |
| S3-AC-013 | Reader authorization | Anonymous and restricted accounts denied as applicable; another reader cannot modify private records | Pending — frontend evidence 2026-11-28; local backend guards 2026-11-30; local ratings E2E and cross-role HTTP E2E verified 2026-12-01; live deployed integration and human review outstanding |
| S3-AC-014 | Storage and worker operations | Private storage checks, secret rotation and successful scheduled workflow, without exposing secrets | Passed — Carlos reviewed and approved 2026-12-01; limitations recorded below |
| S3-AC-015 | Release and decisions | Account-deletion scope and retention decision, baseline checks, deployed demo and Carlos's sign-off | Pending |
| S3-AC-016 | Acceptance reconciliation | Each previously reported TODO and outstanding Sprint 2 row has evidence or an owner-approved disposition; in-scope cases pass | Ready for review / Pending sign-off — partial owner-approved deferrals recorded 2026-12-01; all 11 Sprint 2 TODOs individually reconciled 2026-12-01 (0 TODOs remaining on `test/s3-t04-acceptance-reconciliation`); awaiting Carlos's disposition on `ENABLE_BAN_API` and Sprint 2 rows |
| S3-AC-005 | Publisher follows | Follow/unfollow/list/update notification | Deferred (backlog) |
| S3-AC-006 | Pricing | Valid/invalid USD price and ownership | Deferred (backlog) |
| S3-AC-007 | Dummy purchases | Purchase record unlocks permitted rating behavior | Deferred (backlog) |
| S3-AC-008 | Full moderation | Ban, lift, hide content, delete, restore | Deferred (backlog) |
| S3-AC-009 | Account lifecycle | 30-day deletion and blocked login | Deferred (backlog) |
| S3-AC-010 | Platform quality | Accessibility, responsive UI, backup/restore, monitoring | Deferred (backlog) |
| S3-AC-011 | Final deployment | Netlify/Render live health and complete demo | Deferred (backlog) |

Technical completion requires every non-deferred row to pass with evidence.
The administrative closure above does not establish technical completion.
An owner-approved deferral must identify the specific out-of-scope item and
does not turn a skipped test or pending acceptance result into a pass.

### S3-AC-016 owner-approved deferrals (2026-12-01)

Carlos approved the following scope dispositions for the reduced Sprint 3.
These decisions close only the scope-disposition part of reconciliation; they
do not make an acceptance test pass or complete S3-AC-016.

| Item | Disposition | Rationale / boundary |
|---|---|---|
| PB-010 / S3-AC-001 collections | Defer to post-Sprint 3 backlog; no implementation required for this release. | Collections are explicitly outside the reduced Sprint 3 scope. |
| TC-S2-022 publisher revocation blocks uploads | Defer to the post-Sprint 3 full-moderation backlog. | Publisher revocation is outside reduced scope; the mandatory approved-publisher boundary remains in scope. |
| TC-S2-026 offline mutation replay | Defer the full Sprint 2 client/server replay scenario. | Full Sprint 2 cloud mutation replay is outside the reduced feature delivery; this does not waive Sprint 3 favorites/rating offline checks. |
| TC-S2-036, TC-S2-037, TC-S2-038, TC-S2-039 ban management | Defer ban creation, lifting/moderator API, and associated full moderation scenarios to the post-Sprint 3 backlog. | Full moderation is explicitly deferred. S3-AC-013 still requires reader authorization, restricted-account denial, and public visibility checks; this deferral does not waive those checks. |

The following TODO cases remain in scope and must be run with valid evidence
or fixed by their implementation owners before reconciliation can finish:
TC-S2-011 (approval and role grant), TC-S2-013 (approval notification failure),
TC-S2-014 (stale approval revision), TC-S2-018 (rejected applicant remains a
reader), and TC-S2-020/021 (pending/rejected applicants cannot upload).
Cesar owns the acceptance execution and recording under S3-T04; Juan and Bryan
must support implementation, provider integration, and any required fixes.
The other outstanding Sprint 2 acceptance rows also need evidence or an
owner-approved disposition. S3-AC-016 remains pending final sign-off.

### S3-AC-014 initial partial evidence (2026-11-25)

On 2026-11-25, Carlos reported updating the worker secret in Render and
GitHub while the workflow was disabled. After re-enabling it, a
[manual run](https://github.com/CSGLMZBA/LibraryFlow/actions/runs/45736168783)
on `main` completed successfully against the deployed backend: it claimed
zero deletion jobs and reported zero failures. Application expiry reported
`enabled: false`, so that run did not verify expiration. At that time, a
successful scheduled run and remaining storage evidence were still required.
See the completed 2026-12-01 evidence and owner disposition below.

### S3-AC-015 partial evidence

On 2026-11-25, Carlos selected a 30-day grace period, deletion of personal data
and user contributions where permitted, and retention of only necessary audit
records. On 2026-12-01, he confirmed the interim policy to retain the minimum
audit metadata needed for security and accountability, set no fixed duration,
and avoid automatic purges until legal obligations are reviewed. The detailed
data inventory, treatment of published books and third-party data, and
operational procedure still need review; permanent account deletion remains
deferred. This records policy decisions, not a verified deletion
implementation. Baseline checks, deployed demo review, and release sign-off
were still pending when this partial record was written; see the dated
integration checks below for current local baseline results.

### S3-AC-015 integration checks (2026-12-01)

- **Owner:** Carlos Gabriel Martinez Bazaldua
- **Environment:** Local Linux checkout on `chore/s3-deployment-worker-security`,
  fast-forwarded to `origin/develop` at `03aef558`.
- **`npm run typecheck`:** Passed.
- **`npm run build`:** Passed. Vite emitted the existing warning that the
  654.93 kB frontend chunk exceeds the 500 kB advisory threshold.
- **`npm test`:** Failed in Sprint 3 on `03aef558` prior to merging `S3-T04`.
  Sprint 1 reported 20 passed, 0 failed; Sprint 2 reported 219 passed, 0 failed,
  11 TODO; Sprint 3 reported 43 passed, 12 failed. Eleven favorites UI cases
  failed with `React is not defined` because the test runner did not use the
  frontend JSX configuration. The ratings HTTP integration case failed with
  `VISIBILITY_UNAVAILABLE` because its test did not initialize the
  account/public-visibility fixture. Both issues were addressed on
  `test/s3-t04-acceptance-reconciliation` and require re-verification on the
  merged integration branch.
- **Dependency audit:** `npm audit` reported 15 advisories (6 high, 9 moderate,
  0 critical). `npm audit --omit=dev` reported the same counts. This does not
  establish exploitability, but the high advisories require technical
  triage/disposition before the no-high-finding release gate can be claimed.
- **Disposition:** This provides a local integration baseline, not a release
  pass. S3-AC-015 remains `Pending` until test failures and dependency findings
  are resolved or formally dispositioned, the deployed demo is reviewed, and
  Carlos records sign-off. Do not mark the Sprint 3 gate complete from the
  successful typecheck/build alone.

### S3 release follow-up (2026-12-02)

- **Baseline:** local `develop` at `5e8abd4`; `npm run typecheck`,
  `npm run build`, and `npm test` passed (306 tests, no failures or TODOs).
- **Deployment:** the read-only `npm run deploy:check` passed 7/7. In the
  deployed browser, Carlos authorized a reader test using "Guia de SCRUM".
  The signed-in reader could open its catalog details, but no favorites or
  ratings controls were visible. No favorite or rating was created or changed.
  Carlos clarified the deployed site does not yet include the unpublished
  `develop` changes, so this is not evidence that the new controls are broken.
- **Persistence limitation:** the backend defaults to in-memory favorites
  and ratings repositories. Local automated tests do not establish durability
  across a server restart or across instances. This remains a release concern
  requiring owner review; no production persistence claim is made here.
- **Local persistence follow-up:** the unmerged remediation branch selects
  Firestore favorites and transactional ratings when `ENABLE_CLOUD_CONTENT=true`;
  the default remains in-memory and existing records are not migrated. A
  disposable local Auth/Firestore emulator and cloud-mode browser verified
  reader registration, favorite creation, rating creation, backend restart,
  reload of both records, rating update, a second reader's empty favorites,
  and a second rating and deletion with correct average. The separate
  `s3-reader-firestore-emulator.test.mjs` also passed concurrent create/update
  and conflict checks against the emulator. These checks do not
  establish production Firestore rules, deployed behavior, or live-provider
  durability. The browser initially showed duplicate Notifications regions
  after switching accounts; distinct React keys were applied on this branch and
  a repeat account switch showed one region and the correct private favorites.
  An immediate post-registration login was initially rejected once before a
  later retry succeeded. The local authentication follow-up in
  [Orwell's S2-T01 log](../agent-logs/orwell-s2-t01-login-retry.md) verified
  the revocation-second case and a bounded retry in the emulator; deployed
  verification remains outstanding.
- **S3-T02 review follow-up:** Carlos authorized Orwell's handoff and the
  internal exact-sum summary field on 2026-12-02. Local fake-store and
  disposable Firestore emulator tests verified that an inconsistent summary
  fails explicitly and does not change the rating; the full local suite passed
  314 tests. See [the session log](../agent-logs/orwell-s3-t02-persistence.md).
  This is partial local evidence, not deployed acceptance or owner sign-off.
- **S3-T03 contract-only preparation:** an isolated reader-scoped queue,
  ordered simulated replay and unsent notice passed local fake-IndexedDB and
  UI tests on 2026-12-02. They are not wired into the running favorites flow;
  S3-AC-002 remains pending. See
  [Orwell's session log](../agent-logs/orwell-s3-t03-favorite-queue.md).
- **S3-T02 rating replay server:** on 2026-12-02, local service/route tests
  and disposable Firestore emulator tests exercised reader-scoped replay,
  concurrent IDs and replay after deletion. The client does not yet send the
  IDs; this is partial local evidence, not offline or deployed acceptance.
  See [Orwell's persistence log](../agent-logs/orwell-s3-t02-persistence.md).
- **Dependency remediation:** on `chore/s3-dependency-remediation`, scoped
  overrides update the vulnerable gRPC, EPUB XML parser, and WebSocket driver
  dependencies. A clean `npm ci` and `npm audit --omit=dev` report 0 critical,
  0 high, and 8 moderate advisories. This branch is not deployed; production
  cannot be treated as remediated until the change is reviewed and released.
  Two overrides exceed their parent packages' declared dependency ranges.
  Compatibility checks cover EPUB XML fallback parsing and Firestore
  client initialization. A disposable Firestore emulator transaction and a
  local EPUB browser reading session are recorded in the Orwell logs; neither
  establishes deployed provider compatibility. The browser uses its native
  XML parser, so the EPUB session does not exercise the Node XML fallback.
- **Local EPUB reader check:** on 2026-12-02 an original disposable two-chapter
  EPUB was downloaded into IndexedDB, opened, navigated forward and backward,
  then reopened after reload and navigated with the browser network offline.
  The fixture and offline copy were removed. See
  [Orwell's local verification log](../agent-logs/orwell-s3-t01-epub-check.md).
- **Disposition:** S3-AC-002, S3-AC-004, S3-AC-013, S3-AC-015, and S3-AC-016
  remain pending. A passing local audit or deployment health check is not
  final release sign-off.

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

> **State: `Passed`** — Carlos reviewed and approved the recorded evidence on
> 2026-12-01. The limitations below remain visible; the acceptance result does
> not claim a live deletion job or application-expiry verification.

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

- **Reviewer:** Carlos Gabriel Martinez Bazaldua
- **Disposition:** Accepted 2026-12-01 based on successful scheduled
  authentication, deployment checks, storage checks, and recorded secret
  rotation. No due deletion job was available during the scheduled run, and
  application expiry was disabled; neither is represented as live-verified.

---

### S3-AC-012 live browser cloud-mode evidence (2026-12-01)

> **State: `Pending`** — Carlos reviewed and approved the live browser evidence
> on 2026-12-01. The row cannot pass until required TODO reconciliation under
> S3-AC-016 is complete.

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
  "Guia de SCRUM". On 2026-12-01, Carlos decided to retain both for now.
  Cleanup remains a follow-up owned by Carlos before a later release/deployment
  review; no deletion was performed.
- **Reviewer:** Carlos Gabriel Martinez Bazaldua
- **Disposition:** Live browser verification accepted by Carlos on 2026-12-01.
  Keep S3-AC-012 pending until S3-AC-016 reconciliation is complete.

---

### S3-AC-016 & Cross-Role Acceptance Evidence (2026-12-01 — Sentinel / S3-T04)

> **State: `Ready for review`** — All 11 Sprint 2 `test.todo` cases have been individually reconciled (0 TODOs remaining in `npm test` on the reconciliation branch), Sprint 3 baseline test-runner/fixture defects on `develop` (`03aef55`) were identified and resolved on branch `test/s3-t04-acceptance-reconciliation`, and cross-role HTTP E2E verification passed locally. Final `Passed` status requires Carlos's disposition on the recorded exceptions/deferrals and live deployed verification of Sprint 3 favorites/ratings.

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
| `TC-S2-026` | `s2-security-session.test.mjs` | **Partial Pass + Deferred Full Replay** | Automated E2E replay test passes using `createCloudRatingService` + `ratingRepository` (`fake-indexeddb`) queuing an offline mutation (`OFFLINE_QUEUED`) and replaying via `syncPendingMutation` against real Express `createRatingRouter` (including `409 REVISION_CONFLICT` non-retry cleanup). Sprint 2 books and applications do *not* implement a persistent IndexedDB offline mutation queue (books send `mutationId` for server-side idempotent replay and applications/books use read-only offline caches). This gap remains within the approved deferral of the full Sprint 2 replay scenario above; it is not a passed full replay test. Sprint 3 favorites/rating offline checks remain in scope. |
| `TC-S2-036` | `s2-security-session.test.mjs` | **Implemented & Passed** (real `createBanRouter`) | Verified `POST /accounts/:uid/ban` with `endsAt` returns `200`, records `ban` and `ban_changed` notice, enforces `403 ACCOUNT_RESTRICTED` with reason/end time, and automatically expires after `endsAt`. *Limit:* `ENABLE_BAN_API` defaults to `false` unless enabled in Render. |
| `TC-S2-037` | `s2-security-session.test.mjs` | **Implemented & Passed** (real `createBanRouter`) | Verified `POST /accounts/:uid/ban` with `permanent: true` persists restriction across simulated days until `POST /accounts/:uid/lift-ban` (`200`). |
| `TC-S2-038` | `s2-security-session.test.mjs` | **Implemented & Passed** (real `createBanRouter`) | Verified anonymous caller receives `401 AUTH_REQUIRED`, `reader` and `publisher` callers receive `403 FORBIDDEN`, target remains unbanned, and `unauthorized_ban_attempt` audit records are persisted. |
| `TC-S2-039` | `s2-security-session.test.mjs` | **Implemented & Passed** (real routers + `BookService`) | Verified banned callers receive `403 ACCOUNT_RESTRICTED` across `bookRouter` (`POST /:id/comments`, `POST /`), `favoriteRouter`, `ratingRouter`, and `publisherApplicationRouter`, and verified `BookService` with `accountSessionPolicy.isPublicContentVisible` hides a banned publisher's approved books from catalog and detail queries. |

#### 3. Outstanding Sprint 2 Acceptance Rows — Dispositions for Carlos (`S3-AC-016`)

| Sprint 2 Row | Current Status | Automated / Live Evidence Available | Remaining Item for Carlos's Sign-Off |
|---|---|---|---|
| `S2-AC-001` – `S2-AC-004` | Automated + Live Cutover Verified | `s2-publisher-application.test.mjs`, `s2-cloud-publisher-application.test.mjs`, `s2-t04-ui-contract.test.mjs`, `s2-t05-offline-cache.test.mjs`, plus live browser round trip in `S3-AC-012` (`2026-12-01`) | Confirm `S3-AC-012` + `S3-AC-016` review; scheduled app expiry worker stays `enabled: false` unless turned on in Render (`S3-AC-014`). |
| `S2-AC-005` | Partial (Offline Queue Exception) | `s2-revisions-conflicts.test.mjs`, `s2-cloud-content.test.mjs`, `s2-cloud-offline.test.mjs`, plus live cross-session book persistence in `S3-AC-012` | Review the Sprint 2 row with the approved full replay deferral and its remaining gap (`TC-S2-026` note above). |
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
  1. Carlos's review and explicit disposition on `S3-AC-016`, including the remaining Sprint 2 rows.
  2. Live deployed browser verification on Netlify/Render (`VITE_CONTENT_MODE=cloud`) for Sprint 3 favorites (`S3-AC-002`) and ratings (`S3-AC-004`) with real Firebase tokens (`S3-AC-013`), plus Carlos's final `S3-AC-015` demo and sign-off.
- **Reviewer:** Sentinel (`Cesar Cutberto Hortelano Jimenez`) — awaiting Carlos Gabriel Martinez Bazaldua's review.