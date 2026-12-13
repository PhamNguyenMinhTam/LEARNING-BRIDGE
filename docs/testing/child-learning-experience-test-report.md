# Child Learning Experience Verification

The suite uses a dedicated local MySQL 8.4 `mindora_test` schema and creates synthetic accounts and records for each workflow. The browser scenario launches a local Express app and Vite frontend, with separate browser contexts for the Specialist and Parent.

## Results on 13 December 2026

| Check                                                    | Result                                                                                                                                    |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Vitest with MySQL and Playwright enabled                 | 44 passed across 11 files                                                                                                                 |
| MySQL physical schema suite                              | 12 passed, including forward migration 011 and repeat migration checks                                                                    |
| Typecheck, lint, production build and `git diff --check` | Passed                                                                                                                                    |
| Synthetic demo setup                                     | Applied migration 011 on `mindora_dev`, ran the Matching seed twice and verified 3 Juniper, 1 Rowan and 1 Robin demo assignments in MySQL |

The browser scenario authored, published and assigned a two-trial lesson with an uploaded image and WAV recording. In a separate parent browser context, restricted Child Mode played the assigned lesson and recorded two correct trials against published version 1. MySQL retained the completed Botanical snapshot after an Ocean run was started and ended early. A separate child browser opened the Lavender profile with disabled motion and MIMO hidden. The preview exercised all four themes, image sizing, reduced-motion preference, the unsaved-change prompt and save/reload. A MySQL session-count check confirmed the preview created no learning sessions.

MySQL-backed API checks covered safe defaults, invalid settings, stale revisions, persisted updates, unauthorized and cross-child writes, adult credential rotation, restricted assignment and media scope, expiry, exit and revocation. Browser assertions covered all six MIMO states, replay volume, muted playback, pause and resume, published media, and mobile width.

## Commands

Run these from the repository root with Node 22 or 24 and the repository's test MySQL environment configured.

```powershell
npm.cmd run db:test
$env:RUN_AUTH_DB_TESTS = '1'
$env:RUN_MATCH_BROWSER = '1'
$env:MATCH_BROWSER_EXECUTABLE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
npm.cmd test
npm.cmd run typecheck
npm.cmd run lint
$env:VITE_API_BASE_URL = 'http://localhost:3000/api/v1'
npm.cmd run build
git diff --check
```

Set `MATCH_BROWSER_EXECUTABLE` to a local Chromium executable, or leave it unset if Playwright's bundled Chromium is installed.

## Manual browser verification

1. Apply migrations and prepare the local synthetic fixtures with `npm.cmd run db:migrate`, `npm.cmd run db:seed:demo` and `npm.cmd run db:seed:matching-demo`. For fresh demo sign-ins, set a private `DEMO_AUTH_PASSWORD` locally before invoking `npm.cmd run db:seed:demo-auth`.
2. Run `npm.cmd run dev`. Sign in as the linked Specialist. From **Patient Hub**, open an active child's **Sensory Studio**. Switch through the four themes and test image size, audio, motion, background decoration and MIMO against the preview. Replay audio explicitly.
3. Change a setting and select a different child. Check the discard prompt. Save a configuration and reopen the studio to verify persistence. Preview trials should leave the child's MySQL learning session count unchanged.
4. Open **Lesson Studio** for the same child, create a Matching lesson with two trials, publish it and assign it. Check that clues and feedback options match the published settings.
5. In a separate browser profile, sign in as the linked Parent. Open the same child and choose **Launch Child Mode**. Open the authored activity, use configured help, pause, resume and finish. Verify the published version, assignment, completed session and trial results in MySQL.
6. Choose **Parent sign-in** and verify that adult sign-in is required. Update sensory settings in the Specialist browser, launch again, and check that a new run uses the new revision. Verify that the previous results still point at their captured version and sensory snapshot.
7. Repeat with **Robin Example**. The Lavender interface opens with large stimuli, muted audio, static presentation and MIMO hidden.

## Step 10 file inventory

| Area                        | Files                                                                                                                                                                                                                                                                                                                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend                    | `frontend/src/modules/sensory/{ChildLearningSpace,Mimo,SensoryStudio}.tsx`, `frontend/src/modules/sensory/sensory.css`, `frontend/src/modules/matching/MatchStudio.tsx`, `frontend/src/app/router.tsx`, `frontend/src/services/api-client.ts`, `frontend/src/pages/ChildProfilesPage.tsx`, `frontend/src/modules/specialist/PatientHub.tsx` |
| API                         | `backend/src/app.ts`, `backend/src/modules/auth/{auth.middleware,auth.service,child-mode}.ts`, `backend/src/modules/children/sensory.routes.ts`, `backend/src/modules/matching/matching.routes.ts`, `backend/src/modules/media/media.routes.ts`, `backend/src/modules/specialist-workspace/patient-access.ts`                               |
| Shared contracts and assets | `shared/src/contracts/{api,matching,sensory}.ts`, `shared/src/index.ts`, `frontend/public/matching/{book,cup,spoon}.svg`                                                                                                                                                                                                                    |
| Database and fixtures       | `database/migrations/011_child_mode_scope.sql`, `backend/src/database/matching-demo.ts`                                                                                                                                                                                                                                                     |
| Tests                       | `backend/test/{database.integration,matching.database.test,matching.browser,lesson-studio.browser}.ts`                                                                                                                                                                                                                                      |
| Documentation               | `README.md`, `docs/api/lesson-studio-api.md`, `docs/architecture/{match-studio,child-learning-experience}.md`, this report                                                                                                                                                                                                                  |

## Remaining visual checks

The final illustration and animation refinement belong to Step 12. Screen-reader testing and physical tablet testing are separate manual checks. The MVP limits MIMO dialogue to text.
