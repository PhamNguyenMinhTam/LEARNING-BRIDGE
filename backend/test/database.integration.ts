import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import request from "supertest";
import { createApp } from "../src/app.js";
import { databaseOptions } from "../src/config/database.js";
import { readEnv } from "../src/config/env.js";
import {
  loadMigrations,
  runMigrations,
  verifyTarget,
  withAdmin,
} from "../src/database/admin.js";
import { checkDatabase } from "../src/database/health.js";
import { createDatabasePool } from "../src/database/pool.js";
import { query } from "../src/database/query.js";
import { seedDatabase } from "../src/database/seed.js";
import { inTransaction } from "../src/database/transaction.js";

const source: NodeJS.ProcessEnv = { ...process.env };
config({
  path: fileURLToPath(new URL("../.env.test", import.meta.url)),
  processEnv: source as Record<string, string>,
  quiet: true,
});
if (
  source.NODE_ENV !== "test" ||
  source.DB_NAME !== "mindora_test" ||
  source.DB_MIGRATION_NAME !== "mindora_test" ||
  process.env.NODE_ENV === "production"
) {
  throw new Error(
    "Provide dedicated mindora_test runtime and migration credentials with NODE_ENV=test.",
  );
}

const environment = readEnv(source);
const pool = createDatabasePool(databaseOptions(source));
const rejection = (code: string) => ({ code });
const rollback = new Error("Discard integration fixture changes");
const read = (sql: string) => query<RowDataPacket[]>(pool, sql);

function fixture(operation: (connection: PoolConnection) => Promise<void>) {
  return assert.rejects(
    inTransaction(pool, async (connection) => {
      await operation(connection);
      throw rollback;
    }),
    (error) => error === rollback,
  );
}

