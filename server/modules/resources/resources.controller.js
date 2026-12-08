import { sendAccessDenial } from '../../middleware/authorize.js';
import { sendApiError } from '../../middleware/error-handler.js';
import { isDatabaseId } from '../../utils/identity.js';
import { readResourceInput } from './resources.validation.js';

const conflicts = {
  limit: ['RESOURCE_LIMIT', 'This guide has reached the maximum number of resources.'],
  type: ['RESOURCE_TYPE_NOT_SUPPORTED', 'This operation is unavailable for the resource type.'],
  referenced: ['RESOURCE_IN_USE', 'This resource is still referenced by another record.']
};

export function sendResourceWriteDenial(res, result) {
  if (result.reason) return sendApiError(res, result.denial, ...conflicts[result.reason]);
  return sendAccessDenial(res, result.denial);
}

function respond(res, result, status) {
  if (result.denial) return sendResourceWriteDenial(res, result);
  if (status === 204) return res.sendStatus(204);
  return res.status(status).json({ success: true, data: result.data });
}

export function createResourcesController(service) {
  function write(operation, status, { creating = false, deletion = false } = {}) {
    return async (req, res) => {
      const { guideId, resourceId } = req.params;
      if (!isDatabaseId(guideId) || (!creating && !isDatabaseId(resourceId))) {
        return sendAccessDenial(res, 400);
      }
      const input = deletion ? null : readResourceInput(req.body, creating);
      if (!deletion && !input) {
        return sendApiError(res, 400, 'INVALID_RESOURCE_INPUT', 'Provide valid external resource metadata.');
      }

      const ids = creating ? [req.user.id, guideId] : [req.user.id, guideId, resourceId];
      const result = await service[operation](...ids, ...(deletion ? [] : [input]));
      return respond(res, result, status);
    };
  }

  return {
    async list(req, res) {
      return res.json({ success: true, data: { resources: await service.list(req.guide.id) } });
    },
    async detail(req, res) {
      const { resourceId } = req.params;
      if (!isDatabaseId(resourceId)) return sendAccessDenial(res, 400);
      const resource = await service.detail(req.guide.id, resourceId);
      if (!resource) return sendAccessDenial(res, 404);
      return res.json({ success: true, data: { resource } });
    },
    create: write('create', 201, { creating: true }),
    update: write('update', 200),
    remove: write('remove', 204, { deletion: true })
  };
}
