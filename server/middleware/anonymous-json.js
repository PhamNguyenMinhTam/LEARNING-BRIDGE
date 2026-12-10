import { createHmac, randomBytes } from 'node:crypto';
import { json } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { sendApiError } from './error-handler.js';

export function anonymousJson({ origin, windowMs, clientLimit, globalLimit, bodyLimit, originCode, label }) {
  const secret = randomBytes(32);
  function limiter(limit, keyGenerator) {
    return rateLimit({ windowMs, limit, keyGenerator, legacyHeaders: false, standardHeaders: false,
      handler(_req, res) {
        sendApiError(res, 429, 'RATE_LIMITED', 'Too many ' + label + ' submissions. Try again later.');
      }
    });
  }
  function sameOrigin(req, res, next) {
    const submittedOrigin = req.get('Origin');
    if (req.get('Sec-Fetch-Site') === 'cross-site' ||
      (submittedOrigin !== undefined && submittedOrigin !== origin)) {
      return sendApiError(res, 403, originCode, 'Submit ' + label + ' from the application origin.');
    }
    return next();
  }
  function requireJson(req, res, next) {
    if (!req.is('application/json')) return sendApiError(res, 415, 'JSON_REQUIRED', 'Submit ' + label + ' as application/json.');
    return next();
  }
  // The global limit bounds the number of distinct client keys added per window.
  return [sameOrigin, limiter(globalLimit, () => 'all'),
    limiter(clientLimit, req => createHmac('sha256', secret).update(ipKeyGenerator(req.ip)).digest('hex')),
    requireJson, json({ limit: bodyLimit, inflate: false })];
}
