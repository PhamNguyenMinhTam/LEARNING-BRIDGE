export function sendApiError(res, status, code, message) {
  return res.status(status).json({ success: false, error: { code, message } });
}

export function sendAuthUnavailable(res) {
  return sendApiError(res, 503, 'AUTH_UNAVAILABLE', 'Authentication is temporarily unavailable.');
}

export function errorHandler(error, _req, res, _next) {
  if (res.headersSent) {
    res.destroy();
    return;
  }

  switch (error.type) {
    case 'entity.parse.failed':
      return sendApiError(res, 400, 'INVALID_JSON', 'Request body must be valid JSON.');
    case 'entity.too.large':
      return sendApiError(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds the allowed size.');
    case 'encoding.unsupported':
    case 'charset.unsupported':
      return sendApiError(res, 415, 'UNSUPPORTED_ENCODING', 'Request body encoding is unsupported.');
    case 'request.aborted':
    case 'request.size.invalid':
      return sendApiError(res, 400, 'BAD_REQUEST', 'Request body could not be read.');
  }

  if (error.status === 400) {
    return sendApiError(res, 400, 'BAD_REQUEST', 'Request could not be read.');
  }
  if (error.status === 403) {
    return sendApiError(res, 403, 'FORBIDDEN', 'Access is forbidden.');
  }

  console.error('Unexpected request error.');
  return sendApiError(res, 500, 'INTERNAL_ERROR', 'An unexpected error occurred.');
}
