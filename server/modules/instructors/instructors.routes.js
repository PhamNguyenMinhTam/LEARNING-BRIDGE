import { Router } from 'express';
import { requireAuthentication } from '../../middleware/authenticate.js';
import { requireRoles } from '../../middleware/authorize.js';
import { requireCsrf } from '../../middleware/csrf.js';
import { createInstructorsController } from './instructors.controller.js';
import { createInstructorsService } from './instructors.service.js';

export function createInstructorsRouter({ session, authRepository, repository }) {
  const router = Router();
  const controller = createInstructorsController(createInstructorsService(repository));

  router.use(session.requireSecure, session.load, requireAuthentication(authRepository, session.clearCookie),
    requireRoles('admin'));
  router.get('/', controller.list);
  router.get('/:id', controller.detail);
  router.post('/', requireCsrf, controller.create);
  router.patch('/:id/status', requireCsrf, controller.updateStatus);
  router.patch('/:id', requireCsrf, controller.updateName);
  return router;
}
