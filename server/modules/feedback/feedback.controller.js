import { sendAccessDenial } from '../../middleware/authorize.js';
import { sendApiError } from '../../middleware/error-handler.js';
import { isDatabaseId } from '../../utils/identity.js';
import { isResolution, readFeedbackList, readSubmission } from './feedback.validation.js';

function sendResult(res, result) {
  if (result.denial) return sendAccessDenial(res, result.denial);
  return res.type('application/json').end(JSON.stringify({ success: true, data: result }));
}

export function createFeedbackController(service) {
  return {
    async submit(req, res) {
      if (!isDatabaseId(req.params.guideId)) return sendAccessDenial(res, 400);
      const input = readSubmission(req.body);
      if (!input) return sendApiError(res, 400, 'INVALID_FEEDBACK_INPUT', 'Provide a category and a message of at most 1000 characters.');
      const result = await service.submit(req.params.guideId, input);
      if (result.denial) return sendAccessDenial(res, result.denial);
      return res.status(201).json({ success: true, data: { accepted: true } });
    },

    async list(req, res) {
      const input = readFeedbackList(req.query);
      if (!input) return sendApiError(res, 400, 'INVALID_LIST_QUERY', 'Provide valid feedback filters and pagination.');
      return sendResult(res, await service.list(input));
    },

    async detail(req, res) {
      if (!isDatabaseId(req.params.feedbackId)) return sendAccessDenial(res, 400);
      return sendResult(res, await service.detail(req.params.feedbackId));
    },

    async resolve(req, res) {
      if (!isDatabaseId(req.params.feedbackId)) return sendAccessDenial(res, 400);
      if (!isResolution(req.body)) return sendApiError(res, 400, 'INVALID_FEEDBACK_STATUS', 'Set status to resolved.');
      return sendResult(res, await service.resolve(req.user.id, req.params.feedbackId));
    }
  };
}
