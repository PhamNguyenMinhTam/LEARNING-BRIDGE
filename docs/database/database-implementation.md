# Physical database implementation

Step 04 targets MySQL 8.4 LTS and was exercised on MySQL Community Server 8.4.9. It implements the 18 entities in [Database Blueprint v1.0](database-blueprint-v1.md) and adds one infrastructure table, `schema_migrations`.

| Domain                          | Tables                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------- |
| Accounts and child access       | `users`, `auth_sessions`, `child_profiles`, `child_access_links`                      |
| Personalization and media       | `learning_goals`, `sensory_profiles`, `media_assets`                                  |
| Lesson authoring and assignment | `game_templates`, `lessons`, `lesson_versions`, `lesson_version_media`, `assignments` |
| Learning execution              | `learning_sessions`, `trial_results`                                                  |
| Collaboration and lifecycle     | `notes`, `activity_events`, `activity_recipients`, `privacy_erasure_jobs`             |

The schema uses InnoDB and `utf8mb4_vi_0900_ai_ci` for localized display and prefix search. Normalized email, object keys and string machine identifiers use `utf8mb4_0900_bin`. The pool returns BIGINT values as strings and preserves DATETIME(6) and DATE values as strings. Connections set UTC and strict SQL mode. Repositories should serialize UTC date-time strings to ISO 8601 without discarding fractional seconds and retain calendar-only dates as stored.

Single-column `id` primary keys are generated unsigned BIGINT. Sensory settings use the child ID as primary key. Version media and activity recipients use composite primary keys. Unique parent tuples support same-child references from lessons to goals, versions to lessons, assignments to versions, runs to assignments and notes to optional contexts. All 38 foreign keys use MySQL's implicit restrictive action for deletes and updates.

Stored generated slots enforce one open relationship episode, one draft per lesson, one open assignment per child and exact version, and one live run per child. Other unique keys cover normalized email, token digest, storage key, engine key, enrollment and start request keys, revision numbering and trial sequence. Row checks cover lifecycle evidence and timing, allowed flag values, JSON container types, plan counts, trial attempt consistency, scope-dependent media ownership and exclusive note contexts. Domain enum validation uses strict SQL mode.

The implemented keys follow the [indexing strategy](indexing-strategy.md) with explicit leading keys for foreign key tuples. Step 04 metadata inspection found 19 primary keys, 38 foreign keys, 33 CHECK constraints, 18 secondary unique constraints and 74 physical indexes across the 19 tables. Authorization lists start from user, link status and child. Profile prefix search runs over the authorized result set. Lists for media, assignments, runs and activity use composite scope and chronological keys, while revisions and trial summaries use their natural order within the owning entity.

The blueprint, dictionary and logical ERD retain their entity and column definitions. The physical implementation chooses concrete Vietnamese and binary collations and uses the documented implicit foreign key actions. `INFORMATION_SCHEMA` renders these as `NO ACTION`. `DISABLED` is the development registry default for seeded engines. Demo categories exercise the open dictionary field using fictional educational categories. Phase 1 still needs a service-owned category allowlist.

## Step 05 session migration

Migration 010 adds `auth_sessions.last_active_at` with an activity index and initializes existing rows from `created_at`. Apply it before starting the Step 05 API. The new column supports idle expiry alongside the existing absolute deadline. Identity, relationship and audit entities remain as defined in the blueprint.

## Application invariants

- Authentication must normalize and validate complete email addresses, enforce Argon2id for active users, fix account roles and revoke sessions on account disable. The database checks basic canonical form and requires a verifier for active rows.
- Authorization must recheck roles, account and child state, current consent episodes, guardian delegation and last-guardian protection under the documented locks. Scoped child capabilities, event visibility, relationship cutoffs and per-recipient read rules require service enforcement.
- Publication must validate the engine and configuration through Ajv and domain rules, materialize the asset edges atomically, and preserve published content, edges, session snapshots and assignment pins against direct edits in service code. The physical schema enforces row state requirements and exact-version references. The approved workflow uses service transactions for immutability and state transitions.
- Storage must verify bytes and coordinate object access, asset scope, retention and erasure. Trial services must validate per-engine attempt and prompt limits, pinned plan positions, replay digests, domain payloads and completion rules. Privacy review and purge require the approved lock order and durable external cleanup.

New repositories can take a contextual `PoolConnection` from `inTransaction` and use parameterized `execute` calls. Pool-level `query` serves independent statements. All reads and writes in one domain transaction should use its dedicated connection. [Transaction strategy](transaction-strategy.md)
