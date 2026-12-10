import { Router } from 'express';
import { requireCsrf } from '../../middleware/csrf.js';
import { sendAccessDenial } from '../../middleware/authorize.js';
import { sendApiError } from '../../middleware/error-handler.js';
import { isDatabaseId } from '../../utils/identity.js';
import { readPagination } from '../../utils/pagination.js';
import { ReadinessStorageError } from './guide-readiness.js';

function respond(res, result) {
  if (result.denial) return sendAccessDenial(res, result.denial);
  return res.json({ success: true, data: result.data });
}

function objectBody(body) {
  return body !== null && typeof body === 'object' && !Array.isArray(body);
}

export function createGuideLifecycleRouter(lifecycle) {
  const router = Router({ mergeParams: true });
  router.use(['/submit', '/start-revision', '/history'], (req, res, next) => {
    if (!isDatabaseId(req.params.guideId)) return sendAccessDenial(res, 400);
    return next();
  });

  router.post('/submit', requireCsrf, async (req, res) => {
    const { body } = req;
    const unparsedBody = req.headers['transfer-encoding'] || Number(req.headers['content-length']) > 0;
    if (body === undefined ? unparsedBody : !objectBody(body) || Object.keys(body).length !== 0) {
      return sendApiError(res, 400, 'INVALID_SUBMISSION_BODY', 'Submit with an empty JSON object or no body.');
    }
    try {
      const result = await lifecycle.submit(req.user.id, req.params.guideId);
      if (result.denial === 422) {
        const { errors, warnings } = result.readiness;
        return res.status(422).json({ success: false, error: {
          code: 'GUIDE_NOT_READY', message: 'Complete the blocking readiness checks before submitting.', errors, warnings
        } });
      }
      return respond(res, result);
    } catch (error) {
      if (!(error instanceof ReadinessStorageError)) throw error;
      return sendApiError(res, 503, 'READINESS_UNAVAILABLE', 'PDF storage validation is temporarily unavailable.');
    }
  });

  router.post('/start-revision', requireCsrf, async (req, res) => {
    const { body } = req;
    if (!objectBody(body) || Object.keys(body).length !== 1 || body.acknowledgePublicRemoval !== true) {
      return sendApiError(res, 400, 'PUBLIC_REMOVAL_ACKNOWLEDGEMENT_REQUIRED', 'Set acknowledgePublicRemoval to true.');
    }
    return respond(res, await lifecycle.startRevision(req.user.id, req.params.guideId));
  });

  router.get('/history', async (req, res) => {
    const pagination = readPagination(req.query);
    if (!pagination || Object.keys(req.query).some(key => !['page', 'pageSize'].includes(key))) {
      return sendApiError(res, 400, 'INVALID_LIST_QUERY', 'Provide valid history pagination.');
    }
    return respond(res, await lifecycle.history(req.user, req.params.guideId, pagination));
  });
  return router;
}
