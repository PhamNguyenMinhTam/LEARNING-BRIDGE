# MINDORA Database Blueprint v1.0

Phase 1 design for an expert-guided, personalized multisensory learning platform for autistic children. The model supports educational goals, content, presentation, assistance and activity history. Medical records, diagnosis, treatment, organizations, recommendation systems and later-phase adaptive features are outside scope.

## Workflows and module ownership

| Module                        | Phase 1 workflow                                                                                                 | Entities                                                                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Identity & Patient Management | Enroll an educational profile, establish guardian authority, approve and revoke a specialist, set learning goals | users, auth_sessions, child_profiles, child_access_links, learning_goals, privacy_erasure_jobs |
| Personal Media Management     | Upload child-owned image and audio, verify objects and authorize each use                                        | media_assets                                                                                   |
| Interactive Lesson Studio     | Use Match, Sort or Sound Studio to create a child lesson, preview a draft, publish a revision and assign it      | game_templates, lessons, lesson_versions, lesson_version_media, assignments                    |
| Learning Experience Engine    | Configure presentation in Sensory Studio, launch Child Learning Mode and play the assigned version               | sensory_profiles, learning_sessions, trial_results                                             |
| Learning Journey              | Review attempts, completion and assistance by child, mode, goal and version                                      | Derived from assignments, versions, sessions and trial results                                 |
| Collaboration & Activity      | Exchange scoped notes and inbox updates and retain a minimal security audit                                      | notes, activity_events, activity_recipients                                                    |

A Specialist works across explicitly authorized children. A Parent enrolls or receives verified authority over profiles, grants and revokes specialist access, manages permitted settings, starts runs and reviews history. A Technical Administrator manages accounts, templates and technical settings with scoped security access. A child uses a restricted learning capability from an authorized parent session.

Content determines the task and correct answer. Sensory settings control presentation. Support settings govern prompts, retries and feedback. Session snapshots preserve what was effective and trial summaries capture what occurred. Both Practice and Explore use assigned published versions with separately configured stimuli. Studio previews create no learning records.

## Baseline review

The 14 baseline entities are retained. Four essential Phase 1 additions bring the total to **18**.

| Addition             | Requirement                                                        | Baseline gap and consequence of omission                                                                                                                  | Relationships                                                                                                           |
| -------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| auth_sessions        | Invalidate individual sign-ins and bind child-mode access          | A users row cannot represent concurrent credentials or server-side revocation of one credential                                                           | Many per user                                                                                                           |
| lesson_version_media | Preserve asset references across immutable versions                | JSON identifiers alone provide no FK protection or reliable reverse dependency query before deletion                                                      | Many-to-many between versions and media                                                                                 |
| activity_recipients  | Track intended delivery and read state per user                    | One event-level flag marks events read for every recipient and cannot preserve event-time audience                                                        | Many-to-many between inbox events and accounts                                                                          |
| privacy_erasure_jobs | Recover and audit approved purge spanning MySQL and object storage | Event records cannot safely carry retry manifests and mutable workflow state. Deleting metadata before a storage failure could lose the deletion worklist | Many historical requests per child, with an optional child link after purge; request and review actors link to accounts |

Consent episodes fit the baseline links table. One current sensory row and immutable session snapshots cover historical sensory settings. Trial summaries cover the required metrics. No additional goal, sensory or trial attempt history table is needed for the documented Phase 1 reporting contract.

## Decision log

