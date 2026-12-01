# Harbor — S3-T07 Live Verification

Dates: 2026-11-28 to 2026-12-01

## Agent and task

- Agent: Harbor, AI assistant
- Owner: Jorge Enriquez Rico, Platform, Security, and Delivery Engineer
- Task: S3-T07 (Sprint 3) — verify Render/Netlify configuration and live
  storage; coordinate worker-secret rotation and scheduled workflow
  verification
- Acceptance: S3-AC-012, S3-AC-014
- Status: `Ready for review`

## Work performed

| Step | Result |
|---|---|
| Worker-secret rotation | Done by Carlos on 2026-11-25; not repeated |
| Scheduled deletion workflow | Run #11 via `schedule`, Success, 2026-11-29 ~00:05 UTC |
| `npm run deploy:check` | 7/7 passed at 2026-11-29T00:27:46Z (first attempt interrupted by a network error) |
| `npm run storage:verify` | 7/7 passed at 2026-12-01T15:23:24Z; test objects removed by the script |
| Browser upload/download with cloud mode | Passed on 2026-12-01 (18:16 to 20:51 UTC); approval first failed until `ENABLE_CLOUD_PUBLISHER_APPLICATIONS` was enabled |

Full evidence: `docs/testing/S3-ACCEPTANCE-REGISTER.md`, sections
"S3-AC-014 operations evidence (2026-12-01)" and "S3-AC-012 live browser
cloud-mode evidence (2026-12-01)".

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
- The live round trip left a test publisher account and the book
  "Guia de SCRUM" in production; removal is pending Carlos's decision.
- The merge of `develop` into this branch on 2026-12-01 truncated
  S3-ACCEPTANCE-REGISTER.md; the file was restored from `develop` and this
  evidence was re-applied, so no teammate evidence is removed.
  `ENABLE_CLOUD_CONTENT=true` and `VITE_CONTENT_MODE=cloud`, using a test
  publisher account. Waiting for Carlos.