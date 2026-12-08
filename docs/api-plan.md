# Phase 1 API

## Implemented foundation

| Method and path | Behavior |
| --- | --- |
| `GET /api/health` | Returns 200 when the HTTP app can respond. It does not query MySQL. |
| `GET /api/ready` | Checks MySQL connectivity. Returns 200 on success or 503 with `DATABASE_UNAVAILABLE`. This does not validate the schema. |

Unmatched API paths return 404 with `NOT_FOUND`. API errors use `{ "success": false, "error": { "code": "...", "message": "..." } }`.

## Planned business namespaces

| Namespace | Responsibility |
| --- | --- |
| `/api/auth` | Instructor and admin sign-in and sessions |
| `/api/instructors` | Instructor account administration |
| `/api/subjects` | Pilot subject information and admin organization |
| `/api/lessons` | Lessons within a subject and admin organization |
| `/api/bridges` | Guides, learning requirements, coverage mappings, overall gap summaries, study steps, and self-check questions |
| `/api/resources` | Resource metadata and access-controlled file delivery |
| `/api/reviews` | Review decisions and publication transitions |
| `/api/feedback` | Learner feedback and administrative follow-up |
| `/api/pilot` | Pilot evaluation information |

Backend checks will restrict management operations to the relevant roles, ownership, and guide states. Public guide and file access requires publication. See the [permissions matrix](permissions-matrix.md) and [guide lifecycle](guide-lifecycle.md).
