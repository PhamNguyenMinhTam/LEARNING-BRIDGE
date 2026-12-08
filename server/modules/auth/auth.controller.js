import { sessionAction } from '../../config/session.js';
import { rotateCsrfToken } from '../../middleware/csrf.js';
import { sendApiError, sendAuthUnavailable } from '../../middleware/error-handler.js';
import { readLoginBody, verifyLogin } from './auth.service.js';

export async function csrf(req, res) {
  let { csrfToken } = req.session;
  if (!csrfToken) {
    csrfToken = rotateCsrfToken(req.session);
    try {
      await sessionAction(req, 'save');
    } catch {
      req.session = null;
      return sendAuthUnavailable(res);
    }
  }
  return res.json({ success: true, data: { csrfToken } });
}

export function login(repository) {
  return async (req, res) => {
    const input = readLoginBody(req.body);
    if (!input) {
      return sendApiError(res, 400, 'INVALID_LOGIN_INPUT', 'A valid login name and password are required.');
    }
    let account;
    try {
      account = await repository.findByLoginName(input.loginName);
    } catch {
      return sendAuthUnavailable(res);
    }
    const user = await verifyLogin(account, input.password);
    if (!user) {
      return sendApiError(res, 401, 'INVALID_CREDENTIALS', 'Invalid login name or password.');
    }

    try {
      await sessionAction(req, 'regenerate');
      req.session.userId = user.id;
      const csrfToken = rotateCsrfToken(req.session);
      await sessionAction(req, 'save');
      return res.json({ success: true, data: { user, csrfToken } });
    } catch {
      // Prevent the session middleware from retrying an unsuccessful login save during response end.
      req.session = null;
      return sendAuthUnavailable(res);
    }
  };
}

export function logout(clearCookie) {
  return async (req, res) => {
    try {
      await sessionAction(req, 'destroy');
    } catch {
      return sendAuthUnavailable(res);
    }
    clearCookie(res);
    return res.json({ success: true, data: { status: 'signed_out' } });
  };
}

export function me(req, res) {
  return res.json({ success: true, data: { user: req.user } });
}
