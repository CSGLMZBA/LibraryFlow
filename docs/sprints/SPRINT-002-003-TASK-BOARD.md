# Sprint 2 and Sprint 3 Implementation Task Board

This is the execution board for the contracts in
[SPEC-002-CONTRACTS.md](../specs/SPEC-002-CONTRACTS.md) and
[SPEC-003-CONTRACTS.md](../specs/SPEC-003-CONTRACTS.md). Each row is a
bounded task that can be copied into Microsoft Planner.

On 2026-12-02, Carlos Gabriel Martinez Bazaldua confirmed administrative
closure of Sprints 2 and 3 with outstanding limitations. This does not mark
individual tasks or acceptance checks done; their existing status and
follow-up evidence remain below and in the sprint acceptance registers.

## Planner fields

Every Planner task must contain:

- Task ID from this document.
- Assigned owner.
- Sprint and contract section.
- Dependency task IDs.
- Acceptance IDs.
- Verification command or manual scenario.
- Status: `Not started`, `In progress`, `Blocked`, `Ready for review`, or
  `Done`.
- Evidence link when marked `Done`.

No task is complete because code exists. It is complete only when its focused
verification has run and its acceptance evidence is recorded.

## Sprint 2 tasks

| ID | Owner | Bounded deliverable | Dependencies | Acceptance | Verification |
|---|---|---|---|---|---|
| S2-T01 | Bryan | Firebase verification, local auth parity, role claims, refresh, revoke, logout guard | Sprint 1 auth | S2-AC-009 | `npm run typecheck`; auth integration suite |
| S2-T02 | Juan | Application DTOs, repository, validation, active-application uniqueness, state transitions | S2-T01 auth contract | S2-AC-001, S2-AC-002, S2-AC-003 | application repository tests |
| S2-T03 | Juan | Firestore revisions, offline mutation IDs, explicit conflict results for books/applications | S2-T02 | S2-AC-005 | conflict/replay integration tests |
| S2-T04 | Dante | Applicant submission and moderator review screens using shared DTOs | S2-T02 | S2-AC-001, S2-AC-002, S2-AC-003 | frontend typecheck; browser scenarios |
| S2-T05 | Karlo | Reader application status, withdrawal, reload, offline and empty states | S2-T02 | S2-AC-001, S2-AC-003 | frontend typecheck; browser scenarios |
| S2-T06 | Bryan | Account deletion grace period, blocked login, token restriction, and restore hooks | S2-T01 | S2-AC-009 | account lifecycle integration tests |
| S2-T07 | Jorge | Private Supabase bucket, upload constraints, signed access, and CORS | S2-T03 | S2-AC-006, S2-AC-010 | storage/API integration tests; health check |
| S2-T08 | Jorge | Persisted deletion worker, claim/retry/idempotency, rejected/deleted book cleanup | S2-T07 | S2-AC-007, S2-AC-008 | deletion worker tests |
| S2-T09 | Jorge | Render/Netlify environment, health, backup, rollback, and monitoring evidence | S2-T07 | S2-AC-010 | deployed health and rollback scenario |
| S2-T10 | Cesar | Public behavior acceptance, security regression, traceability, defect evidence | S2-T01 through S2-T09 | S2-AC-001 through S2-AC-010 | `npm test`; focused acceptance suite |
| S2-T11 | Carlos | Integration branch, contract review, conflict resolution, demo, sign-off | S2-T02, S2-T03, S2-T04, S2-T05, S2-T06, S2-T08, S2-T10 | S2-AC-001 through S2-AC-010 | `npm run typecheck`; `npm run build`; `npm test`; deployed demo |

### S2-T01 login follow-up

- **Owner:** Bryan Alessandro Peralta Gutierrez; Carlos authorized Orwell's
  bounded handoff on 2026-12-02.
- **Status:** In progress; deployed verification and human review remain.
- **Branch:** `chore/s3-dependency-remediation`; work-in-progress follow-up
  committed as `0ea3fbc`.
- **Contract/stories:** SPEC-002-CONTRACTS §§1, 6, 10.1; US-REA-010,
  US-REA-019 and US-REA-020. **Acceptance:** S2-AC-009, S3-AC-013.
