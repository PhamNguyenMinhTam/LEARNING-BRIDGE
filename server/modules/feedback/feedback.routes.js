import { createHmac, randomBytes } from 'node:crypto';
import { Router, json } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { requireAuthentication } from '../../middleware/authenticate.js';
import { requireRoles } from '../../middleware/authorize.js';
import { requireCsrf } from '../../middleware/csrf.js';
import { sendApiError } from '../../middleware/error-handler.js';
import { createFeedbackController } from './feedback.controller.js';
import { createFeedbackService } from './feedback.service.js';

export function createPublicFeedbackRouter(repository, { origin, windowMs = 60_000, clientLimit = 5, globalLimit = 60 } = {}) {
  const router = Router();
  const controller = createFeedbackController(createFeedbackService(repository));
  const secret = randomBytes(32);
  function limiter(limit, keyGenerator) {
    return rateLimit({ windowMs, limit, keyGenerator, legacyHeaders: false, standardHeaders: false,
      handler(_req, res) {
        sendApiError(res, 429, 'RATE_LIMITED', 'Too many feedback submissions. Try again later.');
      }
    });
  }
  function sameOrigin(req, res, next) {
    const submittedOrigin = req.get('Origin');
    if (req.get('Sec-Fetch-Site') === 'cross-site' ||
      (submittedOrigin !== undefined && submittedOrigin !== origin)) {
      return sendApiError(res, 403, 'FEEDBACK_ORIGIN_REJECTED', 'Feedback must be submitted from the application origin.');
    }
    return next();
  }
  function requireJson(req, res, next) {
    if (!req.is('application/json')) return sendApiError(res, 415, 'JSON_REQUIRED', 'Submit feedback as application/json.');
    return next();
  }

  // The global limit runs first to bound the number of distinct client keys stored per window.
  router.post('/bridges/:guideId/feedback', sameOrigin, limiter(globalLimit, () => 'all-feedback'),
    limiter(clientLimit, req => createHmac('sha256', secret).update(ipKeyGenerator(req.ip)).digest('hex')),
    requireJson, json({ limit: '16kb', inflate: false }), controller.submit);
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
