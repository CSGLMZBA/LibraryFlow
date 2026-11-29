# Yuki — S3-T06 Baseline Verification & Audit Log

## Assignment

- Date: 2026-11-28
- Task ID: `S3-T06`
- Sprint: Sprint 3 (reduced scope)
- Owner: Dante Uriel Juárez Tolentino
- Agent: Yuki
- Branch: `feat/S3-ratings-ui`
- User Story: `US-REA-016` (Book Reviews — reduced scope without purchase gate per `SPRINT-003.md`)
- Contract Sections: `SPEC-003-CONTRACTS.md` §§1, 4, 8, 9, 10
- Dependencies: `S3-T02` (Juan Carlos Zúñiga Alfaro); UI coordination with `S3-T03` (Karlo Silvestre de la Cruz Flores)
- Acceptance IDs: `S3-AC-004` (primary), `S3-AC-013` (cross-cutting reader authorization)
- Evidence Link: `docs/testing/S3-ACCEPTANCE-REGISTER.md` (`S3-AC-004` and `S3-AC-013` remain `Pending`)
- Status: `Blocked` (awaiting owner direction on baseline `fake-indexeddb` dependency failure; `S3-T02` ratings backend remains incomplete, proceeding under contract-only handoff once baseline is cleared)

## Technical Audit Summary

- **Monorepo wiring:** `packages/shared` exports pure TypeScript DTOs and validation limits with zero runtime dependencies. `apps/backend` exposes Express v5 routes under `/api/v1` with server-side Firebase auth guards (`requireAuth`, `readerGuard`, `publisherGuard`, `moderatorGuard`) and toggles between in-memory and Firestore storage via `ENABLE_CLOUD_CONTENT=true`. `apps/frontend` uses two independent mode switches: `VITE_AUTH_MODE` (`local` IndexedDB/PBKDF2 vs `cloud` Firebase + `/api/v1/auth/*`) and `VITE_CONTENT_MODE` (`local` IndexedDB `LibraryFlowDB` v2 vs `cloud` REST via `cloudContentApi`).
- **Frontend HTTP client & layer conventions:** `apps/frontend/src/services/cloud-content-api.ts` validates sessions via `auth.getCurrentSession()`, attaches `Authorization: Bearer <id-token>`, enforces `cache: "no-store"`, unwraps `ApiResponse<T>`, and raises `ContentApiError` (preserving `data` on `409 REVISION_CONFLICT`). Note: `request()` currently types only `"GET" | "POST" | "PATCH" | "DELETE"` and will need `"PUT"` added for ratings. UI components follow `pages/ -> hooks/services -> repositories` without direct `fetch` calls, use Tailwind CSS CDN (`apps/frontend/index.html`), semantic/accessible markup, and English-only text.
- **Integration target:** There is no standalone `BookDetailPage.tsx` in `apps/frontend/src/pages/`. Book details render inline inside `apps/frontend/src/pages/CatalogPage.tsx` (`selectedBook` section). Ratings UI will integrate into that book-detail section via dedicated components/services while leaving `apps/frontend/src/components/BookCard.tsx` untouched to avoid colliding with `S3-T03` (Karlo).

## SPEC-003-CONTRACTS.md & Contract-Only Handoff Notes

- **Already present in `@library-flow/shared` (`packages/shared/src/types/rating.ts`):**
  - `RatingStars` (`1 | 2 | 3 | 4 | 5`), `Rating`, `RatingResponse` (`Rating & { readerDisplayName?: string }`), `RatingSummary` (`bookId`, `count`, `average`, `updatedAt`), `SetBookRatingDto` (`{ stars, revision?: number }`), and `DeleteBookRatingDto` (`{ revision }`).
  - `Book` (`packages/shared/src/types/book.ts`) does not embed `RatingSummary`.
- **Missing in `@library-flow/backend` (`S3-T02`):**
  - `apps/backend` currently implements only Favorites (`S3-T02` partial delivery). No ratings repository, service, controller, or `/books/:bookId/rating(s)` routes exist yet.
