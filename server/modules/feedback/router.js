import { Router } from 'express';
import { notImplemented } from '../../routes/not-implemented.js';

const router = Router();
router.get('/', notImplemented);
router.post('/', notImplemented);
export default router;
