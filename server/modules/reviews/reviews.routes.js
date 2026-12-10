import { Router } from 'express';
import { requireAuthentication } from '../../middleware/authenticate.js';
import { requireRoles, sendAccessDenial } from '../../middleware/authorize.js';
import { requireCsrf } from '../../middleware/csrf.js';
import { sendApiError } from '../../middleware/error-handler.js';
import { isDatabaseId } from '../../utils/identity.js';
import { ReadinessStorageError } from '../bridges/guide-readiness.js';
import { readReviewHistory, readReviewList, readReviewReason } from './reviews.validation.js';

function respond(res, result) {
  if (result.invalidInput) {
    return sendApiError(res, 400, 'INVALID_APPROVAL', 'Provide all confirmations and valid subject-matter review details.');
  }
  if (result.denial === 422) {
    const { errors, warnings } = result.readiness;
    return res.status(422).json({ success: false, error: {
      code: 'GUIDE_NOT_READY', message: 'Resolve the blocking readiness checks before publishing.', errors, warnings
    } });
  }
  if (result.denial) return sendAccessDenial(res, result.denial);
  return res.json({ success: true, data: result.data });
}

async function withReadinessResponse(res, operation) {
  try {
    return respond(res, await operation());
  } catch (error) {
    if (!(error instanceof ReadinessStorageError)) throw error;
    return sendApiError(res, 503, 'READINESS_UNAVAILABLE', 'PDF storage validation is temporarily unavailable.');
  }
}

export function createReviewsRouter({ session, authRepository, repository }) {
  const router = Router();
  router.use(session.requireSecure, session.load, requireAuthentication(authRepository, session.clearCookie),
    requireRoles('admin'));
  router.param('guideId', (req, res, next, id) => {
    if (!isDatabaseId(id)) return sendAccessDenial(res, 400);
    return next();
  });

  router.get('/', async (req, res) => {
    const query = readReviewList(req.query);
    if (!query) return sendApiError(res, 400, 'INVALID_LIST_QUERY', 'Provide valid review filters and pagination.');
    return respond(res, await repository.list(query));
  });

  router.get('/:guideId', (req, res) =>
    withReadinessResponse(res, () => repository.detail(req.user, req.params.guideId)));

  router.get('/:guideId/history', async (req, res) => {
    const pagination = readReviewHistory(req.query);
    if (!pagination) return sendApiError(res, 400, 'INVALID_LIST_QUERY', 'Provide valid history pagination.');
    return respond(res, await repository.history(req.user, req.params.guideId, pagination));
  });

  router.post('/:guideId/approve', requireCsrf, (req, res) =>
    withReadinessResponse(res, () => repository.approve(req.user.id, req.params.guideId, req.body)));

  for (const [path, action] of [['request-changes', 'requestChanges'], ['hide', 'hide'], ['return-to-draft', 'returnToDraft']]) {
    router.post('/:guideId/' + path, requireCsrf, async (req, res) => {
      const input = readReviewReason(req.body);
      if (!input) return sendApiError(res, 400, 'INVALID_REVIEW_REASON', 'Provide a nonblank review reason of at most 4000 characters.');
      return respond(res, await repository.moderate(req.user.id, req.params.guideId, action, input));
    });
  }
  return router;
}
