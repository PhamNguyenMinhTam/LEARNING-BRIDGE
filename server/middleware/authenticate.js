import { sessionAction } from '../config/session.js';
import { activeUser } from '../modules/auth/auth.service.js';
import { isDatabaseId } from '../utils/identity.js';
import { sendApiError, sendAuthUnavailable } from './error-handler.js';

export function requireAuthentication(repository, clearCookie) {
  return async (req, res, next) => {
    const id = req.session?.userId;
    if (isDatabaseId(id)) {
      let account;
      try {
        account = await repository.findById(id);
      } catch {
        return sendAuthUnavailable(res);
      }
      const user = activeUser(account);
      if (user) {
        req.user = user;
        return next();
      }
    }

    if (id !== undefined) {
      try {
        await sessionAction(req, 'destroy');
      } catch {
        // The obsolete principal is denied even if the session store is unavailable.
        req.session = null;
      }
      clearCookie(res);
    }
    return sendApiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Sign in to continue.');
  };
}
