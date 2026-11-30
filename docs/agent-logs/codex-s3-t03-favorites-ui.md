# Codex — S3-T03 Favorites UI

## Session

- Date: 2026-11-30
- Owner: Karlo Silvestre
- Agent: Codex
- Task: S3-T03
- Sprint: 3
- Branch: `feature/S3-T03-favorites-ui`
- Task status: In progress
- Review: Karlo Silvestre approved the Stage 1 implementation for Commit 1.
- Commit subject: `feat(favorites) [Karlo Silvestre]: add favorites API client and service`
- Story and acceptance: [US-REA-008](../user_stories/REA/US-REA-008-SaveFavorites.md), [S3-AC-002](../testing/S3-ACCEPTANCE-REGISTER.md)
- Contract: [SPEC-003-CONTRACTS.md](../specs/SPEC-003-CONTRACTS.md), sections 1, 3, 8, and 9

## Implementation

- Added authenticated calls for `GET /api/v1/favorites`, `PUT /api/v1/books/:bookId/favorite`, and `DELETE /api/v1/books/:bookId/favorite`. All three use the existing session revalidation, Bearer token, and HTTP client.
- Exposed `listFavorites`, `addFavorite`, and `removeFavorite` through the favorites service using the shared `Favorite` and `ApiResponse<T>` types. The service preserves API error codes and distinguishes content transport failures from authentication connectivity failures.

## Files

- [cloud-content-api.ts](../../apps/frontend/src/services/cloud-content-api.ts)
- [favorite-service.ts](../../apps/frontend/src/services/favorite-service.ts)
- `docs/agent-logs/codex-s3-t03-favorites-ui.md`

## Verification

The Stage 1 checks ran in the local Windows checkout with PowerShell and Node.js v24.13.0.

| Check | Observed result |
| --- | --- |
| `npm run typecheck` | Passed, exit 0. |
| `npm run build` | Passed, exit 0. Vite reported a bundle chunk above 500 kB. |
| `node --import tsx --test --test-reporter tap docs/testing/s3-favorites-backend.test.mjs` | 3 passed, 0 failed. |
| `npm test` | 255 passed, 0 failed, 11 TODO. |
| Inline adapter checks via `node --import tsx --input-type=module` | Passed with a simulated reader and mocked transport. Checked all three methods and paths, URL encoding, the Bearer header, no request body, an empty list, missing session, 401, 403, 404, and connection failures. |
| `git diff --check` and a separate whitespace check of the new service | Passed during the Stage 1 implementation review. |

## Dependencies and limitations

- `S3-T02` (Juan) owns the backend handoff. The current favorites repository stores records in process memory. Durable persistence and the offline contract are pending.
- `S3-T05` (Bryan, with Juan) must verify server-side reader role enforcement and restricted-account responses with real sessions. The favorites routes currently use the general authentication guard.
- Browser verification with real reader sessions is pending for `S3-AC-002`. The inline adapter checks used mocked responses. Stage 1 covers API communication. UI, local persistence, and an offline mutation queue are outside this commit.

## Stage 2 — Favorites UI and read-only IndexedDB cache

- Date: 2026-11-30
- Owner: Karlo Silvestre
- Agent: Codex
- Task: S3-T03, Sprint 3
- Branch: `feature/S3-T03-favorites-ui`
- Base: `0849284`
- Status: In progress. The owner approved Stage 2 with the button adjustment recorded below.

### Implementation

- `App.tsx` adds reader-only My Favorites navigation, shares one favorites state across views, and invalidates that state at the start of logout.
- `CatalogPage.tsx` places the favorite action beside the existing book-details button. It opens a saved book using the latest approved catalog and keeps the ratings section in place.
- `FavoriteButton.tsx` and `MyFavoritesPage.tsx` provide accessible controls, loading, empty, error and retry states, and an offline view with the snapshot date.
- `useFavorites.ts` shares membership and in-flight public catalog reads, applies mutations after the server confirms them, and ignores work from superseded sessions.
- `favorite-cache.ts` keeps one validated snapshot per reader UID. Each snapshot stores the save time and each book's ID, title and author. Cache deletion runs after earlier writes on logout or account switch.
- `cloud-content-api.ts` and `favorite-service.ts` pass the expected UID through the existing session revalidation so a changed or non-reader session cannot send an operation from the old view.

### Verification

| Check | Observed result |
| --- | --- |
| `npm run typecheck` | Passed, exit 0. |
| `npm run build` | Passed, exit 0. Vite reported a bundle chunk above 500 kB. |
| `npm test` | 255 passed, 0 failed, 11 TODO. |
| Chrome headless with a local Vite fixture, simulated reader sessions and API responses | Passed. Checked one initial favorites/public-catalog read, keyboard add and focus, repeated clicks, list and book details, online reload, 320/768/1280 px layouts, read-only offline view and reconnect, omitted unavailable book, failed list and retry, removal, account switch with delayed mutation, logout cache cleanup, and the signed-out catalog. Offline was simulated through browser connectivity events. |
| Inline `node --import tsx --input-type=module` checks with `fake-indexeddb` and a simulated HTTP transport | Passed. Checked minimal snapshots, UID separation, rejected invalid dates, fields and duplicate book IDs, deletion after queued writes, and prevention of requests when the revalidated UID or role differs. |
| `git diff --check` and `git diff --no-index --check` for new source files | Passed. |

