import type { ExecuteValues, Pool, QueryResult } from "mysql2/promise";
import { acquireConnection } from "./pool.js";

export async function query<T extends QueryResult>(
  pool: Pool,
  sql: string,
  parameters: ExecuteValues = [],
): Promise<T> {
  const connection = await acquireConnection(pool);
  try {
    const [rows] = await connection.execute<T>(sql, parameters);
    return rows;
  } finally {
    connection.release();
  }
}
