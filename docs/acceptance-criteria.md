# Future Phase 1 Acceptance Criteria

These scenarios specify expected behavior for future implementation and have not been executed. See the [business rules](business-rules.md) and [guide lifecycle](guide-lifecycle.md).

| Scenario | Given | When | Then |
| --- | --- | --- | --- |
| Create draft | An active instructor | The instructor saves a nonblank working title before filling out the rest of the guide | The guide belongs to the instructor and remains `draft` and private. |
| Reject invalid draft data | An editable guide | Its owner submits a malformed URL or reference to another guide's resource | The save is rejected and the previous content and state are retained. |
| Reject incomplete submission | A draft missing a usable resource or an overall requirement summary | Its owner submits it | Submission fails with the missing items identified. The guide remains private and editable. |
| Submit a guide with a disclosed gap | A complete guide that explicitly discloses an unresolved gap | Its owner submits it | It moves to `pending_review` and stays private. Content and resource edits are rejected while under review. |
| Respect ownership | An instructor and a guide owned by another instructor | The instructor requests a private preview, writes content, or requests a transition directly | The backend denies the request and leaves the guide unchanged. |
| Deny unpublished file access | An uploaded PDF on a nonpublic guide | An anonymous learner or another instructor requests its file endpoint | No file bytes or storage path are returned. The active owner and admin can access it. |
| Return and resubmit | A pending guide | An admin requests changes with a reason and the owner revises and resubmits it | The reason is retained in a review record, the owner can revise in `changes_requested`, and valid resubmission moves it to `pending_review`. |
| Require reasons | A pending, published, or hidden guide | An admin attempts to request changes, hide, or return it for revision without a nonblank reason | The requested transition is rejected and visibility is unchanged. |
| Publish | A pending guide that passes the readiness check, with subject-matter review status recorded | An admin approves it | A review decision is recorded, the guide moves to `published`, and its uploaded resources become public. Admin approval alone confers no academic verification. |
| Learn and self-check | A published guide | An anonymous learner opens it, follows reading instructions, and answers a question | The learner can distinguish assessed gaps from unmapped pairs and see the answer explanation. No learner answer or score is stored. |
| Revise a published guide | A published guide | The owner attempts a direct edit, then starts a revision with explicit acknowledgement | The edit is denied. Starting a revision moves the guide to `draft` and immediately stops public guide and PDF access. Normal review is required to publish again. |
| Hide and return | An admin moves a published guide to `hidden` with a reason | The admin attempts direct publication, then returns the guide for revision with a reason | Direct publication is denied. The returned guide is a private `draft` with the same owner. |
| Deactivate an account | An active instructor owns a published guide and has an existing session | An admin deactivates the instructor | Instructor authentication and authoring are denied. The guide remains public unless separately hidden. |
| Submit and resolve feedback | A published guide and an associated resource | A learner submits a valid broken-link report without contact details and an admin resolves it | The report is private, starts `open`, and becomes `resolved`. Public reads cannot retrieve it. |
| Reject invalid feedback | A guide is unpublished, or a feedback message is blank, oversized, or refers to another guide's resource | A learner attempts submission | The backend rejects the feedback and stores no record. |
