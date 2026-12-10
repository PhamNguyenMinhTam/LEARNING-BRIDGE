# Phase 1 Data Dictionary

The [schema](../../database/schema.sql) is the executable definition. All timestamps are UTC. “None” means no explicit default; nullable columns implicitly default to `NULL`. All foreign keys use immediate, restrictive InnoDB semantics. The [ERD](erd.md) and [validation matrix](constraints-and-validation.md) describe association rules.

## `users`

| Column | MySQL type | Nullable | Default | Key or constraint | Meaning |
| --- | --- | --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | No | Auto-increment | PK | Account identifier. |
| `login_name` | `VARCHAR(120)` | No | None | Unique | Unique sign-in identifier. |
| `display_name` | `VARCHAR(160)` | No | None | — | Account name displayed in the application. |
| `password_hash` | `VARCHAR(255)` | No | None | — | Encoded credential hash from future account provisioning. |
| `role` | `VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin` | No | None | Check | Account role, instructor or admin. |
| `is_active` | `TINYINT UNSIGNED` | No | `0` | Check | Whether the account may authenticate and act. |
| `created_at` | `DATETIME(6)` | No | `CURRENT_TIMESTAMP(6)` | — | Account creation time. |

**Keys and checks**

- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_users_login_name (login_name)`
- `CONSTRAINT ck_users_role CHECK (role IN ('instructor', 'admin'))`
- `CONSTRAINT ck_users_active CHECK (is_active IN (0, 1))`

## `auth_sessions`

| Column | MySQL type | Nullable | Default | Key or constraint | Meaning |
| --- | --- | --- | --- | --- | --- |
| `session_id` | `VARCHAR(128) COLLATE utf8mb4_bin` | No | None | PK | Opaque, case-sensitive session identifier. |
| `expires` | `INT UNSIGNED` | No | None | Expiration index | Session idle expiration as Unix epoch seconds. |
| `data` | `MEDIUMTEXT COLLATE utf8mb4_bin` | Yes | `NULL` | Store-managed | Serialized session metadata with the user ID when authenticated, the CSRF token, and cookie metadata. |

No user foreign key is present because this is a session-store table that also holds anonymous CSRF sessions. Authentication checks the current user record when a protected endpoint is called. The application removes expired rows.

## `subjects`

| Column | MySQL type | Nullable | Default | Key or constraint | Meaning |
| --- | --- | --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | No | Auto-increment | PK | Subject identifier. |
| `title` | `VARCHAR(200)` | No | None | Unique | Subject title. |

**Keys and checks**

- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_subjects_title (title)`

## `lessons`

| Column | MySQL type | Nullable | Default | Key or constraint | Meaning |
| --- | --- | --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | No | Auto-increment | PK | Lesson identifier. |
| `subject_id` | `BIGINT UNSIGNED` | No | None | FK, unique group | Subject containing the lesson. |
| `title` | `VARCHAR(200)` | No | None | Unique group | Lesson title within its subject. |

**Keys and checks**

- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_lessons_subject_title (subject_id, title)`
- `CONSTRAINT fk_lessons_subject FOREIGN KEY (subject_id) REFERENCES subjects (id)`

## `guides`

| Column | MySQL type | Nullable | Default | Key or constraint | Meaning |
| --- | --- | --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | No | Auto-increment | PK | Guide identifier. |
| `owner_id` | `BIGINT UNSIGNED` | No | None | FK, index | Instructor account that owns the guide. |
| `lesson_id` | `BIGINT UNSIGNED` | Yes | `NULL` | FK, index | Selected lesson. May be absent until submission. |
| `title` | `VARCHAR(240)` | No | None | Check | Working title, required even in a minimal draft. |
| `audience` | `TEXT` | Yes | `NULL` | — | Intended audience. |
| `prior_knowledge` | `TEXT` | Yes | `NULL` | — | Expected prior knowledge or an explicit none. |
| `scope_note` | `TEXT` | Yes | `NULL` | — | Guide scope and applicability. |
| `primary_title` | `VARCHAR(240)` | Yes | `NULL` | — | Title of primary material. |
| `primary_creator` | `VARCHAR(240)` | Yes | `NULL` | — | Author or organization, or an explicit unknown. |
| `primary_edition` | `VARCHAR(120)` | Yes | `NULL` | — | Edition/version, explicit unknown or inapplicable where appropriate. |
| `primary_section` | `VARCHAR(240)` | Yes | `NULL` | — | Relevant chapter or section. |
| `primary_url` | `VARCHAR(2048)` | Yes | `NULL` | — | Official URL when available. |
| `status` | `VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin` | No | `'draft'` | Check, index | Current lifecycle state and source of public visibility. |
| `created_at` | `DATETIME(6)` | No | `CURRENT_TIMESTAMP(6)` | — | Creation time. |
| `updated_at` | `DATETIME(6)` | No | `CURRENT_TIMESTAMP(6)` | — | Last update time. The application updates this on content edits. Lifecycle-only transitions use the event timestamp. |

**Keys and checks**

- `PRIMARY KEY (id)`
- `KEY ix_guides_owner_status (owner_id, status, id)`
- `KEY ix_guides_lesson_status (lesson_id, status, id)`
- `KEY ix_guides_status_id (status, id)`
- `CONSTRAINT fk_guides_owner FOREIGN KEY (owner_id) REFERENCES users (id)`
- `CONSTRAINT fk_guides_lesson FOREIGN KEY (lesson_id) REFERENCES lessons (id)`
- `CONSTRAINT ck_guides_title CHECK (CHAR_LENGTH(TRIM(title)) > 0)`
- `CONSTRAINT ck_guides_status CHECK (status IN ('draft', 'pending_review', 'changes_requested', 'published', 'hidden'))`

## `resources`

| Column | MySQL type | Nullable | Default | Key or constraint | Meaning |
| --- | --- | --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | No | Auto-increment | PK | Stable resource identifier. |
| `guide_id` | `BIGINT UNSIGNED` | No | None | FK, unique group | Guide that owns the resource. |
| `title` | `VARCHAR(240)` | No | None | Check | Resource title. |
| `description` | `TEXT` | Yes | `NULL` | — | Description of resource contents. |
| `attribution` | `TEXT` | Yes | `NULL` | — | Source or creator attribution. |
| `rights_declaration` | `TEXT` | Yes | `NULL` | — | Declared permission to upload or share. |
| `language_note` | `VARCHAR(120)` | Yes | `NULL` | — | Optional language note. |
| `edition_note` | `VARCHAR(160)` | Yes | `NULL` | — | Optional edition note. |
| `resource_role` | `VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin` | No | None | Check | Main alternative or supplementary resource. |
| `resource_type` | `VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin` | No | None | Check | Uploaded PDF or external URL. |
| `external_url` | `VARCHAR(2048)` | Yes | `NULL` | Check | External HTTP or HTTPS URL, if supplied. |
| `storage_key` | `VARBINARY(255)` | Yes | `NULL` | Unique, check | Opaque server-generated key relative to the storage service. |
| `original_filename` | `VARCHAR(255)` | Yes | `NULL` | Check | Original filename without a directory, if uploaded. |
| `media_type` | `VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin` | Yes | `NULL` | Check | Media type, application/pdf for recorded uploads. |
| `file_size_bytes` | `BIGINT UNSIGNED` | Yes | `NULL` | Check | Uploaded file size in bytes. |

**Keys and checks**

- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_resources_guide_id (guide_id, id)`
- `UNIQUE KEY uq_resources_storage_key (storage_key)`
- `CONSTRAINT fk_resources_guide FOREIGN KEY (guide_id) REFERENCES guides (id)`
- `CONSTRAINT ck_resources_title CHECK (CHAR_LENGTH(TRIM(title)) > 0)`
- `CONSTRAINT ck_resources_role CHECK (resource_role IN ('main_alternative', 'supplementary'))`
- `CONSTRAINT ck_resources_type CHECK (resource_type IN ('uploaded_pdf', 'external_url'))`
- `CONSTRAINT ck_resources_locator CHECK (( resource_type = 'external_url' AND storage_key IS NULL AND original_filename IS NULL AND media_type IS NULL AND file_size_bytes IS NULL AND (external_url IS NULL OR external_url LIKE 'https://_%' OR external_url LIKE 'http://_%') ) OR ( resource_type = 'uploaded_pdf' AND external_url IS NULL AND ( (storage_key IS NULL AND original_filename IS NULL AND media_type IS NULL AND file_size_bytes IS NULL) OR (storage_key IS NOT NULL AND OCTET_LENGTH(storage_key) > 0 AND original_filename IS NOT NULL AND CHAR_LENGTH(TRIM(original_filename)) > 0 AND media_type IS NOT NULL AND media_type = 'application/pdf' AND file_size_bytes IS NOT NULL AND file_size_bytes > 0) ) ))`

## `learning_requirements`

