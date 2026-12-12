import mysql from 'mysql2/promise';

const connectTimeoutMs = 2000;
const probeTimeoutMs = 3000;

export function createPool({ host, port, user, password, database, connectionLimit }, { ssl } = {}) {
  return mysql.createPool({
    host, port, user, password, database, connectionLimit, ssl,
    charset: 'utf8mb4',
    timezone: 'Z',
    connectTimeout: connectTimeoutMs,
    waitForConnections: false,
    multipleStatements: false,
    flags: '-LOCAL_FILES'
  });
}

export async function checkDatabase(pool) {
  let connection;
  let expired = false;
  let timer;

  const probe = async () => {
    const acquired = await pool.getConnection();
    if (expired) {
      // The HTTP request may already be over when a late connection arrives.
      acquired.destroy();
      return;
    }
    connection = acquired;

    // The driver timezone controls conversion; the SQL session controls server-side time.
    await connection.query("SET SESSION time_zone = '+00:00'");
    await connection.query('SELECT 1');
  };

  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      expired = true;
      connection?.destroy();
      reject(Object.assign(new Error('Database probe timed out.'), { code: 'DB_PROBE_TIMEOUT' }));
    }, probeTimeoutMs);
  });

  try {
    await Promise.race([probe(), deadline]);
  } finally {
    clearTimeout(timer);
    if (connection && !expired) connection.release();
  }
}

export function closePool(pool) {
  return pool.end();
}
