export async function readSnapshot(pool, read) {
  const connection = await pool.getConnection();
  let started = false;
  let reusable = false;
  try {
    await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await connection.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
    started = true;
    const result = await read(connection);
    await connection.commit();
    reusable = true;
    return result;
  } catch (error) {
    if (started) {
      try {
        await connection.rollback();
        reusable = true;
      } catch {
        // Discard an uncertain connection.
      }
    }
    throw error;
  } finally {
    if (reusable) connection.release();
    else connection.destroy();
  }
}
