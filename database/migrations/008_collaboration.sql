CREATE TABLE notes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  child_id BIGINT UNSIGNED NOT NULL,
  author_id BIGINT UNSIGNED NOT NULL,
  assignment_id BIGINT UNSIGNED NULL DEFAULT NULL,
  session_id BIGINT UNSIGNED NULL DEFAULT NULL,
  body VARCHAR(4000) NOT NULL,
  visibility ENUM('CARE_TEAM', 'AUTHOR_ONLY') NOT NULL DEFAULT 'CARE_TEAM',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY ix_child_id_created_at_id (child_id, created_at, id),
  KEY ix_author_id (author_id),
  KEY ix_assignment_id_child_id (assignment_id, child_id),
  KEY ix_session_id_child_id (session_id, child_id),
  CONSTRAINT fk_notes_child_id FOREIGN KEY (child_id) REFERENCES child_profiles (id),
  CONSTRAINT fk_notes_author_id FOREIGN KEY (author_id) REFERENCES users (id),
  CONSTRAINT fk_notes_assignment_id FOREIGN KEY (assignment_id, child_id) REFERENCES assignments (id, child_id),
  CONSTRAINT fk_notes_session_id FOREIGN KEY (session_id, child_id) REFERENCES learning_sessions (id, child_id),
  CONSTRAINT ck_notes_1 CHECK ((assignment_id IS NULL OR session_id IS NULL) AND CHAR_LENGTH(TRIM(body)) > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_vi_0900_ai_ci;

CREATE TABLE activity_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  actor_id BIGINT UNSIGNED NULL DEFAULT NULL,
  child_id BIGINT UNSIGNED NULL DEFAULT NULL,
  channel ENUM('INBOX', 'SECURITY') NOT NULL,
  event_type VARCHAR(64) COLLATE utf8mb4_0900_bin NOT NULL,
  target_kind VARCHAR(48) COLLATE utf8mb4_0900_bin NULL DEFAULT NULL,
  target_id BIGINT UNSIGNED NULL DEFAULT NULL,
  metadata JSON NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  KEY ix_child_id_channel_created_at_id (child_id, channel, created_at, id),
  KEY ix_channel_created_at_id (channel, created_at, id),
  KEY ix_actor_id (actor_id),
  CONSTRAINT fk_activity_events_actor_id FOREIGN KEY (actor_id) REFERENCES users (id),
  CONSTRAINT fk_activity_events_child_id FOREIGN KEY (child_id) REFERENCES child_profiles (id),
  CONSTRAINT ck_activity_events_1 CHECK ((target_kind IS NULL) = (target_id IS NULL)),
  CONSTRAINT ck_activity_events_2 CHECK ((channel <> 'INBOX' OR child_id IS NOT NULL) AND JSON_TYPE(metadata) = 'OBJECT')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_vi_0900_ai_ci;

CREATE TABLE activity_recipients (
  event_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  read_at DATETIME(6) NULL DEFAULT NULL,
  PRIMARY KEY (event_id, user_id),
  KEY ix_user_id_read_at_event_id (user_id, read_at, event_id),
  CONSTRAINT fk_activity_recipients_event_id FOREIGN KEY (event_id) REFERENCES activity_events (id),
  CONSTRAINT fk_activity_recipients_user_id FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_vi_0900_ai_ci;
