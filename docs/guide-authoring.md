# Step 5.1 Guide Authoring

Use the existing [session and CSRF flow](authentication.md). Subject and lesson selection is available to authenticated instructors and admins. All guide and requirement operations below require an active instructor. Every write also needs the current `X-CSRF-Token`. Responses use `Cache-Control: no-store` and the standard API envelope, except a successful delete has no body.

| Method and path | Result |
| --- | --- |
| `GET /api/subjects` | `data.subjects`, each with `id` and `title`, ordered by title then ID. |
| `GET /api/subjects/:subjectId/lessons` | `data.subject` plus `data.lessons`, ordered by title then ID. Each lesson includes `id`, `subjectId`, and `title`. An existing subject can have an empty list. |
| `POST /api/bridges` | 201 with `data.guide`, owned by the signed-in instructor and initially in `draft`. |
| `GET /api/bridges` | The instructor's own guides across all states, with `data.guides` and `data.pagination`. |
| `GET /api/bridges/:guideId` | `data.guide` plus ordered `data.requirements`. Only the owner may use this route. |
| `PATCH /api/bridges/:guideId` | Updated basic information in `data.guide`. |
| `POST /api/bridges/:guideId/requirements` | 201 with the appended `data.requirement`. |
| `PATCH /api/bridges/:guideId/requirements/:requirementId` | Updated `data.requirement`. |
| `DELETE /api/bridges/:guideId/requirements/:requirementId` | 204 on deletion. |
| `PUT /api/bridges/:guideId/requirements/order` | `data.requirements` in the requested order. |

## Draft content and listing

The minimal create body is `{"title":"Pointer Basics draft"}`. Optional basic fields are `lessonId`, `audience`, `priorKnowledge`, `scopeNote`, `primaryTitle`, `primaryCreator`, `primaryEdition`, `primarySection`, and `primaryUrl`. A lesson can be omitted or cleared. A supplied lesson must exist; the current schema has no lesson archive or active flag. The guide's subject is derived from its lesson. Owner and status are assigned by the server, and creation does not write a lifecycle event.

PATCH accepts a nonempty subset of these fields and `title`. Omitted fields stay unchanged. Explicit `null` clears optional fields. Text is trimmed and must be nonblank when supplied as a string. Title, primary title, creator, and section allow up to 240 characters each, and edition allows 120. Audience, prior knowledge, and scope allow 8,000 characters each. Source URLs allow up to 2,048 characters and must be absolute HTTP or HTTPS URLs without credentials. The server validates their shape without fetching them. These fields are plain text. Future frontend code must render them safely.

Guide lists accept `status`, `lessonId`, `page` (default 1, maximum 1,000,000) and `pageSize` (default 20, maximum 100). Results sort by content update time descending, then numeric ID descending. `pagination` contains `page`, `pageSize`, and `hasNextPage`. IDs are canonical positive decimal strings within the MySQL `BIGINT UNSIGNED` range. The list returns ID, owner ID, nullable lesson ID, title, actual status, and creation/update times. Detail additionally includes the optional basic fields and requirements.

## Requirements and write rules

A create body can be `{"description":"Explain what a pointer stores."}`. An update can be `{"overallAssessment":"The example covers declaration.","gapStatus":"unresolved","unresolvedGap":"A worked example is missing."}`. Description is required on create. See [manual summaries](study-plans.md#requirement-summaries) for the gap status rules, optional supplement reference, and clearing behavior.

Creation appends a requirement and assigns its persistent ID. To reorder, send all current IDs exactly once, for example `{"requirementIds":["12","10","11"]}`. An empty list is valid when the guide has no requirements. Reordering moves rows to unused temporary positions before assigning positions 1 through N, in one transaction. Deletion can leave gaps in positions. The operational limit is **100 requirements per guide**, checked under the parent lock. Mapping or question references block deletion with 409 `REQUIREMENT_REFERENCED`; the related content must be removed or reassigned in its own workflow.

Only `draft` and `changes_requested` accept edits. Writes lock and recheck the acting account, then lock the parent guide and apply the ownership and state policy. Nested requirement actions always scope IDs to the parent, and successful changes update the parent's UTC content-update timestamp. State and ownership remain unchanged. This step enforces draft integrity; submission completeness and review rules still belong to later steps.

Invalid input, lesson selection, or reorder sets return 400. Missing authentication returns 401 and an incompatible role returns 403. Missing or non-owned guides and mismatched requirement IDs return 404. Noneditable states, referenced deletions, and the requirement limit return 409. Database failures use the generic infrastructure response. The existing schema is sufficient.

[Resource management](resource-management.md), [PDF storage](file-storage.md), [pair-level coverage](coverage-mappings.md), and [study steps](study-plans.md) are documented separately. Delete existing mappings explicitly before deleting a referenced requirement. Self-check authoring, public discovery, review transitions, and UI integration remain separate work.

## Self-check and final draft checks

Instructors can [author self-check questions](self-check-questions.md) and use the [owner preview and readiness endpoints](guide-readiness.md) to check the whole guide. Submission and review remain planned.
