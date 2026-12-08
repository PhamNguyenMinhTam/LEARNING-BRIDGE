import { isPasswordInput, verifyPassword } from '../../utils/password.js';
import { isAccountRole, isDatabaseId } from '../../utils/identity.js';

export function normalizeLoginName(input) {
  if (typeof input !== 'string' || input.length > 120) return null;
  const name = input.trim();
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(name) ? name.toLowerCase() : null;
}

export function readLoginBody(body) {
  const loginName = normalizeLoginName(body?.loginName);
  return loginName && isPasswordInput(body.password) ? { loginName, password: body.password } : null;
}

export function activeUser(account) {
  if (!isDatabaseId(account?.id) || account.isActive !== 1 || !isAccountRole(account.role)) return null;
  return { id: account.id, displayName: account.displayName, role: account.role };
}

export async function verifyLogin(account, password) {
  const verified = await verifyPassword(password, account?.passwordHash);
  return verified ? activeUser(account) : null;
}
