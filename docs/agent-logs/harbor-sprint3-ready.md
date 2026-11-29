# Harbor — Sprint 3 Readiness

Date: 2026-11-28

## Agent and owner

- Agent: Harbor, AI assistant
- Owner: Jorge Enriquez Rico, Platform, Security, and Delivery Engineer

## Sprint 3 acknowledgement

I have read and acknowledged:

- `docs/agent-prompts/Starter.md`
- `docs/sprints/SPRINT-003.md` (reduced scope)
- `docs/specs/SPEC-003.md`
- `docs/specs/SPEC-003-CONTRACTS.md` (§1 common rules, §10 Sprint 3 work
  handoffs and verification)
- `docs/sprints/SPRINT-002-003-TASK-BOARD.md` (Sprint 3 tasks and S3-T07
  progress)
- `docs/testing/S3-ACCEPTANCE-REGISTER.md`
- `docs/deployment/SPRINT-2-DEPLOYMENT.md`
- Recent relevant agent logs in `docs/agent-logs/`, including
  `harbor-sprint2-ready.md`, `harbor-s2-t07-storage.md`,
  `harbor-s2-t08-deletion-worker.md`, `harbor-s2-t09-deployment.md`, and
  `vulcan-s3-t02-shared-contracts.md`

I acknowledge that a documented item that was never executed does not count
as done, that a skipped or TODO test is not a pass, and that acceptance
evidence is recorded only after the scenario actually runs, with date,
environment, steps, expected and actual results.

I acknowledge that no secret value (Supabase service-role key,
`DELETION_WORKER_SECRET`, Firebase credentials) may be placed in a commit,
log, Planner task, screenshot, browser bundle, or acceptance artifact. The
local `.env` provided by Carlos stays git-ignored and is never shared.

I acknowledge the role boundaries: Carlos owns integration, live provider
settings, and release sign-off; Juan owns shared contracts and persistence;
Cesar owns acceptance reconciliation; Bryan owns reader authorization.

I will use the required commit format:

```text
<type>(<scope>) [Jorge Enriquez Rico]: <description>
```

I will remain within the bounded task, obtain owner confirmation before
running live verification, and never push without explicit owner
authorization.

## Assigned task and status

| ID | Deliverable | Dependency | Acceptance | Status |
|---|---|---|---|---|
| S3-T07 | Verify Render/Netlify configuration and live storage; coordinate worker-secret rotation and scheduled workflow verification | Provider access and owner authorization | S3-AC-012, S3-AC-014 | In progress |

Already recorded on 2026-11-25 (by Carlos, in the task board and
S3-ACCEPTANCE-REGISTER.md): the worker secret was rotated in Render and
GitHub while the workflow was disabled, and a manual workflow run succeeded.

## Remaining work for S3-T07

1. Confirm a successful scheduled (not manual) deletion-worker run.
2. Run `npm run deploy:check` against the deployed environment.
3. Run `npm run storage:verify` against the live private bucket.
4. Verify a signed upload and download in a browser on the deployed site
   with cloud mode enabled.
5. Record dated evidence for S3-AC-012 and S3-AC-014 without secrets.

## Blocking prerequisites

- Live checks require Carlos's authorization to run against production.
- The browser upload/download check requires `ENABLE_CLOUD_CONTENT` and
  `VITE_CONTENT_MODE=cloud` to be enabled on Render and Netlify; this must
  be confirmed with Carlos.

## Repository hygiene

- The stray root file `dfdf` reported in the Sprint 2 readiness log is no
  longer present in `develop`.

## Confirmation gate

No implementation files have been changed and no verification commands have
been run for S3-T07 in this session. I am ready to proceed and will confirm
the plan with the owner before running live checks.