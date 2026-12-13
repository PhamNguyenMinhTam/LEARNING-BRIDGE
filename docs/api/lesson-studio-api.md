# Media and Lesson Studio API

All paths below are relative to `/api/v1`. Use the signed-in cookie and the existing CSRF flow for writes. IDs are strings. Normal reads and writes return the standard API envelope. Content endpoints return bytes with private, no-store caching.

## Personal media

| Method and path                                                      | Behavior                                                                                                                                                         |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/media-assets/system`                                           | Lists Matching illustrations and recordings plus provisioned ready system assets.                                                                                |
| GET `/children/:childId/media-assets`                                | Lists ready personal assets for the authorized child.                                                                                                            |
| POST `/children/:childId/media-assets?type=IMAGE\|AUDIO`             | Send raw bytes as `application/octet-stream` and URI-encoded JSON `{"title":"Orange square","tags":["shapes"]}` in `X-Media-Metadata`.                           |
| GET `/media-assets/:assetId`                                         | Reads metadata for a database asset.                                                                                                                             |
| GET `/media-assets/:assetId/content`                                 | Reads verified database asset content using current library access.                                                                                              |
| PATCH `/media-assets/:assetId`                                       | Updates `title` and `tags` for a ready personal asset.                                                                                                           |
| POST `/media-assets/:assetId/archive`                                | Retires personal media and retains its bytes for pinned assignments.                                                                                             |
| GET `/children/:childId/matching-sessions/:sessionId/media/:assetId` | Practice media for an active or paused session. Requires the parent who started the session, current child authorization, and a reference on the pinned version. |

Library responses use `media-<id>` in the picker and Matching configuration. Database asset endpoints take the decimal ID after that prefix. Built-in tokens such as `cat` and `animals` use the existing static assets. Personal media supports JPEG, PNG and WebP images and uncompressed PCM WAV audio. See the [configuration and manual workflow](../testing/lesson-studio-test-report.md).

## Specialist authoring and assignments

| Method and path                                                         | Behavior                                                                                                                            |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| GET `/children/:childId/lessons`                                        | Returns the child's Matching lessons with saved versions, assignments and preview sensory settings.                                 |
| POST `/children/:childId/lessons`                                       | Creates a lesson and Version 1 draft from `configuration` and optional `description`.                                               |
| POST `/children/:childId/lessons/:lessonId/versions`                    | Copies the published `versionId` into a new draft or returns the existing draft.                                                    |
| PATCH `/children/:childId/lessons/:lessonId/versions/:versionId`        | Saves `configuration`, current `revision` and optional `description`. A stale revision returns HTTP 409.                            |
| POST `/children/:childId/lessons/:lessonId/versions/:versionId/publish` | Validates and freezes the saved draft at the supplied `revision`. Repeating a successful publication returns the published version. |
| GET `/children/:childId/assignments`                                    | Lists assignment availability and derived progress.                                                                                 |
| POST `/children/:childId/assignments`                                   | Assigns `versionId`. Repeating while open returns the existing assignment.                                                          |
| POST `/children/:childId/assignments/:assignmentId/status`              | Accepts `{"status":"CANCELLED"}` or `{"status":"ARCHIVED"}` and ends unfinished practice.                                           |

The shared Matching schema retains `metadata`, `title`, `learningGoalId`, `trials` and `support`. Each trial has a stable ID, instruction, optional instruction audio, sample, choices with stable IDs, and a single `correctOptionId`. Drafts can omit playable detail by leaving text and the correct option blank or by having too few trials or choices. Publication requires a full, valid configuration and ready same-child or system media. After first publication, the lesson's goal stays fixed. Pending drafts can carry previously referenced retired assets for editing, while publication requires replacing them. Assignments and practice use their pinned configuration and media references.

## Sensory profiles and Child Mode

| Method and path                                                                    | Access and behavior                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/children/:childId/sensory-profile`                                           | Authorized active parent or specialist relationship. Returns `{ revision, settings }`. Revision 0 represents an absent profile and resolved defaults.                                                                  |
| PATCH `/children/:childId/sensory-profile`                                         | Same access, with CSRF. Accepts `{ revision, settings }` with the complete settings object from GET. Validates supported values, saves atomically and returns the incremented revision. A stale edit returns HTTP 409. |
| POST `/children/:childId/child-mode`                                               | Authorized adult parent and CSRF. Rotates the browser's credential into a short-lived learning session scoped to the child.                                                                                            |
| GET `/child-mode/me`                                                               | Restricted credential. Returns child ID, display name, expiration and effective sensory profile.                                                                                                                       |
| POST `/child-mode/exit`                                                            | Revokes the restricted session and clears its cookie. Requires CSRF. Adult access requires sign-in.                                                                                                                    |
| GET `/children/:childId/matching-assignments`                                      | Eligible assignments for the scoped child, including resumable sessions.                                                                                                                                               |
| POST `/children/:childId/matching-assignments/:assignmentId/sessions`              | Start pinned Matching practice with an idempotency key.                                                                                                                                                                |
| GET `/children/:childId/matching-sessions/:sessionId`                              | Load the current presentation and session status.                                                                                                                                                                      |
| POST `/children/:childId/matching-sessions/:sessionId/trials`                      | Submit the existing answer or hint action contract.                                                                                                                                                                    |
| POST `/children/:childId/matching-sessions/:sessionId/{pause,resume,complete,end}` | Apply the existing lifecycle rules.                                                                                                                                                                                    |

Production Matching playback requires Child Mode. Development and test also accept an authorized parent credential on Matching routes. All mutations use the existing CSRF bootstrap and cookie. After launch or exit, bootstrap again before the next mutation because the credential changes. Personal learning media uses the session-scoped media endpoint above.
## Parent Workspace and Learning Journey

Paths below are under `/api/v1`.

| Method and path | Access and response |
| --- | --- |
| `GET /children/:childId/parent-assignments` | Guardian assignment catalog with published title and version, learning goal, lifecycle status, launch eligibility, assignment date and most recent practice date. The assigning Specialist's name is provided when the active relationship permits it. |
| `GET /children/:childId/learning-journey` | Guardian or linked Specialist. Returns newest-first Practice session summaries and metric counts. Optional filters are `goalId`, `lessonId`, `versionId` and `assignmentId`. Each supplied ID must be a valid unsigned database ID. |
| `GET /children/:childId/learning-journey/:sessionId` | Same care-team rule. Returns a summary and persisted trial rows with sequence position, status, attempt count, first and final correctness, and system assistance. A session outside the authorized child's records yields 404. |

All reads require an adult authenticated session and recheck child-level access. Revoked Specialists receive 403 and restricted Child Mode receives 401. Writes continue through the existing CSRF-protected routes. The Specialist authoring assignment endpoint remains `/children/:childId/assignments`.

Session records join the exact assignment, published version and goal for the child. Titles use the publication snapshot when present. Active or paused sessions carry provisional counts. The API returns counts so clients can pool numerators and denominators, with zero-denominator ratios shown as unavailable. Explore runs remain outside this Practice view.
