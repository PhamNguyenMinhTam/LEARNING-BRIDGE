import { sendApiError } from '../../middleware/error-handler.js';
import { sendAccessDenial } from '../../middleware/authorize.js';
import { isDatabaseId } from '../../utils/identity.js';
import { readDiscoveryPage, readPublicSearch } from './discovery.validation.js';
import { PublicGuideIntegrityError } from './public-guide.js';

function sendPublicResult(res, data) {
  // Express's send/json helpers can turn a matching ETag into a 304.
  return res.type('application/json').end(JSON.stringify({ success: true, data }));
}

function invalidQuery(res) {
  return sendApiError(res, 400, 'INVALID_DISCOVERY_QUERY', 'Provide valid filters and pagination.');
}

export function createDiscoveryController(service) {
  return {
    async detail(req, res) {
      const { guideId } = req.params;
      if (!isDatabaseId(guideId)) return sendAccessDenial(res, 400);
      try {
        const data = await service.detail(guideId);
        if (!data) return sendAccessDenial(res, 404);
        return sendPublicResult(res, data);
      } catch (error) {
        if (!(error instanceof PublicGuideIntegrityError)) throw error;
        console.warn('A published guide has invalid references or resource metadata.');
        return sendApiError(res, 503, 'PUBLIC_GUIDE_UNAVAILABLE', 'This guide is temporarily unavailable.');
      }
    },

    async subjects(req, res) {
      const input = readDiscoveryPage(req.query);
      if (!input) return invalidQuery(res);
      return sendPublicResult(res, await service.subjects(input));
    },

    async lessons(req, res) {
      const { subjectId } = req.params;
      if (!isDatabaseId(subjectId)) return sendAccessDenial(res, 400);
      const input = readDiscoveryPage(req.query);
      if (!input) return invalidQuery(res);
      const data = await service.lessons(subjectId, input);
      if (!data) return sendAccessDenial(res, 404);
      return sendPublicResult(res, data);
    },

    async guides(req, res) {
      const input = readPublicSearch(req.query);
      if (!input) return invalidQuery(res);
      return sendPublicResult(res, await service.guides(input));
    }
  };
}
