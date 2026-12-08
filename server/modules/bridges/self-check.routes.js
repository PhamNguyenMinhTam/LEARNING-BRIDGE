import { Router } from 'express';
import { requireCsrf } from '../../middleware/csrf.js';
import { sendAccessDenial } from '../../middleware/authorize.js';
import { sendApiError } from '../../middleware/error-handler.js';
import { isDatabaseId } from '../../utils/identity.js';
import { readQuestionBody, readQuestionOrder } from './self-check.validation.js';
import { toGuidePreview } from './guide-preview.repository.js';
import { ReadinessStorageError, validateGuideReadiness } from './guide-readiness.js';

function respond(res, result, status = 200) {
  if (result.reason === 'limit') {
    return sendApiError(res, 409, 'QUESTION_LIMIT', 'This guide has reached the maximum number of questions.');
  }
  if (result.reason === 'order') {
    return sendApiError(res, 400, 'INVALID_QUESTION_ORDER', 'Provide each current question ID exactly once.');
  }
  if (result.denial) return sendAccessDenial(res, result.denial);
  if (status === 204) return res.sendStatus(204);
  return res.status(status).json({ success: true, data: result.data });
}

export function createSelfCheckRouter({ questions, preview, checkPdf }) {
  const router = Router({ mergeParams: true });

  router.use(['/self-check-questions', '/preview', '/readiness'], (req, res, next) => {
    if (!isDatabaseId(req.params.guideId)) return sendAccessDenial(res, 400);
    return next();
  });

  function checkQuestionId(req, res, next) {
    if (!isDatabaseId(req.params.questionId)) return sendAccessDenial(res, 400);
    return next();
  }

  router.get('/self-check-questions', async (req, res) =>
    respond(res, await questions.read(req.user, req.params.guideId)));
  router.post('/self-check-questions', requireCsrf, async (req, res) => {
    const input = readQuestionBody(req.body, true);
    if (!input) return sendApiError(res, 400, 'INVALID_QUESTION_INPUT', 'Provide a prompt, requirement ID and valid option fields.');
    return respond(res, await questions.create(req.user.id, req.params.guideId, input), 201);
  });
  router.patch('/self-check-questions/:questionId', requireCsrf, checkQuestionId, async (req, res) => {
    const input = readQuestionBody(req.body);
    if (!input) return sendApiError(res, 400, 'INVALID_QUESTION_INPUT', 'Provide valid editable question fields.');
    return respond(res, await questions.update(req.user.id, req.params.guideId, req.params.questionId, input));
  });
  router.delete('/self-check-questions/:questionId', requireCsrf, checkQuestionId, async (req, res) =>
    respond(res, await questions.remove(req.user.id, req.params.guideId, req.params.questionId), 204));
  router.put('/self-check-questions/order', requireCsrf, async (req, res) => {
    const ids = readQuestionOrder(req.body);
    if (!ids) return respond(res, { reason: 'order' });
    return respond(res, await questions.reorder(req.user.id, req.params.guideId, ids));
  });

  router.get('/preview', async (req, res) => {
    const result = await preview.read(req.user, req.params.guideId);
    if (result.denial) return respond(res, result);
    return respond(res, { data: toGuidePreview(result.data) });
  });
  router.get('/readiness', async (req, res) => {
    const result = await preview.read(req.user, req.params.guideId);
    if (result.denial) return respond(res, result);
    try {
      const data = await validateGuideReadiness(result.data, { checkPdf });
      return respond(res, { data });
    } catch (error) {
      if (!(error instanceof ReadinessStorageError)) throw error;
      return sendApiError(res, 503, 'READINESS_UNAVAILABLE', 'PDF storage validation is temporarily unavailable.');
    }
  });

  return router;
}
