# S3-T05 reader authorization continuation

- Date: 2026-11-30 (owner timezone: America/Mexico_City).
- Owner: Bryan Alessandro Peralta Gutierrez.
- Agent/tool: Codex in ChatGPT Work. This is a continuation of the supplied
  Atlas/Antigravity handoff, not a claim to be that agent or use Copilot SDK.
- Task: S3-T05; acceptance: S3-AC-013; sprint: reduced Sprint 3.
- Status: Ready for review of local implementation. Full acceptance remains
  Pending until live integration evidence and human review are available.
- Branch: `feature/S3-T05-bryan-auth-enforcement`.
- Base: `origin/develop` at `fdf2b4e961269fd755b231256f19596e09319e3e`.
- Implementation commit: `5c2d08a`.
- Final handoff commit: the documentation commit containing this record;
  resolve it with `git log -1 -- docs/agent-logs/codex-s3-t05-authorization.md`.

## Authorization and scope

The owner authorized dependency installation, baseline checks and continuation.
The supplied reply from Juan explicitly authorizes Bryan to make the three
shared authorization, visibility and storage-error corrections in this task.
No new shared DTO, endpoint or persistence contract was introduced.

Read Starter.md, Sprint 3 plan/specification/contracts, task board, field rules,
US-REA-008, US-REA-016, Juan's favorites/ratings logs and the acceptance register.
Applicable contracts: SPEC-003-CONTRACTS sections 1, 3, 4, 7, 8 and 10, with the
reduced-scope exceptions; existing Sprint 2 session/account rules are reused.
Dependency S3-T02 routes/contracts are merged in the selected base. Durable
favorite/rating persistence and deployed acceptance are still limitations.

This Work environment did not contain the previous Windows checkout. A fresh
Git checkout was created from the same remote base, preserving the owner's
computer and prior local files. No Atlas baseline log was present here.
Local main stayed at `608c200cef3f362c06a08196860b13f7347c085d`; no local develop
branch was created. Remote refs were read, never written. The remote S3-T05
branch did not exist at the final read. No teammate branch was edited.

## Behavior and routes

All routes below have the `/api/v1` prefix:

| Route | Result |
|---|---|
| GET /favorites | Reader-only; caller's available favorites; hidden publisher books omitted |
| PUT /books/:bookId/favorite | Reader-only; publisher public visibility required |
| DELETE /books/:bookId/favorite | Reader-only; deletes only caller's favorite |
| PUT /books/:bookId/rating | Reader-only; publisher public visibility required |
| DELETE /books/:bookId/rating | Reader-only; existing caller ownership/revision rules retained |
| GET /books/:bookId/ratings | Public; unavailable books return 404; restricted reader names omitted |
| POST /books/:bookId/comments | Reader-only, matching the existing reader UI |

Account policy checks remain before domain operations. Existing application
submission/list/withdrawal and signed download routes were exercised without
changing their implementation. Downloads retain their existing authenticated
reader/publisher/moderator access; the reader restriction applies to the
specified reader-only actions.

Favorite/rating controllers reuse `sendStoreUnavailable` for
`503 STORAGE_UNAVAILABLE`. Visibility outages return the existing
`503 VISIBILITY_UNAVAILABLE` code rather than a validation response or hidden
success. No blocked request in the rejection matrix changed domain records.

## Every changed file

- `apps/backend/src/routes/favorite-routes.ts`: default readerGuard.
- `apps/backend/src/routes/rating-routes.ts`: default readerGuard for writes.
- `apps/backend/src/routes/book-routes.ts`: readerGuard for comment creation.
- `apps/backend/src/services/favorite-service.ts`: injectable production
  visibility policy for adds and lists.
- `apps/backend/src/services/rating-service.ts`: injectable production
  visibility policy for writes, public reads and reader display names.
- `apps/backend/src/controllers/favorite-controller.ts`: storage/visibility 503s.
- `apps/backend/src/controllers/rating-controller.ts`: storage/visibility 503s.
- `docs/testing/helpers/s3-auth-fixture.mjs`: test-only Firebase Admin and
  transactional account-store adapters; no live account or credentials.
- `docs/testing/s3-reader-authorization.test.mjs`: 20 production-route tests.
- `docs/testing/s3-favorites-backend.test.mjs`: explicit visibility fixtures.
- `docs/testing/s3-ratings-backend.test.mjs`: explicit visibility fixtures.
- `package.json`: add reader authorization suite to test:sprint3.
- `docs/testing/S3-ACCEPTANCE-REGISTER.md`: dated partial backend evidence.
- `docs/sprints/SPRINT-002-003-TASK-BOARD.md`: S3-T05 local handoff status.
- `docs/agent-logs/codex-s3-t05-authorization.md`: this session record.

## Observed verification

Environment: Linux, Node v24.22.3, npm 11.19.1. `npm` is the Linux equivalent of
Windows `npm.cmd`. No provider credentials or live services were used.

| Command | Baseline before implementation | Final result |
|---|---|---|
| npm ci | Exit 0; locked dependencies installed | package-lock.json unchanged |
| npm run typecheck | Exit 0 | Exit 0 |
| npm run build | Exit 0 | Exit 0 |
| npm test | 255 pass, 0 fail, 11 TODO | 275 pass, 0 fail, 11 TODO |
| npm run test:sprint3 | Included in npm test: 16 pass | Standalone: 36 pass, 0 fail |
| node --import tsx --test docs/testing/s3-reader-authorization.test.mjs docs/testing/s3-favorites-backend.test.mjs docs/testing/s3-ratings-backend.test.mjs | Not present | 27 pass, 0 fail |
| git diff --check | Clean checkout | Exit 0 |

Final npm test breakdown: Sprint 1 20 passed; Sprint 2 219 passed and 11 TODO;
Sprint 3 36 passed. TODOs are not counted as passes. Existing Vite warning:
main frontend chunk exceeds 500 kB; build still exits 0.

The 20 new tests dispatch through actual Express routers with their default
production guards, real `createAuthGuard`, `verifyFirebaseIdentity`, token
error mapping and `AccountSessionPolicy`. Only external Firebase Admin calls,
FirestoreAuthStateStore I/O and the download storage signer are substituted.
This tests application wiring and restrictions, not JWT cryptography or a live
provider, HTTP listener, browser, or deployment.

Covered: missing/invalid/revoked/expired/disabled credentials; provider outage;
publisher/moderator rejection; body/header/query identity spoofing; reader
isolation; application withdrawal ownership; verified comment/display name;
server-side revocation and 30-minute inactivity; banned/deletion-pending
requesters and publishers; restricted reader name redaction; book/account
storage outages; unchanged domain state on rejected operations; permitted
signed downloads through existing role rules.

## Handoff and limits

- Evidence: S3-AC-013 partial backend record in the acceptance register.
- Technical reviewer: Codex; owner review by Bryan remains pending.
- S3-T05 local implementation is Ready for review, not Done.
- S3-AC-013 is Pending: run real-token, deployed API/browser scenarios and
  obtain human review. Do not claim complete release acceptance.
- Favorite/rating repositories and cached rating display names remain in
  memory; Firestore durability is Juan's persistence/integration follow-up.
- The 11 existing TODOs remain for S3-T04 reconciliation.
- No push, PR, merge, deployment or messages to teammates were performed.
  Starter section 8 requires explicit owner authorization before pushing.
