import { isDatabaseId } from '../../utils/identity.js';
import { parseHttpUrl } from '../../utils/http-url.js';
import { readPagination } from '../../utils/pagination.js';
import { isGuideState } from './bridge-policy.js';

export const maxRequirements = 100;
export const maxStudySteps = 100;

export function text(max, required = false) {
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
  return parseHttpUrl(url) ? url : undefined;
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
  unresolvedGap: text(8000),
  supplementResourceId: value => value === null || isDatabaseId(value) ? value : undefined
};

const stepFields = {
  resourceId: value => isDatabaseId(value) ? value : undefined,
  purpose: text(8000, true),
  readingInstruction: text(8000, true),
  prerequisiteNote: text(8000)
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
  return readOrder(body, 'requirementIds', maxRequirements);
}

function readOrder(body, field, max) {
  if (!body || Object.keys(body).length !== 1 || !Array.isArray(body[field])) return null;
  const ids = body[field];
  if (ids.length > max || !ids.every(isDatabaseId) || new Set(ids).size !== ids.length) return null;
  return ids;
}

export function readStudyStep(body, creating = false) {
  const result = readFields(body, stepFields);
  if (creating && (!result?.resourceId || !result.purpose || !result.readingInstruction)) return null;
  return result;
}

export function readStudyStepOrder(body) {
  return readOrder(body, 'stepIds', maxStudySteps);
}

export function readGuideListQuery(query) {
  if (Object.keys(query).some(key => !['page', 'pageSize', 'status', 'lessonId'].includes(key))) return null;
  const pagination = readPagination(query);
  const { status, lessonId } = query;
  if (!pagination || (status !== undefined && !isGuideState(status))
    || (lessonId !== undefined && !isDatabaseId(lessonId))) return null;
  return { ...pagination, status, lessonId };
}
