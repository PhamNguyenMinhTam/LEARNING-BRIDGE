CREATE TABLE learning_goals (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  child_id BIGINT UNSIGNED NOT NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  title VARCHAR(160) NOT NULL,
  description VARCHAR(2000) NULL DEFAULT NULL,
  category VARCHAR(64) COLLATE utf8mb4_0900_bin NOT NULL,
  status ENUM('ACTIVE', 'ARCHIVED') NOT NULL DEFAULT 'ACTIVE',
  review_on DATE NULL DEFAULT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_id_child_id (id, child_id),
  KEY ix_child_id_status_updated_at_id (child_id, status, updated_at, id),
  KEY ix_created_by (created_by),
  CONSTRAINT fk_learning_goals_child_id FOREIGN KEY (child_id) REFERENCES child_profiles (id),
  CONSTRAINT fk_learning_goals_created_by FOREIGN KEY (created_by) REFERENCES users (id),
  CONSTRAINT ck_learning_goals_1 CHECK (CHAR_LENGTH(TRIM(title)) > 0 AND CHAR_LENGTH(TRIM(category)) > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_vi_0900_ai_ci;

CREATE TABLE sensory_profiles (
  child_id BIGINT UNSIGNED NOT NULL,
  schema_version SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  settings JSON NOT NULL,
  updated_by BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (child_id),
  KEY ix_updated_by (updated_by),
  CONSTRAINT fk_sensory_profiles_child_id FOREIGN KEY (child_id) REFERENCES child_profiles (id),
  CONSTRAINT fk_sensory_profiles_updated_by FOREIGN KEY (updated_by) REFERENCES users (id),
  CONSTRAINT ck_sensory_profiles_1 CHECK (schema_version > 0 AND revision > 0 AND JSON_TYPE(settings) = 'OBJECT')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_vi_0900_ai_ci;
