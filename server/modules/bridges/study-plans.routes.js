import { Router } from 'express';
import { requireCsrf } from '../../middleware/csrf.js';
import { sendAccessDenial } from '../../middleware/authorize.js';
import { sendApiError } from '../../middleware/error-handler.js';
import { isDatabaseId } from '../../utils/identity.js';
import { readStudyStep, readStudyStepOrder } from './bridge-validation.js';

const errors = {
  unmapped: ['STEP_RESOURCE_NOT_ELIGIBLE', 'Select a resource with a covered or partial mapping.'],
  limit: ['STUDY_STEP_LIMIT', 'This guide has reached the maximum number of study steps.'],
  order: ['INVALID_STUDY_STEP_ORDER', 'Provide each current study step ID exactly once.']
};

function respond(res, result, status = 200) {
  if (result.reason) return sendApiError(res, result.denial, ...errors[result.reason]);
  if (result.denial) return sendAccessDenial(res, result.denial);
  if (status === 204) return res.sendStatus(204);
  return res.status(status).json({ success: true, data: result.data });
}

export function createStudyPlansRouter(repository) {
  const router = Router({ mergeParams: true });
  function validateGuide(req, res, next) {
    if (!isDatabaseId(req.params.guideId)) return sendAccessDenial(res, 400);
    return next();
  }
  function validateStep(req, res, next) {
    if (!isDatabaseId(req.params.stepId)) return sendAccessDenial(res, 400);
    return next();
  }

  router.use(['/study-steps', '/study-plan'], validateGuide);
  router.get('/study-steps', async (req, res) =>
    respond(res, await repository.read(req.user, req.params.guideId)));
  router.get('/study-plan', async (req, res) =>
    respond(res, await repository.read(req.user, req.params.guideId, true)));
  router.post('/study-steps', requireCsrf, async (req, res) => {
    const input = readStudyStep(req.body, true);
    if (!input) return sendApiError(res, 400, 'INVALID_STUDY_STEP_INPUT', 'Provide a resource, purpose and reading instructions.');
    return respond(res, await repository.create(req.user.id, req.params.guideId, input), 201);
  });
  router.put('/study-steps/order', requireCsrf, async (req, res) => {
    const ids = readStudyStepOrder(req.body);
    if (!ids) return respond(res, { denial: 400, reason: 'order' });
    return respond(res, await repository.reorder(req.user.id, req.params.guideId, ids));
  });
  router.patch('/study-steps/:stepId', requireCsrf, validateStep, async (req, res) => {
    const input = readStudyStep(req.body);
    if (!input) return sendApiError(res, 400, 'INVALID_STUDY_STEP_INPUT', 'Provide valid editable study step fields.');
    return respond(res, await repository.update(req.user.id, req.params.guideId, req.params.stepId, input));
  });
  router.delete('/study-steps/:stepId', requireCsrf, validateStep, async (req, res) =>
    respond(res, await repository.remove(req.user.id, req.params.guideId, req.params.stepId), 204));
  return router;
}
