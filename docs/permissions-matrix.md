# Permissions Matrix

An instructor must have an active account. Owner means the instructor who created the guide. Public reads are available regardless of sign-in.

| Action | Anonymous learner | Instructor | Admin |
| --- | --- | --- | --- |
| Browse published guides and associated content, open published resources, use self-checks | Yes | Yes | Yes |
| Submit feedback or report a broken link on a published guide | Yes | Yes | Yes |
| Read or preview guides and access their resources through internal operations | No | Own guides in all states | Yes, for review |
| Create a guide and select existing subject and lesson | No | Yes, as owner | No |
| Edit academic content and manage resources | No | Own `draft` or `changes_requested` guides | No |
| Read review feedback for a guide | No | Own guides | Yes |
| Submit or resubmit for review | No | Own eligible guides | No |
| Start a revision of a published guide | No | Own guide, with explicit acknowledgement | No |
| Approve or request changes | No | No | `pending_review` only |
| Hide or return for revision | No | No | Hide from `published`; return to `draft` from `hidden` |
| Manage subjects and lessons | No | No | Yes |
| List, create, view, rename, activate, or deactivate instructor accounts | No | No | Yes |
| Read learner feedback, manage its status, and read pilot summaries | No | No | Yes |
| Transfer ownership or hard-delete a guide | No | No | No |

The backend must check role, account activity, ownership, guide state, and associated-resource membership at the operation boundary. This applies equally to direct API and file requests. A frontend folder provides navigation, not authorization. Deactivation blocks instructor authentication and authoring, but an admin must hide affected published guides separately. Admin review records decisions and does not confer subject expertise or academic editing rights.

See the [authorization policy and error contract](authorization.md) for the reusable guards. The [instructor account endpoints](instructor-account-management.md) enforce current admin status and require CSRF for writes. Future business endpoints must apply the relevant guards as they are implemented.
