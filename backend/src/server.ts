import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { databaseOptions } from "./config/database.js";
import { readEnv } from "./config/env.js";
import { checkDatabase } from "./database/health.js";
import { createDatabasePool } from "./database/pool.js";

config({
  path: fileURLToPath(new URL("../.env", import.meta.url)),
  quiet: true,
});
const environment = readEnv();
const pool =
  environment.mode === "production" || process.env.DB_PASSWORD !== undefined
    ? createDatabasePool(databaseOptions(process.env))
    : undefined;

const server = createApp(
  environment,
  pool && (() => checkDatabase(pool)),
  pool,
).listen(environment.port, "localhost", () => {
  console.info(
    `MINDORA API listening at http://localhost:${environment.port}/api/v1`,
  );
});

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  const deadline = setTimeout(() => server.closeAllConnections(), 5000);
  deadline.unref();
  try {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  } catch {
    process.exitCode = 1;
    console.error("HTTP shutdown failed.");
  } finally {
    clearTimeout(deadline);
    try {
      await pool?.end();
    } catch {
      process.exitCode = 1;
      console.error("Database shutdown failed.");
    }
  }
}
process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
