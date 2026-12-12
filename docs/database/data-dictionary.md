# Data dictionary

Use InnoDB with a supported MySQL 8.4 LTS deployment. Use snake_case, utf8mb4 and a Vietnamese-aware collation for display and prefix search. Use binary comparison for normalized email, storage keys, and exact machine identifiers. Validate lengths after normalization and use strict SQL mode. Identifiers use unsigned 64-bit integers. Each single-column `id` primary key is database-generated. Foreign keys use the identical type. Send IDs as canonical decimal strings in APIs and JSON and bind driver values as strings or bigint in repositories. Never route IDs through JavaScript number. Use TypeScript string aliases for identifiers at the shared API boundary.

Persist UTC microsecond timestamps, set connections to UTC and serialize as ISO 8601 UTC. Calendar-only dates are local calendar values without a UTC conversion. Maintain updated_at on writes. Enum domains are closed in Phase 1. JSON requires a closed server-validated schema in addition to MySQL JSON syntax validation. A dash in the default column means an explicit value is required. Nullable fields default to NULL. Generated slots are stored generated columns. Domain rules and composite indexes listed under each table apply to all participating columns.

## `users`

Authenticated platform account. Rules BR-IDENTITY-001, BR-ACCESS-001, BR-PRIVACY-001.

| Column             | MySQL type and size             | Nullable | Default              | Keys   | Description                                    |
| ------------------ | ------------------------------- | -------- | -------------------- | ------ | ---------------------------------------------- |
| `id`               | `BIGINT UNSIGNED`               | No       | Generated            | PK     | Account identifier                             |
| `display_name`     | `VARCHAR(100)`                  | No       | —                    | —      | Account display name                           |
| `email_normalized` | `VARCHAR(254)`                  | No       | —                    | Unique | Canonical sign-in email using exact comparison |
| `password_hash`    | `VARCHAR(255)`                  | Yes      | NULL                 | —      | Encoded password verifier. Cleared on erasure  |
| `role`             | `ENUM(SPECIALIST,PARENT,ADMIN)` | No       | —                    | —      | Account role fixed after enrollment            |
| `status`           | `ENUM(ACTIVE,DISABLED,ERASED)`  | No       | ACTIVE               | —      | Account access state                           |
| `created_at`       | `DATETIME(6)`                   | No       | CURRENT_TIMESTAMP(6) | —      | Creation time                                  |
| `updated_at`       | `DATETIME(6)`                   | No       | CURRENT_TIMESTAMP(6) | —      | Last mutation time                             |

**Validation.** Unique normalized email with binary comparison. ERASED accounts use a unique reserved non-routable alias and NULL password hash. ACTIVE requires a nonempty verifier and a usable email.

**Indexes.** email_normalized. Leading FK indexes are also required as specified in the [indexing strategy](indexing-strategy.md).

## `auth_sessions`

Revocable application sessions. Rules BR-IDENTITY-001, BR-IDENTITY-002, BR-ACCESS-003.

| Column         | MySQL type and size | Nullable | Default              | Keys          | Description                                |
| -------------- | ------------------- | -------- | -------------------- | ------------- | ------------------------------------------ |
| `id`           | `BIGINT UNSIGNED`   | No       | Generated            | PK            | Server session identifier                  |
| `user_id`      | `BIGINT UNSIGNED`   | No       | —                    | FK `users.id` | Account authenticated by the session       |
| `token_digest` | `BINARY(32)`        | No       | —                    | Unique        | Digest of a high-entropy opaque credential |
| `expires_at`   | `DATETIME(6)`       | No       | —                    | —             | Absolute session expiration                |
| `revoked_at`   | `DATETIME(6)`       | Yes      | NULL                 | —             | Timestamp of explicit invalidation         |
| `created_at`   | `DATETIME(6)`       | No       | CURRENT_TIMESTAMP(6) | —             | Creation time                              |

| `last_active_at` | `DATETIME(6)` | No | CURRENT_TIMESTAMP(6) | Index | Last successful session validation (migration 010) |

**Validation.** Unique token digest. Expiration must follow creation. Revocation must be at or after creation.

**Indexes.** token_digest; (user_id, revoked_at); (expires_at); (last_active_at). Leading FK indexes are also required as specified in the [indexing strategy](indexing-strategy.md).

## `child_profiles`

Educational identity and profile lifecycle. Rules BR-ACCESS-001, BR-ACCESS-003, BR-PRIVACY-001, BR-PRIVACY-002.

