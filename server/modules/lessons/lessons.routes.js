import { Router } from 'express';
import { sendAccessDenial } from '../../middleware/authorize.js';
import { isDatabaseId } from '../../utils/identity.js';

export function createLessonSelectionRouter(repository) {
  const router = Router({ mergeParams: true });
  router.get('/', async (req, res) => {
    const { subjectId } = req.params;
    if (!isDatabaseId(subjectId)) return sendAccessDenial(res, 400);
    const selection = await repository.listForSubject(subjectId);
    if (!selection) return sendAccessDenial(res, 404);
    return res.json({ success: true, data: selection });
  });
  return router;
}
