# Database Design Decisions

## Drafts, bibliography, and stable identifiers

A new guide needs an owner and working title. It can lack a selected lesson and other submission fields. Once a lesson is selected, the subject follows that foreign key. Keep primary-material bibliography on the guide because it describes that guide's particular edition and section, and Phase 1 has no shared bibliography editing flow. Keep resource metadata and learning requirements in their own tables. A resource can be entered with a title, role, and type before a usable locator is available. An uploaded resource either has the full set of file metadata or none of it. A draft requirement can lack an overall assessment. Option rows can be added after their question. Submission and approval impose stricter rules than these storage requirements.

Requirements and resources have immutable IDs independent of display order. The UI can format those IDs or show friendly labels. Only the coverage association uses a tuple as its primary key.

## Scope and answer integrity

The unique `(guide_id, id)` keys on resources and learning requirements support composite foreign keys. This prevents cross-guide mappings, study steps, question associations, supplements, feedback resources, and pilot resources even if an application caller supplies mismatched IDs. Optional resource links are nullable, with a separate guide FK where no other mandatory composite FK establishes the guide.

A mapping evaluates one resource against one learning requirement. The requirement separately stores an overall assessment, an optional structured gap status, unresolved gap explanation, and one optional associated supplement. If several resources contribute to the overall assessment, the instructor can describe them in the summary and study path. The schema performs no coverage inference.

Options carry their own correctness flag; the question holds no separate answer pointer, so an answer cannot point to another question's option. A generated nullable slot and a unique key enforce at most one correct option while allowing any number of incorrect options. Zero correct options and fewer than two options are permitted in drafts. Distinctness after trimming, at least two options, and exactly one correct answer are submission checks. When replacing a correct answer, clear the previous flag before setting the new one within one locked transaction. [MySQL generated columns](https://dev.mysql.com/doc/refman/8.0/en/create-table-generated-columns.html)

## Ordering, deletion, and publication

Positions are positive and unique within their ordered parent. In one transaction, lock the guide, move affected rows to unused positive positions above both the current and target range, then write final positions. Ensure the intermediate range fits the unsigned integer type or reject and plan a safe renumbering. Readers never see intermediate positions.

Foreign keys use InnoDB's default immediate restrictive behavior. Users, subjects, lessons, guides, and history have no application hard-delete path in Phase 1. The application can remove child content in an editable guide after explicitly cleaning up dependencies. Remove options before their question; remove or reassign questions and mappings before removing a requirement. Remove or reassign steps and mappings and clear any supplement references before removing a resource. If a resource has feedback or pilot history, preserve that history and clear only the optional feedback reference if needed. For referenced resource-open events, keep the resource row and identity; detach its file/URL if appropriate and exclude it from the next published learning path. No historical row is deleted implicitly. Handle private file cleanup after the database commit, with retry or reconciliation for failed storage operations. [MySQL foreign key constraints](https://dev.mysql.com/doc/refman/8.0/en/create-table-foreign-keys.html)

The guide row holds current status. The append-only application lifecycle log records both instructor and admin transitions, including who acted and subject-matter review attribution at approval. New approvals store the four administrative confirmations as a JSON object on the same row. A NULL on a legacy approval means the confirmations are unknown. The event contains decision metadata only. Application authorization must prevent direct writes to decision history and enforce transition rules. Foreign keys establish actor existence, not role. Checks constrain state and action vocabularies, not the permitted state machine. [MySQL CHECK constraints](https://dev.mysql.com/doc/refman/8.0/en/create-table-check-constraints.html)

## Indexes

- Unique login name supports account lookup. Subject title and lesson title within a subject support organization and lookup.
- Guide indexes support owner dashboards, per-lesson public lookup, and global status queues or published listings. State changes use the guide PK for locking.
- Parent-scoped unique position keys support ordered reads. Mapping PK supports requirement-first reads, and the reverse `(guide_id, resource_id)` index supports resource-first reads and its FK.
- Lifecycle history uses guide, UTC time and ID. Feedback uses status, time and ID for the admin queue. Pilot counts use guide, type and time. Other FK indexes are provided by InnoDB when no declared index covers the needed prefix.

## Deferred

No learner accounts, classes, organizations, full guide revisions, stored learner results, analytics identity, or cross-guide resource sharing. The event schema omits participant codes. A voluntary longitudinal code would require a later pilot decision and a schema change. File existence and delivery are application and storage responsibilities.

Step 4.1 adds `auth_sessions` as a dedicated store table with an expiration index. It is separate from the guide model and can hold anonymous CSRF sessions. The backend checks user status against `users` on protected requests. See [authentication](../authentication.md).