| Problem                 | Alternatives considered                       | Selected approach and rationale                                                                 | Trade-off                                                                         | Future extension                                              |
| ----------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Primary keys            | UUID or unsigned BIGINT                       | InnoDB-friendly BIGINT UNSIGNED with decimal strings at API and driver boundaries               | Requires precision-safe handling and exposes sequence shape to authorized clients | Add separate public opaque IDs if required                    |
| Roles                   | Role join table or one role                   | One fixed role per account keeps Phase 1 policy explicit                                        | One account cannot combine roles                                                  | Add scoped role bindings if multi-role workflows are approved |
| Guardian consent        | Editable relationship or consent episodes     | Preserve each grant and revocation in its own row with actor, text version and timestamps       | Historical rows grow and require retention policy                                 | Add proof review workflow if required                         |
| Record authorization    | Role-only filters or scoped backend policy    | Recheck live links and child ownership at entry points and on protected writes                  | Additional lookups and serialized mutations                                       | Extend policy to delegated scopes                             |
| Child identity          | Independent login or scoped parent capability | Short-lived run-bound capability under revocable parent sign-in                                 | Guardian is required to start and regain control                                  | Evaluate independent child login separately                   |
| Sensory history         | Profile revisions table or session snapshots  | One mutable settings row and immutable resolved session snapshot                                | Settings edits outside sessions have no full revision history                     | Add revision table if restore or edit audit is required       |
| Lesson ownership        | Shared library or child ownership             | Child-specific identity and private media checks preserve isolation                             | Reuse requires an independently validated copy                                    | Add opt-in system templates as a separate feature             |
| Published versions      | Mutable config or pinned revisions            | Freeze published content and bind assignments to revision IDs                                   | Keep decoders and referenced assets for old versions                              | Introduce explicit upgrade workflow                           |
| JSON vs relational      | All JSON or fully normalized trials/config    | Relational identity and ownership with bounded, versioned JSON for shape-changing configuration | Service checks bridge JSON and rows                                               | Promote a field when filtering or FK requirements justify it  |
| Media references        | JSON scans or dependency rows                 | Materialize exact edges with FKs atomically                                                     | Updates must synchronize both representations                                     | Add content-addressed deduplication only after privacy review |
| Session reproducibility | Resolve preferences on replay or freeze       | Snapshot sensory, support and ordered trial plan at start                                       | Per-run storage and schema compatibility cost                                     | Compress redundant snapshots after measurement                |
| Trial granularity       | Attempt rows or one summary                   | Summary preserves every metric required in Phase 1                                              | Per-attempt timelines and abandoned unsubmitted interactions are unavailable      | Add attempts if a defined workflow needs durable replay       |
| Erasure                 | Soft delete or durable purge                  | Archive routine records and separately coordinate physical erasure                              | Cross-store cleanup and restore procedures need operational ownership             | Add approved automated policies after stakeholder review      |
| Activity                | Separate stream tables or typed envelope      | Single table with segregated channel and explicit recipients                                    | Query projections and metadata allowlists are critical                            | Split storage if retention or access patterns diverge         |

## Assumptions and open policy decisions

This baseline assumes initial guardian attestation for newly enrolled children and nomination plus attestation for additional guardians. Guardian eligibility, disputes, consent wording and proof requirements require stakeholder review. A member's newly granted relationship can open eligible care records within current scope. Inbox deliveries tied to an older access episode stay hidden using the grant boundary. Designated privacy review uses a narrowly delegated operating procedure with independent approval. Review retention, inactivity timeout, media limits, recovery windows, jurisdictional obligations, access evidence, guardian succession and exceptions before production deployment. No compliance finding is implied.

## Companion documents

- [Business rules](business-rules.md)
- [Data dictionary](data-dictionary.md)
- [Entity relationships and ERDs](entity-relationships.md)
- [Authorization matrix](authorization-matrix.md)
- [Lesson configuration](lesson-configuration-design.md)
- [Lesson versioning and assignment lifecycle](lesson-versioning.md)
- [Learning metrics](learning-metrics.md)
- [Privacy and lifecycle](privacy-and-data-lifecycle.md)
- [Indexing strategy](indexing-strategy.md)
- [Transaction strategy](transaction-strategy.md)
- [Requirements traceability](requirements-traceability.md)
- [Database validation checklist](database-validation-checklist.md)
