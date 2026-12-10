# Admin review

All routes use `/api/reviews` and require an active admin session. POST requests also require CSRF. Responses use `Cache-Control: no-store`. Instructor authoring routes continue to require ownership.

| Method and suffix | Behavior |
| --- | --- |
| GET | Lists guide summaries. Defaults to `status=pending_review`. Accepts any valid guide status, optional `subjectId` and `lessonId`, and pagination. |
| GET `/:guideId` | Returns the safe guide preview in any state, including answer keys, explanations, mappings, gap summaries, readiness, and advisory `actions`. |
| GET `/:guideId/history` | Lists lifecycle events, oldest first by timestamp and ID. Supports pagination. |
| POST `/:guideId/approve` | Moves `pending_review` to `published` using the approval body below. |
| POST `/:guideId/request-changes` | Moves `pending_review` to `changes_requested`. |
| POST `/:guideId/hide` | Moves `published` to `hidden`. |
| POST `/:guideId/return-to-draft` | Moves `hidden` to `draft`. The owner must submit and receive approval again. |

List and history accept `page` and `pageSize` (defaults 1 and 20, maximums 1,000,000 and 100). The pending queue uses the latest submit/resubmit event time as `submittedAt` and sorts oldest first with an ID tie-breaker. Guides without a submission event appear last with `submittedAt: null`. Other statuses sort by content `updatedAt` and ID, newest first.

## Approval

```json
{
  "checks": {
    "contentReviewed": true,
    "sourceAccessReviewed": true,
    "rightsInformationReviewed": true,
    "limitationsReviewed": true
  },
  "subjectMatterReview": { "performed": false },
  "note": "Optional administrative note."
}
```

All four confirmations must be `true`. When `performed` is `true`, include the actual `reviewer` name (up to 240 characters) and a nonblank `note`. When it is `false`, omit the reviewer. Notes and moderation reasons are plain text, up to 4,000 characters. Each moderation POST accepts only `{"reason":"…"}`, with a nonblank reason.

Administrative confirmations are recorded attestations. They establish neither legal rights nor future access. Source access is reviewed manually. The server validates URL structure and checks required stored PDFs. Subject-matter attribution records what the admin reports and does not independently verify the reviewer or academic correctness.

Approval reruns readiness under the guide lock. Blocking issues return 422 with `GUIDE_NOT_READY` and structured `error.errors` and `error.warnings`. Warnings such as disclosed unresolved gaps allow publication. A storage infrastructure error returns 503. Guide detail includes instructor submission readiness fields. Its separate `actions.approve` reflects admin stage eligibility and content validity. Invalid bodies or IDs return 400, missing guides return 404, and incompatible states return 409.

## History and visibility

Successful transitions return the new state and event time. Status and history commit together. `updatedAt` continues to track content changes and `occurredAt` tracks lifecycle events, including publication. Approval history includes `checks` (`null` for legacy approvals), `subjectMatterReview`, and its optional note in `reason`. History preserves decisions without storing past versions of guide content.

Hiding blocks subsequent anonymous PDF requests after commit. The active owner and admin retain access through the controlled file endpoint. Completed downloads and in-progress responses cannot be recalled. Returning a guide to draft preserves ownership, content, and historical events. Account activation is independent. Database transactions do not lock the filesystem.
