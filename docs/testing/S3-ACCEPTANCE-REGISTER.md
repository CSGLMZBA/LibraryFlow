# Sprint 3 Acceptance Register

## Status

Sprint 3 includes cutover, favorites, ratings, authorization, operations,
verification and release sign-off. Deferred rows are backlog, not passed.

| ID | Scope | Required Evidence | Status |
|---|---|---|---|
| S3-AC-001 | Collections | Create, update, private ownership, empty state | Deferred (backlog) |
| S3-AC-002 | Favorites | Add/remove/list/private behavior | Pending |
| S3-AC-003 | Favorite notifications | Idempotent update notification | Deferred (backlog) |
| S3-AC-004 | Ratings | One per reader, update/delete, average | Pending — frontend layer verified 2026-11-28; awaiting S3-T02 backend for full integration |
| S3-AC-012 | Sprint 2 cutover | Cloud mode verified live in a browser; test TODOs reconciled under S3-AC-016 | Pending |
| S3-AC-013 | Reader authorization | Anonymous and restricted accounts denied as applicable; another reader cannot modify private records | Pending — frontend layer verified 2026-11-28; awaiting S3-T02 backend for full integration |
| S3-AC-014 | Storage and worker operations | Private storage checks, secret rotation and successful scheduled workflow, without exposing secrets | Pending — all operations checks passed 2026-12-01; awaiting Carlos's review |
| S3-AC-015 | Release and decisions | Account-deletion scope and retention decision, baseline checks, deployed demo and Carlos's sign-off | Pending |
| S3-AC-016 | Acceptance reconciliation | Each previously reported TODO and outstanding Sprint 2 row has evidence or an owner-approved disposition; in-scope cases pass | Pending |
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

- **Date:** 2026-11-29 ~00:05 UTC (2026-11-28 ~18:05 America/Mexico_City)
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
  the S2-AC-007 automated tests. Application expiry is disabled on the server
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