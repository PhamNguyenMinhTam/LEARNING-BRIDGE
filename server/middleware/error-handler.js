export function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500
    ? error.status : 500;
  res.status(status).json({ success: false, error: {
    code: status === 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR',
    message: status === 500 ? 'Ứng dụng gặp lỗi.' : 'Yêu cầu không hợp lệ.'
  } });
}
