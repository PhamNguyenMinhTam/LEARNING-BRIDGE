import { normalizeLoginName } from '../auth/auth.service.js';
import { isNewPassword } from '../../utils/password.js';

function exactFields(body, names) {
  return body && typeof body === 'object' && !Array.isArray(body)
    && Object.keys(body).length === names.length && names.every(name => Object.hasOwn(body, name));
}

function normalizeDisplayName(value) {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  return name && [...name].length <= 160 ? name : null;
}

export function readNewInstructor(body) {
  if (!exactFields(body, ['loginName', 'displayName', 'initialPassword'])) return null;
  const loginName = normalizeLoginName(body.loginName);
  const displayName = normalizeDisplayName(body.displayName);
  if (!loginName || !displayName || !isNewPassword(body.initialPassword)) return null;
  return { loginName, displayName, initialPassword: body.initialPassword };
}

export function readDisplayNameUpdate(body) {
  if (!exactFields(body, ['displayName'])) return null;
  const displayName = normalizeDisplayName(body.displayName);
  return displayName ? { displayName } : null;
}

export function readStatusUpdate(body) {
  if (!exactFields(body, ['active']) || typeof body.active !== 'boolean') return null;
  return { active: body.active };
}

function positiveInteger(value, fallback, max) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value) || value !== value.trim()) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number <= max ? number : null;
}

export function readListQuery(query) {
  const allowed = ['page', 'pageSize', 'search', 'active'];
  if (Object.keys(query).some(key => !allowed.includes(key))) return null;

  const page = positiveInteger(query.page, 1, 1_000_000);
  const pageSize = positiveInteger(query.pageSize, 20, 100);
  const { search = '', active } = query;
  if (!page || !pageSize || typeof search !== 'string' || [...search].length > 120) return null;
  if (active !== undefined && active !== 'true' && active !== 'false') return null;

  return { page, pageSize, search: search.trim(), active: active === undefined ? undefined : active === 'true' };
}
