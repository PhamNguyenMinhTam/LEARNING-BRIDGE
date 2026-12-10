import { text } from '../bridges/bridge-validation.js';
import { readPagination } from '../../utils/pagination.js';
import { isDatabaseId } from '../../utils/identity.js';

const categories = new Set(['broken_link', 'unclear_instruction', 'missing_content', 'other']);
const readMessage = text(1000, true);

function onlyKeys(body, allowed) {
  return body && typeof body === 'object' && !Array.isArray(body) &&
    Object.keys(body).every(key => allowed.includes(key));
}

export function readSubmission(body) {
  if (!onlyKeys(body, ['category', 'resourceId', 'message'])) return null;
  const { category, resourceId = null } = body;
  const message = readMessage(body.message);
  if (!categories.has(category) || !message || (resourceId !== null && !isDatabaseId(resourceId))) return null;
  return { category, message, resourceId };
}

export function readFeedbackList({ category, status = 'open', guideId, resourceId, ...paging }) {
  const pagination = readPagination(paging);
  if (!onlyKeys(paging, ['page', 'pageSize']) || !pagination || !['open', 'resolved'].includes(status) ||
    (category !== undefined && !categories.has(category)) ||
    (guideId !== undefined && !isDatabaseId(guideId)) ||
    (resourceId !== undefined && !isDatabaseId(resourceId))) return null;
  return { ...pagination, category, status, guideId, resourceId };
}

export function isResolution(body) {
  return onlyKeys(body, ['status']) && body.status === 'resolved';
}
