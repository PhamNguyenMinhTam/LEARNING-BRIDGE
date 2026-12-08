import { sendApiError } from './error-handler.js';

export function apiNotFound(_req, res) {
  sendApiError(res, 404, 'NOT_FOUND', 'API route not found.');
}

export function pageNotFound(_req, res) {
  res.status(404).type('text').send('Page not found.');
}
