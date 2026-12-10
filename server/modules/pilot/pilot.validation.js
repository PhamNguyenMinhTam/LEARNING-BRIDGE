import { isDatabaseId } from '../../utils/identity.js';
import { readPagination } from '../../utils/pagination.js';

const types = new Set(['guide_view', 'resource_open']);
export const dayMs = 86_400_000;
export const utcDate = time => new Date(time).toISOString().slice(0, 10);

function parseDate(value) {
  if (typeof value !== 'string' || !/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(value)) return NaN;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && utcDate(time) === value ? time : NaN;
}

export function readPilotEvent(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
    Object.keys(body).some(key => !['eventType', 'guideId', 'resourceId'].includes(key))) return null;
  const { eventType, guideId, resourceId = null } = body;
  if (!types.has(eventType) || !isDatabaseId(guideId) ||
    (eventType === 'guide_view' ? resourceId !== null : !isDatabaseId(resourceId))) return null;
  return { eventType, guideId, resourceId };
}

export function readPilotFilters({ from, to = utcDate(Date.now()), guideId, eventType, ...paging }, paginated) {
  const pagination = paginated ? readPagination(paging) : {};
  const allowed = paginated ? ['page', 'pageSize'] : [];
  const end = parseDate(to);
  const start = from === undefined ? end - 29 * dayMs : parseDate(from);
  if (!pagination || Object.keys(paging).some(key => !allowed.includes(key)) ||
    !Number.isFinite(start) || !Number.isFinite(end) || start > end || end - start >= 90 * dayMs ||
    start < Date.parse('1000-01-01T00:00:00Z') || to === '9999-12-31' ||
    (guideId !== undefined && !isDatabaseId(guideId)) ||
    (eventType !== undefined && !types.has(eventType))) return null;
  return { from: utcDate(start), to, start, endExclusive: utcDate(end + dayMs), guideId, eventType, ...pagination };
}
