# Guide Lifecycle

| State | Meaning | Public visibility |
| --- | --- | --- |
| `draft` | The owner is preparing or revising a guide. | Private |
| `pending_review` | The guide is submitted and its content is locked. | Private |
| `changes_requested` | The admin returned the guide with revision feedback. | Private |
| `published` | The guide has passed publication review. | Public |
| `hidden` | The admin withdrew the guide from publication. | Private |

Public visibility applies to the guide, its associated public content, and access through its uploaded-file endpoint.

| Current state | Action | Authorized role | Next state | Preconditions | Public visibility effect | Reason required |
| --- | --- | --- | --- | --- | --- | --- |
| `draft` | Submit | Active owner | `pending_review` | Guide passes submission validation. | Stays private. | No |
| `changes_requested` | Resubmit | Active owner | `pending_review` | Revised guide passes submission validation. | Stays private. | No |
| `pending_review` | Approve | Admin | `published` | Admin confirms completeness and readiness and records the subject-matter review status. | Guide and associated public content become accessible. | No |
| `pending_review` | Request changes | Admin | `changes_requested` | Admin provides actionable feedback. | Stays private. | Yes |
| `published` | Start revision | Active owner | `draft` | Owner explicitly acknowledges that public access will stop. | Public access stops immediately. | No |
| `published` | Hide | Admin | `hidden` | Admin provides a nonblank reason. | Public access stops immediately. | Yes |
| `hidden` | Return for revision | Admin | `draft` | Admin provides a nonblank reason. The existing owner remains assigned. | Stays private. | Yes |

Saving an editable draft or changes-requested guide preserves its state. The owner edits only in those two states. Check the current state, actor and preconditions when writing the transition so stale or competing requests cannot bypass these rules. Direct publication from `hidden` and simultaneous published and editable versions are outside Phase 1.

For admin decisions, retain reviewer, action, timestamp, and reason where required. These records are decision history, not content snapshots. Visibility changes govern future access; previously downloaded files may remain with learners. See [BR-011–BR-017](business-rules.md#ownership-publication-and-review).

Step 7.1 implements the instructor [submission, revision, and history endpoints](guide-submission.md). The content timestamp stays fixed on a lifecycle-only transition. The event timestamp records the transition, including historical publication. Step 7.2 implements [admin review, publication, and moderation](admin-review.md).