| Column              | MySQL type and size                     | Nullable | Default              | Keys                             | Description                                                          |
| ------------------- | --------------------------------------- | -------- | -------------------- | -------------------------------- | -------------------------------------------------------------------- |
| `id`                | `BIGINT UNSIGNED`                       | No       | Generated            | PK                               | Child identifier                                                     |
| `enrollment_key`    | `BINARY(16)`                            | No       | —                    | Composite unique with created_by | Client-generated enrollment request key                              |
| `enrollment_digest` | `BINARY(32)`                            | No       | —                    | —                                | Server-computed digest of canonical enrollment parameters for replay |
| `display_name`      | `VARCHAR(100)`                          | No       | —                    | —                                | Preferred display name                                               |
| `created_by`        | `BIGINT UNSIGNED`                       | No       | —                    | FK `users.id`                    | Enrolling parent                                                     |
| `status`            | `ENUM(ACTIVE,ARCHIVED,ERASURE_PENDING)` | No       | ACTIVE               | —                                | Child lifecycle state                                                |
| `created_at`        | `DATETIME(6)`                           | No       | CURRENT_TIMESTAMP(6) | —                                | Creation time                                                        |
| `updated_at`        | `DATETIME(6)`                           | No       | CURRENT_TIMESTAMP(6) | —                                | Last mutation time                                                   |

**Validation.** Display name must contain 1–100 trimmed characters. No date of birth is collected in Phase 1.

**Indexes.** Unique (created_by, enrollment_key); PRIMARY. Leading FK indexes are also required as specified in the [indexing strategy](indexing-strategy.md).

## `child_access_links`

Guardian authority and specialist consent history. Rules BR-IDENTITY-002, BR-ACCESS-001, BR-ACCESS-002, BR-ACCESS-003, BR-SESSION-002.

| Column            | MySQL type and size                             | Nullable | Default              | Keys                   | Description                                                 |
| ----------------- | ----------------------------------------------- | -------- | -------------------- | ---------------------- | ----------------------------------------------------------- |
| `id`              | `BIGINT UNSIGNED`                               | No       | Generated            | PK                     | Authorization episode                                       |
| `child_id`        | `BIGINT UNSIGNED`                               | No       | —                    | FK `child_profiles.id` | Protected child                                             |
| `user_id`         | `BIGINT UNSIGNED`                               | No       | —                    | FK `users.id`          | User receiving access                                       |
| `kind`            | `ENUM(GUARDIAN,SPECIALIST)`                     | No       | —                    | —                      | Relationship kind                                           |
| `status`          | `ENUM(PENDING,ACTIVE,REVOKED,DECLINED,EXPIRED)` | No       | —                    | —                      | Episode state                                               |
| `open_slot`       | `TINYINT UNSIGNED`                              | Yes      | Generated            | —                      | 1 for PENDING or ACTIVE, NULL otherwise                     |
| `created_by`      | `BIGINT UNSIGNED`                               | No       | —                    | FK `users.id`          | Guardian initiating the episode                             |
| `created_at`      | `DATETIME(6)`                                   | No       | CURRENT_TIMESTAMP(6) | —                      | Creation time                                               |
| `expires_at`      | `DATETIME(6)`                                   | Yes      | NULL                 | —                      | Pending invitation deadline                                 |
| `accepted_at`     | `DATETIME(6)`                                   | Yes      | NULL                 | —                      | Timestamp of nominated account acceptance                   |
| `granted_by`      | `BIGINT UNSIGNED`                               | Yes      | NULL                 | FK `users.id`          | Approving guardian account                                  |
| `granted_at`      | `DATETIME(6)`                                   | Yes      | NULL                 | —                      | Approval timestamp                                          |
| `consent_version` | `VARCHAR(32)`                                   | Yes      | NULL                 | —                      | Version of authority attestation or specialist consent text |
| `closed_by`       | `BIGINT UNSIGNED`                               | Yes      | NULL                 | FK `users.id`          | Actor closing the episode, NULL for system expiry           |
| `closed_at`       | `DATETIME(6)`                                   | Yes      | NULL                 | —                      | Timestamp of decline, expiry or revocation                  |

**Validation.** Unique (child_id, user_id, open_slot). Pending requires expiry and no grant; acceptance may be set once before expiry. Active and revoked require grant actor, grant time, acceptance and consent version. The initial guardian has all approval and acceptance fields set at enrollment. Terminal rows require closed_at; only expiry may omit closed_by. Declined and expired rows lack grant fields. Check timestamp order. Validate guardian delegation, role, invitation expiry and last guardian under the child lock.

**Indexes.** (child_id, user_id, open_slot); (user_id, status, child_id). Leading FK indexes are also required as specified in the [indexing strategy](indexing-strategy.md).

## `learning_goals`

Child-specific educational goal. Rules BR-GOAL-001, BR-LESSON-001.

