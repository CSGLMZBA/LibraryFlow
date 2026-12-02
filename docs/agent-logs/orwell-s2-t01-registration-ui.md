# Orwell — S2-T01 Registration UI Follow-up

- **Date:** 2026-12-02.
- **Owner:** Bryan Alessandro Peralta Gutierrez; Carlos Gabriel Martinez
  Bazaldua authorized Orwell's bounded S2-T01 authentication handoff.
- **Agent:** Orwell, AI assistant using Copilot SDK in VS Code.
- **Branch:** `main`; this follow-up is recorded in the hotfix commit
  containing this log.
- **Status:** In progress; deployed verification and human review remain.
- **Story/contract:** US-REA-010; SPEC-002-CONTRACTS §§1, 6.
  **Acceptance:** S2-AC-009; public registration remains reader-only.

## Changes

Removed the misleading account-role selector from
`apps/frontend/src/pages/AuthPage.tsx`. Registration explicitly submits
`reader` and explains that publisher status requires a later application.
No API or publisher-application behavior changed.
`docs/testing/s3-registration-ui.test.mjs` verifies the rendered registration
form and submitted role; `package.json` includes it in the existing JSX test
runner. No routes changed.

## Verification

On local Linux with Node.js v24.20.0, the owner-authorized baseline
`npm run typecheck && npm run build && npm test` passed with 326 tests.
The first focused test passed but its teardown emitted a React warning; the
test fixture was corrected and the focused test rerun without that warning.
`npm exec -- tsx --tsconfig apps/frontend/tsconfig.json --test
docs/testing/s3-registration-ui.test.mjs` passed one test. After changes,
`npm run typecheck && npm run build && npm test` passed: 20 Sprint 1, 235
Sprint 2 and 72 Sprint 3 tests, none failed, skipped, cancelled or TODO.
The existing frontend chunk-size warning remains. No deployed browser
verification or acceptance sign-off is claimed.
