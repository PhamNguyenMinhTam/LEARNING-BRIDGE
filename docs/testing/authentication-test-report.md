# Step 05 authentication test report

Verification used Node 22.24.0, Vitest, Supertest, a jsdom frontend, and the dedicated local MySQL 8.4 `mindora_test` schema. Migration 010 was applied to both local schemas. The MySQL authentication and live frontend tests require `RUN_AUTH_DB_TESTS=1` and the isolated connection configuration in `backend/.env.test`.

## Results

| Check                                 | Result                                                                                                                                                                                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vitest with database coverage enabled | 34 passed, 0 failed, 0 skipped                                                                                                                                                                                                              |
| MySQL physical-schema suite           | 12 passed, 0 failed, 0 skipped                                                                                                                                                                                                              |
| Live frontend integration             | Real credentialed Axios requests reached Express and MySQL. Verified registration, sign-in, workspace rendering after a provider remount, an incompatible route redirect, and logout followed by HTTP 401.                                  |
| Synthetic fixture setup               | Parent, Specialist and Admin each signed in, returned the expected role through `GET /me`, and logged out with a generated test password.                                                                                                   |
| Desktop browser                       | The browser access host was unavailable and automatic review blocked attachment to an existing window displaying unrelated private content. Visual rendering and browser-specific cookie behavior were outside the resulting test coverage. |
| Repository checks                     | Workspace TypeScript, ESLint, Prettier, production build and `git diff --check` passed.                                                                                                                                                     |

HTTP tests cover standardized envelopes, cookie attributes, exact CORS origins and CSRF requirements, IP throttling and normalized-account throttling. Real MySQL tests cover the registration allowlist, both public roles, duplicate email, Argon2id verifier storage, session digest storage, rotation, independent browser sessions, idle and absolute expiration, disabled accounts, logout replay, logout-all, and session recovery from a fresh application instance. Authorization coverage includes role isolation, child and guardian scope, administrator denial, invalid IDs, and specialist revocation while the same sign-in still works.

UI tests cover initialization, form labels and confirmation, successful role redirects, rejection of external or incompatible redirect destinations, logout, expired-session handling and recovery from a temporary network failure. Most UI scenarios mock the HTTP client. The integration test uses the real client and cookie jar, API middleware, application services, and database. It creates and removes its own synthetic account.

The initial DOM integration run failed because the browser test runner resolved the test config path as a non-file URL. Using the repository-root path fixed it. A desktop browser visual pass, production HTTPS ingress, multi-instance throttling, real Child Mode credentials and private media delivery remain outside the verified flows. Child Mode tests cover the fail-closed runtime guard and rejection of a child credential on adult routes.

The Vite registration route returned HTTP 200, and Express readiness confirmed MySQL connectivity. The production dependency audit reported zero vulnerabilities. The full audit reported three advisories in the existing Vitest 3 development dependency tree.

## Reproduce on PowerShell

```powershell
npm run db:test
$env:RUN_AUTH_DB_TESTS = "1"
npm test
npm run typecheck
npm run lint
npm run format:check
npm run build
git diff --check
```

## Implementation files

| Area                  | Created or updated                                                                                                                                                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend               | `backend/src/modules/auth/` for configuration, requests, session service, password hashing, database projections, middleware, child authorization and the Child Mode guard. Updated `app.ts`, `server.ts`, `config/env.ts`, `config/cors.ts`, and `middleware/errors.ts`. |
| Database and setup    | `database/migrations/010_session_activity.sql`, `backend/src/database/demo-auth.ts`, `backend/src/database/cli.ts`, environment examples and the root demo setup script.                                                                                                  |
| Shared                | `shared/src/contracts/auth.ts`, `shared/src/contracts/api.ts`, and `shared/src/index.ts`.                                                                                                                                                                                 |
| Frontend              | `frontend/src/modules/auth/`, `AuthPage.tsx`, `AuthenticatedWorkspace.tsx`, `app/router.tsx`, `app/providers.tsx`, `services/api-client.ts`, and `styles/globals.css`.                                                                                                    |
| Tests                 | `backend/test/auth.test.ts`, `backend/test/auth.database.test.ts`, `backend/test/database.integration.ts`, `frontend/src/app/router.test.tsx`, and `frontend/src/app/auth.integration.test.tsx`.                                                                          |
| Docs and dependencies | README, authentication and authorization architecture, API and Postman guide, database dictionary, indexing and seed guides, physical implementation notes, workspace manifests and lockfile.                                                                             |
