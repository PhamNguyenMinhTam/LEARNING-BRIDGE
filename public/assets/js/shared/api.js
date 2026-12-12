let csrf;
export async function api(path, { method = 'GET', body, protectedWrite = false } = {}) {
  const headers = {};
  if (protectedWrite) {
    csrf ??= (await api('/auth/csrf')).csrfToken;
    headers['X-CSRF-Token'] = csrf;
  }
  if (body !== undefined && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const response = await fetch('/api' + path, { method, body, headers, credentials: 'same-origin', cache: 'no-store' });
  if (response.status === 204) return {};
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 || result.error?.code === 'INVALID_CSRF_TOKEN') csrf = undefined;
    throw Object.assign(new Error(result.error?.code), { status: response.status, code: result.error?.code, issues: result.error?.errors });
  }
  if (result.data?.csrfToken) csrf = result.data.csrfToken;
  return result.data;
}
export const write = (path, method, body) => api(path, { method, body, protectedWrite: true });
export function reportEvent(eventType, guideId, resourceId = null) {
  return fetch('/api/public/pilot-events', { method: 'POST', credentials: 'omit',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventType, guideId, resourceId }) })
    .then(response => response.ok, () => false);
}