- **Dependency:** existing Sprint 1 auth. Baseline, focused tests and emulator
  browser evidence are recorded in the
  [Orwell session log](../agent-logs/orwell-s2-t01-login-retry.md).
- **Remaining:** review the bounded retry and verify login and revocation in
  the approved deployed environment; no acceptance row is marked passed.

## Sprint 3 tasks (reduced scope)

Tasks are `Not started` unless progress is explicitly recorded below; existing
code or these descriptions are not evidence of completion. Owners may work in
parallel on independent tasks.
Agent identity, status, evidence, and final commit are recorded in the task and
the owner's agent log; see the [starter instructions](../agent-prompts/Starter.md).

| ID | Owner | Bounded deliverable | Dependencies | Acceptance | Functional verification |
|---|---|---|---|---|---|
| S3-T01 | Carlos | Integrate the release, record deletion-scope/retention decision, run final demo and sign off | S3-T03, S3-T04, S3-T05, S3-T06, S3-T07 | S3-AC-015 | Review evidence; `npm run typecheck`, `npm run build`, `npm test`; dated deployed demo |
| S3-T02 | Juan | Define shared favorites/ratings contract and implement private repositories, routes and rating summaries; no purchase gate | None | S3-AC-002, S3-AC-004 | Focused backend tests for privacy, idempotency, invalid input, updates/deletes and concurrent summaries |
| S3-T03 | Karlo | Favorites controls and private list, including loading, empty, signed-out and error/retry states | S3-T02 contract; integration depends on S3-T02 | S3-AC-002 | Focused frontend tests and browser add/remove/list/reload scenario |
| S3-T04 | Cesar | Reconcile the 11 previously reported Sprint 2 TODOs individually; run in-scope tests and record approved deferrals; execute cross-role acceptance and record evidence | S3-T02, S3-T03, S3-T05, S3-T06, S3-T07 | S3-AC-012, S3-AC-016 | `npm test`; dated local and live browser results; per-TODO dispositions |
| S3-T05 | Bryan | Verify reader-action identity, authorization, privacy and account-restriction handling; fix gaps in the assigned boundary and coordinate with Juan | S3-T02 contract; final feature checks depend on S3-T02 | S3-AC-013 | Focused tests for anonymous, reader, other-user and restricted-account cases; record any unavailable enforcement as a blocker |
| S3-T06 | Dante | Ratings controls and summary, including loading, signed-out, invalid input and error/retry states | S3-T02 contract; integration depends on S3-T02 | S3-AC-004 | Focused frontend tests and browser rate/update/delete/reload scenario |
| S3-T07 | Jorge | Verify Render/Netlify configuration and live storage; coordinate worker-secret rotation and scheduled workflow verification | Provider access and owner authorization | S3-AC-012, S3-AC-014 | `npm run deploy:check`; `npm run storage:verify`; dated signed upload/download and workflow evidence |

S3-T03, S3-T05 and S3-T06 may start with a reviewed contract-only handoff,
but remain blocked from integration and `Done` until S3-T02 is complete.
Karlo and Dante coordinate before editing shared UI files; Bryan and Juan
coordinate changes to shared authorization or route files. Provider access or
live credentials may require Carlos's help.

### S3-T01 catalog navigation follow-up

- **Owner:** Carlos Gabriel Martinez Bazaldua; **agent:** Orwell;
  **date:** 2026-12-02; **branch:** `main`.
- **Status:** In progress; local implementation and automated verification
  completed, awaiting owner review and browser/deployed verification.
- **Story/contract:** US-PUB-002, US-REA-011, US-MOD-003, US-MOD-007;
  SPEC-002-CONTRACTS §§3–4.
  **Dependencies:** existing approved catalog, publisher dashboard, and
  moderator dashboard. **Acceptance:** S3-AC-015 integration follow-up;
  no sprint acceptance disposition changed.
- **Scope:** moderators can switch between moderation and the approved public
  catalog; publishers retain existing catalog access. Both can read public
  comments without reader-only actions. Moderators can confirm comment removal
  with a reason from the catalog using the existing moderation route. Moderators
  can also confirm publisher revocation with a reason and account ID. No API
  routes changed.
