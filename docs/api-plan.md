# Phase 1 API

## Implemented foundation

| Method and path | Behavior |
| --- | --- |
| `GET /api/health` | Returns 200 when the HTTP app can respond. It does not query MySQL. |
| `GET /api/ready` | Checks MySQL connectivity. Returns 200 on success or 503 with `DATABASE_UNAVAILABLE`. This does not validate the schema. |
| `GET /api/auth/csrf` | Initializes or reads a session-bound CSRF token. |
| `POST /api/auth/login` | Verifies instructor/admin credentials and regenerates the session. |
| `GET /api/auth/me` | Returns the current active account's safe profile. |
| `POST /api/auth/logout` | Destroys the session and clears the session cookie. |

Unmatched API paths return 404 with `NOT_FOUND`. API errors use `{ "success": false, "error": { "code": "...", "message": "..." } }`. See the [authentication contract](authentication.md) for request fields, cookies, and CSRF.

## Implemented instructor account management

| Method and path | Behavior |
| --- | --- |
| `GET /api/instructors` | List instructor accounts with pagination, search, and an optional active-status filter. |
| `GET /api/instructors/:id` | Read one instructor account. |
| `POST /api/instructors` | Create an active instructor using an admin-selected initial password. |
| `PATCH /api/instructors/:id` | Update the display name. |
| `PATCH /api/instructors/:id/status` | Set the active status explicitly. |

All five endpoints require an active admin. Writes require CSRF. See the [instructor account API contract](instructor-account-management.md).

## Implemented guide draft authoring

| Method and path | Behavior |
| --- | --- |
| `GET /api/subjects` | Subjects available to active instructors and admins. |
| `GET /api/subjects/:subjectId/lessons` | Lessons for an existing subject, including an empty list when appropriate. |
| `POST /api/bridges` | Create a draft with a title and optional basic information. |
| `GET /api/bridges` | List the instructor's own guides with filters and pagination. |
| `GET /api/bridges/:guideId` | Read one owned guide and its ordered requirements. |
| `PATCH /api/bridges/:guideId` | Update basic information on an editable guide. |
| `POST /api/bridges/:guideId/requirements` | Append a learning requirement. |
| `PATCH /api/bridges/:guideId/requirements/:requirementId` | Update a requirement or its overall gap summary. |
| `DELETE /api/bridges/:guideId/requirements/:requirementId` | Delete an unreferenced requirement. |
| `PUT /api/bridges/:guideId/requirements/order` | Atomically apply the full requirement order. |

Guide and requirement routes require an active instructor, and writes also require CSRF. See the [guide authoring API contract](guide-authoring.md).

## Implemented resource authoring

| Method and path | Behavior |
| --- | --- |
| `GET /api/bridges/:guideId/resources` | List safe metadata for an owned guide. |
| `GET /api/bridges/:guideId/resources/:resourceId` | Read safe metadata for a resource in that guide. |
| `POST /api/bridges/:guideId/resources` | Create an external link. |
| `POST /api/bridges/:guideId/resources/pdf` | Upload one PDF as a new resource. |
| `PATCH /api/bridges/:guideId/resources/:resourceId` | Update resource metadata. |
| `DELETE /api/bridges/:guideId/resources/:resourceId` | Delete an unreferenced resource, then remove its PDF if applicable. |
| `GET /api/resources/:resourceId/file`, `HEAD /api/resources/:resourceId/file` | Serve a PDF attachment to the public for published guides, or to an active owner/admin for private guides. |

Only the instructor owner may use the nested authoring routes. Writes require CSRF and an editable guide. See the [resource API contract](resource-management.md) and [file storage](file-storage.md).

## Implemented coverage mappings

| Method and path | Behavior |
| --- | --- |
| `GET /api/bridges/:guideId/coverage-mappings` | List explicit assessment records. |
| `PUT /api/bridges/:guideId/coverage-mappings/:requirementId/:resourceId` | Create or replace a same-guide pair. |
| `DELETE /api/bridges/:guideId/coverage-mappings/:requirementId/:resourceId` | Remove a pair while preserving both children. |
| `GET /api/bridges/:guideId/coverage-matrix` | Read a consistent snapshot of requirements, resources, and mappings. |

See the [coverage mapping API](coverage-mappings.md) for validation and absent-pair semantics.

## Implemented study planning

| Method and path | Behavior |
| --- | --- |
| `GET /api/bridges/:guideId/study-steps` | List ordered study steps. |
| `POST /api/bridges/:guideId/study-steps` | Append a step using an eligible resource. |
| `PATCH /api/bridges/:guideId/study-steps/:stepId` | Update a scoped step. |
| `DELETE /api/bridges/:guideId/study-steps/:stepId` | Remove one step. |
| `PUT /api/bridges/:guideId/study-steps/order` | Set the full step order atomically. |
| `GET /api/bridges/:guideId/study-plan` | Read the instructor plan with structural issues. |

The existing requirement PATCH supports [manual summaries and optional supplements](study-plans.md).

## Implemented self-check, preview, and readiness

| Method and path | Behavior |
| --- | --- |
| GET and POST under /api/bridges/:guideId/self-check-questions | List or append questions. |
| PATCH and DELETE under /api/bridges/:guideId/self-check-questions/:questionId | Update or delete a scoped question. |
| PUT /api/bridges/:guideId/self-check-questions/order | Set the complete question order. |
| GET /api/bridges/:guideId/preview | Read the full owner preview. |
| GET /api/bridges/:guideId/readiness | Validate guide structure and status eligibility. |

See [self-check authoring](self-check-questions.md) and [owner preview and readiness](guide-readiness.md).

## Implemented instructor lifecycle

Under /api/bridges/:guideId, POST /submit sends an eligible guide to review, POST /start-revision returns a published guide to draft, and GET /history lists lifecycle events. See the [instructor lifecycle contract](guide-submission.md).

## Implemented admin review

The admin-only /api/reviews namespace provides the review queue, guide detail, lifecycle history, approval, change requests, hiding, and returning hidden guides to draft. See the [admin review contract](admin-review.md).

## Implemented public discovery

The anonymous /api/public namespace provides published-only subject and lesson discovery and guide search. See the [public discovery contract](public-discovery.md).

### Public guide detail

GET /api/public/bridges/:guideId returns the current published guide, safe resource links and self-check content. See the [public detail contract](public-guide-detail.md).

## Implemented feedback

POST /api/public/bridges/:guideId/feedback accepts anonymous reports. The admin-only /api/feedback namespace supports private list, detail and resolution. See the [feedback contract](feedback.md).

## Implemented pilot measurement

POST /api/public/pilot-events records opt-in reports. Admins use GET /api/pilot/summary and GET /api/pilot/export.csv for UTC aggregates. See the [pilot measurement contract](pilot-measurement.md).

## Planned business capabilities

| Namespace | Responsibility |
| --- | --- |
| Subjects and lessons | Admin organization. |


The reusable [authorization policies](authorization.md) are implemented for role, guide, and resource checks. Business writes must recheck access inside their transaction. See the [permissions matrix](permissions-matrix.md) and [guide lifecycle](guide-lifecycle.md).
