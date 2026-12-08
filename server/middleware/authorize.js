import { isAccountRole, isAuthenticatedUser } from '../utils/identity.js';
import { sendApiError } from './error-handler.js';

const failures = {
  400: ['INVALID_ID', 'A valid identifier is required.'],
  401: ['AUTHENTICATION_REQUIRED', 'Sign in to continue.'],
  403: ['FORBIDDEN', 'Access is forbidden.'],
  404: ['NOT_FOUND', 'Record not found.'],
  409: ['INVALID_GUIDE_STATE', 'The guide is not in a state that permits this operation.'],
  503: ['ACCESS_UNAVAILABLE', 'Unable to check access at this time.']
};

export function sendAccessDenial(res, status) {
  const [code, message] = failures[status];
  return sendApiError(res, status, code, message);
}

export function requireRoles(...roles) {
  if (!roles.length || !roles.every(isAccountRole)) {
    throw new TypeError('requireRoles expects known account roles.');
  }

  return (req, res, next) => {
    if (!isAuthenticatedUser(req.user)) return sendAccessDenial(res, 401);
    if (!roles.includes(req.user.role)) return sendAccessDenial(res, 403);
    return next();
  };
}
