import { Router } from 'express';
import { requireAuthentication } from '../../middleware/authenticate.js';
import { requireRoles } from '../../middleware/authorize.js';
import { requireCsrf } from '../../middleware/csrf.js';
import { createBridgesController } from './bridges.controller.js';

export function createBridgesRouter({ session, authRepository, repository }) {
  const router = Router();
  const controller = createBridgesController(repository);
  router.use(session.requireSecure, session.load, requireAuthentication(authRepository, session.clearCookie),
    requireRoles('instructor'));

  router.post('/', requireCsrf, controller.create);
  router.get('/', controller.list);
  router.get('/:guideId', controller.detail);
  router.patch('/:guideId', requireCsrf, controller.update);
  router.post('/:guideId/requirements', requireCsrf, controller.createRequirement);
  router.put('/:guideId/requirements/order', requireCsrf, controller.reorderRequirements);
  router.patch('/:guideId/requirements/:requirementId', requireCsrf, controller.updateRequirement);
  router.delete('/:guideId/requirements/:requirementId', requireCsrf, controller.deleteRequirement);
  return router;
}