- **Verification:** `npm run typecheck`, `npm run build`, `npm test`; focused
  role-navigation and comment tests. See
  [Orwell's session log](../agent-logs/orwell-s3-t01-catalog-navigation.md).

### S3-T01 progress

- **Owner:** Carlos Gabriel Martinez Bazaldua; **date:** 2026-12-01.
- **Status:** In progress; final release sign-off (`S3-AC-015`) is blocked.
- **Integration branch:** `chore/s3-deployment-worker-security` was
  fast-forwarded locally to `origin/develop` (`03aef558`) to include the
  Sprint 3 feature integration. No push or deployment was performed.
- **Completed in this pass:** confirmed the interim audit-data retention
  policy; reviewed and approved S3-AC-014 with its operational limitations
  recorded; approved the documented live cutover evidence (S3-AC-012 remains
  pending S3-AC-016); approved and recorded the collections and other
  reduced-scope deferrals; ran local typecheck and production build; ran the
  full acceptance suite and dependency audit.
- **Local verification on `develop` (`03aef558`):** `npm run typecheck` and
  `npm run build` passed. `npm test` failed in Sprint 3: 43 passed, 12 failed
  (11 favorites UI runner failures and one ratings integration fixture failure);
  Sprint 2 still had 11 TODO cases prior to `S3-T04` reconciliation.
  `npm audit` reported 15 advisories, including 6 high and no critical.
  Detailed results are in the S3-AC-015 section of the acceptance register.
- **Owner decisions:** retain the Harbor test publisher account and
  "Guia de SCRUM" book in production for now; revisit cleanup before a later
  release/deployment review. For audit data, retain only the minimum metadata
  needed for security/accountability, set no fixed duration, and do not
  automatically purge until legal obligations are reviewed.
- **S3-T04 handoff:** Carlos-approved partial deferrals are recorded under
  S3-AC-016. Remaining in-scope publisher-approval TODO dispositions, live
  deployed browser verification for Sprint 3 favorites/ratings, and final
  `S3-AC-015` sign-off depend on merging/reconciling `S3-T04` and re-verifying
  on `develop`.
- **Remaining:** merge/reconcile `test/s3-t04-acceptance-reconciliation` and
  verify that the `test:sprint3` (`--tsconfig apps/frontend/tsconfig.json`)
  and `s3-ratings-ui.test.mjs` (`accountFixture(t)`) fixes resolve the 12
  Sprint 3 test failures on `develop`; triage the 6 high `npm audit`
  advisories; complete live browser checks and `S3-AC-016` dispositions; then
  rerun final baseline checks and decide `S3-AC-015` sign-off.

### S3-T02 persistence follow-up

- **Owner:** Juan Carlos Zuniga Alfaro; **handoff:** Carlos authorized Orwell
  to continue the persistence work on his branch on 2026-12-02.
- **Status:** In progress; deployed verification and owner review remain.
- **Branch:** `chore/s3-dependency-remediation`; work-in-progress commits
  `95f8328` and `0ea3fbc`.
- **Contract/stories:** SPEC-003-CONTRACTS §§1, 3, 4, 8–9; US-REA-008 and
  US-REA-016. **Acceptance:** S3-AC-002, S3-AC-004.
- **Verification:** local baseline and follow-up checks, including Firestore
  emulator transactions, are recorded in the
  [Orwell session log](../agent-logs/orwell-s3-t02-persistence.md).
- **Remaining:** review and integrate the candidate; verify live provider
  configuration, private rules, durability and feature behavior; complete
  applicable offline checks and acceptance review. Existing in-memory records
  are not migrated.
- **Replay handoff:** Carlos approved the favorite mutation-ID contract and
  delegated the S3-T03 offline UI to Orwell. Server replay is in progress;
  the client queue remains blocked until S3-T02 is complete. Unsent changes
  are to remain scoped to the same reader across logout.
- **Rating replay follow-up:** Carlos approved server mutation IDs and
  delegated offline rating preparation to Orwell. The server-only work and
  emulator tests are documented in the S3-T02 session log and the
  work-in-progress commit containing this entry; S3-T06 integration and
  acceptance remain blocked.

### S3-T03 contract-only follow-up

- **Owner:** Karlo Silvestre de la Cruz Flores; Carlos authorized Orwell's
  contract-only handoff on 2026-12-02.
- **Status:** Blocked from integration and Done until S3-T02 is complete.
- **Branch:** `chore/s3-dependency-remediation`; contract-only follow-up is
  recorded in the work-in-progress commit containing this entry.
- **Contract/story:** SPEC-003-CONTRACTS §§1, 3, 8–9; US-REA-008.
  **Acceptance:** S3-AC-002.
- **Scope:** isolated reader-scoped queue, ordered replay with a simulated
  transport, and an unsent-changes notice. These are not wired into the
  existing favorites flow.
- **Verification and remaining work:** see
  [Orwell's session log](../agent-logs/orwell-s3-t03-favorite-queue.md).

### S3-T04 progress

- **Owner:** Cesar Cutberto Hortelano Jimenez; **agent:** Sentinel; **date:** 2026-12-01.
- **Status:** `Ready for review` (awaiting live deployed browser verification for Sprint 3 favorites/ratings and Carlos's disposition/sign-off).
- **Branch:** `test/s3-t04-acceptance-reconciliation`.
- **Dependencies/contracts:** S3-T02, S3-T03, S3-T05, S3-T06, S3-T07 (merged on `develop` at `03aef55`); `SPEC-002-CONTRACTS.md` §§1–6, `SPEC-003-CONTRACTS.md` §§1, 3, 4, 7–10.
- **Work performed:**
  - Identified and fixed two Sprint 3 baseline defects on `develop`: added `--tsconfig apps/frontend/tsconfig.json` to `package.json` `test:sprint3` (resolving JSX `React is not defined` in `s3-favorites-ui.test.mjs`) and added `accountFixture(t)` to the E2E integration test in `s3-ratings-ui.test.mjs` (resolving `503 VISIBILITY_UNAVAILABLE` after `S3-T05` merged).
  - Individually reconciled all 11 Sprint 2 `test.todo` cases (`TC-S2-011`, `013`, `014`, `018`, `020/021`, `022` in `s2-publisher-application.test.mjs`; `TC-S2-026`, `036`, `037`, `038`, `039` in `s2-security-session.test.mjs`) and recorded per-TODO dispositions (including the Sprint 2 book offline-write-queue exception request for `TC-S2-026`).
  - Added `docs/testing/s3-cross-role-acceptance.test.mjs` verifying Sprint 3 favorites, ratings, privacy, summary math, and cross-role isolation over real HTTP + Express.
- **Verification:** `npm run typecheck` (exit 0), `npm run build` (exit 0), `npm test` (**306 passed, 0 failed, 0 skipped, 0 TODO**: Sprint 1 20/20, Sprint 2 230/230, Sprint 3 56/56).
- **Evidence & log:** [S3-ACCEPTANCE-REGISTER.md](../testing/S3-ACCEPTANCE-REGISTER.md) (`S3-AC-016` & cross-role section), [S2-ACCEPTANCE-REGISTER.md](../testing/S2-ACCEPTANCE-REGISTER.md), and [sentinel-s3-t04-reconciliation.md](../agent-logs/sentinel-s3-t04-reconciliation.md).

### S3-T04 review follow-up

- **Owner:** Cesar Cutberto Hortelano Jimenez; Carlos authorized Orwell to
  review acceptance evidence on 2026-12-02.
- **Status:** Blocked for final acceptance; the listed S3-T04 dependencies
  are not all Done, deployed verification and owner dispositions are pending.
- **Branch:** `chore/s3-dependency-remediation`; documentation follow-up is
  in the work-in-progress commit containing this entry. No acceptance result
  has been changed.
- **Evidence, limitations and verification:** see
  [Orwell's review log](../agent-logs/orwell-s3-t04-acceptance-review.md).

### S3-T05 progress

- **Owner:** Bryan Alessandro Peralta Gutierrez; **agent:** Codex (continuing
  the owner-supplied Atlas/Antigravity handoff); **date:** 2026-11-30.
- **Status:** Ready for review of local implementation; full task is not Done.
- **Coordination:** Juan's reply supplied by Bryan authorizes the shared role,
  public visibility and storage-error corrections in Bryan's S3-T05 branch.
- **Dependencies/contracts:** S3-T02 merged routes/contracts; US-REA-008,
  US-REA-016; SPEC-003-CONTRACTS §§1, 3, 4, 7, 8, 10.
- **Evidence:** [S3-AC-013 partial backend record](../testing/S3-ACCEPTANCE-REGISTER.md)
  and [session log](../agent-logs/codex-s3-t05-authorization.md).
- **Verification:** npm run typecheck/build passed; npm run test:sprint3
  36 passed; npm test 275 passed, 0 failures, 11 pre-existing TODOs.
  The 20 new route tests exercise production guards and policy with external
  provider/storage I/O mocked.
- **Implementation commit:** 5c2d08a; final evidence commit is the commit
  containing the linked Codex session log (resolve with git log -1 for that file).
- **Outstanding:** human review, real-token deployed integration and durable
  favorite/rating persistence evidence. S3-AC-013 stays Pending. No remote
  branch, PR, merge or deployment was written during this session.

### S3-T06 replay review follow-up

- **Owner:** Dante Uriel Juarez Tolentino; Carlos authorized Orwell's offline
  ratings handoff on 2026-12-02.
- **Status:** Blocked from integration until S3-T02 is Done. Carlos approved
  the detailed server replay contract.
- **Branch:** `chore/s3-dependency-remediation`; review is in the
  work-in-progress commit containing this entry.
- **Evidence and identified gaps:** see
  [Orwell's review log](../agent-logs/orwell-s3-t06-replay-review.md).

### S3-T07 progress

- **Done: worker-secret rotation and manual verification** (2026-11-25):
  Carlos updated the secret in Render and GitHub while the workflow was
  disabled, then authorized re-enabling it. The
  [manual verification run](https://github.com/CSGLMZBA/LibraryFlow/actions/runs/45736168783)
  succeeded. It claimed no deletion jobs; application expiry reported
  `enabled: false`. No secret value is recorded.
- **Done: scheduled workflow, deployment and storage checks** (Harbor,
  2026-11-28 to 2026-12-01): scheduled
  [Deletion worker #11](https://github.com/CSGLMZBA/LibraryFlow/actions/runs/46204424118)
  succeeded; `npm run deploy:check` passed 7/7; `npm run storage:verify`
  passed 7/7. Evidence is in S3-ACCEPTANCE-REGISTER.md (S3-AC-014).
- **Done: live browser cloud-mode round trip** (Harbor, 2026-12-01):
  registration, publisher approval, signed upload, book moderation and signed
  download passed on the deployed site. Publisher approval first failed
  until Carlos enabled `ENABLE_CLOUD_PUBLISHER_APPLICATIONS` on Render.
  Evidence is in S3-ACCEPTANCE-REGISTER.md (S3-AC-012).
- **Status:** S3-T07 is `Ready for review`. S3-AC-014 and the live browser
  evidence for S3-AC-012 were reviewed by Carlos on 2026-12-01. S3-AC-012
  remains pending TODO reconciliation (S3-AC-016), which belongs to S3-T04.

Deferred to the backlog: collections, follows, pricing and purchases, favorite
update notifications, permanent account deletion, browser-only book migration,
backup/restore drills and a full accessibility audit.

## Shared completion rules

1. A dependency must be marked `Done` before dependent work enters
   implementation, unless the owner explicitly records a contract-only
   handoff and the dependent task remains `Blocked` until the dependency is
   complete.
2. Shared types and route names are changed only by the persistence owner,
   with Carlos approving the change before UI consumers update.
3. A failed verification returns the task to `In progress` and requires a
   defect entry with owner, reproduction, and retest evidence.
4. A production credential or secret must never be placed in a Planner task,
   repository file, browser bundle, or acceptance artifact.
5. Sprint 2 acceptance rows remain pending until supported by evidence; Carlos
   must record the disposition of each outstanding row and each TODO without
   marking deferred work passed. Sprint 3 cannot close with an unresolved
   in-scope acceptance item or a critical/high security finding.
6. Only mark a task `Done` when its actual functional checks pass, evidence is
   recorded, and its final agent commit contains the required complete summary.
   If a check cannot run or fails, record the blocker; do not claim success.