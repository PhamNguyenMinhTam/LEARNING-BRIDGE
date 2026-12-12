import {
  createPool,
  type Pool,
  type PoolConnection,
  type PoolOptions,
} from "mysql2/promise";

export function createDatabasePool(options: PoolOptions) {
  return createPool({ ...options, multipleStatements: false });
}

export async function acquireConnection(pool: Pool): Promise<PoolConnection> {
  const connection = await pool.getConnection();
  try {
    await initializeSession(connection);
    return connection;
  } catch (error) {
    connection.destroy();
    throw error;
  }
}

export async function initializeSession(
  connection: Pick<PoolConnection, "query">,
) {
  await connection.query(
    "SET SESSION time_zone = '+00:00', SESSION sql_mode = 'STRICT_ALL_TABLES,ONLY_FULL_GROUP_BY,NO_ENGINE_SUBSTITUTION,NO_ZERO_DATE,NO_ZERO_IN_DATE,ERROR_FOR_DIVISION_BY_ZERO'",
  );
}
