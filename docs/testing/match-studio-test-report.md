# Step 08 Match Studio test report

Verification used Node 24.23.0, npm 11.21.3, the dedicated local MySQL 8.4 `mindora_test` database, and headless Chrome. The database tests create and remove their own synthetic records. The demonstration seed was separately exercised against `mindora_dev`.

| Command                                                 | Result                                            |
| ------------------------------------------------------- | ------------------------------------------------- |
| `npm.cmd test` with database and browser checks enabled | 44 passed across 11 files                         |
| `npm.cmd run db:test`                                   | 12 passed on MySQL 8.4                            |
| `npm.cmd run typecheck`                                 | Passed for frontend, backend, and shared packages |
| `npm.cmd run lint`                                      | Passed                                            |
| `npm.cmd run build` with the local API URL              | Passed                                            |
| `git diff --check`                                      | Passed                                            |
| `npm.cmd run db:seed:matching-demo`                     | Passed on repeated runs                           |

The engine tests cover invalid configurations, all three topics, option-order independence, scoring, retries, hint eligibility and lifecycle transitions. React tests cover feedback, next trial, pause, resume, restart, instruction replay and zero preview API traffic. They also verify that a failed request leaves the current trial on screen and resends the same command.

The live Matching test checks the path from an authorized assignment and its published version to a persisted session and trial results. It covers unauthorized children and session owners, revoked access, injected correctness, malformed trial and answer IDs, parallel duplicate submissions, changed payloads under a reused key, pause and resume, completion and early termination. Stored rows distinguish first and final correctness, hint delivery and unknown external assistance. Unattempted positions have no row.

The Chromium check uses actual sign-ins, Vite, Express and MySQL. It exercises touch, keyboard selection and opt-in audio for all three previews, observes no session count change from preview, and completes assigned practice as a guardian. A deliberately lost trial response is retried after the server has committed the original action. The finished run contains three results with one attempt each.

## Reproduce on Windows

Configure the ignored `backend/.env.test` for the dedicated local `mindora_test` schema. Use Chrome's local path or omit `MATCH_BROWSER_EXECUTABLE` when Playwright's Chromium is installed. The browser test uses Vite port 5187 and an ephemeral API port.

```powershell
$env:RUN_AUTH_DB_TESTS = "1"
$env:RUN_MATCH_BROWSER = "1"
$env:MATCH_BROWSER_EXECUTABLE = "C:/Program Files/Google/Chrome/Application/chrome.exe"
$env:VITE_API_BASE_URL = "http://localhost:3000/api/v1"
npm.cmd run db:test
npm.cmd test
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
git diff --check
```

See the [README](../../README.md#step-08-match-studio) for the manual demonstration. The Postman extension is available for manual API exploration. Browser screenshots and final visual polish remain Step 12 work.

## Step 08 files

- Shared contracts and fixtures in `shared/src/contracts/matching.ts`, `matching-demo.ts`, `api.ts` and `shared/src/index.ts`.
- Express validation, routes and storage in `backend/src/modules/matching/` and `backend/src/app.ts`. Demo seed wiring in `backend/src/database/{cli,seed,matching-demo}.ts` and `package.json`.
- React playback and tests in `frontend/src/modules/matching/`, route and navigation wiring in `frontend/src/app/router.tsx` and the Parent and Specialist layouts, and bundled media in `frontend/public/matching/`.
- Engine, MySQL and Chromium checks in `backend/test/matching-engine.test.ts`, `backend/test/matching.database.test.ts` and `backend/test/matching.browser.ts`.
- README, architecture, database seed guide, Child Profiles API reference, this report and the Postman collection and local environment template.

There were no database migrations. This step covers fixed-order Practice with schema revision 2. Version 1 legacy fixtures are retained as historical data. The isolated guardian test workflow uses live authenticated commands and bounded server-side idempotency fingerprints. Production Child Mode launch and its scoped execution transport are deferred to Step 10.
