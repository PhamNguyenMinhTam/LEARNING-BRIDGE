# MySQL setup and migration guide

Use a local MySQL 8.4 LTS server bound to loopback. Keep unrelated databases and users intact. MySQL 8.4 was available directly in the development environment. The working databases used for Step 04 validation were provisioned on an isolated loopback server.

## Provision the two schemas

As a local MySQL administrator, connect using the MySQL client and an interactive password prompt. Run the following once on a server where these names are unused. MySQL generates a separate password for each account. Save each generated password directly into the corresponding ignored backend environment file.

```sql
CREATE DATABASE mindora_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_vi_0900_ai_ci;
CREATE DATABASE mindora_test CHARACTER SET utf8mb4 COLLATE utf8mb4_vi_0900_ai_ci;

CREATE USER 'mindora_app'@'localhost' IDENTIFIED BY RANDOM PASSWORD;
CREATE USER 'mindora_migrator'@'localhost' IDENTIFIED BY RANDOM PASSWORD;
CREATE USER 'mindora_test_app'@'localhost' IDENTIFIED BY RANDOM PASSWORD;
CREATE USER 'mindora_test_migrator'@'localhost' IDENTIFIED BY RANDOM PASSWORD;

GRANT SELECT, INSERT, UPDATE, DELETE ON mindora_dev.* TO 'mindora_app'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE ON mindora_test.* TO 'mindora_test_app'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
  ON mindora_dev.* TO 'mindora_migrator'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
  ON mindora_test.* TO 'mindora_test_migrator'@'localhost';
```

Copy `backend/.env.example` to `backend/.env` and `backend/.env.test.example` to `backend/.env.test` on a fresh checkout. Fill both `DB_*` and `DB_MIGRATION_*` connection settings. For verified TLS, configure the corresponding `*_TLS_CA_FILE` with an absolute CA path, and use the host name on the server certificate. For loopback MySQL with `caching_sha2_password` and no TLS, configure the corresponding `*_SERVER_PUBLIC_KEY_FILE` with the absolute path to the trusted server's `public_key.pem`. It is the public key used for the full password handshake. The application validates database credentials when configured and production requires explicit host, database, user and password.

## Commands

```sh
npm run db:status
npm run db:migrate
npm run db:status
npm run db:seed:system
npm run db:seed:demo
npm run db:test
```

The explicit DB CLI loads `backend/.env` by default. Set `NODE_ENV=test` before running the CLI to select `backend/.env.test` and require `mindora_test`. The test command selects the test file directly. Operating-system environment values take precedence. The CLI requires a loopback MySQL 8.4 connection and verifies the selected database on the server. Keep production deployment outside this workflow.

Files under `database/migrations/` run in contiguous numerical order. The dedicated DDL connection takes a database-scoped advisory lock, records SHA-256 checksums of UTF-8 migration text normalized to LF, and skips applied files. Status verifies the recorded filename and checksum and shows pending, applying, failed or applied entries. `schema_migrations.applied_at` records the UTC application time. Status on a fresh schema reads metadata without creating tables. Commit new forward migrations for schema changes after release and preserve applied migration files.

## Failure recovery

MySQL DDL implicitly commits. An error in the second statement can leave the first statement applied. A process interruption can leave the migration in `applying`. In either case, the runner blocks further application and reports the filename. The database command emits an error code without printing SQL or parameters.

1. Stop competing maintenance and back up or snapshot the selected MINDORA schema.
2. Compare the file against `SHOW CREATE TABLE` and the actual constraints and indexes. Verify which statements took effect.
3. If no statement took effect, an operator can clear just that failed or interrupted metadata row after verification and rerun. If statements did take effect, reconcile the remaining changes explicitly on the isolated target. After verifying the full intended end state and original checksum, record the row as applied with an application timestamp.
4. Run status and migrations again. Make any additional schema changes in the next forward migration.

Migration startup and ordinary tests perform no automatic reset. The application HTTP server performs no DDL or seeding. The scoped MySQL administrator connection and runtime pool use separate credentials. Runtime prepared statements have multiple-statement execution disabled.
