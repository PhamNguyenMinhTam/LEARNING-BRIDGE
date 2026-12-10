import { bridgeAccessDenial } from './bridge-policy.js';
import { lockGuide } from './bridges.repository.js';

export async function lockPublishedTarget(db, guideId, resourceId) {
  const guide = await lockGuide(db, guideId);
  const denial = bridgeAccessDenial('readPublic', null, guide);
  if (denial || resourceId === null) return denial;
  const [[resource]] = await db.execute(
    'SELECT id FROM resources WHERE guide_id = CAST(? AS UNSIGNED) AND id = CAST(? AS UNSIGNED) FOR SHARE',
    [guideId, resourceId]
  );
  return resource ? null : 404;
}
