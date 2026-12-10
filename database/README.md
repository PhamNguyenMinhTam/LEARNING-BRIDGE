# Database Setup

Requires MySQL 8.0.16 or later, with InnoDB and strict SQL mode. Choose an explicitly named **empty development database**. Existing databases require a migration plan. These files do not create database users or grant permissions.

1. Open the MySQL client with interactive authentication, for example `mysql --user=YOUR_LOCAL_USER --password`.
2. Create a disposable database with a name that you have confirmed is unused. Replace the example name if needed.

```sql
CREATE DATABASE learning_bridge_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
EXIT
```

3. Run each command from the repository root in Command Prompt or a shell with input redirection. Continue only if the previous command succeeds.

```sh
mysql --user=YOUR_LOCAL_USER --password --default-character-set=utf8mb4 --database=learning_bridge_dev < database/schema.sql
mysql --user=YOUR_LOCAL_USER --password --default-character-set=utf8mb4 --database=learning_bridge_dev < database/seed-demo.sql
mysql --user=YOUR_LOCAL_USER --password --default-character-set=utf8mb4 --database=learning_bridge_dev < database/verify.sql
```

Load the seed only for development against a fresh schema. It uses an InnoDB transaction. Use batch input without `--force`, so an error stops the client and disconnecting rolls back any open seed transaction. MySQL DDL commits independently of the seed transaction, so a partially applied schema needs inspection before reapplying. These files perform no destructive reset.

All timestamps use UTC. The SQL files set the session time zone to `+00:00`. Application writes must use UTC. Content writes update `guides.updated_at`. Lifecycle-only changes preserve it and record their times in `guide_lifecycle_events.occurred_at`. Authentication session expiration uses Unix epoch seconds.

## Existing Phase 1 databases

If the database was initialized before Step 4.1, apply the following migration once from the repository root in a shell with input redirection. Select the correct existing database and use your schema administration account. Fresh installations already get this table from `schema.sql`.

```sh
mysql --user=YOUR_LOCAL_USER --password --default-character-set=utf8mb4 --database=YOUR_EXISTING_DB < database/migrations/001-auth-sessions.sql
```

The migration adds only `auth_sessions`. The application never runs it automatically. Grant the runtime MySQL account appropriate read and write access to the session table. For initial admin provisioning, follow the [authentication guide](../docs/authentication.md#setup-and-initial-admin); the demonstration seed includes a disabled admin and is unsuitable for testing initial provisioning.

Before deploying Step 7.2 to an existing database, manually apply the following migration once. Fresh installations already include the column. Existing approvals retain unknown administrative confirmations as NULL.

```sh
mysql --user=YOUR_LOCAL_USER --password --default-character-set=utf8mb4 --database=YOUR_EXISTING_DB < database/migrations/002-admin-review-checks.sql
```

## Demo fixtures

The seed includes four guides. Guide 1 is the pointer example, guide 2 is a minimal draft, guide 3 has the relational shape of a valid submission, and guide 4 is a synthetic public-query fixture. Both seed accounts are disabled. Their sentinel hash strings cannot authenticate. Fixture URLs under `example.org`, fake storage keys, and simulated review actions only support database verification. Neither PDF file exists and no guide is approved for a live pilot.

`verify.sql` reads the guide inventory, public projection, pointer guide details, completeness diagnostics, lifecycle, feedback, and pilot totals. Change `@inspect_guide_id` to inspect a different guide. The minimal draft should produce completeness findings. Completeness queries do not establish resource accessibility, academic review, or publication readiness.

See the [ERD](../docs/database/erd.md), [data dictionary](../docs/database/data-dictionary.md), [validation matrix](../docs/database/constraints-and-validation.md), and [design decisions](../docs/database/design-decisions.md).
