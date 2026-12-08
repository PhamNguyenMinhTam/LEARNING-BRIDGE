import { sendAccessDenial } from '../../middleware/authorize.js';
import { isDatabaseId } from '../../utils/identity.js';
import { bridgeAccessDenial, bridgeActorDenial } from '../bridges/bridge-policy.js';

export function requireResourceAccess(repository, action, { nested = false } = {}) {
  if (!['readPublic', 'readInternal', 'edit'].includes(action)) {
    throw new TypeError('Resource access expects readPublic, readInternal, or edit.');
  }

  return async (req, res, next) => {
    const actorDenial = bridgeActorDenial(action, req.user);
    if (actorDenial) return sendAccessDenial(res, actorDenial);

    const { guideId, resourceId } = req.params;
    if (!isDatabaseId(resourceId)
      || ((nested || guideId !== undefined) && !isDatabaseId(guideId))) {
      return sendAccessDenial(res, 400);
    }

    let resource;
    try {
      resource = await repository.findAuthorizationResource(resourceId);
    } catch {
      return sendAccessDenial(res, 503);
    }
    if (resource?.id !== resourceId || (guideId !== undefined && resource.guideId !== guideId)) {
      return sendAccessDenial(res, 404);
    }

    const guide = { id: resource.guideId, ownerId: resource.ownerId, status: resource.status };
    const denial = bridgeAccessDenial(action, req.user, guide);
    if (denial) return sendAccessDenial(res, denial);
    req.guide = guide;
    req.resource = { id: resource.id, guideId: guide.id };
    return next();
  };
}
