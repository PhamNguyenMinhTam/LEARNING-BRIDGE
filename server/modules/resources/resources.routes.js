import { Router } from 'express';
import { requireCsrf } from '../../middleware/csrf.js';
import { requireGuideAccess } from '../bridges/bridge-access.js';
import { createResourcesController } from './resources.controller.js';
import { createResourcesService } from './resources.service.js';
import { createPdfUpload } from './pdf-upload.js';

export function createResourcesRouter({ repository, bridgesRepository, pdf }) {
  const router = Router({ mergeParams: true });
  const readGuide = requireGuideAccess(bridgesRepository, 'readInternal');
  const controller = createResourcesController(createResourcesService(repository));

  router.get('/', readGuide, controller.list);
  router.get('/:resourceId', readGuide, controller.detail);
  router.post('/', requireCsrf, controller.create);
  if (pdf) router.post('/pdf', requireCsrf, requireGuideAccess(bridgesRepository, 'edit'),
    createPdfUpload({ ...pdf, repository }));
  router.patch('/:resourceId', requireCsrf, controller.update);
  router.delete('/:resourceId', requireCsrf, controller.remove);
  return router;
}
