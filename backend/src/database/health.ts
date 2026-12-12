import type { Pool } from "mysql2/promise";
import { acquireConnection } from "./pool.js";

export async function checkDatabase(pool: Pool) {
  const connection = await acquireConnection(pool);
  try {
    await connection.query({ sql: "SELECT 1", timeout: 2000 });
  } finally {
    connection.release();
  }
}
