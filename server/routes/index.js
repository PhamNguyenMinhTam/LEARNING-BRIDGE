import { Router } from 'express';
import { createHealthRouter } from './health.routes.js';
import { createAuthRouter } from '../modules/auth/auth.routes.js';

export function createApiRouter({ checkDatabase, auth }) {
  const router = Router();
  router.use(createHealthRouter({ checkDatabase }));
  if (auth) router.use('/auth', createAuthRouter(auth));
  return router;
}
