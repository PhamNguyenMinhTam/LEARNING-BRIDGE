import { Router } from 'express';
import { sendApiError } from '../middleware/error-handler.js';

export function createHealthRouter({ checkDatabase }) {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ success: true, data: { status: 'ok' } });
  });

  router.get('/ready', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      await checkDatabase();
    } catch {
      return sendApiError(res, 503, 'DATABASE_UNAVAILABLE', 'Database connectivity is unavailable.');
    }
    res.json({ success: true, data: { status: 'ready' } });
  });

  return router;
}
