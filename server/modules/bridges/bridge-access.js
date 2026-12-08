import { sendAccessDenial } from '../../middleware/authorize.js';
import { isDatabaseId } from '../../utils/identity.js';
import { bridgeAccessDenial, bridgeActorDenial } from './bridge-policy.js';

export function requireGuideAccess(repository, action) {
  return async (req, res, next) => {
    const actorDenial = bridgeActorDenial(action, req.user);
    if (actorDenial) return sendAccessDenial(res, actorDenial);

    const { guideId } = req.params;
    if (!isDatabaseId(guideId)) return sendAccessDenial(res, 400);

    let guide;
    try {
      guide = await repository.findAuthorizationGuide(guideId);
    } catch {
      return sendAccessDenial(res, 503);
    }
    if (guide?.id !== guideId) return sendAccessDenial(res, 404);

    const denial = bridgeAccessDenial(action, req.user, guide);
    if (denial) return sendAccessDenial(res, denial);
    req.guide = { id: guide.id, ownerId: guide.ownerId, status: guide.status };
    return next();
  };
}
