# Orwell — S2-T01 Same-second Login Follow-up

- **Date:** 2026-12-02; **status:** In progress.
- **Task owner:** Bryan Alessandro Peralta Gutierrez. Carlos Gabriel Martinez
  Bazaldua authorized this bounded handoff to Orwell.
- **Agent:** Orwell, AI assistant using Copilot SDK in VS Code.
- **Branch:** `chore/s3-dependency-remediation`; follow-up changes uncommitted.
- **Dependencies:** Sprint 1 authentication and existing Firebase-backed
  session policy. **Acceptance:** S2-AC-009 and S3-AC-013.
- **Stories/contracts:** US-REA-010, US-REA-019, US-REA-020;
  SPEC-002-CONTRACTS §§1, 6 and 10.1.

## Work and routes

After registration the UI logs out the new session. Section 10.1 deliberately
rejects sign-ins whose Firebase authentication second is not later than the
account-wide revocation timestamp. A deterministic policy test reproduced this
boundary; an emulator browser run observed the corresponding first login 401,
followed by a successful 200 after retry.

- `apps/frontend/src/services/auth-cloud-adapter.ts`: on that specific login
  rejection, wait 1.1 seconds and attempt one new credential sign-in. Logout
  cancels a pending retry. Other errors and a failed retry remain visible.
- `docs/testing/s2-account-policy.test.mjs`: same-second rejection, later
  sign-in and old-token rejection.
- `docs/testing/s2-auth-lifecycle.test.mjs`: bounded retry, unrelated errors,
  repeated rejection and cancellation.
- `docs/sprints/SPRINT-002-003-TASK-BOARD.md` and
  `docs/testing/S3-ACCEPTANCE-REGISTER.md`: status and partial evidence.
- Existing routes only: POST `/api/v1/auth/register`, `/login`, and `/logout`;
  GET `/api/v1/auth/session`. The backend revocation policy is unchanged.

## Observed verification

Environment: local Linux checkout and disposable Auth/Firestore emulators for
`demo-libraryflow`, browser frontend at `http://127.0.0.1:4179` and backend
at `http://127.0.0.1:3199`. No production credentials or data were used.

- Before implementation, `npm run typecheck`, `npm run build`, and `npm test`
  passed; 314 tests passed with no failures, skips or TODOs.
- `node --import tsx --test docs/testing/s2-account-policy.test.mjs docs/testing/s2-auth-lifecycle.test.mjs`
  passed 46 focused tests before the additional repeated-rejection case.
- In the browser, register a disposable reader then immediately sign in:
  the first login returned 401, the automatic second returned 200, and the
  reader workspace opened. A separate disposable account completed
  registration, immediate login, logout and immediate re-login. Emulator
  data was discarded when the emulators stopped.
- After changes, `npm run typecheck`, `npm run build`, and `npm test` passed:
  319 tests, no failures, skips or TODOs. Build retains the >500 kB chunk
  warning.

## Limitations

The retry depends on the existing specific error message and still surfaces an
error if the second sign-in fails. No live Firebase or deployed browser test,
human review, integration or acceptance sign-off is claimed.
