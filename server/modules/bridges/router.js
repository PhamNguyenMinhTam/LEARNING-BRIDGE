import { Router } from 'express';
import { notImplemented } from '../../routes/not-implemented.js';

const router = Router();
router.get('/', notImplemented);
router.get('/:id', notImplemented);
router.post('/', notImplemented);
router.patch('/:id', notImplemented);
router.post('/:id/submit', notImplemented);
router.post('/:id/reopen', notImplemented);
router.post('/:id/resources', notImplemented);
router.get('/:id/resources/:resourceId/file', notImplemented);
export default router;