| Column        | MySQL type and size     | Nullable | Default              | Keys                   | Description                     |
| ------------- | ----------------------- | -------- | -------------------- | ---------------------- | ------------------------------- |
| `id`          | `BIGINT UNSIGNED`       | No       | Generated            | PK                     | Goal identifier                 |
| `child_id`    | `BIGINT UNSIGNED`       | No       | —                    | FK `child_profiles.id` | Goal owner                      |
| `created_by`  | `BIGINT UNSIGNED`       | No       | —                    | FK `users.id`          | Authoring specialist            |
| `title`       | `VARCHAR(160)`          | No       | —                    | —                      | Goal title                      |
| `description` | `VARCHAR(2000)`         | Yes      | NULL                 | —                      | Educational objective details   |
| `category`    | `VARCHAR(64)`           | No       | —                    | —                      | Controlled educational category |
| `status`      | `ENUM(ACTIVE,ARCHIVED)` | No       | ACTIVE               | —                      | Goal availability for authoring |
| `review_on`   | `DATE`                  | Yes      | NULL                 | —                      | Optional calendar review date   |
| `created_at`  | `DATETIME(6)`           | No       | CURRENT_TIMESTAMP(6) | —                      | Creation time                   |
| `updated_at`  | `DATETIME(6)`           | No       | CURRENT_TIMESTAMP(6) | —                      | Last mutation time              |

**Validation.** Unique (id, child_id) for composite FK. Require nonblank title and allowlisted educational category.

**Indexes.** (id, child_id); (child_id, status, updated_at, id). Leading FK indexes are also required as specified in the [indexing strategy](indexing-strategy.md).

## `sensory_profiles`

Current per-child presentation settings. Rules BR-SENSORY-001.

| Column           | MySQL type and size | Nullable | Default              | Keys                       | Description                              |
| ---------------- | ------------------- | -------- | -------------------- | -------------------------- | ---------------------------------------- |
| `child_id`       | `BIGINT UNSIGNED`   | No       | —                    | PK, FK `child_profiles.id` | Child and profile identifier             |
| `schema_version` | `SMALLINT UNSIGNED` | No       | 1                    | —                          | Presentation schema revision             |
| `revision`       | `INT UNSIGNED`      | No       | 1                    | —                          | Monotonic settings revision              |
| `settings`       | `JSON`              | No       | —                    | —                          | Complete validated presentation settings |
| `updated_by`     | `BIGINT UNSIGNED`   | No       | —                    | FK `users.id`              | Last authorized editor                   |
| `created_at`     | `DATETIME(6)`       | No       | CURRENT_TIMESTAMP(6) | —                          | Creation time                            |
| `updated_at`     | `DATETIME(6)`       | No       | CURRENT_TIMESTAMP(6) | —                          | Last mutation time                       |

**Validation.** Primary key enforces at most one per child. Positive schema and revision. Validate closed JSON settings schema.

**Indexes.** PRIMARY. Leading FK indexes are also required as specified in the [indexing strategy](indexing-strategy.md).

## `media_assets`

Metadata for immutable protected image and audio objects. Rules BR-MEDIA-001, BR-MEDIA-002, BR-PRIVACY-001, BR-PRIVACY-002.

| Column              | MySQL type and size          | Nullable | Default              | Keys                   | Description                                    |
| ------------------- | ---------------------------- | -------- | -------------------- | ---------------------- | ---------------------------------------------- |
| `id`                | `BIGINT UNSIGNED`            | No       | Generated            | PK                     | Asset identifier                               |
| `child_id`          | `BIGINT UNSIGNED`            | Yes      | NULL                 | FK `child_profiles.id` | Owner for CHILD scope                          |
| `uploaded_by`       | `BIGINT UNSIGNED`            | No       | —                    | FK `users.id`          | Uploading or provisioning account              |
| `scope`             | `ENUM(SYSTEM,CHILD)`         | No       | —                    | —                      | Visibility boundary                            |
| `type`              | `ENUM(IMAGE,AUDIO)`          | No       | —                    | —                      | Approved media kind                            |
| `original_filename` | `VARCHAR(255)`               | Yes      | NULL                 | —                      | Sanitized display filename                     |
| `object_key`        | `VARCHAR(255)`               | No       | —                    | Unique                 | Server-generated private storage identifier    |
| `mime_type`         | `VARCHAR(100)`               | No       | —                    | —                      | Verified media type                            |
| `byte_size`         | `BIGINT UNSIGNED`            | No       | —                    | —                      | Verified object length                         |
| `duration_ms`       | `INT UNSIGNED`               | Yes      | NULL                 | —                      | Verified audio length                          |
| `title`             | `VARCHAR(160)`               | No       | —                    | —                      | Asset display title                            |
| `tags`              | `JSON`                       | No       | —                    | —                      | Bounded array of controlled or normalized tags |
| `status`            | `ENUM(STAGED,READY,RETIRED)` | No       | STAGED               | —                      | Upload and reuse state                         |
| `created_at`        | `DATETIME(6)`                | No       | CURRENT_TIMESTAMP(6) | —                      | Creation time                                  |
| `updated_at`        | `DATETIME(6)`                | No       | CURRENT_TIMESTAMP(6) | —                      | Last mutation time                             |

