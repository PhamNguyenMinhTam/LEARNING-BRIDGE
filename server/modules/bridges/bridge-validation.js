import { isDatabaseId } from '../../utils/identity.js';
import { readPagination } from '../../utils/pagination.js';
import { isGuideState } from './bridge-policy.js';

export const maxRequirements = 100;

function text(max, required = false) {
  return value => {
    if (value === null && !required) return null;
    if (typeof value !== 'string') return undefined;
    const trimmed = value.trim();
    if (!trimmed || [...trimmed].length > max) return undefined;
    return trimmed;
  };
}

function officialUrl(value) {
  const url = text(2048)(value);
  if (url === null || url === undefined) return url;
  const authority = /^https?:\/\/([^/?#]+)/i.exec(url)?.[1];
  if (!authority || authority.includes('@') || /[\x00-\x20\x7f\\]/.test(url)) return undefined;
  try {
    const parsed = new URL(url);
    return parsed.username || parsed.password ? undefined : url;
  } catch {
    return undefined;
  }
}

const guideFields = {
  title: text(240, true),
  lessonId: value => value === null || isDatabaseId(value) ? value : undefined,
  audience: text(8000),
  priorKnowledge: text(8000),
  scopeNote: text(8000),
  primaryTitle: text(240),
  primaryCreator: text(240),
  primaryEdition: text(120),
  primarySection: text(240),
  primaryUrl: officialUrl
};

const requirementFields = {
  description: text(8000, true),
  overallAssessment: text(8000),
  gapStatus: value => value === null || value === 'none' || value === 'unresolved' ? value : undefined,
  unresolvedGap: text(8000)
};

function readFields(body, fields, requiredKey) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  if (!keys.length || (requiredKey && !Object.hasOwn(body, requiredKey))) return null;
  const values = {};
  for (const key of keys) {
    if (!Object.hasOwn(fields, key)) return null;
    const value = fields[key](body[key]);
    if (value === undefined) return null;
    values[key] = value;
  }
  return values;
}

export function readGuideBody(body, creating = false) {
  return readFields(body, guideFields, creating ? 'title' : undefined);
}

export function readRequirementBody(body, creating = false) {
  return readFields(body, requirementFields, creating ? 'description' : undefined);
}

export function readRequirementOrder(body) {
  if (!body || Object.keys(body).length !== 1 || !Array.isArray(body.requirementIds)) return null;
  const ids = body.requirementIds;
  if (ids.length > maxRequirements || !ids.every(isDatabaseId) || new Set(ids).size !== ids.length) return null;
  return ids;
}

export function readGuideListQuery(query) {
  if (Object.keys(query).some(key => !['page', 'pageSize', 'status', 'lessonId'].includes(key))) return null;
  const pagination = readPagination(query);
  const { status, lessonId } = query;
  if (!pagination || (status !== undefined && !isGuideState(status))
    || (lessonId !== undefined && !isDatabaseId(lessonId))) return null;
  return { ...pagination, status, lessonId };
}
