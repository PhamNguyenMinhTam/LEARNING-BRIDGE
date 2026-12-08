import { sendAccessDenial } from '../../middleware/authorize.js';
import { sendApiError } from '../../middleware/error-handler.js';
import { isDatabaseId } from '../../utils/identity.js';
import { readDisplayNameUpdate, readListQuery, readNewInstructor, readStatusUpdate } from './instructors.validation.js';

function instructorNotFound(res) {
  return sendApiError(res, 404, 'NOT_FOUND', 'Instructor not found.');
}

function writeResponse(res, result, status) {
  switch (result.status) {
    case 'ok':
      return res.status(status).json({ success: true, data: { instructor: result.instructor } });
    case 'unauthenticated':
      return sendAccessDenial(res, 401);
    case 'not_found':
      return instructorNotFound(res);
    case 'duplicate_login':
      return sendApiError(res, 409, 'LOGIN_NAME_IN_USE', 'Login name is already in use.');
    default:
      throw new Error('Unexpected instructor write result.');
  }
}

export function createInstructorsController(service) {
  function update(validate, message) {
    return async (req, res) => {
      if (!isDatabaseId(req.params.id)) return sendAccessDenial(res, 400);
      const changes = validate(req.body);
      if (!changes) return sendApiError(res, 400, 'INVALID_INSTRUCTOR_INPUT', message);
      return writeResponse(res, await service.update(req.user.id, req.params.id, changes), 200);
    };
  }

  return {
    async list(req, res) {
      const query = readListQuery(req.query);
      if (!query) return sendApiError(res, 400, 'INVALID_LIST_QUERY', 'Invalid instructor list filters or pagination.');
      return res.json({ success: true, data: await service.list(query) });
    },

    async detail(req, res) {
      if (!isDatabaseId(req.params.id)) return sendAccessDenial(res, 400);
      const instructor = await service.detail(req.params.id);
      if (!instructor) return instructorNotFound(res);
      return res.json({ success: true, data: { instructor } });
    },

    async create(req, res) {
      const input = readNewInstructor(req.body);
      if (!input) {
        return sendApiError(res, 400, 'INVALID_INSTRUCTOR_INPUT',
          'Provide a valid loginName, displayName and initialPassword.');
      }
      return writeResponse(res, await service.create(req.user.id, input), 201);
    },

    updateName: update(readDisplayNameUpdate, 'Provide only a valid displayName.'),
    updateStatus: update(readStatusUpdate, 'Provide only an explicit boolean active value.')
  };
}
