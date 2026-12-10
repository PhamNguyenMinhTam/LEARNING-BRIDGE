# Instructor submission and revision

These endpoints are under `/api/bridges/:guideId`. They require an active instructor owner and return `Cache-Control: no-store`. Missing guides and guides owned by another instructor return 404. POST requests require a session CSRF token.

| Method and path | Request | Result |
| --- | --- | --- |
| POST `/submit` | Empty JSON object or no body. | Moves `draft` or `changes_requested` to `pending_review` and records `submit` or `resubmit`. |
| POST `/start-revision` | `{"acknowledgePublicRemoval":true}` | Moves `published` to `draft` and records `start_revision`. |
| GET `/history` | Optional `page` and `pageSize`, default 1 and 20, maximum 1,000,000 and 100. | Returns `events` and `pagination` with `hasNextPage`. |

POST returns HTTP 200 with `guideId`, `action`, `previousStatus`, `status`, `updatedAt`, and `occurredAt` in `data`. Submission also returns `warnings`. Malformed requests return 400 and state conflicts return 409, including a repeated call after the transition has committed.

Submission reruns [readiness](guide-readiness.md) on the current aggregate after acquiring locks. Blocking issues return 422 with `error.code` set to `GUIDE_NOT_READY` and issue arrays in `error.errors` and `error.warnings`. Warnings, including disclosed gaps, permit submission. A missing or invalid PDF blocks submission. Storage infrastructure faults return 503 with `READINESS_UNAVAILABLE`. External URLs are checked structurally.

The account and parent guide locks serialize lifecycle operations with content writes. Status and event changes commit together. The transaction does not lock the filesystem. The PDF check reflects storage at the time it runs. These actions preserve `updatedAt`, which tracks guide content changes. The database sets `occurredAt` for each lifecycle event.

Starting a revision preserves content, child IDs, and history. Future anonymous PDF access ends when the guide returns to draft. Downloads already completed and responses in progress cannot be recalled. Phase 1 has a single current guide. Publishing again requires submission and review.

Owners can read history in all states. Events contain `id`, `action`, `previousStatus`, `nextStatus`, `reason`, `occurredAt`, and the actor's current display name and role. Entries sort by timestamp and then ID, oldest first. History records transitions and review feedback. It contains no previous content versions. Approval records also include administrative confirmations and subject-matter review attribution when available. See [admin review](admin-review.md).
