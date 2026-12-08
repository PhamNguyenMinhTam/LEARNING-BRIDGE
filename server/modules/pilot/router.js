import { Router } from 'express';
import { notImplemented } from '../../routes/not-implemented.js';

const router = Router();
router.get('/summary', notImplemented);
router.post('/events', notImplemented);
export default router;
