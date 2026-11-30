# Codex — S3-T03 Favorites UI, Stage 1

## Session

- Date: 2026-11-30
- Owner: Karlo Silvestre
- Agent: Codex
- Task: S3-T03
- Sprint: 3
- Branch: `feature/S3-T03-favorites-ui`
- Task status: In progress
- Review: Karlo Silvestre approved the Stage 1 implementation for Commit 1.
- Commit subject: `feat(favorites) [Karlo Silvestre]: add favorites API client and service`
- Story and acceptance: [US-REA-008](../user_stories/REA/US-REA-008-SaveFavorites.md), [S3-AC-002](../testing/S3-ACCEPTANCE-REGISTER.md)
- Contract: [SPEC-003-CONTRACTS.md](../specs/SPEC-003-CONTRACTS.md), sections 1, 3, 8, and 9

## Implementation

- Added authenticated calls for `GET /api/v1/favorites`, `PUT /api/v1/books/:bookId/favorite`, and `DELETE /api/v1/books/:bookId/favorite`. All three use the existing session revalidation, Bearer token, and HTTP client.
- Exposed `listFavorites`, `addFavorite`, and `removeFavorite` through the favorites service using the shared `Favorite` and `ApiResponse<T>` types. The service preserves API error codes and distinguishes content transport failures from authentication connectivity failures.

## Files

- [cloud-content-api.ts](../../apps/frontend/src/services/cloud-content-api.ts)
- [favorite-service.ts](../../apps/frontend/src/services/favorite-service.ts)
- `docs/agent-logs/codex-s3-t03-favorites-ui.md`

## Verification

The Stage 1 checks ran in the local Windows checkout with PowerShell and Node.js v24.13.0.

| Check | Observed result |
| --- | --- |
| `npm run typecheck` | Passed, exit 0. |
| `npm run build` | Passed, exit 0. Vite reported a bundle chunk above 500 kB. |
| `node --import tsx --test --test-reporter tap docs/testing/s3-favorites-backend.test.mjs` | 3 passed, 0 failed. |
| `npm test` | 255 passed, 0 failed, 11 TODO. |
| Inline adapter checks via `node --import tsx --input-type=module` | Passed with a simulated reader and mocked transport. Checked all three methods and paths, URL encoding, the Bearer header, no request body, an empty list, missing session, 401, 403, 404, and connection failures. |
| `git diff --check` and a separate whitespace check of the new service | Passed during the Stage 1 implementation review. |

## Dependencies and limitations

- `S3-T02` (Juan) owns the backend handoff. The current favorites repository stores records in process memory. Durable persistence and the offline contract are pending.
- `S3-T05` (Bryan, with Juan) must verify server-side reader role enforcement and restricted-account responses with real sessions. The favorites routes currently use the general authentication guard.
- Browser verification with real reader sessions is pending for `S3-AC-002`. The inline adapter checks used mocked responses. Stage 1 covers API communication. UI, local persistence, and an offline mutation queue are outside this commit.
