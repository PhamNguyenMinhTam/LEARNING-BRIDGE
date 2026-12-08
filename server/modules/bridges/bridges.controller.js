import { sendAccessDenial } from '../../middleware/authorize.js';
import { sendApiError } from '../../middleware/error-handler.js';
import { isDatabaseId } from '../../utils/identity.js';
import { readGuideBody, readGuideListQuery, readRequirementBody, readRequirementOrder } from './bridge-validation.js';

const specificErrors = {
  lesson: ['INVALID_LESSON', 'Select an existing lesson or leave the lesson unset.'],
  limit: ['REQUIREMENT_LIMIT', 'This guide has reached the maximum number of learning requirements.'],
  order: ['INVALID_REQUIREMENT_ORDER', 'Provide each current requirement ID exactly once.'],
  gapSummary: ['INVALID_GAP_SUMMARY', 'An unresolved gap needs an explanation. A no-gap assessment cannot include remaining-gap text.'],
  referenced: ['REQUIREMENT_REFERENCED', 'Remove or reassign related academic content before deleting this requirement.']
};

function respond(res, result, status = 200) {
  if (result.reason) return sendApiError(res, result.denial, ...specificErrors[result.reason]);
  if (result.denial) return sendAccessDenial(res, result.denial);
  if (status === 204) return res.sendStatus(204);
  return res.status(status).json({ success: true, data: result.data });
}

export function createBridgesController(repository) {
  return {
    async list(req, res) {
      const query = readGuideListQuery(req.query);
      if (!query) return sendApiError(res, 400, 'INVALID_LIST_QUERY', 'Invalid guide list filters or pagination.');
      return respond(res, { data: await repository.list(req.user.id, query) });
    },

    async detail(req, res) {
      if (!isDatabaseId(req.params.guideId)) return sendAccessDenial(res, 400);
      return respond(res, await repository.detail(req.user, req.params.guideId));
    },

    async create(req, res) {
      const input = readGuideBody(req.body, true);
      if (!input) return sendApiError(res, 400, 'INVALID_GUIDE_INPUT', 'Provide a title and valid draft fields.');
      return respond(res, await repository.create(req.user.id, input), 201);
    },

    async update(req, res) {
      const { guideId } = req.params;
      if (!isDatabaseId(guideId)) return sendAccessDenial(res, 400);
      const input = readGuideBody(req.body);
      if (!input) return sendApiError(res, 400, 'INVALID_GUIDE_INPUT', 'Provide valid editable guide fields.');
      return respond(res, await repository.update(req.user.id, guideId, input));
    },

    async createRequirement(req, res) {
      const { guideId } = req.params;
      if (!isDatabaseId(guideId)) return sendAccessDenial(res, 400);
      const input = readRequirementBody(req.body, true);
      if (!input) return sendApiError(res, 400, 'INVALID_REQUIREMENT_INPUT', 'Provide a description and valid optional summary fields.');
      return respond(res, await repository.insertRequirement(req.user.id, guideId, input), 201);
    },

    async updateRequirement(req, res) {
      const { guideId, requirementId } = req.params;
      if (!isDatabaseId(guideId) || !isDatabaseId(requirementId)) return sendAccessDenial(res, 400);
      const input = readRequirementBody(req.body);
      if (!input) return sendApiError(res, 400, 'INVALID_REQUIREMENT_INPUT', 'Provide valid editable requirement fields.');
      return respond(res, await repository.updateRequirement(req.user.id, guideId, requirementId, input));
    },

    async deleteRequirement(req, res) {
      const { guideId, requirementId } = req.params;
      if (!isDatabaseId(guideId) || !isDatabaseId(requirementId)) return sendAccessDenial(res, 400);
      return respond(res, await repository.deleteRequirement(req.user.id, guideId, requirementId), 204);
    },

    async reorderRequirements(req, res) {
      const { guideId } = req.params;
      if (!isDatabaseId(guideId)) return sendAccessDenial(res, 400);
      const ids = readRequirementOrder(req.body);
      if (!ids) return respond(res, { denial: 400, reason: 'order' });
      return respond(res, await repository.reorderRequirements(req.user.id, guideId, ids));
    }
  };
}
