import { randomBytes, timingSafeEqual } from 'node:crypto';
import { sendApiError } from './error-handler.js';

const tokenFormat = /^[a-f0-9]{64}$/;

export function rotateCsrfToken(session) {
  session.csrfToken = randomBytes(32).toString('hex');
  return session.csrfToken;
}

export function requireCsrf(req, res, next) {
  const supplied = req.get('X-CSRF-Token');
  const expected = req.session?.csrfToken;
  if (supplied?.length === 64 && expected?.length === 64
    && tokenFormat.test(supplied) && tokenFormat.test(expected)
    && timingSafeEqual(Buffer.from(supplied, 'hex'), Buffer.from(expected, 'hex'))) {
    return next();
  }
  return sendApiError(res, 403, 'INVALID_CSRF_TOKEN', 'A valid CSRF token is required.');
}
