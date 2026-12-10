export async function writeTransaction(pool, write, beforeCommit) {
  const connection = await pool.getConnection();
  let discard = false;
  try {
    await connection.beginTransaction();
    const result = await write(connection);
    if (result.denial) await connection.rollback();
    else {
      beforeCommit?.();
      await connection.commit();
    }
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch {
      discard = true;
    }
    throw error;
  } finally {
    if (discard) connection.destroy();
    else connection.release();
  }
}
