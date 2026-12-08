export function notImplemented(_req, res) {
  res.status(501).json({ success: false, error: {
    code: 'NOT_IMPLEMENTED', message: 'Chức năng chưa được triển khai.'
  } });
}