### Handoff and pending verification

- Juan confirmed in-memory server storage is intentional for this sprint. A browser reload retrieves available favorites from the running process. Records are lost when that process restarts.
- The offline view requires an already verified reader session. The current cloud authentication flow verifies a session online on a cold page load. The browser fixture simulated sessions, so real Firebase sign-in, restricted accounts and an authenticated deployment acceptance run remain pending under `S3-T05` and `S3-AC-002`.
- Ask Juan and Carlos to confirm the favorites replay and idempotency contract under SPEC-003-CONTRACTS.md section 9. The current endpoints do not specify `mutationId` for favorite writes. Offline favorites in Stage 2 are read-only.

### Commit 2 review

- Date: 2026-11-30
- Commit subject: `feat(favorites) [Karlo Silvestre]: add favorites UI and offline cache`
- Karlo Silvestre approved Stage 2 with a native disabled state on `FavoriteButton`. The button now uses `disabled={disabled}` during pending requests.
- Reran `npm run typecheck`, `npm run build`, and `npm test`. All exited 0. The suite reported 255 passes, 0 failures, and 11 TODO. Vite reported the existing bundle-size warning.
- The Chrome headless fixture verified native disabling during both add and remove, a single request despite repeated input, and normal actions after confirmation. The existing ratings interface created, updated, and deleted a rating with a simulated API. The complete Stage 2 browser flow also passed.
- `git diff --check` and the standalone whitespace checks for the new files passed. The commit is limited to the eight Stage 2 frontend files and this log.

## Stage 3 — Automated favorites checks

- Date: 2026-11-30
- Owner: Karlo Silvestre
- Agent: Codex
- Task: S3-T03, Sprint 3
- Branch: `feature/S3-T03-favorites-ui`
- Base: `49c7c94`
- Status: In progress. The owner approved the Stage 3 tests.

### Scope and results

- Added 18 tests in `docs/testing/s3-favorites-ui.test.mjs` using `node:test`, `fake-indexeddb`, and React Test Renderer 18.3.1. The renderer is a development dependency pinned to the project's React version. It runs the actual React components and hook effects in the Node suite.
- The tests simulate signed-in readers, HTTP responses, browser connectivity events, and delayed requests. They cover the authenticated list/add/remove contract, duplicate requests, HTTP 401/403/404, connection errors, retries, UID-scoped storage, malformed records, logout cleanup, stale list and mutation responses, read-only offline data, reconnect, and public book availability.
- `package.json` registers the file in `test:sprint3`, which runs through `npm test`. The first focused run used the root TypeScript configuration and failed when rendering TSX (`React is not defined`). The Sprint 3 command now passes `apps/frontend/tsconfig.json` to tsx for the same automatic JSX transform used by the frontend. The application source is unchanged from `49c7c94`.

### Verification

| Check | Observed result |
| --- | --- |
| `npm exec -- tsx --tsconfig apps/frontend/tsconfig.json --test --test-reporter spec docs/testing/s3-favorites-ui.test.mjs` | 18 passed, 0 failed, 0 TODO. |
| `npm run typecheck` | Passed, exit 0. |
| `npm run build` | Passed, exit 0. Vite reported the existing bundle-size warning. |
| `npm run test:sprint3` | 34 passed, 0 failed, 0 TODO, including the existing favorites and ratings suites. |
| `npm test` | 273 passed, 0 failed, 11 existing TODO. |
| `git diff --check` and `git diff --no-index --check` for the new test file | Passed. |

### Pending verification

- The automated evidence uses simulated sessions, transport, and IndexedDB. Cutberto and the assigned owners will coordinate verification with real Firebase sessions, restricted accounts, and the deployed environment for `S3-AC-002` and `S3-AC-013`.
- Offline favorites remain read-only. The favorites replay and `mutationId` contract under SPEC-003-CONTRACTS section 9 remains pending agreement with Juan and Carlos.

### Commit 3 review

- Date: 2026-11-30
- Commit subject: `test(favorites) [Karlo Silvestre]: add favorites UI and offline tests`
- Karlo Silvestre reviewed and approved all 18 Stage 3 tests.
- Pre-commit verification confirmed `feature/S3-T03-favorites-ui` at `49c7c94`, one `test:sprint3` entry using the frontend JSX configuration, and installed React 18.3.1 satisfying the renderer's `^18.3.1` peer requirement.
- The semantic lockfile diff contains the root development declaration and three development packages: `react-test-renderer`, `react-is`, and `react-shallow-renderer`. The commit is limited to the approved test, manifest, lockfile, and session log.