**Validation.** Unique object key. CHILD requires child_id and SYSTEM requires NULL. Positive size. Audio duration positive for READY/RETIRED audio and absent for images. MIME and type must agree with verified content. Require nonblank title and bounded tags. READY object content and storage key never change.

**Indexes.** object_key; (child_id, scope, status, created_at, id). Leading FK indexes are also required as specified in the [indexing strategy](indexing-strategy.md).

## `game_templates`

Registry for supported application engines. Rules BR-TEMPLATE-001, BR-LESSON-001.

| Column                   | MySQL type and size                | Nullable | Default              | Keys   | Description                                                |
| ------------------------ | ---------------------------------- | -------- | -------------------- | ------ | ---------------------------------------------------------- |
| `id`                     | `BIGINT UNSIGNED`                  | No       | Generated            | PK     | Template identifier                                        |
| `engine_key`             | `ENUM(MATCHING,SORTING,LISTENING)` | No       | —                    | Unique | Stable code registry key                                   |
| `display_name`           | `VARCHAR(100)`                     | No       | —                    | —      | Template name                                              |
| `description`            | `VARCHAR(1000)`                    | Yes      | NULL                 | —      | Template description                                       |
| `status`                 | `ENUM(ENABLED,DISABLED)`           | No       | ENABLED              | —      | Availability for authoring, publication and new assignment |
| `current_schema_version` | `SMALLINT UNSIGNED`                | No       | —                    | —      | Default authoring contract version                         |
| `created_at`             | `DATETIME(6)`                      | No       | CURRENT_TIMESTAMP(6) | —      | Creation time                                              |
| `updated_at`             | `DATETIME(6)`                      | No       | CURRENT_TIMESTAMP(6) | —      | Last mutation time                                         |

**Validation.** Unique engine_key and positive schema revision. Validate that deployment supports the engine and default schema.

**Indexes.** engine_key. Leading FK indexes are also required as specified in the [indexing strategy](indexing-strategy.md).

## `lessons`

Stable identity of a child-specific activity. Rules BR-GOAL-001, BR-TEMPLATE-001, BR-LESSON-001, BR-VERSION-001.

| Column        | MySQL type and size     | Nullable | Default              | Keys                              | Description                                  |
| ------------- | ----------------------- | -------- | -------------------- | --------------------------------- | -------------------------------------------- |
| `id`          | `BIGINT UNSIGNED`       | No       | Generated            | PK                                | Lesson identifier                            |
| `child_id`    | `BIGINT UNSIGNED`       | No       | —                    | FK `child_profiles.id`            | Lesson owner                                 |
| `goal_id`     | `BIGINT UNSIGNED`       | No       | —                    | FK `learning_goals.(id,child_id)` | Goal constrained by lesson child             |
| `template_id` | `BIGINT UNSIGNED`       | No       | —                    | FK `game_templates.id`            | Stable game engine                           |
| `created_by`  | `BIGINT UNSIGNED`       | No       | —                    | FK `users.id`                     | Authoring specialist                         |
| `title`       | `VARCHAR(160)`          | No       | —                    | —                                 | Studio title                                 |
| `description` | `VARCHAR(2000)`         | Yes      | NULL                 | —                                 | Studio description                           |
| `status`      | `ENUM(ACTIVE,ARCHIVED)` | No       | ACTIVE               | —                                 | Eligibility for authoring and new assignment |
| `created_at`  | `DATETIME(6)`           | No       | CURRENT_TIMESTAMP(6) | —                                 | Creation time                                |
| `updated_at`  | `DATETIME(6)`           | No       | CURRENT_TIMESTAMP(6) | —                                 | Last mutation time                           |

**Validation.** Unique (id, child_id) for composite FK. Title nonblank. Child and template fixed. Goal fixed once first version publishes.

**Indexes.** (id, child_id); (goal_id, child_id, id). Leading FK indexes are also required as specified in the [indexing strategy](indexing-strategy.md).

## `lesson_versions`

Draft and immutable published configuration. Rules BR-GOAL-001, BR-MEDIA-002, BR-TEMPLATE-001, BR-VERSION-001, BR-VERSION-002, BR-ASSIGNMENT-001.

