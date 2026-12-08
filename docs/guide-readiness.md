# Owner preview and guide readiness

Both GET endpoints under `/api/bridges/:guideId` are private to the active instructor owner in any guide state. They use a consistent database snapshot and leave content, status, and timestamps unchanged.

## GET /preview

Returns `guide`, `subject`, `lesson`, `author.displayName`, `primaryMaterial`, `requirements`, `resources`, `mappings`, `steps`, and `questions`. Requirements include manual gap summaries. Question options are ordered and include correctness flags, and each question includes its answer explanation. PDF resources expose a controlled `fileUrl` backed by the existing access checks. Storage paths and filenames are private.

## GET /readiness

Returns the current `status`, `statusEligible`, `contentValid`, `canSubmit`, `errors`, and `warnings`. Only `draft` and `changes_requested` are status-eligible. `canSubmit` requires both eligibility and valid content. Issues have stable codes, messages, and contextual fields or entity IDs when applicable.

Blocking checks cover guide information and the primary reference, learning requirements and manual gap summaries, resource metadata and locators, mappings and reading locations, eligible ordered study steps, and complete self-check questions. An uploaded PDF must exist as a regular file with the stored size. Missing or invalid files block readiness. An unavailable storage check returns HTTP 503 with `READINESS_UNAVAILABLE`. External URLs are checked structurally without a network request.

Warnings flag disclosed unresolved gaps, resources outside the study steps, requirements without a direct self-check, and the limits of automatic checks. Listed resources still need complete metadata. Readiness provides structural checks only. Academic correctness requires human review.

The aggregate loader and validator can be reused within a future submission transaction. Step 7.1 will implement submission and revision requests. No learner grades are stored.