| Column | MySQL type | Nullable | Default | Key or constraint | Meaning |
| --- | --- | --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | No | Auto-increment | PK | Stable requirement identifier independent of ordering. |
| `guide_id` | `BIGINT UNSIGNED` | No | None | FK, unique groups | Guide that owns the requirement. |
| `position` | `INT UNSIGNED` | No | None | Unique group, check | Positive display position within the guide. |
| `description` | `TEXT` | No | None | Check | Observable learning expectation. |
| `overall_assessment` | `TEXT` | Yes | `NULL` | — | Instructor-authored summary across the study path. |
| `gap_status` | `VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin` | Yes | `NULL` | Check | None or unresolved after considering recommended resources; null means the assessment is incomplete. |
| `unresolved_gap` | `TEXT` | Yes | `NULL` | — | Explanation of an unresolved requirement-level gap. |
| `supplement_resource_id` | `BIGINT UNSIGNED` | Yes | `NULL` | Composite FK | Optional same-guide resource that contributes to closing a gap. |

**Keys and checks**

- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_requirements_guide_id (guide_id, id)`
- `UNIQUE KEY uq_requirements_position (guide_id, position)`
- `CONSTRAINT fk_requirements_guide FOREIGN KEY (guide_id) REFERENCES guides (id)`
- `CONSTRAINT fk_requirements_supplement FOREIGN KEY (guide_id, supplement_resource_id) REFERENCES resources (guide_id, id)`
- `CONSTRAINT ck_requirements_position CHECK (position > 0)`
- `CONSTRAINT ck_requirements_description CHECK (CHAR_LENGTH(TRIM(description)) > 0)`
- `CONSTRAINT ck_requirements_gap CHECK (gap_status IN ('none', 'unresolved'))`

## `coverage_mappings`

| Column | MySQL type | Nullable | Default | Key or constraint | Meaning |
| --- | --- | --- | --- | --- | --- |
| `guide_id` | `BIGINT UNSIGNED` | No | None | Composite FKs, PK | Scope shared by both referenced children. |
| `requirement_id` | `BIGINT UNSIGNED` | No | None | Composite FK, PK | Mapped learning requirement. |
| `resource_id` | `BIGINT UNSIGNED` | No | None | Composite FK, PK | Mapped resource. |
| `coverage_level` | `VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin` | No | None | Check | Instructor assessment of this resource for this requirement. |
| `reading_location` | `VARCHAR(400)` | Yes | `NULL` | — | Page range or section where applicable. |
| `explanation` | `TEXT` | No | None | Check | What the resource covers or leaves missing. |

**Keys and checks**

- `PRIMARY KEY (guide_id, requirement_id, resource_id)`
- `KEY ix_mappings_resource (guide_id, resource_id)`
- `CONSTRAINT fk_mappings_requirement FOREIGN KEY (guide_id, requirement_id) REFERENCES learning_requirements (guide_id, id)`
- `CONSTRAINT fk_mappings_resource FOREIGN KEY (guide_id, resource_id) REFERENCES resources (guide_id, id)`
- `CONSTRAINT ck_mappings_level CHECK (coverage_level IN ('covered', 'partial', 'not_covered'))`
- `CONSTRAINT ck_mappings_explanation CHECK (CHAR_LENGTH(TRIM(explanation)) > 0)`

## `study_steps`

| Column | MySQL type | Nullable | Default | Key or constraint | Meaning |
| --- | --- | --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | No | Auto-increment | PK | Study step identifier. |
| `guide_id` | `BIGINT UNSIGNED` | No | None | Composite FK, unique group | Guide that owns the step. |
| `resource_id` | `BIGINT UNSIGNED` | No | None | Composite FK | Same-guide resource used by the step. |
| `position` | `INT UNSIGNED` | No | None | Unique group, check | Positive and unique position within the guide. |
| `reading_instruction` | `TEXT` | No | None | Check | Specific pages, sections or exercises to study. |
| `purpose` | `TEXT` | No | None | Check | Purpose of the step. |
| `prerequisite_note` | `TEXT` | Yes | `NULL` | — | Optional plain-language prerequisite note. |

**Keys and checks**

- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_steps_position (guide_id, position)`
- `CONSTRAINT fk_steps_resource FOREIGN KEY (guide_id, resource_id) REFERENCES resources (guide_id, id)`
- `CONSTRAINT ck_steps_position CHECK (position > 0)`
- `CONSTRAINT ck_steps_instruction CHECK (CHAR_LENGTH(TRIM(reading_instruction)) > 0)`
- `CONSTRAINT ck_steps_purpose CHECK (CHAR_LENGTH(TRIM(purpose)) > 0)`

