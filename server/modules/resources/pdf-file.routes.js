import { Router } from 'express';
import { pipeline } from 'node:stream/promises';
import { requireAuthentication } from '../../middleware/authenticate.js';
import { sendAccessDenial } from '../../middleware/authorize.js';
import { sendApiError } from '../../middleware/error-handler.js';
import { isDatabaseId } from '../../utils/identity.js';
import { bridgeAccessDenial } from '../bridges/bridge-policy.js';
import { safePdfName } from './pdf-storage.js';

export function createPdfFileRouter({ repository, storage, session, authRepository, secure }) {
  const router = Router();
  const authenticate = requireAuthentication(authRepository, session.clearCookie, { hidden: true });

  router.get('/:resourceId/file', async (req, res, next) => {
    const { resourceId } = req.params;
    if (!isDatabaseId(resourceId)) return sendAccessDenial(res, 400);
    if (Object.keys(req.query).length && (Object.keys(req.query).length !== 1 || req.query.download !== '1')) {
      return sendApiError(res, 400, 'INVALID_DOWNLOAD_QUERY', 'Use download=1 or omit the query.');
    }
    const row = await repository.findFile(resourceId);
    if (!row || row.id !== resourceId) return sendAccessDenial(res, 404);
    const guide = { id: row.guideId, ownerId: row.ownerId, status: row.status };
    req.pdf = row;
    if (!bridgeAccessDenial('readPublic', null, guide)) return next();
    if (secure && !req.secure) return sendAccessDenial(res, 404);
    return session.load(req, res, () => authenticate(req, res, () => {
      if (bridgeAccessDenial('readInternal', req.user, guide)) return sendAccessDenial(res, 404);
      return next();
    }));
  }, async (req, res) => {
    const row = req.pdf;
    if (row.resourceType !== 'uploaded_pdf') {
      return sendApiError(res, 409, 'RESOURCE_TYPE_NOT_SUPPORTED', 'This resource does not have an uploaded PDF.');
    }

    let file;
    try {
      file = await storage.openFile('final', row.storageKey?.toString('latin1'));
      if (String(file.stat.size) !== String(row.fileSizeBytes) || file.stat.size === 0) {
        throw new Error('Invalid stored PDF length.');
      }
    } catch {
      await file?.handle.close();
      console.warn('A PDF resource has a missing or invalid stored file.');
      return sendAccessDenial(res, 404);
    }

    try {
      res.attachment(safePdfName(row.originalFilename));
      res.type('application/pdf');
      res.set({ 'X-Content-Type-Options': 'nosniff', 'Content-Length': String(file.stat.size) });
      if (req.method === 'HEAD') return res.end();
      await pipeline(file.handle.createReadStream(), res);
    } catch {
      console.warn('A PDF response could not be completed.');
      res.destroy();
    } finally {
      await file.handle.close();
    }
  });
  return router;
}
