# Orwell — S3-T02 Persistence Follow-up

- **Date:** 2026-12-02
- **Task:** S3-T02, Sprint 3; **status:** In progress.
- **Task owner:** Juan Carlos Zuniga Alfaro. Carlos Gabriel Martinez Bazaldua
  authorized the handoff to Orwell and the internal summary field on this date.
- **Agent:** Orwell, AI assistant using Copilot SDK in VS Code.
- **Branch:** `chore/s3-dependency-remediation`, based on `develop` `5e8abd4`;
  initial work-in-progress commit `95f8328`. Follow-up changes are uncommitted.
- **Stories and contracts:** US-REA-008, US-REA-016;
  SPEC-003-CONTRACTS §§1, 3, 4, 8–9. **Acceptance:** S3-AC-002 and S3-AC-004.
- **Dependencies:** S3-T02 has no task-board dependencies; authenticated reader,
  approved book and account visibility behavior are required inputs. Live
  feature acceptance depends on deployment and the related UI/authorization
  tasks.

## Work and files

- Reviewed the existing Firestore favorites and ratings candidate, transaction
  tests, service visibility checks, and safe storage error mapping.
- `apps/backend/src/repositories/rating-repository.ts`: reject malformed
  existing rating revisions/stars and inconsistent stored summary averages
  before a mutation can overwrite them.
- `docs/specs/SPEC-003-CONTRACTS.md`: record the approved internal exact
  integer sum on Firestore rating summaries; API output remains unchanged.
- `docs/testing/s3-reader-persistence.test.mjs` and
  `docs/testing/s3-reader-firestore-emulator.test.mjs`: check that inconsistent
  data fails without changing a rating.
- `docs/testing/S3-ACCEPTANCE-REGISTER.md` and
  `docs/sprints/SPRINT-002-003-TASK-BOARD.md`: record partial evidence and
  status.

### Favorite replay contract and backend

Carlos authorized the backend contract and the S3-T03 UI handoff on
2026-12-02, choosing to retain unsent changes for the same reader after logout.
S3-T03 remains blocked until its S3-T02 dependency is complete.

- `docs/specs/SPEC-003-CONTRACTS.md`: records the approved optional UUID
  mutation ID, atomic private replay record, conflict behavior and
  reader-scoped queue expectations.
- `apps/backend/src/repositories/favorite-repository.ts`,
  `apps/backend/src/services/favorite-service.ts`, and
  `apps/backend/src/controllers/favorite-controller.ts`: extend the existing
  PUT/DELETE favorite routes with optional mutation IDs; no new route is added.
- `docs/testing/s3-favorites-backend.test.mjs`,
  `docs/testing/s3-reader-persistence.test.mjs`, and
  `docs/testing/s3-reader-firestore-emulator.test.mjs`: cover replay,
  conflicting IDs, isolation, atomic failure, and concurrent requests.
- `docs/deployment/SPRINT-2-DEPLOYMENT.md`: note private replay records,
  retention, and backup requirements.

The client does not yet queue or send favorite mutation IDs. Offline replay
and S3-AC-002 are not complete.

Replay follow-up verification on 2026-12-02:

- `node --import tsx --test docs/testing/s3-favorites-backend.test.mjs docs/testing/s3-reader-persistence.test.mjs`:
  10 passed before the additional corrupt-record assertion.
- The disposable Firestore emulator command below passed after the replay
  changes, including concurrent same-ID adds, a later removal, safe replay
  of the original add, and rejection of an ID reused for a different action.
- `npm run typecheck`, `npm run build`, and `npm test` passed after the replay
  changes: 320 tests, no failures, skips or TODOs. Build retains the >500 kB
  chunk warning. The generated emulator log was removed.

## Observed verification

Environment: local Linux checkout and disposable `demo-libraryflow` Firestore
emulator; no production credentials or data used.

- Owner-authorized baseline: `npm run typecheck`, `npm run build`, and
  `npm test` passed; 313 tests passed, none failed, skipped or TODO.
- `node --import tsx --test docs/testing/s3-reader-persistence.test.mjs`:
  6 passed, including fail-closed corrupted-summary and invalid-revision cases.
- Firestore emulator:
  `FIREBASE_PROJECT_ID=demo-libraryflow npx --yes firebase-tools emulators:exec --project demo-libraryflow --config docs/testing/auth-emulators/firebase.json --only firestore 'FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node --import tsx --test docs/testing/s3-reader-firestore-emulator.test.mjs'`
  passed, including contention and rejection of an inconsistent average
  without altering the rating. Backend credential environment variables were
  unset for this invocation.
- Final `npm run typecheck`, `npm run build`, and `npm test` passed; 314 tests
  passed, none failed, skipped or TODO. Build retains the >500 kB chunk warning.

## Remaining

The candidate is not deployed or merged. Real-provider rules, live browser
behavior, production durability and applicable offline scenarios still need
verification. Existing in-memory favorites and ratings are not migrated.
The authentication timing follow-up is recorded in
[orwell-s2-t01-login-retry.md](./orwell-s2-t01-login-retry.md); deployed
verification remains outstanding. The full EPUB reader check, dependency
review, human review, release demo and acceptance sign-off also remain.

## Rating replay server follow-up (2026-12-02)

Carlos approved an optional UUID replay contract and authorized Orwell's
bounded S3-T02 server implementation. Existing rating PUT and DELETE routes
accept optional `mutationId`; an identical successful request returns its
original result, while reuse with a different book, action, stars or revision
returns `409 DUPLICATE_RESOURCE`. Firestore atomically records successful
results alongside the rating and summary in private `ratingMutations`; the
in-memory implementation serializes IDs per repository. Requests without an
ID preserve their previous behavior. No new route was added.

Changed `packages/shared/src/types/rating.ts`,
`apps/backend/src/repositories/rating-repository.ts`,
`apps/backend/src/services/rating-service.ts`,
`docs/testing/s3-ratings-backend.test.mjs`,
`docs/testing/s3-reader-persistence.test.mjs`,
`docs/testing/s3-reader-firestore-emulator.test.mjs`,
`docs/specs/SPEC-003-CONTRACTS.md`, and
`docs/deployment/SPRINT-2-DEPLOYMENT.md`. These changes are recorded in the
work-in-progress commit containing this follow-up.

On local Linux, Node.js v24.20.0, the authorized baseline passed with 324
tests. Focused `node --import tsx --test docs/testing/s3-ratings-backend.test.mjs
docs/testing/s3-reader-persistence.test.mjs` passed 13 tests, covering route
compatibility, replay, reader isolation, conflicting IDs, storage rollback and
corrupt replay records. A disposable `demo-libraryflow` Firestore emulator
passed concurrent same-ID replay, replay after deletion and conflict checks.
`npm run typecheck && npm run build && npm test` passed after implementation:
20 Sprint 1, 235 Sprint 2 and 71 Sprint 3 tests, none failed, skipped,
cancelled or TODO. The existing frontend bundle-size warning remains.

This is server-only evidence. The rating client does not yet send IDs, retains
neither conflicting changes nor reliable IndexedDB failure reporting, and
S3-T06 integration is blocked until S3-T02 is Done. Production rules must
deny direct access to both private replay collections, and backups/restores
must preserve them with the relevant records. No live deployment was checked.
