import { Router } from 'express';
import { anonymousJson } from '../../middleware/anonymous-json.js';
import { requireAuthentication } from '../../middleware/authenticate.js';
import { requireRoles } from '../../middleware/authorize.js';
import { requireCsrf } from '../../middleware/csrf.js';
import { createFeedbackController } from './feedback.controller.js';
import { createFeedbackService } from './feedback.service.js';

export function createPublicFeedbackRouter(repository, { origin, windowMs = 60_000, clientLimit = 5, globalLimit = 60 } = {}) {
  const router = Router();
  const controller = createFeedbackController(createFeedbackService(repository));
  router.post('/bridges/:guideId/feedback', ...anonymousJson({
    origin, windowMs, clientLimit, globalLimit, bodyLimit: '16kb',
    originCode: 'FEEDBACK_ORIGIN_REJECTED', label: 'feedback'
  }), controller.submit);
  return router;
}

export function createAdminFeedbackRouter({ repository, session, authRepository }) {
  const router = Router();
  const controller = createFeedbackController(createFeedbackService(repository));
  router.use(session.requireSecure, session.load, requireAuthentication(authRepository, session.clearCookie),
    requireRoles('admin'));
  router.get('/', controller.list);
  router.get('/:feedbackId', controller.detail);
  router.patch('/:feedbackId/status', requireCsrf, controller.resolve);
  return router;
}
