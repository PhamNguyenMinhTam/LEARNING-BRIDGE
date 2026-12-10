import { isAuthenticatedUser, isDatabaseId } from '../../utils/identity.js';

const editable = ['draft', 'changes_requested'];
const states = new Set([...editable, 'pending_review', 'published', 'hidden']);

export function isGuideState(value) {
  return states.has(value);
}

const actions = new Map([
  ['readInternal', {}],
  ['readReview', { role: 'admin' }],
  ['edit', { role: 'instructor', states: editable }],
  ['submit', { role: 'instructor', states: editable }],
  ['startRevision', { role: 'instructor', states: ['published'] }],
  ['approve', { role: 'admin', states: ['pending_review'] }],
  ['requestChanges', { role: 'admin', states: ['pending_review'] }],
  ['hide', { role: 'admin', states: ['published'] }],
  ['returnToDraft', { role: 'admin', states: ['hidden'] }]
]);

export function bridgeActorDenial(action, user) {
  if (action === 'readPublic') return null;
  const rule = actions.get(action);
  if (!rule) return 403;
  if (!isAuthenticatedUser(user)) return 401;
  return rule.role && rule.role !== user.role ? 403 : null;
}

// A null result permits access. Non-null results are safe HTTP denial statuses.
export function bridgeAccessDenial(action, user, guide) {
  const denial = bridgeActorDenial(action, user);
  if (denial) return denial;
  if (!isDatabaseId(guide?.id) || !isDatabaseId(guide.ownerId)) return 404;

  if (action === 'readPublic') return guide.status === 'published' ? null : 404;
  if (user.role === 'instructor' && user.id !== guide.ownerId) return 404;

  const rule = actions.get(action);
  if (!isGuideState(guide.status) || (rule.states && !rule.states.includes(guide.status))) return 409;
  return null;
}
