import { hashPassword } from '../../utils/password.js';

function safeInstructor(row) {
  const { id, loginName, displayName, active, createdAt } = row;
  return { id, loginName, displayName, active: active === 1, createdAt };
}

function isDuplicateLogin(error) {
  return error.code === 'ER_DUP_ENTRY' && typeof error.sqlMessage === 'string'
    && / for key ['\x60](?:[A-Za-z0-9_]+\.)*uq_users_login_name['\x60]$/.test(error.sqlMessage);
}

function accountResult(result) {
  if (result.status !== 'ok') return result;
  return { status: 'ok', instructor: safeInstructor(result.row) };
}

export function createInstructorsService(repository) {
  return {
    async list(filters) {
      const rows = await repository.list(filters);
      const { page, pageSize } = filters;
      return {
        instructors: rows.slice(0, pageSize).map(safeInstructor),
        pagination: { page, pageSize, hasNextPage: rows.length > pageSize }
      };
    },

    async detail(id) {
      const row = await repository.findById(id);
      return row && safeInstructor(row);
    },

    async create(adminId, { loginName, displayName, initialPassword }) {
      const passwordHash = await hashPassword(initialPassword);
      try {
        return accountResult(await repository.create(adminId, { loginName, displayName, passwordHash }));
      } catch (error) {
        if (isDuplicateLogin(error)) return { status: 'duplicate_login' };
        throw error;
      }
    },

    async update(adminId, id, changes) {
      return accountResult(await repository.update(adminId, id, changes));
    }
  };
}
