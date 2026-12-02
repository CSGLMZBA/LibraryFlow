# Orwell — S3-T03 Contract-only Favorite Queue

- **Date:** 2026-12-02; **status:** Blocked from integration and Done until
  S3-T02 is complete.
- **Task owner:** Karlo Silvestre de la Cruz Flores. Carlos Gabriel Martinez
  Bazaldua authorized a contract-only handoff to Orwell and chose to retain
  unsent changes for the same reader after logout.
- **Agent:** Orwell, AI assistant using Copilot SDK in VS Code.
- **Branch:** `chore/s3-dependency-remediation`; this log is in the
  contract-only work-in-progress commit.
- **Story/contracts:** US-REA-008; SPEC-003-CONTRACTS §§1, 3, 8–9.
  **Acceptance:** S3-AC-002. **Dependency:** S3-T02.

## Work and files

- `apps/frontend/src/repositories/favorite-mutation-queue.ts`: separate
  IndexedDB queue scoped by reader, stable UUIDs and insertion order.
- `apps/frontend/src/services/favorite-mutation-replay.ts`: simulated
  transport handoff; sends in order, preserves failed or unconfirmed changes
  and checks the verified reader before and after each send.
- `apps/frontend/src/components/QueuedFavoritesNotice.tsx`: accessible
  unsent-change message for the contract-only UI.
- `docs/testing/s3-favorite-queue.test.mjs` and `package.json`: isolated
  fake-IndexedDB and React tests included in `npm run test:sprint3`.
- `docs/specs/SPEC-003-CONTRACTS.md`: clarify the favorite queue's null
  base revision and payload. `docs/sprints/SPRINT-002-003-TASK-BOARD.md`:
  record this blocked handoff and the earlier work-in-progress commit.
- No routes were changed.

These modules are intentionally not connected to the existing favorites UI,
cloud API, session lifecycle, or connectivity events. The running app does
not yet enqueue or replay favorite changes.

## Observed verification

Environment: local Linux, Node.js, `fake-indexeddb`, React Test Renderer.

- Owner-authorized baseline `npm run typecheck`, `npm run build`, `npm test`:
  passed; 320 tests, no failures, skips or TODOs.
- `npm exec -- tsx --tsconfig apps/frontend/tsconfig.json --test docs/testing/s3-favorite-queue.test.mjs`:
  4 passed, testing ordering, reader isolation, failure retention, account
  switching after send, and the unsent notice.
- Final `npm run typecheck`, `npm run build`, `npm test`: passed; 324 tests,
  no failures, skips or TODOs. Build retains the >500 kB chunk warning.

## Remaining

After S3-T02 is complete, integrate with the real favorites UI and API,
revalidate the same reader for each actual request, exercise logout/reconnect,
concurrent replay and failure scenarios in a browser with the emulator, and
record acceptance evidence. The isolated replay helper does not serialize
concurrent replay calls or bind the transport's credentials to the checked
reader; both must be addressed before integration. Verify deployed behavior
and obtain human review.
This isolated test does not demonstrate end-to-end offline favorites or
complete S3-AC-002.