test("MySQL 8.4 physical schema", async (suite) => {
  suite.after(() => pool.end());
  await withAdmin(source, async (admin, database) => {
    await inTransaction(pool, (connection) =>
      verifyTarget(connection, database, "test"),
    );
    const before = await runMigrations(admin, database, false);
    suite.diagnostic(
      "Migration state before apply: " +
        before.map((item) => item.status).join(", "),
    );
    const first = await runMigrations(admin, database, true);
    await suite.test(
      "B: migrations are ordered, applied once, and checksum-checked",
      async () => {
        assert.deepEqual(
          first.map((item) => item.version),
          [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
        );
        assert.ok(first.every((item) => item.status === "applied"));
        const [timestamps] = await admin.query(
          "SELECT applied_at FROM schema_migrations ORDER BY version",
        );
        assert.deepEqual(await runMigrations(admin, database, true), first);
        assert.deepEqual(await runMigrations(admin, database, false), first);
        const [after] = await admin.query(
          "SELECT applied_at FROM schema_migrations ORDER BY version",
        );
        assert.deepEqual(after, timestamps);
        const temporary = await mkdtemp(join(tmpdir(), "mindora-migrations-"));
        try {
          for (const migration of await loadMigrations()) {
            await writeFile(
              join(temporary, migration.filename),
              migration.sql + (migration.version === 1 ? "\n-- changed\n" : ""),
            );
          }
          await assert.rejects(
            runMigrations(
              admin,
              database,
              true,
              pathToFileURL(resolve(temporary) + "/"),
            ),
            /checksum mismatch.*001_identity/,
          );
        } finally {
          await rm(temporary, { recursive: true, force: true });
        }
      },
    );

    await suite.test(
      "A: connection, health, readiness and explicit pool release",
      async () => {
        assert.equal(String((await read("SELECT 1 AS ok"))[0]?.ok), "1");
        const connection = await pool.getConnection();
        connection.release();
        await checkDatabase(pool);
        const app = createApp(environment, () => checkDatabase(pool));
        await request(app)
          .get("/api/v1/health")
          .expect(200, {
            success: true,
            data: { service: "MINDORA API", status: "ok" },
            error: null,
          });
        await request(app)
          .get("/api/v1/ready")
          .expect(200, {
            success: true,
            data: {
              service: "MINDORA API",
              status: "ready",
              database: "connected",
            },
            error: null,
          });
        const unavailablePool = createDatabasePool({
          ...databaseOptions(source),
          database: "mindora_unavailable_" + randomUUID().replaceAll("-", ""),
        });
        suite.after(() => unavailablePool.end());
        const unavailable = createApp(environment, () =>
          checkDatabase(unavailablePool),
        );
        await request(unavailable)
          .get("/api/v1/ready")
          .expect(503, {
            success: false,
            data: null,
            error: {
              code: "DATABASE_UNAVAILABLE",
              message: "Database is unavailable.",
            },
          });
        await request(unavailable).get("/api/v1/health").expect(200);
      },
    );

    await seedDatabase(admin, database, false);
    await seedDatabase(admin, database, true);
    await suite.test(
      "J: repeatable seeds, isolated target and coherent fixtures",
      async () => {
        await assert.rejects(
          withAdmin({ ...source, NODE_ENV: "production" }, async () => {}),
          /approved development or test/,
        );
        await assert.rejects(
          withAdmin(
            { ...source, DB_MIGRATION_NAME: "mindora_dev" },
            async () => {},
          ),
          /approved development or test/,
        );
        await seedDatabase(admin, database, false);
        const templates = await read(
          "SELECT id, engine_key, status FROM game_templates ORDER BY id",
        );
        assert.deepEqual(
          templates.map((row) => row.engine_key),
          ["MATCHING", "SORTING", "LISTENING"],
        );
        await seedDatabase(admin, database, true);
        const counts = async () =>
          (
            await read(`
        SELECT
          (SELECT COUNT(*) FROM users WHERE email_normalized LIKE 'demo.%@mindora.invalid' AND role <> 'ADMIN') AS accounts,
          (SELECT COUNT(*) FROM child_profiles WHERE display_name IN ('Juniper Example', 'Rowan Example', 'Robin Example')) AS children,
          (SELECT COUNT(*) FROM media_assets WHERE object_key LIKE 'step04-demo/%') AS media,
          (SELECT COUNT(*) FROM trial_results r JOIN learning_sessions s ON r.session_id = s.id JOIN users u ON s.started_by = u.id WHERE u.email_normalized = 'demo.parent.one@mindora.invalid') AS trials
      `)
          )[0];
        assert.deepEqual(
          { ...(await counts()) },
          { accounts: "4", children: "3", media: "4", trials: "3" },
        );
        await seedDatabase(admin, database, false);
        await seedDatabase(admin, database, true);
        assert.deepEqual(
          await read(
            "SELECT id, engine_key, status FROM game_templates ORDER BY id",
          ),
          templates,
        );
        assert.deepEqual(
          { ...(await counts()) },
          { accounts: "4", children: "3", media: "4", trials: "3" },
        );
        assert.equal(
          (
            await read(
              "SELECT COUNT(*) AS n FROM child_access_links WHERE status='REVOKED' AND kind='SPECIALIST'",
            )
          )[0]?.n,
          "1",
        );
        for (const media of await read(
          "SELECT object_key, byte_size FROM media_assets WHERE object_key LIKE 'step04-demo/%'",
        )) {
          const bytes = await readFile(
            new URL(
              "../../database/seeds/media/" + media.object_key,
              import.meta.url,
            ),
          );
          assert.equal(String(bytes.length), media.byte_size);
        }
      },
    );

    await suite.test(
      "C: normalized email, role and account status constraints",
      () =>
        fixture(async (connection) => {
          const email = randomUUID() + "@mindora.invalid";
          const insert =
            "INSERT INTO users (display_name, email_normalized, role, status) VALUES ('DB Test', ?, ?, ?)";
          await connection.execute(insert, [email, "PARENT", "DISABLED"]);
          await assert.rejects(
            connection.execute(insert, [email, "PARENT", "DISABLED"]),
            rejection("ER_DUP_ENTRY"),
          );
          await assert.rejects(
            connection.execute(insert, [
              email.toUpperCase(),
              "PARENT",
              "DISABLED",
            ]),
            rejection("ER_CHECK_CONSTRAINT_VIOLATED"),
          );
          await assert.rejects(
            connection.execute(insert, [
              "role@mindora.invalid",
              "CHILD",
              "DISABLED",
            ]),
            rejection("WARN_DATA_TRUNCATED"),
          );
          await assert.rejects(
            connection.execute(insert, [
              "status@mindora.invalid",
              "PARENT",
              "INVALID",
            ]),
            rejection("WARN_DATA_TRUNCATED"),
          );
          await assert.rejects(
            connection.execute(insert, [
              "active@mindora.invalid",
              "PARENT",
              "ACTIVE",
            ]),
            rejection("ER_CHECK_CONSTRAINT_VIOLATED"),
          );
        }),
    );

    await suite.test(
      "D: child/access foreign keys, unique open episodes and shared ownership",
      () =>
        fixture(async (connection) => {
          const childInsert = `INSERT INTO child_profiles (display_name, created_by, enrollment_key, enrollment_digest)
        VALUES ('Database fixture', ?, UUID_TO_BIN(UUID()), UNHEX(SHA2('database fixture', 256)))`;
          const [parents] = await connection.query<RowDataPacket[]>(
            "SELECT id FROM users WHERE email_normalized = 'demo.parent.one@mindora.invalid'",
          );
          await connection.execute(childInsert, [parents[0]?.id]);
          await assert.rejects(
            connection.execute(childInsert, ["0"]),
            rejection("ER_NO_REFERENCED_ROW_2"),
          );
          await connection.query(`INSERT INTO child_access_links (child_id, user_id, kind, status, created_by, expires_at)
        SELECT id, created_by, 'GUARDIAN', 'PENDING', created_by, UTC_TIMESTAMP(6) + INTERVAL 1 DAY FROM child_profiles WHERE display_name = 'Database fixture'`);
          await assert.rejects(
            connection.query(`INSERT INTO child_access_links (child_id, user_id, kind, status, created_by, expires_at)
        SELECT l.child_id, l.user_id, l.kind, l.status, l.created_by, l.expires_at FROM child_access_links l
        JOIN child_profiles c ON c.id = l.child_id WHERE c.display_name = 'Database fixture'`),
            rejection("ER_DUP_ENTRY"),
          );
          await assert.rejects(
            connection.query(`INSERT INTO assignments (child_id, lesson_version_id, assigned_by)
        SELECT c.id, v.id, v.created_by FROM lesson_versions v CROSS JOIN child_profiles c
        WHERE c.display_name = 'Database fixture' LIMIT 1`),
            rejection("ER_NO_REFERENCED_ROW_2"),
          );
        }),
    );

    await suite.test(
      "E: revisions coexist and historical assignments stay pinned",
      () =>
        fixture(async (connection) => {
          const [rows] = await connection.query<RowDataPacket[]>(`
        SELECT v.version_number FROM assignments a JOIN lesson_versions v ON v.id = a.lesson_version_id
        WHERE EXISTS (SELECT 1 FROM learning_sessions s WHERE s.assignment_id = a.id)
        ORDER BY v.version_number`);
          assert.deepEqual(
            rows.map((row) => row.version_number),
            [1],
          );
          const [versions] = await connection.query<RowDataPacket[]>(
            "SELECT version_number FROM lesson_versions ORDER BY version_number",
          );
          assert.deepEqual(
            versions.map((row) => row.version_number),
            [1, 2],
          );
          await assert.rejects(
            connection.query(`INSERT INTO lesson_versions (lesson_id, child_id, version_number, schema_version, configuration, created_by)
        SELECT lesson_id, child_id, version_number, schema_version, configuration, created_by FROM lesson_versions WHERE version_number = 1`),
            rejection("ER_DUP_ENTRY"),
          );
        }),
    );

    await suite.test(
      "F: session modes, pinned sensory snapshot and invalid session ownership",
      () =>
        fixture(async (connection) => {
          const sql =
            "SELECT assignment_id, mode, sensory_snapshot FROM learning_sessions ORDER BY mode";
          const [before] = await connection.query<RowDataPacket[]>(sql);
          assert.deepEqual(
            before.map((row) => row.mode),
            ["PRACTICE", "EXPLORE"],
          );
          assert.equal(before[0]?.assignment_id, before[1]?.assignment_id);
          await connection.query(
            "UPDATE sensory_profiles SET settings=JSON_SET(settings, '$.audioVolume', 7), revision=revision+1",
          );
          const [after] = await connection.query(sql);
          assert.deepEqual(after, before);
          await assert.rejects(
            connection.query(`INSERT INTO learning_sessions
        (start_key, assignment_id, child_id, started_by, mode, planned_trial_count, trial_plan, sensory_snapshot, support_snapshot)
        SELECT UUID_TO_BIN(UUID()), 0, child_id, started_by, mode, planned_trial_count, trial_plan, sensory_snapshot, support_snapshot
        FROM learning_sessions LIMIT 1`),
            rejection("ER_NO_REFERENCED_ROW_2"),
          );
        }),
    );

    await suite.test(
      "G: trial sequence replay, correctness and assistance stay distinct",
      () =>
        fixture(async (connection) => {
          const [trials] = await connection.query<RowDataPacket[]>(`
        SELECT mode, r.status, r.sequence_no, first_correct, final_correct, system_assisted, r.external_assistance
        FROM trial_results r JOIN learning_sessions s ON r.session_id = s.id ORDER BY mode, sequence_no`);
          assert.deepEqual(
            trials.map((row) => Object.values(row)),
            [
              ["PRACTICE", "COMPLETED", 1, 0, 1, 1, "NONE_REPORTED"],
              ["PRACTICE", "COMPLETED", 2, 1, 1, 0, "NONE_REPORTED"],
              ["EXPLORE", "INCOMPLETE", 1, 0, 0, 0, "OBSERVED"],
            ],
          );
          await assert.rejects(
            connection.query(
              "UPDATE trial_results SET sequence_no = 1 WHERE sequence_no = 2",
            ),
            rejection("ER_DUP_ENTRY"),
          );
          await assert.rejects(
            connection.query("UPDATE trial_results SET session_id = 0 LIMIT 1"),
            rejection("ER_NO_REFERENCED_ROW_2"),
          );
        }),
    );

    await suite.test(
      "H: commits, rollbacks, atomic writes and release after failure",
      async () => {
        const emails = [
          randomUUID() + "@mindora.invalid",
          randomUUID() + "@mindora.invalid",
        ] as const;
        const single = createDatabasePool({
          ...databaseOptions(source),
          connectionLimit: 1,
        });
        const insert =
          "INSERT INTO users (display_name, email_normalized, role, status) VALUES ('DB Test', ?, 'PARENT', 'DISABLED')";
        try {
          await inTransaction(single, async (connection) => {
            await connection.execute(insert, [emails[0]]);
          });
          await assert.rejects(
            inTransaction(single, async (connection) => {
              await connection.execute(insert, [emails[1]]);
              await connection.execute(insert, [emails[0]]);
            }),
            rejection("ER_DUP_ENTRY"),
          );
          const rows = await query<RowDataPacket[]>(
            single,
            "SELECT email_normalized FROM users WHERE email_normalized IN (?, ?)",
            [...emails],
          );
          assert.deepEqual(
            rows.map((row) => row.email_normalized),
            [emails[0]],
          );
        } finally {
          await query(
            single,
            "DELETE FROM users WHERE email_normalized IN (?, ?)",
            [...emails],
          );
          await single.end();
        }
      },
    );

    await suite.test(
      "I: protected records survive archival; restrictive keys block direct deletion",
      () =>
        fixture(async (connection) => {
          await assert.rejects(
            connection.query(
              "DELETE FROM lesson_versions WHERE version_number = 1",
            ),
            rejection("ER_ROW_IS_REFERENCED_2"),
          );
          await connection.query("UPDATE lessons SET status = 'ARCHIVED'");
          await connection.query(
            "UPDATE lesson_versions SET status = 'ARCHIVED'",
          );
          await connection.query("UPDATE assignments SET status = 'ARCHIVED'");
          const [rows] = await connection.query<RowDataPacket[]>(
            "SELECT COUNT(*) AS n FROM trial_results",
          );
          assert.equal(rows[0]?.n, "3");
        }),
    );

    await suite.test(
      "Metadata: 18 domain tables and restrictive foreign keys",
      async () => {
        const [tables] = await admin.query<RowDataPacket[]>(`
        SELECT table_name AS name, engine AS storage_engine, table_collation AS table_collation_name
        FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY table_name`);
        assert.deepEqual(
          tables.map((row) => row.name),
          [
            "activity_events",
            "activity_recipients",
            "assignments",
            "auth_sessions",
            "child_access_links",
            "child_profiles",
            "game_templates",
            "learning_goals",
            "learning_sessions",
            "lesson_version_media",
            "lesson_versions",
            "lessons",
            "media_assets",
            "notes",
            "privacy_erasure_jobs",
            "schema_migrations",
            "sensory_profiles",
            "trial_results",
            "users",
          ],
        );
        assert.deepEqual(
          [
            ...new Set(
              tables.map(
                (row) => row.storage_engine + "/" + row.table_collation_name,
              ),
            ),
          ],
          ["InnoDB/utf8mb4_vi_0900_ai_ci"],
        );
        const [foreignKeys] = await admin.query<RowDataPacket[]>(`
        SELECT update_rule AS on_update, delete_rule AS on_delete
        FROM information_schema.referential_constraints WHERE constraint_schema = DATABASE()`);
        assert.equal(foreignKeys.length, 38);
        assert.ok(
          foreignKeys.every((row) =>
            [row.on_update, row.on_delete].every((rule) =>
              ["NO ACTION", "RESTRICT"].includes(rule),
            ),
          ),
        );
      },
    );
  });
});
