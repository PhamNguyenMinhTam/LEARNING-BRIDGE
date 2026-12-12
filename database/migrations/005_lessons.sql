CREATE TABLE game_templates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  engine_key ENUM('MATCHING', 'SORTING', 'LISTENING') NOT NULL,
  display_name VARCHAR(100) NOT NULL,
  description VARCHAR(1000) NULL DEFAULT NULL,
  status ENUM('ENABLED', 'DISABLED') NOT NULL DEFAULT 'ENABLED',
  current_schema_version SMALLINT UNSIGNED NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_engine_key (engine_key),
  CONSTRAINT ck_game_templates_1 CHECK (current_schema_version > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_vi_0900_ai_ci;

CREATE TABLE lessons (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  child_id BIGINT UNSIGNED NOT NULL,
  goal_id BIGINT UNSIGNED NOT NULL,
  template_id BIGINT UNSIGNED NOT NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  title VARCHAR(160) NOT NULL,
  description VARCHAR(2000) NULL DEFAULT NULL,
  status ENUM('ACTIVE', 'ARCHIVED') NOT NULL DEFAULT 'ACTIVE',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_id_child_id (id, child_id),
  KEY ix_goal_id_child_id_id (goal_id, child_id, id),
  KEY ix_child_id (child_id),
  KEY ix_template_id (template_id),
  KEY ix_created_by (created_by),
  CONSTRAINT fk_lessons_child_id FOREIGN KEY (child_id) REFERENCES child_profiles (id),
  CONSTRAINT fk_lessons_goal_id FOREIGN KEY (goal_id, child_id) REFERENCES learning_goals (id, child_id),
  CONSTRAINT fk_lessons_template_id FOREIGN KEY (template_id) REFERENCES game_templates (id),
  CONSTRAINT fk_lessons_created_by FOREIGN KEY (created_by) REFERENCES users (id),
  CONSTRAINT ck_lessons_1 CHECK (CHAR_LENGTH(TRIM(title)) > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_vi_0900_ai_ci;

CREATE TABLE lesson_versions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  lesson_id BIGINT UNSIGNED NOT NULL,
  child_id BIGINT UNSIGNED NOT NULL,
  version_number INT UNSIGNED NOT NULL,
  schema_version SMALLINT UNSIGNED NOT NULL,
  configuration JSON NOT NULL,
  publication_snapshot JSON NULL DEFAULT NULL,
  status ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
  draft_slot TINYINT UNSIGNED GENERATED ALWAYS AS (CASE WHEN status = 'DRAFT' THEN 1 END) STORED,
  created_by BIGINT UNSIGNED NOT NULL,
  published_by BIGINT UNSIGNED NULL DEFAULT NULL,
  published_at DATETIME(6) NULL DEFAULT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_id_child_id (id, child_id),
  UNIQUE KEY uq_lesson_id_version_number (lesson_id, version_number),
  UNIQUE KEY uq_lesson_id_draft_slot (lesson_id, draft_slot),
  KEY ix_lesson_id_child_id (lesson_id, child_id),
  KEY ix_created_by (created_by),
  KEY ix_published_by (published_by),
  CONSTRAINT fk_lesson_versions_lesson_id FOREIGN KEY (lesson_id, child_id) REFERENCES lessons (id, child_id),
  CONSTRAINT fk_lesson_versions_created_by FOREIGN KEY (created_by) REFERENCES users (id),
  CONSTRAINT fk_lesson_versions_published_by FOREIGN KEY (published_by) REFERENCES users (id),
  CONSTRAINT ck_lesson_versions_1 CHECK (version_number > 0 AND schema_version > 0 AND JSON_TYPE(configuration) = 'OBJECT'),
  CONSTRAINT ck_lesson_versions_2 CHECK ((status = 'DRAFT' AND published_at IS NULL AND published_by IS NULL AND publication_snapshot IS NULL) OR (status IN ('PUBLISHED','ARCHIVED') AND published_at IS NOT NULL AND published_at >= created_at AND published_by IS NOT NULL AND publication_snapshot IS NOT NULL AND JSON_TYPE(publication_snapshot) = 'OBJECT'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_vi_0900_ai_ci;

CREATE TABLE lesson_version_media (
  lesson_version_id BIGINT UNSIGNED NOT NULL,
  media_asset_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (lesson_version_id, media_asset_id),
  KEY ix_media_asset_id_lesson_version_id (media_asset_id, lesson_version_id),
  CONSTRAINT fk_lesson_version_media_lesson_version_id FOREIGN KEY (lesson_version_id) REFERENCES lesson_versions (id),
  CONSTRAINT fk_lesson_version_media_media_asset_id FOREIGN KEY (media_asset_id) REFERENCES media_assets (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_vi_0900_ai_ci;
