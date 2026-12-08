import { Router } from 'express';
import { requireCsrf } from '../../middleware/csrf.js';
import { sendAccessDenial } from '../../middleware/authorize.js';
import { sendApiError } from '../../middleware/error-handler.js';
import { isDatabaseId } from '../../utils/identity.js';
import { readCoverageMapping } from './coverage.validation.js';

export function createCoverageRouter(repository) {
  const router = Router({ mergeParams: true });

  function read(matrix) {
    return async (req, res) => {
      const { guideId } = req.params;
      if (!isDatabaseId(guideId)) return sendAccessDenial(res, 400);
      const result = await repository.read(req.user, guideId, matrix);
      if (result.denial) return sendAccessDenial(res, result.denial);
      return res.json({ success: true, data: result.data });
    };
  }

  function validatePair(req, res, next) {
    const { guideId, requirementId, resourceId } = req.params;
    if (![guideId, requirementId, resourceId].every(isDatabaseId)) return sendAccessDenial(res, 400);
    return next();
  }

  router.get('/coverage-mappings', read(false));
  router.get('/coverage-matrix', read(true));
  router.put('/coverage-mappings/:requirementId/:resourceId', requireCsrf, validatePair, async (req, res) => {
    const input = readCoverageMapping(req.body);
    if (!input) return sendApiError(res, 400, 'INVALID_COVERAGE_INPUT', 'Provide valid coverage mapping fields.');
    const { guideId, requirementId, resourceId } = req.params;
    const result = await repository.put(req.user.id, guideId, requirementId, resourceId, input);
    if (result.denial) return sendAccessDenial(res, result.denial);
    return res.status(result.created ? 201 : 200).json({ success: true, data: result.data });
  });
  router.delete('/coverage-mappings/:requirementId/:resourceId', requireCsrf, validatePair, async (req, res) => {
    const { guideId, requirementId, resourceId } = req.params;
    const result = await repository.remove(req.user.id, guideId, requirementId, resourceId);
    if (result.denial) return sendAccessDenial(res, result.denial);
    return res.sendStatus(204);
  });

  return router;
}
