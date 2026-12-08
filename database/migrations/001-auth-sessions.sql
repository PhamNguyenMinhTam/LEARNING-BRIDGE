-- Apply once to an existing Learning Bridge database after selecting it explicitly.
-- Fresh installations already get this table from schema.sql.
CREATE TABLE auth_sessions (
    session_id VARCHAR(128) COLLATE utf8mb4_bin NOT NULL,
    expires INT UNSIGNED NOT NULL,
    data MEDIUMTEXT COLLATE utf8mb4_bin NULL,
    PRIMARY KEY (session_id),
    KEY ix_auth_sessions_expires (expires)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