## `self_check_questions`

| Column | MySQL type | Nullable | Default | Key or constraint | Meaning |
| --- | --- | --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | No | Auto-increment | PK | Question identifier. |
| `guide_id` | `BIGINT UNSIGNED` | No | None | Composite FK, unique group | Guide that owns the question. |
| `requirement_id` | `BIGINT UNSIGNED` | No | None | Composite FK | One primary learning requirement from the same guide. |
| `position` | `INT UNSIGNED` | No | None | Unique group, check | Positive question order within the guide. |
| `prompt` | `TEXT` | No | None | Check | Multiple-choice question prompt. |
| `explanation` | `TEXT` | Yes | `NULL` | — | Explanation of the correct answer, required for submission. |

**Keys and checks**

- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_questions_position (guide_id, position)`
- `CONSTRAINT fk_questions_requirement FOREIGN KEY (guide_id, requirement_id) REFERENCES learning_requirements (guide_id, id)`
- `CONSTRAINT ck_questions_position CHECK (position > 0)`
- `CONSTRAINT ck_questions_prompt CHECK (CHAR_LENGTH(TRIM(prompt)) > 0)`

## `self_check_options`

| Column | MySQL type | Nullable | Default | Key or constraint | Meaning |
| --- | --- | --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | No | Auto-increment | PK | Option identifier. |
| `question_id` | `BIGINT UNSIGNED` | No | None | FK, unique groups | Question that owns the option. |
| `position` | `INT UNSIGNED` | No | None | Unique group, check | Positive answer option order within the question. |
| `option_text` | `VARCHAR(500)` | No | None | Check | Text of the answer option. |
| `is_correct` | `TINYINT UNSIGNED` | No | `0` | Check | Marks this option correct for its own question. |
| `correct_slot` | `TINYINT UNSIGNED` | Yes | Generated | Unique group | Generated slot used to enforce at most one correct option. |

**Keys and checks**

- `PRIMARY KEY (id)`
- `UNIQUE KEY uq_options_position (question_id, position)`
- `UNIQUE KEY uq_options_correct (question_id, correct_slot)`
- `CONSTRAINT fk_options_question FOREIGN KEY (question_id) REFERENCES self_check_questions (id)`
- `CONSTRAINT ck_options_position CHECK (position > 0)`
- `CONSTRAINT ck_options_text CHECK (CHAR_LENGTH(TRIM(option_text)) > 0)`
- `CONSTRAINT ck_options_correct CHECK (is_correct IN (0, 1))`

## `guide_lifecycle_events`

| Column | MySQL type | Nullable | Default | Key or constraint | Meaning |
| --- | --- | --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | No | Auto-increment | PK | Lifecycle event identifier and tie-breaker. |
| `guide_id` | `BIGINT UNSIGNED` | No | None | FK, index | Guide whose state changed. |
| `actor_id` | `BIGINT UNSIGNED` | No | None | FK | Account that performed the transition. |
| `action` | `VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin` | No | None | Check | Submit, resubmit, approve, request changes, start revision, hide, or return to draft. |
| `previous_status` | `VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin` | No | None | Check | State before the action. |
| `next_status` | `VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin` | No | None | Check | State after the action. |
| `reason` | `TEXT` | Yes | `NULL` | — | Decision reason when required; optional otherwise. |
| `subject_review_performed` | `TINYINT UNSIGNED` | Yes | `NULL` | Check | Approval records yes or no. Other actions leave it empty. |
| `subject_reviewer` | `VARCHAR(240)` | Yes | `NULL` | Check | Reviewer attribution when subject-matter review occurred; no separate account role. |
| `admin_review_checks` | `JSON` | Yes | `NULL` | — | Four boolean administrative confirmations for Step 7.2 approvals. NULL means unknown for legacy approvals and unused for other transitions. |
| `occurred_at` | `DATETIME(6)` | No | `CURRENT_TIMESTAMP(6)` | Index | When the action occurred. |

**Keys and checks**

- `PRIMARY KEY (id)`
- `KEY ix_lifecycle_guide_time (guide_id, occurred_at, id)`
- `CONSTRAINT fk_lifecycle_guide FOREIGN KEY (guide_id) REFERENCES guides (id)`
- `CONSTRAINT fk_lifecycle_actor FOREIGN KEY (actor_id) REFERENCES users (id)`
- `CONSTRAINT ck_lifecycle_action CHECK (action IN ('submit', 'resubmit', 'approve', 'request_changes', 'start_revision', 'hide', 'return_to_draft'))`
- `CONSTRAINT ck_lifecycle_previous CHECK (previous_status IN ('draft', 'pending_review', 'changes_requested', 'published', 'hidden'))`
- `CONSTRAINT ck_lifecycle_next CHECK (next_status IN ('draft', 'pending_review', 'changes_requested', 'published', 'hidden'))`
- `CONSTRAINT ck_lifecycle_subject_review CHECK ((action = 'approve' AND subject_review_performed IS NOT NULL AND ( (subject_review_performed = 0 AND subject_reviewer IS NULL) OR (subject_review_performed = 1 AND subject_reviewer IS NOT NULL AND CHAR_LENGTH(TRIM(subject_reviewer)) > 0) )) OR (action <> 'approve' AND subject_review_performed IS NULL AND subject_reviewer IS NULL))`

## `feedback`

| Column | MySQL type | Nullable | Default | Key or constraint | Meaning |
| --- | --- | --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | No | Auto-increment | PK | Feedback identifier. |
| `guide_id` | `BIGINT UNSIGNED` | No | None | FK, composite FK | Guide published at the time of submission. |
| `resource_id` | `BIGINT UNSIGNED` | Yes | `NULL` | Composite FK | Optional resource from the same guide. |
| `category` | `VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin` | No | None | Check | Broken link, unclear instruction, missing content, or other. |
| `message` | `VARCHAR(1000)` | No | None | Check | Nonblank feedback after trimming, up to 1,000 characters. |
| `status` | `VARCHAR(8) CHARACTER SET ascii COLLATE ascii_bin` | No | `'open'` | Check, index | Current triage state, open or resolved. |
| `resolved_by` | `BIGINT UNSIGNED` | Yes | `NULL` | FK, check | Resolving admin when resolved; null while open. |
| `resolved_at` | `DATETIME(6)` | Yes | `NULL` | Check | Resolution time, cleared on reopening. |
| `created_at` | `DATETIME(6)` | No | `CURRENT_TIMESTAMP(6)` | Index | Submission time. |

**Keys and checks**

- `PRIMARY KEY (id)`
- `KEY ix_feedback_status_created (status, created_at, id)`
- `CONSTRAINT fk_feedback_guide FOREIGN KEY (guide_id) REFERENCES guides (id)`
- `CONSTRAINT fk_feedback_resource FOREIGN KEY (guide_id, resource_id) REFERENCES resources (guide_id, id)`
- `CONSTRAINT fk_feedback_resolver FOREIGN KEY (resolved_by) REFERENCES users (id)`
- `CONSTRAINT ck_feedback_category CHECK (category IN ('broken_link', 'unclear_instruction', 'missing_content', 'other'))`
- `CONSTRAINT ck_feedback_message CHECK (CHAR_LENGTH(TRIM(message)) > 0)`
- `CONSTRAINT ck_feedback_resolution CHECK ((status = 'open' AND resolved_by IS NULL AND resolved_at IS NULL) OR (status = 'resolved' AND resolved_by IS NOT NULL AND resolved_at IS NOT NULL AND resolved_at >= created_at))`

## `pilot_events`

| Column | MySQL type | Nullable | Default | Key or constraint | Meaning |
| --- | --- | --- | --- | --- | --- |
| `id` | `BIGINT UNSIGNED` | No | Auto-increment | PK | Synthetic or future pilot event identifier. |
| `guide_id` | `BIGINT UNSIGNED` | No | None | FK, composite FK, index | Guide associated with the event. |
| `resource_id` | `BIGINT UNSIGNED` | Yes | `NULL` | Composite FK, check | Same-guide resource for a resource open; null for a guide view. |
| `event_type` | `VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin` | No | None | Check, index | Guide view or resource open. |
| `occurred_at` | `DATETIME(6)` | No | `CURRENT_TIMESTAMP(6)` | Index | Event time. |

**Keys and checks**

- `PRIMARY KEY (id)`
- `KEY ix_pilot_guide_type_time (guide_id, event_type, occurred_at)`
- `CONSTRAINT fk_pilot_guide FOREIGN KEY (guide_id) REFERENCES guides (id)`
- `CONSTRAINT fk_pilot_resource FOREIGN KEY (guide_id, resource_id) REFERENCES resources (guide_id, id)`
- `CONSTRAINT ck_pilot_type_resource CHECK ((event_type = 'guide_view' AND resource_id IS NULL) OR (event_type = 'resource_open' AND resource_id IS NOT NULL))`
