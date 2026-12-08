import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createSessionAccess } from '../../config/session.js';
import { requireAuthentication } from '../../middleware/authenticate.js';
import { requireCsrf } from '../../middleware/csrf.js';
import { sendApiError } from '../../middleware/error-handler.js';
import { csrf, login, logout, me } from './auth.controller.js';

function throttle(windowMs, limit) {
  return rateLimit({
    windowMs, limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler(_req, res) {
      sendApiError(res, 429, 'RATE_LIMITED', 'Too many attempts. Try again later.');
    }
  });
}

export function createAuthRouter({ repository, store, config }) {
  const router = Router();
  const session = createSessionAccess(store, config);

  if (config.secure) {
    router.use((req, res, next) => {
      if (req.secure) return next();
      return sendApiError(res, 403, 'HTTPS_REQUIRED', 'Authentication requires HTTPS.');
    });
  }
  router.get('/csrf', throttle(15 * 60_000, 60), session.load, csrf);
  router.post('/login', throttle(config.loginWindowMs, config.loginMaxAttempts),
    session.load, requireCsrf, login(repository));
  router.get('/me', session.load, requireAuthentication(repository, session.clearCookie), me);
  router.post('/logout', session.load, requireCsrf, logout(session.clearCookie));
  return router;
}
