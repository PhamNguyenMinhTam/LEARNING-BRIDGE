import { Router } from 'express';
import { createHealthRouter } from './health.routes.js';
import { createAuthRouter } from '../modules/auth/auth.routes.js';
import { createSessionAccess } from '../config/session.js';
import { createInstructorsRouter } from '../modules/instructors/instructors.routes.js';

export function createApiRouter({ checkDatabase, auth, instructorsRepository }) {
  const router = Router();
  router.use(createHealthRouter({ checkDatabase }));
  if (auth) {
    const session = createSessionAccess(auth.store, auth.config);
    router.use('/auth', createAuthRouter({ repository: auth.repository, config: auth.config, session }));
    if (instructorsRepository) {
      router.use('/instructors', createInstructorsRouter({
        session, authRepository: auth.repository, repository: instructorsRepository
      }));
    }
  }
  return router;
}
