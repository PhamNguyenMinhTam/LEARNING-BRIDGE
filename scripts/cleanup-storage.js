import { readConfig } from '../server/config/env.js';
import { closePool, createPool } from '../server/config/database.js';
import { createResourcesRepository } from '../server/modules/resources/resources.repository.js';
import { createPdfStorage } from '../server/modules/resources/pdf-storage.js';
import { cleanupPdfStorage } from '../server/modules/resources/pdf-cleanup.js';

let pool;
let unlock;
try {
  const args = process.argv.slice(2);
  const apply = args.length === 1 && args[0] === '--apply';
  if (args.length && !apply) throw new Error('Invalid arguments.');
  const storage = createPdfStorage();
  await storage.initialize();
  if (apply) unlock = await storage.acquireMaintenanceLock();
  pool = createPool(readConfig(process.env).db);
  const repository = createResourcesRepository(pool, storage);
  const { staged, final, removed } = await cleanupPdfStorage({ storage, repository, apply });
  console.log(`${apply ? 'Apply' : 'Dry run'}: ${staged.length} aged temporary candidates, ${final.length} unreferenced final candidates, ${removed} deleted.`);
  for (const key of staged) console.log(`Temporary: ${key}.part`);
  for (const key of final) console.log(`Final candidate: ${key}`);
} catch {
  console.error('Storage cleanup did not complete. Check configuration, database access, and the maintenance lock.');
  process.exitCode = 1;
} finally {
  try {
    if (pool) await closePool(pool);
  } catch {
    console.error('Could not close the database pool cleanly.');
    process.exitCode = 1;
  } finally {
    if (unlock) {
      try { await unlock(); } catch {
        console.error('Could not release the storage maintenance lock.');
        process.exitCode = 1;
      }
    }
  }
}
