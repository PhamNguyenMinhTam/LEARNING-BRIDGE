-- Learning Bridge Phase 1. Apply to an explicitly selected empty MySQL database.
-- Target MySQL 8.0.16+. Use strict SQL mode and UTC for all application sessions.
SET time_zone = '+00:00';

CREATE TABLE users (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    login_name VARCHAR(120) NOT NULL,
    display_name VARCHAR(160) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    is_active TINYINT UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_login_name (login_name),
    CONSTRAINT ck_users_role CHECK (role IN ('instructor', 'admin')),
    CONSTRAINT ck_users_active CHECK (is_active IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE auth_sessions (
    session_id VARCHAR(128) COLLATE utf8mb4_bin NOT NULL,
    expires INT UNSIGNED NOT NULL,
    data MEDIUMTEXT COLLATE utf8mb4_bin NULL,
    PRIMARY KEY (session_id),
    KEY ix_auth_sessions_expires (expires)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE subjects (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    title VARCHAR(200) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_subjects_title (title)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE lessons (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    subject_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(200) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_lessons_subject_title (subject_id, title),
    CONSTRAINT fk_lessons_subject FOREIGN KEY (subject_id) REFERENCES subjects (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE guides (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    owner_id BIGINT UNSIGNED NOT NULL,
    lesson_id BIGINT UNSIGNED NULL,
    title VARCHAR(240) NOT NULL,
    audience TEXT NULL,
    prior_knowledge TEXT NULL,
    scope_note TEXT NULL,
    primary_title VARCHAR(240) NULL,
    primary_creator VARCHAR(240) NULL,
    primary_edition VARCHAR(120) NULL,
    primary_section VARCHAR(240) NULL,
    primary_url VARCHAR(2048) NULL,
    status VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'draft',
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    KEY ix_guides_owner_status (owner_id, status, id),
    KEY ix_guides_lesson_status (lesson_id, status, id),
    KEY ix_guides_status_id (status, id),
    CONSTRAINT fk_guides_owner FOREIGN KEY (owner_id) REFERENCES users (id),
    CONSTRAINT fk_guides_lesson FOREIGN KEY (lesson_id) REFERENCES lessons (id),
    CONSTRAINT ck_guides_title CHECK (CHAR_LENGTH(TRIM(title)) > 0),
    CONSTRAINT ck_guides_status CHECK (status IN ('draft', 'pending_review', 'changes_requested', 'published', 'hidden'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE resources (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    guide_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(240) NOT NULL,
    description TEXT NULL,
    attribution TEXT NULL,
    rights_declaration TEXT NULL,
    language_note VARCHAR(120) NULL,
    edition_note VARCHAR(160) NULL,
    resource_role VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    resource_type VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    external_url VARCHAR(2048) NULL,
    storage_key VARBINARY(255) NULL,
    original_filename VARCHAR(255) NULL,
    media_type VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
    file_size_bytes BIGINT UNSIGNED NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_resources_guide_id (guide_id, id),
    UNIQUE KEY uq_resources_storage_key (storage_key),
    CONSTRAINT fk_resources_guide FOREIGN KEY (guide_id) REFERENCES guides (id),
    CONSTRAINT ck_resources_title CHECK (CHAR_LENGTH(TRIM(title)) > 0),
    CONSTRAINT ck_resources_role CHECK (resource_role IN ('main_alternative', 'supplementary')),
    CONSTRAINT ck_resources_type CHECK (resource_type IN ('uploaded_pdf', 'external_url')),
    CONSTRAINT ck_resources_locator CHECK ((
        resource_type = 'external_url'
        AND storage_key IS NULL AND original_filename IS NULL AND media_type IS NULL AND file_size_bytes IS NULL
        AND (external_url IS NULL OR external_url LIKE 'https://_%' OR external_url LIKE 'http://_%')
    ) OR (
        resource_type = 'uploaded_pdf' AND external_url IS NULL
        AND (
            (storage_key IS NULL AND original_filename IS NULL AND media_type IS NULL AND file_size_bytes IS NULL)
            OR (storage_key IS NOT NULL AND OCTET_LENGTH(storage_key) > 0
                AND original_filename IS NOT NULL AND CHAR_LENGTH(TRIM(original_filename)) > 0
                AND media_type IS NOT NULL AND media_type = 'application/pdf'
                AND file_size_bytes IS NOT NULL AND file_size_bytes > 0)
        )
    ))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE learning_requirements (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    guide_id BIGINT UNSIGNED NOT NULL,
    position INT UNSIGNED NOT NULL,
    description TEXT NOT NULL,
    overall_assessment TEXT NULL,
    gap_status VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NULL,
    unresolved_gap TEXT NULL,
    supplement_resource_id BIGINT UNSIGNED NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_requirements_guide_id (guide_id, id),
    UNIQUE KEY uq_requirements_position (guide_id, position),
    CONSTRAINT fk_requirements_guide FOREIGN KEY (guide_id) REFERENCES guides (id),
    CONSTRAINT fk_requirements_supplement FOREIGN KEY (guide_id, supplement_resource_id) REFERENCES resources (guide_id, id),
    CONSTRAINT ck_requirements_position CHECK (position > 0),
    CONSTRAINT ck_requirements_description CHECK (CHAR_LENGTH(TRIM(description)) > 0),
    CONSTRAINT ck_requirements_gap CHECK (gap_status IN ('none', 'unresolved'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE coverage_mappings (
    guide_id BIGINT UNSIGNED NOT NULL,
    requirement_id BIGINT UNSIGNED NOT NULL,
    resource_id BIGINT UNSIGNED NOT NULL,
    coverage_level VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    reading_location VARCHAR(400) NULL,
    explanation TEXT NOT NULL,
    PRIMARY KEY (guide_id, requirement_id, resource_id),
    KEY ix_mappings_resource (guide_id, resource_id),
    CONSTRAINT fk_mappings_requirement FOREIGN KEY (guide_id, requirement_id) REFERENCES learning_requirements (guide_id, id),
    CONSTRAINT fk_mappings_resource FOREIGN KEY (guide_id, resource_id) REFERENCES resources (guide_id, id),
    CONSTRAINT ck_mappings_level CHECK (coverage_level IN ('covered', 'partial', 'not_covered')),
    CONSTRAINT ck_mappings_explanation CHECK (CHAR_LENGTH(TRIM(explanation)) > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE study_steps (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    guide_id BIGINT UNSIGNED NOT NULL,
    resource_id BIGINT UNSIGNED NOT NULL,
    position INT UNSIGNED NOT NULL,
    reading_instruction TEXT NOT NULL,
    purpose TEXT NOT NULL,
    prerequisite_note TEXT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_steps_position (guide_id, position),
    CONSTRAINT fk_steps_resource FOREIGN KEY (guide_id, resource_id) REFERENCES resources (guide_id, id),
    CONSTRAINT ck_steps_position CHECK (position > 0),
    CONSTRAINT ck_steps_instruction CHECK (CHAR_LENGTH(TRIM(reading_instruction)) > 0),
    CONSTRAINT ck_steps_purpose CHECK (CHAR_LENGTH(TRIM(purpose)) > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE self_check_questions (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    guide_id BIGINT UNSIGNED NOT NULL,
    requirement_id BIGINT UNSIGNED NOT NULL,
    position INT UNSIGNED NOT NULL,
    prompt TEXT NOT NULL,
    explanation TEXT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_questions_position (guide_id, position),
    CONSTRAINT fk_questions_requirement FOREIGN KEY (guide_id, requirement_id) REFERENCES learning_requirements (guide_id, id),
    CONSTRAINT ck_questions_position CHECK (position > 0),
    CONSTRAINT ck_questions_prompt CHECK (CHAR_LENGTH(TRIM(prompt)) > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE self_check_options (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    question_id BIGINT UNSIGNED NOT NULL,
    position INT UNSIGNED NOT NULL,
    option_text VARCHAR(500) NOT NULL,
    is_correct TINYINT UNSIGNED NOT NULL DEFAULT 0,
    correct_slot TINYINT UNSIGNED GENERATED ALWAYS AS (CASE WHEN is_correct = 1 THEN 1 ELSE NULL END) STORED,
    PRIMARY KEY (id),
    UNIQUE KEY uq_options_position (question_id, position),
    UNIQUE KEY uq_options_correct (question_id, correct_slot),
    CONSTRAINT fk_options_question FOREIGN KEY (question_id) REFERENCES self_check_questions (id),
    CONSTRAINT ck_options_position CHECK (position > 0),
    CONSTRAINT ck_options_text CHECK (CHAR_LENGTH(TRIM(option_text)) > 0),
    CONSTRAINT ck_options_correct CHECK (is_correct IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE guide_lifecycle_events (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    guide_id BIGINT UNSIGNED NOT NULL,
    actor_id BIGINT UNSIGNED NOT NULL,
    action VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    previous_status VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    next_status VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    reason TEXT NULL,
    subject_review_performed TINYINT UNSIGNED NULL,
    subject_reviewer VARCHAR(240) NULL,
    admin_review_checks JSON NULL,
    occurred_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    KEY ix_lifecycle_guide_time (guide_id, occurred_at, id),
    CONSTRAINT fk_lifecycle_guide FOREIGN KEY (guide_id) REFERENCES guides (id),
    CONSTRAINT fk_lifecycle_actor FOREIGN KEY (actor_id) REFERENCES users (id),
    CONSTRAINT ck_lifecycle_action CHECK (action IN ('submit', 'resubmit', 'approve', 'request_changes', 'start_revision', 'hide', 'return_to_draft')),
    CONSTRAINT ck_lifecycle_previous CHECK (previous_status IN ('draft', 'pending_review', 'changes_requested', 'published', 'hidden')),
    CONSTRAINT ck_lifecycle_next CHECK (next_status IN ('draft', 'pending_review', 'changes_requested', 'published', 'hidden')),
    CONSTRAINT ck_lifecycle_subject_review CHECK ((action = 'approve' AND subject_review_performed IS NOT NULL AND (
        (subject_review_performed = 0 AND subject_reviewer IS NULL)
        OR (subject_review_performed = 1 AND subject_reviewer IS NOT NULL AND CHAR_LENGTH(TRIM(subject_reviewer)) > 0)
    )) OR (action <> 'approve' AND subject_review_performed IS NULL AND subject_reviewer IS NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE feedback (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    guide_id BIGINT UNSIGNED NOT NULL,
    resource_id BIGINT UNSIGNED NULL,
    category VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    message VARCHAR(1000) NOT NULL,
    status VARCHAR(8) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'open',
    resolved_by BIGINT UNSIGNED NULL,
    resolved_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    KEY ix_feedback_status_created (status, created_at, id),
    CONSTRAINT fk_feedback_guide FOREIGN KEY (guide_id) REFERENCES guides (id),
    CONSTRAINT fk_feedback_resource FOREIGN KEY (guide_id, resource_id) REFERENCES resources (guide_id, id),
    CONSTRAINT fk_feedback_resolver FOREIGN KEY (resolved_by) REFERENCES users (id),
    CONSTRAINT ck_feedback_category CHECK (category IN ('broken_link', 'unclear_instruction', 'missing_content', 'other')),
    CONSTRAINT ck_feedback_message CHECK (CHAR_LENGTH(TRIM(message)) > 0),
    CONSTRAINT ck_feedback_resolution CHECK ((status = 'open' AND resolved_by IS NULL AND resolved_at IS NULL)
        OR (status = 'resolved' AND resolved_by IS NOT NULL AND resolved_at IS NOT NULL AND resolved_at >= created_at))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE pilot_events (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    guide_id BIGINT UNSIGNED NOT NULL,
    resource_id BIGINT UNSIGNED NULL,
    event_type VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    occurred_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    KEY ix_pilot_guide_type_time (guide_id, event_type, occurred_at),
    CONSTRAINT fk_pilot_guide FOREIGN KEY (guide_id) REFERENCES guides (id),
    CONSTRAINT fk_pilot_resource FOREIGN KEY (guide_id, resource_id) REFERENCES resources (guide_id, id),
    CONSTRAINT ck_pilot_type_resource CHECK ((event_type = 'guide_view' AND resource_id IS NULL)
        OR (event_type = 'resource_open' AND resource_id IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