- **Contract-only handoff plan for `S3-T06`:**
  - Implement local IndexedDB persistence/service parity (`VITE_CONTENT_MODE=local`) plus the cloud adapter (`VITE_CONTENT_MODE=cloud`) targeting `PUT /api/v1/books/:bookId/rating`, `DELETE /api/v1/books/:bookId/rating`, and `GET /api/v1/books/:bookId/ratings`.
  - Because `SPEC-003-CONTRACTS.md` §4 does not explicitly specify the `GET /books/:bookId/ratings` response envelope payload shape, the frontend cloud adapter assumes `{ summary: RatingSummary; ratings: RatingResponse[] }` until `S3-T02` backend routes are delivered and verified.
  - Required UI states per `SPEC-003-CONTRACTS.md` §§1, 4, 8, 9: `loading`, `empty`, `signed-out`, `error` with safe message and retry action, `offline` indicator distinguishing cached data from unsent mutations, explicit handling of `VALIDATION_ERROR`, `AUTH_REQUIRED`, `ACCOUNT_RESTRICTED`, `DUPLICATE_RESOURCE`, and `REVISION_CONFLICT`, keyboard accessibility, and responsive layout across `320px`, `768px`, and `1280px`.
  - Per `SPRINT-002-003-TASK-BOARD.md`, `S3-T06` remains blocked from final integration and `Done`, and `S3-AC-004` stays `Pending`, until `S3-T02` is complete and live/focused acceptance runs pass.
- **Documentation discrepancy observation (read-only note; `SPEC-003-CONTRACTS.md` not modified):**
  - In `docs/specs/SPEC-003-CONTRACTS.md` §10 (lines 263–264), the deliverable table swaps Karlo and Dante (`Karlo` listed for ratings and `Dante` for pricing/purchase/account), whereas `docs/sprints/SPRINT-003.md` and `docs/sprints/SPRINT-002-003-TASK-BOARD.md` normatively assign `S3-T06` (Ratings UI, `US-REA-016`) to Dante Uriel Juárez Tolentino and `S3-T03` (Favorites UI, `US-REA-008`) to Karlo Silvestre de la Cruz Flores.

## Baseline Verification Commands & Observed Results

Environment: Windows PowerShell (local checkout on branch `feat/S3-ratings-ui`, executed via `npm.cmd` because PowerShell execution policy blocks `npm.ps1`).

1. `npm.cmd run build -w @library-flow/shared`
   - **Result:** Passed (exit code `0`). Compiled `@library-flow/shared` (`dist/` now includes `rating.d.ts`/`rating.js` and `favorite.d.ts`/`favorite.js`).
2. `npm.cmd run typecheck`
   - **Result:** Passed (exit code `0`). Zero TypeScript errors across `@library-flow/shared`, `@library-flow/backend`, and `@library-flow/frontend`.
3. `npm.cmd run build`
   - **Result:** Passed (exit code `0`). Built `@library-flow/shared`, `@library-flow/backend`, and `@library-flow/frontend` (Vite transformed 194 modules in 8.23s).
4. `npm.cmd test`
   - **Result:** **Failed** (exit code `1`).
   - `test:sprint1`: Passed (`20` tests, `20` pass, `0` fail, `0` skipped, `0` todo).
   - `test:sprint2`: **Failed** (`224` tests, `14` suites, `211` pass, `2` fail, `0` skipped, `11` pre-existing TODO). Failures:
     - `docs/testing/s2-cloud-offline.test.mjs`: `ERR_MODULE_NOT_FOUND: Cannot find package 'fake-indexeddb'`.
     - `docs/testing/s2-t05-offline-cache.test.mjs`: `ERR_MODULE_NOT_FOUND: Cannot find package 'fake-indexeddb'`.
   - `test:sprint3` (aborted by `&&` during `npm test`; run independently for observation via `npm.cmd run test:sprint3`): Passed (`3` tests in `docs/testing/s3-favorites-backend.test.mjs`, `3` pass, `0` fail, `0` skipped, `0` todo).

## Blocker & Next Step

- Both `node_modules/fake-indexeddb` and `apps/frontend/node_modules/fake-indexeddb` are absent in the current workspace checkout, causing the 2 existing Sprint 2 IndexedDB tests to fail under `npm test`.
- Per `Starter.md` §3.5, stopping before any `apps/frontend` implementation and awaiting owner direction (e.g., authorization to run `npm install` or confirm workspace setup) and review before the first commit.
