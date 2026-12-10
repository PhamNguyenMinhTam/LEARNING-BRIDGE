import { Router } from 'express';
import { requireAuthentication } from '../../middleware/authenticate.js';
import { requireRoles, sendAccessDenial } from '../../middleware/authorize.js';
import { anonymousJson } from '../../middleware/anonymous-json.js';
import { sendApiError } from '../../middleware/error-handler.js';
import { createPilotService } from './pilot.service.js';
import { readPilotEvent, readPilotFilters } from './pilot.validation.js';

export function createPublicPilotRouter(repository, {
  enabled = false, origin, windowMs = 60_000, clientLimit = 30, globalLimit = 300
} = {}) {
  const router = Router();
  const service = createPilotService(repository);
  router.post('/pilot-events', (_req, res, next) => {
    if (!enabled) return sendApiError(res, 503, 'PILOT_COLLECTION_DISABLED', 'Pilot event collection is disabled.');
    return next();
  }, ...anonymousJson({ origin, windowMs, clientLimit, globalLimit, bodyLimit: '2kb',
    originCode: 'PILOT_ORIGIN_REJECTED', label: 'pilot event' }), async (req, res) => {
    const input = readPilotEvent(req.body);
    if (!input) return sendApiError(res, 400, 'INVALID_PILOT_EVENT', 'Provide a valid event type and guide/resource identifiers.');
    const result = await service.record(input);
    if (result.denial) return sendAccessDenial(res, result.denial);
    return res.status(201).json({ success: true, data: { accepted: true } });
  });
  return router;
}

export function createAdminPilotRouter({ repository, session, authRepository }) {
  const router = Router();
  const service = createPilotService(repository);
  router.use(session.requireSecure, session.load, requireAuthentication(authRepository, session.clearCookie),
    requireRoles('admin'));
  function invalidFilters(res) {
    return sendApiError(res, 400, 'INVALID_PILOT_FILTERS', 'Provide valid UTC dates spanning at most 90 days and valid filters.');
  }
  router.get('/summary', async (req, res) => {
    const input = readPilotFilters(req.query, true);
    if (!input) return invalidFilters(res);
    return res.type('application/json').end(JSON.stringify({ success: true, data: await service.summary(input) }));
  });
  router.get('/export.csv', async (req, res) => {
    const input = readPilotFilters(req.query, false);
    if (!input) return invalidFilters(res);
    const csv = await service.export(input);
    if (csv === null) return sendApiError(res, 422, 'PILOT_EXPORT_TOO_LARGE', 'Narrow the date range or filter by guide or event type.');
    res.attachment('pilot-reported-events.csv');
    return res.set('Content-Type', 'text/csv; charset=utf-8').end(csv);
  });
  return router;
}
