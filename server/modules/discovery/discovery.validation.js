import { isDatabaseId } from '../../utils/identity.js';
import { readPagination } from '../../utils/pagination.js';

export function readDiscoveryPage(query) {
  return Object.keys(query).every(key => key === 'page' || key === 'pageSize') ? readPagination(query) : null;
}

export function readPublicSearch({ q = '', subjectId, lessonId, ...paginationQuery }) {
  const pagination = readDiscoveryPage(paginationQuery);
  if (!pagination || typeof q !== 'string'
    || (subjectId !== undefined && !isDatabaseId(subjectId))
    || (lessonId !== undefined && !isDatabaseId(lessonId))) return null;
  const keyword = q.trim();
  if ([...keyword].length > 120) return null;
  return { ...pagination, keyword, subjectId, lessonId };
}
