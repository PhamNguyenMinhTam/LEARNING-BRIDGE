import { Router } from 'express';
import { requireCsrf } from '../../middleware/csrf.js';
import { requireGuideAccess } from '../bridges/bridge-access.js';
import { createResourcesController } from './resources.controller.js';
import { createResourcesService } from './resources.service.js';

export function createResourcesRouter({ repository, bridgesRepository }) {
  const router = Router({ mergeParams: true });
  const readGuide = requireGuideAccess(bridgesRepository, 'readInternal');
  const controller = createResourcesController(createResourcesService(repository));

  router.get('/', readGuide, controller.list);
  router.get('/:resourceId', readGuide, controller.detail);
  router.post('/', requireCsrf, controller.create);
  router.patch('/:resourceId', requireCsrf, controller.update);
  router.delete('/:resourceId', requireCsrf, controller.remove);
  return router;
}
