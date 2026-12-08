import { Router } from 'express';
import { createHealthRouter } from './health.routes.js';

export function createApiRouter({ checkDatabase }) {
  const router = Router();
  router.use(createHealthRouter({ checkDatabase }));
  return router;
}