| Column                 | MySQL type and size              | Nullable | Default              | Keys                       | Description                                              |
| ---------------------- | -------------------------------- | -------- | -------------------- | -------------------------- | -------------------------------------------------------- |
| `id`                   | `BIGINT UNSIGNED`                | No       | Generated            | PK                         | Version identifier                                       |
| `lesson_id`            | `BIGINT UNSIGNED`                | No       | —                    | FK `lessons.(id,child_id)` | Owning lesson constrained by version child               |
| `child_id`             | `BIGINT UNSIGNED`                | No       | —                    | —                          | Owner propagated through the lesson composite FK         |
| `version_number`       | `INT UNSIGNED`                   | No       | —                    | —                          | Monotonic number within a lesson                         |
| `schema_version`       | `SMALLINT UNSIGNED`              | No       | —                    | —                          | Pinned engine configuration contract                     |
| `configuration`        | `JSON`                           | No       | —                    | —                          | Learning content and support                             |
| `publication_snapshot` | `JSON`                           | Yes      | NULL                 | —                          | Pinned lesson and learning goal labels and goal metadata |
| `status`               | `ENUM(DRAFT,PUBLISHED,ARCHIVED)` | No       | DRAFT                | —                          | Publishing state                                         |
| `draft_slot`           | `TINYINT UNSIGNED`               | Yes      | Generated            | —                          | 1 for DRAFT, NULL otherwise                              |
| `created_by`           | `BIGINT UNSIGNED`                | No       | —                    | FK `users.id`              | Draft creator                                            |
| `published_by`         | `BIGINT UNSIGNED`                | Yes      | NULL                 | FK `users.id`              | Publishing specialist                                    |
| `published_at`         | `DATETIME(6)`                    | Yes      | NULL                 | —                          | First publication timestamp                              |
| `created_at`           | `DATETIME(6)`                    | No       | CURRENT_TIMESTAMP(6) | —                          | Creation time                                            |
| `updated_at`           | `DATETIME(6)`                    | No       | CURRENT_TIMESTAMP(6) | —                          | Last mutation time                                       |

**Validation.** Unique (id, child_id), (lesson_id, version_number), and (lesson_id, draft_slot). Version and schema numbers positive. DRAFT requires NULL publication fields; PUBLISHED and ARCHIVED require publication snapshot, timestamp and publisher. Owners and authored content become immutable on publication. Empty draft removal must keep revision numbers monotonic by retaining the draft row until publication or controlled lesson erasure.

**Indexes.** (id, child_id); (lesson_id, version_number); (lesson_id, draft_slot). Leading FK indexes are also required as specified in the [indexing strategy](indexing-strategy.md).

## `lesson_version_media`

Relational projection of assets referenced in lesson JSON. Rules BR-MEDIA-001, BR-MEDIA-002, BR-VERSION-001, BR-VERSION-002.

| Column              | MySQL type and size | Nullable | Default | Keys                        | Description                            |
| ------------------- | ------------------- | -------- | ------- | --------------------------- | -------------------------------------- |
| `lesson_version_id` | `BIGINT UNSIGNED`   | No       | —       | PK, FK `lesson_versions.id` | Referencing draft or published version |
| `media_asset_id`    | `BIGINT UNSIGNED`   | No       | —       | PK, FK `media_assets.id`    | Referenced asset                       |

**Validation.** Composite PK rejects duplicate edges. Validate exact equality with extracted asset IDs plus scope and status under transaction.

**Indexes.** PRIMARY; (media_asset_id, lesson_version_id). Leading FK indexes are also required as specified in the [indexing strategy](indexing-strategy.md).

## `assignments`

Child availability for a pinned published version. Rules BR-GOAL-001, BR-VERSION-002, BR-ASSIGNMENT-001, BR-SESSION-001, BR-SESSION-002, BR-NOTE-001.

| Column              | MySQL type and size             | Nullable | Default              | Keys                               | Description                                           |
| ------------------- | ------------------------------- | -------- | -------------------- | ---------------------------------- | ----------------------------------------------------- |
| `id`                | `BIGINT UNSIGNED`               | No       | Generated            | PK                                 | Assignment identifier                                 |
| `child_id`          | `BIGINT UNSIGNED`               | No       | —                    | —                                  | Assignee constrained through the version composite FK |
| `lesson_version_id` | `BIGINT UNSIGNED`               | No       | —                    | FK `lesson_versions.(id,child_id)` | Pinned version constrained by child                   |
| `assigned_by`       | `BIGINT UNSIGNED`               | No       | —                    | FK `users.id`                      | Assigning specialist                                  |
| `status`            | `ENUM(OPEN,CANCELLED,ARCHIVED)` | No       | OPEN                 | —                                  | Administrative availability                           |
| `open_slot`         | `TINYINT UNSIGNED`              | Yes      | Generated            | —                                  | 1 for OPEN, NULL otherwise                            |
| `assigned_at`       | `DATETIME(6)`                   | No       | CURRENT_TIMESTAMP(6) | —                                  | Assignment timestamp                                  |
| `available_from`    | `DATETIME(6)`                   | Yes      | NULL                 | —                                  | Optional first start time                             |
| `due_at`            | `DATETIME(6)`                   | Yes      | NULL                 | —                                  | Optional advisory due time                            |
| `updated_at`        | `DATETIME(6)`                   | No       | CURRENT_TIMESTAMP(6) | —                                  | Last lifecycle mutation                               |

