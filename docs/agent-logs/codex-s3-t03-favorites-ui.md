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

## Stage 4 — Documentation and verification handoff

- Date: 2026-11-30
- Owner: Karlo Silvestre
- Agent: Codex
- Sprint and task: Sprint 3, `S3-T03`
- Story and acceptance: [US-REA-008](../user_stories/REA/US-REA-008-SaveFavorites.md), CA-001 through CA-004, and [`S3-AC-002`](../testing/S3-ACCEPTANCE-REGISTER.md#status)
- Contract: [SPEC-003-CONTRACTS.md](../specs/SPEC-003-CONTRACTS.md), sections 1, 3, 8, and 9
- Status: In progress. Stage 4 documentation is ready for owner review. The integrated acceptance result remains `Pending`.

### Delivered commits and files

| Commit | Scope |
| --- | --- |
| `0849284` | Favorites API client and service |
| `49c7c94` | Reader UI and offline cache |
| `d468a84` | Automated favorites UI and IndexedDB tests |

| Change | Files |
| --- | --- |
| Created frontend files | [FavoriteButton.tsx](../../apps/frontend/src/components/FavoriteButton.tsx), [MyFavoritesPage.tsx](../../apps/frontend/src/pages/MyFavoritesPage.tsx), [useFavorites.ts](../../apps/frontend/src/hooks/useFavorites.ts), [favorite-cache.ts](../../apps/frontend/src/repositories/favorite-cache.ts), [favorite-service.ts](../../apps/frontend/src/services/favorite-service.ts) |
| Modified frontend files | [App.tsx](../../apps/frontend/src/App.tsx), [CatalogPage.tsx](../../apps/frontend/src/pages/CatalogPage.tsx), [cloud-content-api.ts](../../apps/frontend/src/services/cloud-content-api.ts) |
| Test and documentation files | Created [s3-favorites-ui.test.mjs](../testing/s3-favorites-ui.test.mjs) and this session log. Updated [package.json](../../package.json) and [package-lock.json](../../package-lock.json) for the Sprint 3 script and its development renderer. |

### API and reader experience

`favoriteService` uses the existing cloud HTTP client with `Authorization: Bearer <id-token>`. The client revalidates the session and checks the expected reader UID and role before submitting a request. The server takes the actor UID from verified authentication. The service reports confirmed results and errors through the shared `ApiResponse<T>` envelope.

| Method and endpoint | Confirmed result |
| --- | --- |
| `GET /api/v1/favorites` | Returns `Favorite[]` for the caller. `useFavorites` joins the returned IDs with the approved catalog so My Favorites shows only currently available books. |
| `PUT /api/v1/books/:bookId/favorite` | Creates or returns the caller's `Favorite` for that book. |
| `DELETE /api/v1/books/:bookId/favorite` | Removes the caller's favorite and returns `{ removed: true }`. |

`FavoriteButton` sits beside the catalog's book-details button. It shows Add to favorites, Remove from favorites, and the pending state. Native disabling and the shared hook prevent repeated input from starting duplicate requests. The list updates after a successful API response. My Favorites opens from the reader workspace, shows title and author, and opens details through the approved catalog. The UI provides loading, empty, signed-out, error, and retry states.

The `LibraryFlowFavoriteCache` database stores one snapshot per reader UID in `favoritesByReader`. Each snapshot contains the UID, save time, and each book's ID, title, and author. The cache validates the UID, timestamp, fields, and unique book IDs before use. An active, verified reader can view the dated copy offline in read-only mode. Reconnect fetches the server list and refreshes the copy. Logout and account changes invalidate the active favorites state, discard late results, and clear the previous reader's snapshot after any already scheduled cache saves.

### Evidence available for Cutberto

The following results were observed on 2026-11-30 in the local Windows checkout with PowerShell and Node.js v24.13.0. The UI path was Book catalog → My Favorites → book details. The actor fixtures represented two reader accounts and a signed-out session. Requests and account errors were simulated.

| Verification | Expected result | Observed result and artifact |
| --- | --- | --- |
| `npm run typecheck` and `npm run build` | Type checking and compilation succeed. | Both passed. Vite reported the existing bundle-size warning. |
| `npm exec -- tsx --tsconfig apps/frontend/tsconfig.json --test --test-reporter spec docs/testing/s3-favorites-ui.test.mjs` | List, add, remove, private ownership, and offline state work against simulated responses. | 18 passed, 0 failed, 0 TODO. [Runnable test artifact](../testing/s3-favorites-ui.test.mjs). |
| `npm run test:sprint3` | Sprint 3 favorites and ratings suites pass. | 34 passed, 0 failed, 0 TODO. |
| `npm test` | The complete suite exits successfully and reports outstanding cases. | 273 passed, 0 failed, 11 existing TODO. |
| Local Chrome headless fixture used in Stage 2 | Add, list, reload, remove, retry, offline read, reconnect, focus, and UID separation work with delayed and simulated responses. | The recorded scenarios passed, including 320, 768, and 1280 px viewports. See [Stage 2 browser results](#verification-1) and [Commit 2 review](#commit-2-review). |

Karlo reviewed and approved the 18 automated cases. The runnable suite and this session record are the available evidence artifacts. As assigned by [S3-T04](../sprints/SPRINT-002-003-TASK-BOARD.md#sprint-3-tasks-reduced-scope), Cutberto can incorporate these results into the [acceptance register](../testing/S3-ACCEPTANCE-REGISTER.md#evidence-record-format) after the integration run. The local evidence supports frontend behavior and the API contract. Review and disposition of the real-account and deployed scenarios are pending.

### Cutberto verification plan

Use the candidate containing `d468a84` (or its integrated equivalent) and record the build under test. Use an approved cloud-configured test environment with `VITE_AUTH_MODE=cloud`, `VITE_CONTENT_MODE=cloud`, and the corresponding `VITE_API_BASE_URL`. Follow the [authentication handoff](../testing/S2-AUTH-SESSION-HANDOFF.md#configuration) for matched Firebase configuration. Use two independent reader accounts, an approved public book, and an authorized moderator who can change a disposable test book's availability. Run the browser flow against the same backend process when checking page reload. Repeat the applicable scenarios on the approved deployed build.

| Case | Steps to reproduce | Expected result |
| --- | --- | --- |
| CA-001, CA-003 — Save, view, and reload | Sign in as reader A. Add the approved book from Book catalog. Open My Favorites and view the book details. Reload while online and return to My Favorites. | One confirmed favorite appears with title and author. Book details open. A fresh `GET /api/v1/favorites` restores the entry after reload. |
| CA-002 — Remove | Select Remove from favorites and try the control again while the request is pending. Check the list after the response. | The pending control is disabled. One DELETE is sent. The confirmed removal updates the list and catalog control. |
| CA-004 — Reader isolation and logout | As A, save a book. Sign out, then sign in as B in the same browser profile. Open My Favorites and inspect the cache for A. Where a delayed response can be controlled, hold an A request during the account switch and release it once B is active. | A's snapshot is cleared. B sees only B's favorites. The delayed A response does not change B's view or restore A's cache. |
| Public availability | Save a disposable approved book. Have the authorized moderator make it unavailable. Reopen or retry My Favorites while online. | The unavailable book disappears from the list. |
| Offline, retry, and reconnect | With A's verified session active, open My Favorites online to create the snapshot. Go offline in the same tab. Reconnect and use Retry favorites if needed. | The dated copy is readable with changes disabled. On reconnect, a fresh GET refreshes the list. Offline actions create no write to replay. |
| Session and authorization (`S3-T05`, coordinate with Bryan and Juan) | Check the signed-out UI and verify the favorites routes with a missing or invalid session, a non-reader, and a restricted test account. Repeat the reader-isolation scenario with both Firebase readers. | The contract calls for `401 AUTH_REQUIRED` or `401 AUTH_INVALID`, `403 FORBIDDEN` for wrong role, and `403 ACCOUNT_RESTRICTED` for an applicable restriction. Only the authenticated reader's records are visible. Record any gap against the server behavior. |

For each scenario, record the acceptance ID and story or contract reference, date, environment and build, viewport, role and test account type, UI path or route, exact steps, expected and actual results, artifact or deployment link, reviewer, and disposition. For a failed scenario, include an owner, reproduction, issue reference, and retest date.

### Limitations and owners

- Real Firebase sessions and the deployed frontend/API still require acceptance verification. Cloud authentication needs a connection to validate a session on cold load. Offline reading uses an already verified session.
- The current favorites routes use [the general `requireAuth` guard](../../apps/backend/src/routes/favorite-routes.ts). Bryan and Juan still need to verify `readerGuard` enforcement and restricted accounts on the real API.
- Juan confirmed the [in-memory favorites repository](../../apps/backend/src/repositories/favorite-repository.ts) is intentional for this sprint. A browser reload can recover favorites from a running backend process. Restarting the process loses its records.
- Offline favorites are read-only. A write changes visible membership only after server confirmation. The favorites endpoints currently define no `mutationId` request contract. Juan and Carlos still need to agree on replay, idempotency, and conflict handling under [SPEC-003-CONTRACTS section 9](../specs/SPEC-003-CONTRACTS.md#9-persistence-and-idempotency).
