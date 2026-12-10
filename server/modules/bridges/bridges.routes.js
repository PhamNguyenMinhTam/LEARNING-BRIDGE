import { Router } from 'express';
import { requireAuthentication } from '../../middleware/authenticate.js';
import { requireRoles } from '../../middleware/authorize.js';
import { requireCsrf } from '../../middleware/csrf.js';
import { createResourcesRouter } from '../resources/resources.routes.js';
import { createBridgesController } from './bridges.controller.js';
import { createCoverageRouter } from './coverage.routes.js';
import { createStudyPlansRouter } from './study-plans.routes.js';
import { createSelfCheckRouter } from './self-check.routes.js';
import { createGuideLifecycleRouter } from './guide-lifecycle.routes.js';

export function createBridgesRouter({ session, authRepository, repository, resourcesRepository,
  coverageRepository, studyPlansRepository, selfCheck, lifecycle, pdf }) {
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
  if (resourcesRepository) {
    router.use('/:guideId/resources', createResourcesRouter({
      repository: resourcesRepository, bridgesRepository: repository, pdf
    }));
  }
  if (coverageRepository) router.use('/:guideId', createCoverageRouter(coverageRepository));
  if (studyPlansRepository) router.use('/:guideId', createStudyPlansRouter(studyPlansRepository));
  if (selfCheck) router.use('/:guideId', createSelfCheckRouter(selfCheck));
  if (lifecycle) router.use('/:guideId', createGuideLifecycleRouter(lifecycle));
  return router;
}
