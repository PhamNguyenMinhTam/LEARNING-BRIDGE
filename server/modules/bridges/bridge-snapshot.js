import { readSnapshot } from '../../config/database-snapshot.js';
import { bridgeAccessDenial } from './bridge-policy.js';
import { createBridgesRepository } from './bridges.repository.js';

export function readGuideSnapshot(pool, actor, guideId, read, action = 'readInternal') {
  return readSnapshot(pool, async connection => {
    const guide = await createBridgesRepository(connection).findAuthorizationGuide(guideId);
    const accessDenial = operation => bridgeAccessDenial(operation, actor, guide);
    const denial = accessDenial(action);
    return denial ? { denial } : read(connection, { id: guide.id, status: guide.status }, accessDenial);
  });
}
