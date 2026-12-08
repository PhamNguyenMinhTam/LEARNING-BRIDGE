import { Router } from 'express';
import { notImplemented } from '../../routes/not-implemented.js';

const router = Router();
router.post('/login', notImplemented);
router.post('/logout', notImplemented);
router.get('/me', notImplemented);
export default router;
