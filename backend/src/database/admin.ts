import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import {
  createConnection,
  type Connection,
  type RowDataPacket,
} from "mysql2/promise";
import { databaseOptions } from "../config/database.js";
import { initializeSession } from "./pool.js";

const migrationsDirectory = new URL(
  "../../../database/migrations/",
  import.meta.url,
);

export async function loadMigrations(directory = migrationsDirectory) {
  const filenames = (await readdir(directory))
    .filter((name) => name.endsWith(".sql"))
    .sort();
  if (
    !filenames.length ||
    filenames.some(
      (name, index) =>
        !name.startsWith(String(index + 1).padStart(3, "0") + "_") ||
        !/^\d{3}_[a-z_]+\.sql$/.test(name),
    )
  ) {
    throw new Error("Expected sequential, three-digit migration filenames.");
  }
  return Promise.all(
    filenames.map(async (filename) => {
      // Hash logical file contents consistently across Git's LF and CRLF checkouts.
      const sql = (
        await readFile(new URL(filename, directory), "utf8")
      ).replaceAll("\r\n", "\n");
      return {
        version: Number(filename.slice(0, 3)),
        filename,
        sql,
        checksum: createHash("sha256").update(sql).digest("hex"),
      };
    }),
  );
}

export async function withDatabaseLock<T>(
  connection: Connection,
  name: string,
  operation: () => Promise<T>,
) {
  const [rows] = await connection.execute<RowDataPacket[]>(
    "SELECT GET_LOCK(?, 10) AS acquired",
    [name],
  );
  if (String(rows[0]?.acquired) !== "1")
    throw new Error("Could not acquire database lock.");
  const result = await operation().catch(async (error: unknown) => {
    await connection
      .execute("SELECT RELEASE_LOCK(?)", [name])
      .catch(() => undefined);
    throw error;
  });
  await connection.execute("SELECT RELEASE_LOCK(?)", [name]);
  return result;
}

function assertTarget(database: string, mode = "development") {
  if (
    !["mindora_dev", "mindora_test"].includes(database) ||
    !["development", "test"].includes(mode) ||
    (mode === "test" && database !== "mindora_test")
  ) {
    throw new Error(
      "Database commands require an approved development or test target.",
    );
  }
}

export async function verifyTarget(
  connection: Connection,
  database: string,
  mode: string | undefined,
) {
  assertTarget(database, mode);
  const [rows] = await connection.query<RowDataPacket[]>(
    "SELECT DATABASE() AS active_database, VERSION() AS server_version, @@version_comment AS edition",
  );
  const row = rows[0];
  if (
    row?.active_database !== database ||
    !/^8\.4\./.test(row.server_version) ||
    !/^MySQL\b/.test(row.edition)
  ) {
    throw new Error("Expected the selected MINDORA database on MySQL 8.4.");
  }
  return row.server_version as string;
}

export async function withAdmin<T>(
  source: NodeJS.ProcessEnv,
  operation: (connection: Connection, database: string) => Promise<T>,
) {
  const options = databaseOptions(source, "DB_MIGRATION");
  const database = options.database!;
  assertTarget(database, source.NODE_ENV);
  if (!["127.0.0.1", "::1", "localhost"].includes(options.host ?? "")) {
    throw new Error(
      "Database administration commands require a localhost server.",
    );
  }
  const connection = await createConnection({
    ...options,
    multipleStatements: true,
  });
  try {
    await initializeSession(connection);
    await verifyTarget(connection, database, source.NODE_ENV);
    return await operation(connection, database);
  } finally {
    await connection.end();
  }
}

type Migration = Awaited<ReturnType<typeof loadMigrations>>[number];
interface AppliedMigration extends RowDataPacket {
  version: number;
  filename: string;
  checksum: string;
  state: "applying" | "applied" | "failed";
}

export async function runMigrations(
  connection: Connection,
  database: string,
  apply: boolean,
  directory?: URL,
) {
  const migrations = await loadMigrations(directory);
  return withDatabaseLock(connection, database + ":migrations", async () => {
    if (apply)
      await connection.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version SMALLINT UNSIGNED PRIMARY KEY,
        filename VARCHAR(128) COLLATE utf8mb4_0900_bin NOT NULL UNIQUE,
        checksum CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        state ENUM('applying','applied','failed') NOT NULL,
        applied_at DATETIME(6) NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_vi_0900_ai_ci
    `);
    const [exists] = await connection.query<RowDataPacket[]>(
      "SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'schema_migrations'",
    );
    const [history] = exists.length
      ? await connection.query<AppliedMigration[]>(
          "SELECT version, filename, checksum, state FROM schema_migrations ORDER BY version",
        )
      : [[]];
    const filesByVersion = new Map(
      migrations.map((migration) => [migration.version, migration]),
    );
    const recorded = new Map(history.map((row) => [row.version, row.state]));
    for (const row of history) {
      const migration = filesByVersion.get(row.version);
      if (
        !migration ||
        migration.filename !== row.filename ||
        migration.checksum !== row.checksum
      ) {
        throw new Error(
          "Migration file or checksum mismatch for " + row.filename,
        );
      }
      if (apply && row.state !== "applied") {
        throw new Error(
          row.filename +
            " is " +
            row.state +
            ". See the migration recovery guide.",
        );
      }
    }
    if (apply) {
      for (const migration of migrations) {
        if (recorded.has(migration.version)) continue;
        await applyMigration(connection, migration);
        recorded.set(migration.version, "applied");
      }
    }
    return migrations.map(({ version, filename }) => ({
      version,
      filename,
      status: recorded.get(version) ?? "pending",
    }));
  });
}

async function applyMigration(connection: Connection, migration: Migration) {
  const { version, filename, checksum, sql } = migration;
  await connection.execute(
    "INSERT INTO schema_migrations (version, filename, checksum, state) VALUES (?, ?, ?, 'applying')",
    [version, filename, checksum],
  );
  try {
    await connection.query(sql);
    await connection.execute(
      "UPDATE schema_migrations SET state = 'applied', applied_at = CURRENT_TIMESTAMP(6) WHERE version = ?",
      [version],
    );
  } catch (error) {
    // If the connection was lost, the durable applying row still blocks unattended reexecution.
    await connection
      .execute(
        "UPDATE schema_migrations SET state = 'failed' WHERE version = ?",
        [version],
      )
      .catch(() => undefined);
    const code = (error as { code?: string }).code ?? "UNKNOWN";
    throw new Error(
      filename + " failed (" + code + "). See the migration recovery guide.",
    );
  }
}
