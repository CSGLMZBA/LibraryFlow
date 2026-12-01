# Harbor — S3-T07 Live Verification

Dates: 2026-11-28 to 2026-12-01

## Agent and task

- Agent: Harbor, AI assistant
- Owner: Jorge Enriquez Rico, Platform, Security, and Delivery Engineer
- Task: S3-T07 (Sprint 3) — verify Render/Netlify configuration and live
  storage; coordinate worker-secret rotation and scheduled workflow
  verification
- Acceptance: S3-AC-012, S3-AC-014
- Status: `In progress`

## Work performed

| Step | Result |
|---|---|
| Worker-secret rotation | Done by Carlos on 2026-11-25; not repeated |
| Scheduled deletion workflow | Run #11 via `schedule`, Success, 2026-11-29 ~00:05 UTC |
| `npm run deploy:check` | 7/7 passed at 2026-11-29T00:27:46Z (first attempt interrupted by a network error) |
| `npm run storage:verify` | 7/7 passed at 2026-12-01T15:23:24Z; test objects removed by the script |
| Browser upload/download with cloud mode | Not run; pending Carlos |

Full evidence: `docs/testing/S3-ACCEPTANCE-REGISTER.md`, section
"S3-AC-014 operations evidence (2026-12-01)".

## Changed files

- `docs/testing/S3-ACCEPTANCE-REGISTER.md`
- `docs/sprints/SPRINT-002-003-TASK-BOARD.md`
- `docs/agent-logs/harbor-s3-t07-verification.md`

No implementation files were changed.

## Security

- The live `.env` provided by Carlos was kept git-ignored (confirmed with
  `git check-ignore .env`) and was deleted from the checkout after
  `storage:verify`.
- No secret value, signed URL, or key appears in any file or log.

## Limitations and follow-up

- The scheduled run claimed no jobs, so it proves scheduling and
  authentication, not a live file deletion.
- Application expiry is disabled on the server (`enabled: false`) and was
  not verified.
- S3-AC-012 needs a live browser upload/download with
  `ENABLE_CLOUD_CONTENT=true` and `VITE_CONTENT_MODE=cloud`, using a test
  publisher account. Waiting for Carlos.