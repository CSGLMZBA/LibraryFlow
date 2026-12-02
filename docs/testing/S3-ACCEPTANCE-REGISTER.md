# Sprint 3 Acceptance Register

## Status

Sprint 3 includes cutover, favorites, ratings, authorization, operations,
verification and release sign-off. Deferred rows are backlog, not passed.

| ID | Scope | Required Evidence | Status |
|---|---|---|---|
| S3-AC-001 | Collections | Create, update, private ownership, empty state | Deferred (backlog) — Carlos approved 2026-12-01 |
| S3-AC-002 | Favorites | Add/remove/list/private behavior | Pending |
| S3-AC-003 | Favorite notifications | Idempotent update notification | Deferred (backlog) |
| S3-AC-004 | Ratings | One per reader, update/delete, average | Pending — local end-to-end integration verified 2026-12-01 |
| S3-AC-012 | Sprint 2 cutover | Cloud mode verified live in a browser; test TODOs reconciled under S3-AC-016 | Pending — Carlos approved the live browser evidence 2026-12-01; S3-AC-016 reconciliation remains outstanding |
| S3-AC-013 | Reader authorization | Anonymous and restricted accounts denied as applicable; another reader cannot modify private records | Pending — frontend evidence 2026-11-28; local backend guards verified 2026-11-30; local ratings end-to-end integration verified 2026-12-01; live integration and human review outstanding |
| S3-AC-014 | Storage and worker operations | Private storage checks, secret rotation and successful scheduled workflow, without exposing secrets | Passed — Carlos reviewed and approved 2026-12-01; limitations recorded below |
| S3-AC-015 | Release and decisions | Account-deletion scope and retention decision, baseline checks, deployed demo and Carlos's sign-off | Pending |
| S3-AC-016 | Acceptance reconciliation | Each previously reported TODO and outstanding Sprint 2 row has evidence or an owner-approved disposition; in-scope cases pass | Pending — partial owner-approved deferrals recorded 2026-12-01; in-scope TODO cases and remaining Sprint 2 dispositions still open |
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
owner-approved disposition. S3-AC-016 remains `Pending`.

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
- **`npm test`:** Failed in Sprint 3. Sprint 1 reported 20 passed, 0 failed;
  Sprint 2 reported 219 passed, 0 failed, 11 TODO; Sprint 3 reported 43 passed,
  12 failed. Eleven favorites UI cases fail with `React is not defined` because
  the test runner does not use the frontend JSX configuration. The ratings
  HTTP integration case fails with `VISIBILITY_UNAVAILABLE` because its test
  does not initialize the account/public-visibility fixture. These are
  unresolved integration/test blockers; no code fix was made during this
  release check.
- **Dependency audit:** `npm audit` reported 15 advisories (6 high, 9 moderate,
  0 critical). `npm audit --omit=dev` reported the same counts. This does not
  establish exploitability, but the high advisories require technical
  triage/disposition before the no-high-finding release gate can be claimed.
- **Disposition:** This provides a local integration baseline, not a release
  pass. S3-AC-015 remains `Pending` until test failures and dependency findings
  are resolved or formally dispositioned, the deployed demo is reviewed, and
  Carlos records sign-off. Do not mark the Sprint 3 gate complete from the
  successful typecheck/build alone.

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