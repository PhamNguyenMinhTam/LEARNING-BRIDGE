import { Router } from 'express';
import { createDiscoveryController } from './discovery.controller.js';
import { createDiscoveryService } from './discovery.service.js';

export function createDiscoveryRouter(repository) {
  const router = Router();
  const controller = createDiscoveryController(createDiscoveryService(repository));
  router.get('/subjects', controller.subjects);
  router.get('/subjects/:subjectId/lessons', controller.lessons);
  router.get('/bridges', controller.guides);
  router.get('/bridges/:guideId', controller.detail);
  return router;
}
