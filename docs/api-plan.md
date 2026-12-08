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

## Planned business namespaces

| Namespace | Responsibility |
| --- | --- |
| `/api/subjects` | Pilot subject information and admin organization |
| `/api/lessons` | Lessons within a subject and admin organization |
| `/api/bridges` | Guides, learning requirements, coverage mappings, overall gap summaries, study steps, and self-check questions |
| `/api/resources` | Resource metadata and access-controlled file delivery |
| `/api/reviews` | Review decisions and publication transitions |
| `/api/feedback` | Learner feedback and administrative follow-up |
| `/api/pilot` | Pilot evaluation information |

The reusable [authorization policies](authorization.md) are implemented for role, guide, and resource checks. The namespaces above remain planned. Each business route must compose the appropriate guards, and writes must recheck access inside their transaction. See the [permissions matrix](permissions-matrix.md) and [guide lifecycle](guide-lifecycle.md).
