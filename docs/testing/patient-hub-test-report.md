# Step 07 Patient Hub test report

## Results

Verified on 13 December 2026 with Node.js 22.24.0, npm 10.9.9, local MySQL 8.4, and headless Chrome.

| Check                                                                  | Result                                   |
| ---------------------------------------------------------------------- | ---------------------------------------- |
| `npm.cmd test` with `RUN_AUTH_DB_TESTS=1`                              | 36 passed across 8 files                 |
| `npm.cmd run db:test`                                                  | 12 passed                                |
| `npm.cmd run test:step06:browser`                                      | Passed the Step 06 and Step 07 workflows |
| TypeScript, ESLint, Prettier, production build, and `git diff --check` | Passed                                   |

## Coverage

- The MySQL-backed child access test exercises guardian approval, specialist overview counts, goal creation and archival, note permissions, event visibility, input allowlists, CSRF, and nested child ownership. It injects an event-write failure to verify rollback and pauses an authenticated goal write before the child lock to verify that a concurrent revocation wins.
- The Chrome workflow creates two synthetic profiles, grants access through the guardian workflow, searches and switches profiles, manages a goal and note, checks the timeline and mobile list-to-detail navigation, and returns to a revoked profile through a direct URL.
- The schema suite exercises the existing migrations, foreign keys, transactions, and pinned lesson history on the dedicated `mindora_test` database.

## Changed files

- Backend wiring and access rules in `backend/src/app.ts`, `backend/src/modules/auth/child-access.ts`, and `backend/src/modules/children/{children.routes,authorized-profiles}.ts`.
- Patient routes and queries in `backend/src/modules/{activities,learning-goals,notes,specialist-workspace}/`.
- Navigation and pages in `frontend/src/app/router.tsx`, `frontend/src/components/layout/SpecialistLayout.tsx`, `frontend/src/pages/ChildProfilesPage.tsx`, `frontend/src/modules/specialist/`, and `frontend/src/styles/specialist.css`.
- Shared types in `shared/src/contracts/{api,patient-hub}.ts` and `shared/src/index.ts`.
- Test workflows in `backend/test/children.database.test.ts` and `tests/step06-browser.mts`. Documentation in `README.md`, `docs/api/child-profiles-api.md`, `docs/api/postman/`, and this report.

## Reproduce locally

Use Node.js 22 or 24, configure the dedicated local `backend/.env.test`, and install local Chrome for the browser script. PowerShell commands from the repository root. If Node is missing from PATH on this machine, prepend the existing local installation with `$env:Path = (Resolve-Path .cache/mindora-tools/node-v22.24.0-win-x64).Path + ";" + $env:Path`.

```powershell
npm.cmd run db:test
$env:RUN_AUTH_DB_TESTS = "1"
npm.cmd test
npm.cmd run test:step06:browser
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run format:check
$env:VITE_API_BASE_URL = "http://localhost:3000/api/v1"
npm.cmd run build
git diff --check
```

For manual verification, start `npm.cmd run dev` and open `http://localhost:5173/specialist` after signing in as an approved synthetic specialist. Compare the overview counts with Patient Hub and Invitations. Select a child, create and edit a goal, archive it, and filter to Archived. Create and edit a note, then check the Activity tab. Revoke access as the guardian and reopen the specialist's child URL.

The timeline includes educational events emitted in Step 07 and eligible existing note deliveries. Earlier profile events remain in the security audit. Open tabs revalidate on focus and when retrieving or saving records. Optional screenshots and exhaustive Postman runs can be included with Step 12 verification.
