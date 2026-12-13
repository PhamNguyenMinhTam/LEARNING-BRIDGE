# Step 09 Lesson Studio verification

## Local configuration

Use Node 22 or 24 and the repository's standard MySQL configuration. Copy `backend/.env.example` and `frontend/.env.example` to the local environment files. The API uses `MEDIA_STORAGE_DIR` for backend-private files and defaults to the backend working directory's `private-storage/` when launched through npm. Use a directory outside the frontend tree. Set `MEDIA_IMAGE_MAX_BYTES` and `MEDIA_AUDIO_MAX_BYTES` to override the 10 MiB and 20 MiB upload limits.

JPEG, PNG and WebP inputs are decoded and normalized to WebP without EXIF metadata. Input dimensions are bounded at 4,096 pixels per side and 16 megapixels. Audio accepts mono or stereo PCM WAV up to 120 seconds. WAV uploads are rebuilt from PCM format and sample data. All uploads receive generated storage keys. MySQL stores metadata and version references. For the university MVP, retirement retains bytes, and the host is responsible for access restrictions and storage encryption.

## Run locally

```powershell
npm.cmd run db:migrate
npm.cmd run db:seed:system
npm.cmd run db:seed:demo
npm.cmd run db:seed:demo-auth
npm.cmd run db:seed:matching-demo
npm.cmd run dev
```

Use the synthetic account and consent setup in the [README](../../README.md#step-08-match-studio). Use synthetic uploads. The seed includes older schema examples and Step 08 demonstration assignments.

1. Sign in as a synthetic specialist. Open **Patient Hub**, choose a child with an active grant, and confirm there is an active goal under **Learning Goals**.
2. Open **Media Studio**. Upload a synthetic JPEG, PNG or WebP and a PCM WAV file. Check search, image/audio filters, previews and metadata editing.
3. Return to **Patient Hub**, open the child's **Lesson Studio**, and choose **New Matching lesson**. Enter a title and choose an active goal.
4. Add at least two trials. Enter instructions, choose **Image** for a sample and use the asset picker. Add a matching image and a distractor, choose the correct answer, and optionally select instruction audio. Use a child sensory profile with instruction audio enabled to hear replay in preview and practice.
5. Adjust support and feedback, then use **Live preview** and **Start activity**. Submit choices and test hints and retries. An incomplete trial shows guidance in the preview panel.
6. **Save draft**, return to the list, reopen it, and confirm the configuration persisted. Publish and choose **Assign this version**.
7. Sign in as an authorized guardian, select the same child under **Assigned practice test**, start the new lesson, answer the trials and select **Finish activity**.
8. Return as a specialist, choose **Create new version**, change the draft, save and publish it. Check that Version 1 still lists the completed assignment and Version 2 is available separately.
9. Archive a media asset referenced by Version 1. It should disappear from the gallery. An already-open Version 1 assignment retains access through a new authorized practice session.

## Automated verification commands

```powershell
npm.cmd run db:test
$env:RUN_AUTH_DB_TESTS = '1'
$env:RUN_MATCH_BROWSER = '1'
$env:MATCH_BROWSER_EXECUTABLE = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
npm.cmd test -- --configLoader runner
npm.cmd run typecheck
npm.cmd run lint
$env:VITE_API_BASE_URL = 'http://localhost:3000/api/v1'
npm.cmd run build
git diff --check
```

The database workflow creates synthetic accounts and child-owned assets in a dedicated `mindora_test` schema. The browser workflow uses Chrome, the real Express API, and the same schema. The test fixture cleans up its own records and temporary uploaded files. It checks private authorization, access revocation, upload validation, saved draft persistence, stale edits, publication, assignments, scoped practice assets, correct results and version pinning.

The Windows workspace sandbox blocked Vite's default configuration loader. The backend production compilation and the frontend production build with Vite's runner loader both succeeded. To replicate the latter from the repository root, use `npm.cmd exec -w @mindora/frontend -- vite build --configLoader runner` with the API URL set as above.

## Results

| Check | Result |
| --- | --- |
| Vitest with MySQL and Chrome enabled | 44 passed across 11 files |
| `npm.cmd run db:test` | 12 passed against MySQL 8.4 |
| `npm.cmd run typecheck` and `npm.cmd run lint` | Passed |
| Backend and frontend production builds | Passed with the configuration above |
| `git diff --check` | Passed |

Chrome uploaded a synthetic PNG and WAV, authored two trials through the picker, and previewed the lesson with no increase in learning-session count. The specialist saved, reopened, published and assigned Version 1. A guardian completed the new assignment with two correct results in MySQL. After Version 2 was published through the editor, MySQL still showed one assignment and two trial results on Version 1 and no assignment or results on Version 2.

## Scope and limitations

Matching Practice retains the Step 08 development/test entry point while restricted Child Mode and the full Parent Workspace are pending. System assets are provisioned by the app or operator. Voice recording, MP3 support, optional screenshots and final visual polish are deferred. The application supports archival and retains existing media files for pinned versions.
