import { bridgeAccessDenial } from './bridge-policy.js';
import { createBridgesRepository } from './bridges.repository.js';

export async function readOwnedGuideSnapshot(pool, actor, guideId, read) {
  const connection = await pool.getConnection();
  let started = false;
  let reusable = false;
  try {
    await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await connection.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
    started = true;
    const guide = await createBridgesRepository(connection).findAuthorizationGuide(guideId);
    const denial = bridgeAccessDenial('readInternal', actor, guide);
    const result = denial ? { denial } : await read(connection, { id: guide.id, status: guide.status });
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
