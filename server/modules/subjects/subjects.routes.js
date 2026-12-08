import { Router } from 'express';
import { requireAuthentication } from '../../middleware/authenticate.js';
import { requireRoles } from '../../middleware/authorize.js';
import { createLessonSelectionRouter } from '../lessons/lessons.routes.js';

export function createSubjectsRouter({ session, authRepository, subjectsRepository, lessonsRepository }) {
  const router = Router();
  router.use(session.requireSecure, session.load, requireAuthentication(authRepository, session.clearCookie),
    requireRoles('instructor', 'admin'));
  router.get('/', async (_req, res) => {
    const subjects = await subjectsRepository.list();
    return res.json({ success: true, data: { subjects } });
  });
  router.use('/:subjectId/lessons', createLessonSelectionRouter(lessonsRepository));
  return router;
}
