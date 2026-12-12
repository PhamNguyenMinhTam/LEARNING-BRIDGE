import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { createApp } from './app.js';
import { ConfigError, readConfig } from './config/env.js';
import { checkDatabase, closePool, createPool } from './config/database.js';
import { createMysqlSessionStore, scheduleExpiredSessionCleanup } from './config/session.js';
import { createAuthRepository } from './modules/auth/auth.repository.js';
import { createInstructorsRepository } from './modules/instructors/instructors.repository.js';
import { createReviewsRepository } from './modules/reviews/reviews.repository.js';
import { createDiscoveryRepository } from './modules/discovery/discovery.repository.js';
import { createFeedbackRepository } from './modules/feedback/feedback.repository.js';
import { createPilotRepository } from './modules/pilot/pilot.repository.js';
import { createBridgesRepository } from './modules/bridges/bridges.repository.js';
import { createCoverageRepository } from './modules/bridges/coverage.repository.js';
import { createStudyPlansRepository } from './modules/bridges/study-plans.repository.js';
import { createSelfCheckRepository } from './modules/bridges/self-check.repository.js';
import { createGuidePreviewRepository } from './modules/bridges/guide-preview.repository.js';
import { createGuideLifecycleRepository } from './modules/bridges/guide-lifecycle.repository.js';
import { createResourcesRepository } from './modules/resources/resources.repository.js';
import { createPdfStorage } from './modules/resources/pdf-storage.js';
import { createLessonsRepository } from './modules/lessons/lessons.repository.js';
import { createSubjectsRepository } from './modules/subjects/subjects.repository.js';

let pool;
let store;
let storage;
let unlockStorage;
let stopSessionCleanup;
let server;
let shuttingDown = false;

async function shutdown(exitCode) {
  if (shuttingDown) return;
  shuttingDown = true;
  const uploadsDrained = storage?.stopUploads();
  process.exitCode = exitCode;

  const hardDeadline = setTimeout(() => {
    console.error('Shutdown did not complete in time.');
    process.exit(1);
  }, 8000);
  hardDeadline.unref();

  try {
    if (server?.listening) {
      const drainDeadline = setTimeout(() => server.closeAllConnections(), 5000);
      try {
        await new Promise((resolve, reject) => {
          server.close(error => error ? reject(error) : resolve());
        });
      } finally {
        clearTimeout(drainDeadline);
      }
    }
  } catch {
    console.error('Could not close the HTTP listener cleanly.');
    process.exitCode = 1;
  } finally {
    stopSessionCleanup?.();
    try {
      if (store) await store.close();
    } catch {
      console.error('Could not stop the session store cleanly.');
      process.exitCode = 1;
    }
    try {
      await uploadsDrained;
      if (pool) await closePool(pool);
    } catch {
      console.error('Could not close the database pool cleanly.');
      process.exitCode = 1;
    } finally {
      try { if (unlockStorage) await unlockStorage(); } catch {
        console.error('Could not release the PDF storage maintenance lock.');
        process.exitCode = 1;
      }
      clearTimeout(hardDeadline);
    }
  }
}

function databaseStartupMessage(code) {
  switch (code) {
    case 'ECONNREFUSED': return 'MySQL connection refused. Check that MySQL is running and verify DB_HOST and DB_PORT.';
    case 'ER_ACCESS_DENIED_ERROR': return 'MySQL access denied. Check the configured account and its password.';
    case 'ER_BAD_DB_ERROR': return 'MySQL database not found. Set DB_NAME to an existing database.';
    case 'ER_DBACCESS_DENIED_ERROR': return 'MySQL denied access to the configured database. Check the account privileges.';
    case 'DB_PROBE_TIMEOUT':
    case 'ETIMEDOUT': return 'MySQL connectivity check timed out.';
    default: return 'MySQL connectivity check failed. Check the local configuration and server availability.';
  }
}

process.on('SIGINT', () => { void shutdown(0); });
process.on('SIGTERM', () => { void shutdown(0); });

try {
  const config = readConfig(process.env);
  const demo = process.env.LOCAL_DEMO === 'true';
  if (demo && (config.mode !== 'development' || config.host !== '127.0.0.1' ||
    config.db.host !== '127.0.0.1' || config.db.database !== 'learning_bridge_frontend_demo')) {
    throw new ConfigError('Local demo requires the dedicated database and loopback address.');
  }
  pool = createPool(config.db, demo ? { ssl: { rejectUnauthorized: false } } : {});
  try {
    await checkDatabase(pool);
  } catch (error) {
    if (!shuttingDown) {
      console.error(databaseStartupMessage(error.code));
      await shutdown(1);
    }
  }

  if (!shuttingDown) {
    storage = demo ? createPdfStorage(fileURLToPath(new URL('../.local-demo/storage/', import.meta.url))) : createPdfStorage();
    await storage.initialize();
    const unlock = await storage.acquireMaintenanceLock();
    if (shuttingDown) {
      await unlock();
    } else {
      unlockStorage = unlock;
    }
  }
  if (!shuttingDown) {
    store = createMysqlSessionStore(pool, config.auth.maxAgeMs);
    await store.onReady();
  }
  if (!shuttingDown) {
    stopSessionCleanup = scheduleExpiredSessionCleanup(pool);
    server = createServer(createApp({
      checkDatabase: () => checkDatabase(pool),
      trustProxy: config.trustProxy,
      instructorsRepository: createInstructorsRepository(pool),
      reviewsRepository: createReviewsRepository(pool, storage.checkStoredPdf),
      discoveryRepository: createDiscoveryRepository(pool),
      feedbackRepository: createFeedbackRepository(pool),
      feedbackConfig: config.feedback,
      pilotRepository: createPilotRepository(pool),
      pilotConfig: config.pilot,
      authoring: {
        bridgesRepository: createBridgesRepository(pool),
        coverageRepository: createCoverageRepository(pool),
        studyPlansRepository: createStudyPlansRepository(pool),
        lifecycle: createGuideLifecycleRepository(pool, storage.checkStoredPdf),
        selfCheck: {
          questions: createSelfCheckRepository(pool),
          preview: createGuidePreviewRepository(pool),
          checkPdf: storage.checkStoredPdf
        },
        resourcesRepository: createResourcesRepository(pool, storage),
        pdf: { storage, maxBytes: config.pdfMaxBytes },
        lessonsRepository: createLessonsRepository(pool),
        subjectsRepository: createSubjectsRepository(pool)
      },
      auth: { store, repository: createAuthRepository(pool), config: config.auth }
    }));
    const listening = once(server, 'listening');
    server.listen(config.port, config.host);
    await listening;
    if (shuttingDown) {
      server.close();
    } else {
      server.on('error', () => {
        console.error('HTTP listener failed.');
        void shutdown(1);
      });
      const { address, port, family } = server.address();
      const host = family === 'IPv6' ? `[${address}]` : address;
      console.log(`Learning Bridge listening at http://${host}:${port}`);
    }
  }
} catch (error) {
  if (!shuttingDown) {
    const message = error instanceof ConfigError
      ? error.message
      : error.code === 'EADDRINUSE'
        ? 'The configured HTTP address is already in use.'
        : 'The application could not start.';
    console.error(message);
    await shutdown(1);
  }
}