**Validation.** Unique (id, child_id) and (child_id, lesson_version_id, open_slot). If supplied, available_from cannot precede assigned_at and due_at cannot precede COALESCE(available_from, assigned_at). Child is inherited from the exact pinned version and cannot change.

**Indexes.** (id, child_id); (child_id, lesson_version_id, open_slot); (child_id, status, assigned_at, id). Leading FK indexes are also required as specified in the [indexing strategy](indexing-strategy.md).

## `learning_sessions`

One child run of an assignment in a single mode. Rules BR-IDENTITY-002, BR-ASSIGNMENT-001, BR-SENSORY-001, BR-SESSION-001, BR-SESSION-002, BR-TRIAL-001, BR-NOTE-001.

| Column                | MySQL type and size                                       | Nullable | Default              | Keys                             | Description                                                    |
| --------------------- | --------------------------------------------------------- | -------- | -------------------- | -------------------------------- | -------------------------------------------------------------- |
| `id`                  | `BIGINT UNSIGNED`                                         | No       | Generated            | PK                               | Session identifier                                             |
| `start_key`           | `BINARY(16)`                                              | No       | —                    | Composite unique with started_by | Client-generated session start command key                     |
| `assignment_id`       | `BIGINT UNSIGNED`                                         | No       | —                    | FK `assignments.(id,child_id)`   | Assignment constrained by child                                |
| `child_id`            | `BIGINT UNSIGNED`                                         | No       | —                    | —                                | Child propagated through the assignment composite FK           |
| `started_by`          | `BIGINT UNSIGNED`                                         | No       | —                    | FK `users.id`                    | Parent responsible for the run                                 |
| `mode`                | `ENUM(PRACTICE,EXPLORE)`                                  | No       | —                    | —                                | Selected learning mode                                         |
| `status`              | `ENUM(IN_PROGRESS,PAUSED,COMPLETED,TERMINATED,ABANDONED)` | No       | IN_PROGRESS          | —                                | Session progression                                            |
| `active_slot`         | `TINYINT UNSIGNED`                                        | Yes      | Generated            | —                                | 1 for IN_PROGRESS or PAUSED, NULL otherwise                    |
| `planned_trial_count` | `SMALLINT UNSIGNED`                                       | No       | —                    | —                                | Size of frozen trial plan                                      |
| `trial_plan`          | `JSON`                                                    | No       | —                    | —                                | Resolved ordered trial IDs, option ordering and effective seed |
| `sensory_snapshot`    | `JSON`                                                    | No       | —                    | —                                | Complete resolved presentation settings and revision           |
| `support_snapshot`    | `JSON`                                                    | No       | —                    | —                                | Effective validated support settings                           |
| `external_assistance` | `ENUM(OBSERVED,NONE_REPORTED,UNKNOWN)`                    | No       | UNKNOWN              | —                                | Optional session-level parent observation                      |
| `started_at`          | `DATETIME(6)`                                             | No       | CURRENT_TIMESTAMP(6) | —                                | Start timestamp                                                |
| `last_activity_at`    | `DATETIME(6)`                                             | No       | CURRENT_TIMESTAMP(6) | —                                | Last progression or pause/resume time                          |
| `ended_at`            | `DATETIME(6)`                                             | Yes      | NULL                 | —                                | Terminal timestamp for all terminal outcomes                   |

**Validation.** Unique (id, child_id) and (child_id, active_slot). Positive bounded plan count equals plan length. ended_at is present exactly in terminal states and never precedes started_at. Identity, mode and snapshots immutable.

**Indexes.** Unique (started_by, start_key); (id, child_id); (child_id, active_slot); (child_id, started_at, id); (assignment_id, child_id, started_at, id); (status, last_activity_at, id). Leading FK indexes are also required as specified in the [indexing strategy](indexing-strategy.md).

## `trial_results`

One bounded summary of a planned trial. Rules BR-TRIAL-001.

