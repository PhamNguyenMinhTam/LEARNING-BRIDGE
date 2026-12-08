export function apiNotFound(_req, res) {
  res.status(404).json({ success: false, error: {
    code: 'NOT_FOUND', message: 'Không tìm thấy endpoint.'
  } });
}

export function pageNotFound(_req, res) {
  res.status(404).type('text').send('Không tìm thấy trang.');
}
