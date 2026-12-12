import type { Pool, PoolConnection } from "mysql2/promise";
import { acquireConnection } from "./pool.js";

export async function inTransaction<T>(
  pool: Pool,
  operation: (connection: PoolConnection) => Promise<T>,
): Promise<T> {
  const connection = await acquireConnection(pool);
  try {
    await connection.beginTransaction();
    try {
      const result = await operation(connection);
      await connection.commit();
      return result;
    } catch (error) {
      try {
        await connection.rollback();
      } catch {
        connection.destroy();
      }
      throw error;
    }
  } finally {
    connection.release();
  }
}
