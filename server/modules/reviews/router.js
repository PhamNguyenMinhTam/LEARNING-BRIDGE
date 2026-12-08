import { Router } from 'express';
import { notImplemented } from '../../routes/not-implemented.js';

const router = Router();
router.get('/', notImplemented);
router.get('/:id', notImplemented);
router.post('/:id/approve', notImplemented);
router.post('/:id/request-changes', notImplemented);
router.post('/:id/hide', notImplemented);
export default router;
