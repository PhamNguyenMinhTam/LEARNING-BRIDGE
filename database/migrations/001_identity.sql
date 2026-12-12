CREATE TABLE users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  display_name VARCHAR(100) NOT NULL,
  email_normalized VARCHAR(254) COLLATE utf8mb4_0900_bin NOT NULL,
  password_hash VARCHAR(255) NULL DEFAULT NULL,
  role ENUM('SPECIALIST', 'PARENT', 'ADMIN') NOT NULL,
  status ENUM('ACTIVE', 'DISABLED', 'ERASED') NOT NULL DEFAULT 'ACTIVE',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_email_normalized (email_normalized),
  CONSTRAINT ck_users_1 CHECK (email_normalized = LOWER(TRIM(email_normalized)) AND email_normalized LIKE '_%@_%'),
  CONSTRAINT ck_users_2 CHECK (status <> 'ACTIVE' OR (password_hash IS NOT NULL AND CHAR_LENGTH(password_hash) > 0)),
  CONSTRAINT ck_users_3 CHECK (status <> 'ERASED' OR password_hash IS NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_vi_0900_ai_ci;

CREATE TABLE auth_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  token_digest BINARY(32) NOT NULL,
  expires_at DATETIME(6) NOT NULL,
  revoked_at DATETIME(6) NULL DEFAULT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_token_digest (token_digest),
  KEY ix_user_id_revoked_at (user_id, revoked_at),
  KEY ix_expires_at (expires_at),
  CONSTRAINT fk_auth_sessions_user_id FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT ck_auth_sessions_1 CHECK (expires_at > created_at AND (revoked_at IS NULL OR revoked_at >= created_at))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_vi_0900_ai_ci;
