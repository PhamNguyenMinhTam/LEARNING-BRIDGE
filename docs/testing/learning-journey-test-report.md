# Step 11 Learning Journey verification

## Local demonstration

Use the approved local `mindora_dev` database with the ignored `backend/.env` configured. On this workspace, the demo credential is in the ignored `.local-demo/step11.env`. On a fresh workspace, set `DEMO_AUTH_PASSWORD` to a private synthetic password of 15–128 characters before initializing demo sign-ins.

```powershell
npm.cmd run db:migrate
npm.cmd run db:seed:demo
npm.cmd run db:seed:matching-demo
npm.cmd run db:seed:demo-auth
npm.cmd run dev
```

| Synthetic profile | Configuration | Authorized demo roles |
| --- | --- | --- |
| Juniper Example | Botanical, Animal Recognition, MIMO visible | Parent One and Specialist One |
| Rowan Example | Ocean, Shape Recognition, MIMO visible | Parent One and Specialist Two |
| Robin Example | Lavender, Familiar Object Recognition, MIMO hidden | Parent Two and Specialist Two |

The account IDs are `demo.parent.one@mindora.invalid`, `demo.parent.two@mindora.invalid`, `demo.specialist.one@mindora.invalid` and `demo.specialist.two@mindora.invalid`. The seed includes a synthetic Practice session and a synthetic Explore session pinned to the original Match Animal Cards publication for Juniper. Learning Journey labels the Practice record as synthetic. The separate Explore fixture is outside this view. Current Matching assignments support recording fresh sessions.

1. Sign in as Specialist One at `http://localhost:5173/login`. Open **Patient Hub → Juniper Example → Lesson Studio**. Open or create a goal, draft a Matching lesson with two trials and select media. Run **Live Preview**, then save, publish and assign the version.
2. In an independent browser profile, sign in as Parent One. Select **Juniper Example → Assigned Lessons** and select **Refresh lessons** if the list was already open. Use **Start Learning** on the newly assigned card or **Launch Child Mode** from Overview to choose the activity in the child space.
3. Start the activity, submit trial answers, and select **Finish activity**. Select **Parent sign-in**, reauthenticate, and open **Learning Journey** for Juniper. Open the new session details.
4. In the Specialist browser, open Juniper's **Learning Journey**, refresh results, and review that session. Filter by the goal and version. Publish a second lesson version and verify that the earlier session still lists version 1.
5. Check that Parent Two and Specialist One cannot open unrelated profiles. Parent One can also select Rowan and check that the workspace shows Rowan's data.

## Automated verification

| Check | Result |
| --- | --- |
| Vitest with MySQL and independent Edge browser contexts | 46 passed across 12 files |
| MySQL physical schema and fixture integrity | 12 passed |
| Chrome guardian access and educational notes regression | Passed, including Parent creation and editing, Specialist authorship restrictions, and child switching |
| Typecheck, ESLint and production build | Passed |
| Git diff whitespace check | Passed |
| Local demo provisioning | Three profiles, five open Matching assignments and two historical seed sessions verified on `mindora_dev`. All four sign-ins exercised, including two denied reads against Juniper. |

```powershell
npm.cmd run db:test
$env:RUN_AUTH_DB_TESTS = '1'
$env:RUN_MATCH_BROWSER = '1'
$env:MATCH_BROWSER_EXECUTABLE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
npm.cmd test
npm.cmd run test:step06:browser
npm.cmd run typecheck
npm.cmd run lint
$env:VITE_API_BASE_URL = 'http://localhost:3000/api/v1'
npm.cmd run build
git diff --check
```

The suites use `backend/.env.test` and the dedicated MySQL 8.4 `mindora_test` schema. The Step 06 regression uses Chrome. The Matching test drives real Express, MySQL and independent Playwright sign-ins. It covers authoring and preview without persisted practice, assignment retrieval, both launch paths, saved sensory settings and MIMO states, completion and early termination, and the resulting Parent and Specialist views. MySQL assertions cover score counts, hint retries, missing records, version filters and pinning, unrelated and revoked accounts, restricted credentials, CSRF, and media access. The metric unit fixtures cover unknown assistance, partial practice, unattempted trials, and pooling counts across different denominators.

The Practice view reports recorded app assistance and preserves external-help observations. Earlier records may have assistance telemetry without a count of accepted hints. Charts use at most six terminal sessions from one published version. Dedicated visual polish, screenshots, the final demo guide and a reset script remain Step 12 work.
