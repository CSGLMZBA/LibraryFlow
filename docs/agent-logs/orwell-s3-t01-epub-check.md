# Orwell — S3-T01 EPUB Compatibility Check

- **Date:** 2026-12-02; **status:** In progress.
- **Owner:** Carlos Gabriel Martinez Bazaldua; **agent:** Orwell, AI assistant
  using Copilot SDK in VS Code. Carlos authorized this local verification.
- **Task:** S3-T01, Sprint 3 integration; acceptance S3-AC-015.
- **Sources:** reduced Sprint 3 plan, SPEC-000 foundation, SPEC-003,
  SPEC-003-CONTRACTS, Sprint task board and deployment/acceptance evidence.
  Release completion depends on S3-T03 through S3-T07 and Carlos's sign-off.
- **Branch:** `chore/s3-dependency-remediation`; initial dependency candidate
  commit `95f8328`. The surrounding follow-up changes remain uncommitted.

## Scenario

On local Linux, run `npm run dev --workspace @library-flow/frontend -- --host
127.0.0.1 --port 4179 --strictPort` in local content/auth mode. With an
original, generated two-chapter EPUB inserted as a disposable approved local
book, browse the catalog, download the book for offline reading and open it.
Verify first chapter text, navigate to the second chapter and back. Reload,
reopen the saved book, take the browser network offline and navigate again.

Expected: both original chapters render, navigation works and the IndexedDB
copy remains readable after reload without network access.

Actual: all steps passed in the local browser. Only the generated local book
and its offline copy were deleted; the generated EPUB file was removed and the
development server stopped. No real account, cloud provider, or production
data was used. This scenario uses the browser's native XML parser; the separate
automated parser test covers the Node XML fallback.

## Verification and limitations

Before the scenario, `npm run typecheck`, `npm run build`, and `npm test`
passed: 319 tests, no failures, skips or TODOs. Build retains the >500 kB
chunk warning. `docs/testing/S3-ACCEPTANCE-REGISTER.md` records partial evidence;
this log is the only other changed file for this check. No routes changed.
Deployed compatibility, dependency review, feature acceptance and final demo
remain pending. No commit, push or deployment was performed for this check.
