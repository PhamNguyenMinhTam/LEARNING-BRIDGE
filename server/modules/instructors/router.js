import { Router } from 'express';
import { notImplemented } from '../../routes/not-implemented.js';

const router = Router();
router.get('/', notImplemented);
router.post('/', notImplemented);
router.patch('/:id', notImplemented);
export default router;
