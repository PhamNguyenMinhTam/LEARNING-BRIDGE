# Child Profiles API

All routes require the STEP 05 cookie session and CSRF protection for writes.

- `GET /api/v1/children` — current authorized parent or specialist list.
- `POST /api/v1/children` — parent only; body `{displayName, guardianDeclaration:true}`.
- `GET /api/v1/children/:childId` — active authorized profile.
- `PATCH /api/v1/children/:childId` — guardian-only allowlisted display name update.
- `POST /api/v1/children/:childId/archive` — guardian-only operational archive.

Responses use the shared `{success,data,error}` contract. Unauthorized or unknown records return `CHILD_PROFILE_NOT_FOUND`/`ACCESS_DENIED` without revealing cross-child data.

Import the [Postman collection](postman/mindora-step06.postman_collection.json) and [local environment template](postman/mindora-local.postman_environment.json). Configure synthetic credentials and use the same cookie jar across CSRF initialization and writes.

## Specialist Workspace and Patient Hub

Paths below are relative to `/api/v1`. The overview returns authorized patient summaries, active goal counts, unexpired pending invitations, and up to 30 recent educational events. The Patient Hub reuses `GET /children` and filters its authorized list by name or profile ID.

| Method | Path                                       | Access or input                                                                                      |
| ------ | ------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| GET    | `/specialist/overview`                     | Specialist                                                                                           |
| GET    | `/children/:childId/goals`                 | Authorized care team. Optional `status=ACTIVE` or `status=ARCHIVED`.                                 |
| GET    | `/children/:childId/goals/:goalId`         | Authorized care team                                                                                 |
| POST   | `/children/:childId/goals`                 | Specialist. Supply `title` and `category`, with optional `description` and `reviewOn`.               |
| PATCH  | `/children/:childId/goals/:goalId`         | Specialist. Send a subset of the same fields for an active goal.                                     |
| POST   | `/children/:childId/goals/:goalId/archive` | Specialist. Repeat requests return the archived goal.                                                |
| GET    | `/children/:childId/notes`                 | Authorized care team. Private notes are visible to their authors.                                    |
| POST   | `/children/:childId/notes`                 | Authorized care team. Supply plain-text `body` and `visibility` set to `CARE_TEAM` or `AUTHOR_ONLY`. |
| PATCH  | `/children/:childId/notes/:noteId`         | Author with current access. Send `body`, `visibility`, or both.                                      |
| GET    | `/children/:childId/activities`            | Authorized care team. Up to 30 visible educational events, newest first.                             |

Review dates use `YYYY-MM-DD`. Send `null` to clear a goal's description or review date. Record writes take the child lock before checking current access. Goal changes and note creation commit their educational events with the record change. Archived goals retain their IDs and historical references. Profile creation and updates now write educational events alongside the existing security audit. Access episodes and their statuses remain available in Access History.

The API returns 400 for invalid fields, 403 when access is denied, 404 for missing or mismatched nested records, and 409 when editing an archived goal. In Postman, sign in as an approved specialist, set `childId`, and use the **Step 07 Patient Hub** folder. Creation requests save goal and note IDs for follow-up requests.

## Match Studio

Paths are relative to `/api/v1`. Registry access requires an authenticated specialist. Practice endpoints are mounted in development and test for an authenticated guardian with live authority over the child. Session routes also require ownership by the initiating account. Writes use the existing cookie and CSRF checks.

| Method | Path                                                             | Behavior                                                                       |
| ------ | ---------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| GET    | `/game-templates`                                                | List engine keys, availability and current schema versions                     |
| GET    | `/children/:childId/matching-assignments`                        | List eligible assigned versions and the caller's live session IDs              |
| POST   | `/children/:childId/matching-assignments/:assignmentId/sessions` | Start practice with a UUID v4 `key`. Exact retries return the original session |
| GET    | `/children/:childId/matching-sessions/:sessionId`                | Return run state, current trial, timestamps and stored trial summaries         |
| POST   | `/children/:childId/matching-sessions/:sessionId/trials`         | Accept an answer or deliver a configured hint for the current trial            |
| POST   | `/children/:childId/matching-sessions/:sessionId/pause`          | Pause the current run                                                          |
| POST   | `/children/:childId/matching-sessions/:sessionId/resume`         | Resume an eligible run                                                         |
| POST   | `/children/:childId/matching-sessions/:sessionId/complete`       | Complete an unpaused run with all trial positions finalized                    |
| POST   | `/children/:childId/matching-sessions/:sessionId/end`            | Terminate a live run and preserve its current results                          |

Send `{key, kind: "answer", trialId, optionId, priorAttempts}` for an answer or `{key, kind: "hint", trialId}` for a hint. Use a fresh UUID v4 for each new interaction and reuse that UUID and payload after a lost response. `priorAttempts` is the number of accepted answers to the current trial before this command. The response contains `outcome` and the latest `session`. Trial presentations omit the answer key. Hint responses reveal the requested cue. Configuration, outcomes and assistance counts are derived by the server.

An unavailable or mismatched record returns 404, a denied child operation returns 403, invalid input returns 400, and invalid state or changed use of a submission key returns 409. Start requires an open assignment whose availability date has arrived. The due date is advisory. Archived published revisions remain eligible through existing open assignments.

The Postman **Step 08 Match Studio** folder uses the same CSRF bootstrap and cookie jar. After signing in as the demo guardian, set `childId`, list assignments and copy an assignment ID to `matchingAssignmentId`. The start request saves `matchingSessionId`; use the current trial and option identifiers from the response.