| Column                | MySQL type and size                    | Nullable | Default              | Keys                      | Description                                                  |
| --------------------- | -------------------------------------- | -------- | -------------------- | ------------------------- | ------------------------------------------------------------ |
| `id`                  | `BIGINT UNSIGNED`                      | No       | Generated            | PK                        | Trial result identifier                                      |
| `session_id`          | `BIGINT UNSIGNED`                      | No       | —                    | FK `learning_sessions.id` | Owning child run                                             |
| `sequence_no`         | `SMALLINT UNSIGNED`                    | No       | —                    | —                         | One-based position in frozen plan                            |
| `presentation`        | `JSON`                                 | No       | —                    | —                         | Actual stimulus and ordered options using version-local keys |
| `status`              | `ENUM(COMPLETED,SKIPPED,INCOMPLETE)`   | No       | —                    | —                         | Finalized trial disposition                                  |
| `attempt_count`       | `SMALLINT UNSIGNED`                    | No       | —                    | —                         | Number of accepted answers                                   |
| `first_correct`       | `TINYINT UNSIGNED (0 or 1)`            | Yes      | NULL                 | —                         | Correctness of first accepted answer                         |
| `final_correct`       | `TINYINT UNSIGNED (0 or 1)`            | Yes      | NULL                 | —                         | Correctness of last accepted answer                          |
| `last_answer`         | `JSON`                                 | Yes      | NULL                 | —                         | Last accepted response with version-local option keys        |
| `max_prompt_level`    | `TINYINT UNSIGNED`                     | No       | —                    | —                         | Highest prompt level delivered before trial finalization     |
| `system_assisted`     | `TINYINT UNSIGNED (0 or 1)`            | No       | —                    | —                         | Whether any system aid was delivered before finalization     |
| `external_assistance` | `ENUM(OBSERVED,NONE_REPORTED,UNKNOWN)` | No       | UNKNOWN              | —                         | Reported external help on this trial                         |
| `first_response_ms`   | `INT UNSIGNED`                         | Yes      | NULL                 | —                         | Measured active time to first response when reliable         |
| `submission_digest`   | `BINARY(32)`                           | No       | —                    | —                         | Digest of canonical finalization request for replay checks   |
| `created_at`          | `DATETIME(6)`                          | No       | CURRENT_TIMESTAMP(6) | —                         | Finalization timestamp                                       |

**Validation.** Unique (session_id, sequence_no). Sequence positive and bounded by plan. Zero attempts requires NULL correctness, answer and response time. Positive attempts requires first and final correctness plus last answer. With one attempt the two correctness flags agree. SKIPPED has zero attempts, COMPLETED has at least one. Positive prompt requires system_assisted. Validate attempt limits and transcript against pinned engine.

**Indexes.** (session_id, sequence_no). Leading FK indexes are also required as specified in the [indexing strategy](indexing-strategy.md).

## `notes`

Plain text coordination notes. Rules BR-NOTE-001.

| Column          | MySQL type and size           | Nullable | Default              | Keys                                 | Description                 |
| --------------- | ----------------------------- | -------- | -------------------- | ------------------------------------ | --------------------------- |
| `id`            | `BIGINT UNSIGNED`             | No       | Generated            | PK                                   | Note identifier             |
| `child_id`      | `BIGINT UNSIGNED`             | No       | —                    | FK `child_profiles.id`               | Protected child             |
| `author_id`     | `BIGINT UNSIGNED`             | No       | —                    | FK `users.id`                        | Parent or specialist author |
| `assignment_id` | `BIGINT UNSIGNED`             | Yes      | NULL                 | FK `assignments.(id,child_id)`       | Optional assignment context |
| `session_id`    | `BIGINT UNSIGNED`             | Yes      | NULL                 | FK `learning_sessions.(id,child_id)` | Optional session context    |
| `body`          | `VARCHAR(4000)`               | No       | —                    | —                                    | Bounded plain text          |
| `visibility`    | `ENUM(CARE_TEAM,AUTHOR_ONLY)` | No       | CARE_TEAM            | —                                    | Authorized audience         |
| `created_at`    | `DATETIME(6)`                 | No       | CURRENT_TIMESTAMP(6) | —                                    | Creation time               |
| `updated_at`    | `DATETIME(6)`                 | No       | CURRENT_TIMESTAMP(6) | —                                    | Last edit time              |

**Validation.** At most one context FK populated. Trimmed plain text length 1–4000. Author and ownership immutable.

**Indexes.** (child_id, created_at, id). Leading FK indexes are also required as specified in the [indexing strategy](indexing-strategy.md).

## `activity_events`

Typed domain and security event envelope. Rules BR-ACCESS-002, BR-ACTIVITY-001, BR-PRIVACY-001, BR-PRIVACY-002.

