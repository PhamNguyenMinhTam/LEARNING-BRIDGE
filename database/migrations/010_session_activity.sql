ALTER TABLE auth_sessions
  ADD COLUMN last_active_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) AFTER created_at,
  ADD KEY ix_last_active_at (last_active_at);

UPDATE auth_sessions SET last_active_at = created_at;