| Column        | MySQL type and size    | Nullable | Default              | Keys                   | Description                                     |
| ------------- | ---------------------- | -------- | -------------------- | ---------------------- | ----------------------------------------------- |
| `id`          | `BIGINT UNSIGNED`      | No       | Generated            | PK                     | Event identifier                                |
| `actor_id`    | `BIGINT UNSIGNED`      | Yes      | NULL                 | FK `users.id`          | Account actor or NULL for system                |
| `child_id`    | `BIGINT UNSIGNED`      | Yes      | NULL                 | FK `child_profiles.id` | Scoped child where applicable                   |
| `channel`     | `ENUM(INBOX,SECURITY)` | No       | —                    | —                      | Server-selected audience channel                |
| `event_type`  | `VARCHAR(64)`          | No       | —                    | —                      | Allowlisted event type                          |
| `target_kind` | `VARCHAR(48)`          | Yes      | NULL                 | —                      | Allowlisted reference kind                      |
| `target_id`   | `BIGINT UNSIGNED`      | Yes      | NULL                 | —                      | Opaque reference paired with target_kind, no FK |
| `metadata`    | `JSON`                 | No       | —                    | —                      | Event-specific allowlisted fields               |
| `created_at`  | `DATETIME(6)`          | No       | CURRENT_TIMESTAMP(6) | —                      | Occurrence time                                 |

**Validation.** target_kind and target_id are both present or both absent. INBOX requires child_id. Type, target and metadata must match the channel-specific whitelist.

**Indexes.** (child_id, channel, created_at, id); (channel, created_at, id). Leading FK indexes are also required as specified in the [indexing strategy](indexing-strategy.md).

## `activity_recipients`

Inbox delivery and per-account read state. Rules BR-ACTIVITY-001.

| Column     | MySQL type and size | Nullable | Default | Keys                        | Description                     |
| ---------- | ------------------- | -------- | ------- | --------------------------- | ------------------------------- |
| `event_id` | `BIGINT UNSIGNED`   | No       | —       | PK, FK `activity_events.id` | Delivered INBOX event           |
| `user_id`  | `BIGINT UNSIGNED`   | No       | —       | PK, FK `users.id`           | Eligible user at event creation |
| `read_at`  | `DATETIME(6)`       | Yes      | NULL    | —                           | Read timestamp for recipient    |

**Validation.** Composite PK limits delivery to one row per recipient. read_at can be set once after event creation. Transaction enforces INBOX only and event-time eligibility.

**Indexes.** PRIMARY; (user_id, read_at, event_id). Leading FK indexes are also required as specified in the [indexing strategy](indexing-strategy.md).

## `privacy_erasure_jobs`

Durable coordination for approved child erasure. Rules BR-PRIVACY-002.

| Column                | MySQL type and size                                   | Nullable | Default              | Keys                   | Description                                                            |
| --------------------- | ----------------------------------------------------- | -------- | -------------------- | ---------------------- | ---------------------------------------------------------------------- |
| `id`                  | `BIGINT UNSIGNED`                                     | No       | Generated            | PK                     | Erasure case identifier                                                |
| `child_id`            | `BIGINT UNSIGNED`                                     | Yes      | NULL                 | FK `child_profiles.id` | Attached child until database purge commits                            |
| `status`              | `ENUM(REQUESTED,APPROVED,PURGING,COMPLETED,REJECTED)` | No       | —                    | —                      | Job workflow state                                                     |
| `requested_by`        | `BIGINT UNSIGNED`                                     | No       | —                    | FK `users.id`          | Requesting guardian                                                    |
| `reviewed_by`         | `BIGINT UNSIGNED`                                     | Yes      | NULL                 | FK `users.id`          | Designated reviewer account                                            |
| `pending_object_keys` | `JSON`                                                | No       | —                    | —                      | Private retry manifest, empty before approval and after object cleanup |
| `created_at`          | `DATETIME(6)`                                         | No       | CURRENT_TIMESTAMP(6) | —                      | Request time                                                           |
| `updated_at`          | `DATETIME(6)`                                         | No       | CURRENT_TIMESTAMP(6) | —                      | Last job transition time                                               |
| `completed_at`        | `DATETIME(6)`                                         | Yes      | NULL                 | —                      | Terminal decision or completion time                                   |

**Validation.** Optional child only after purge detaches job. REQUESTED and APPROVED require child. Only PURGING may hold pending keys. COMPLETED and REJECTED require completed_at. Require reviewer for decisions and approval must be independent of requester. Serialize requests so each child has at most one nonterminal job.

**Indexes.** (child_id, status); (status, updated_at, id). Leading FK indexes are also required as specified in the [indexing strategy](indexing-strategy.md).
