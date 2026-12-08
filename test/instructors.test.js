import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { before, test } from 'node:test';
import session from 'express-session';
import { createApp } from '../server/app.js';
import { hashPassword, verifyPassword } from '../server/utils/password.js';

const initialPassword = randomBytes(18).toString('hex') + ' ';
const instructorId = '18446744073709551615';
const date = '2026-01-01T00:00:00.000Z';
let passwordHash;

before(async () => {
  passwordHash = await hashPassword(initialPassword);
});

async function fixture(t, overrides = {}) {
  const users = new Map([
    ['1', { id: '1', loginName: 'fixture-admin', displayName: 'Fixture Admin', role: 'admin', active: 1, passwordHash, createdAt: date }],
    [instructorId, { id: instructorId, loginName: 'fixture-instructor', displayName: 'Ánh %_', role: 'instructor', active: 1, passwordHash, createdAt: date }],
    ['3', { id: '3', loginName: 'inactive-fixture', displayName: 'Inactive name', role: 'instructor', active: 0, passwordHash, createdAt: date }]
  ]);
  const findInstructor = id => {
    const row = users.get(id);
    return row?.role === 'instructor' ? row : undefined;
  };
  const instructorsRepository = {
    async list({ page, pageSize, search, active }) {
      const rows = [...users.values()].filter(user =>
        user.role === 'instructor' && (active === undefined || Boolean(user.active) === active)
        && (!search || [user.displayName, user.loginName].some(value => value.toLowerCase().includes(search.toLowerCase())))
      );
      return rows.slice((page - 1) * pageSize, page * pageSize + 1);
    },
    async findById(id) { return findInstructor(id); },
    async create(actorId, input) {
      if ([...users.values()].some(row => row.loginName === input.loginName)) {
        throw Object.assign(new Error('synthetic duplicate error'), {
          code: 'ER_DUP_ENTRY', sqlMessage: "Duplicate entry '(fixture)' for key 'users.uq_users_login_name'"
        });
      }
      assert.equal(actorId, '1');
      const row = { ...input, id: '20', role: 'instructor', active: 1, createdAt: date };
      users.set(row.id, row);
      return { status: 'ok', row };
    },
    async update(actorId, id, changes) {
      assert.equal(actorId, '1');
      const row = findInstructor(id);
      if (!row) return { status: 'not_found' };
      if (changes.displayName !== undefined) row.displayName = changes.displayName;
      if (changes.active !== undefined) row.active = Number(changes.active);
      return { status: 'ok', row };
    },
    ...overrides.repository
  };

  const authProjection = user => user && { ...user, isActive: user.active };
  const app = createApp({
    checkDatabase: async () => {},
    auth: {
      store: new session.MemoryStore(),
      config: {
        secret: randomBytes(32).toString('hex'), secure: false, maxAgeMs: 60_000,
        loginMaxAttempts: 30, loginWindowMs: 60_000
      },
      repository: {
        async findByLoginName(name) {
          return authProjection([...users.values()].find(user => user.loginName === name));
        },
        async findById(id) { return authProjection(users.get(id)); }
      }
    },
    instructorsRepository
  });
  const server = createServer(app);
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const origin = `http://127.0.0.1:${server.address().port}/api`;

  function request(path, { method = 'GET', body, cookie, token } = {}) {
    return fetch(origin + path, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(cookie ? { Cookie: cookie } : {}),
        ...(token ? { 'X-CSRF-Token': token } : {})
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  }

  async function login(loginName) {
    const csrf = await request('/auth/csrf');
    assert.equal(csrf.status, 200);
    const response = await request('/auth/login', {
      method: 'POST', body: { loginName, password: initialPassword },
      cookie: cookieFrom(csrf), token: (await csrf.json()).data.csrfToken
    });
    if (response.status !== 200) return { response };
    return { response, cookie: cookieFrom(response), token: (await response.json()).data.csrfToken };
  }

  async function adminSession() {
    const auth = await login('fixture-admin');
    assert.equal(auth.response.status, 200);
    return auth;
  }

  return { users, request, login, adminSession };
}

function cookieFrom(response) {
  return response.headers.get('set-cookie')?.split(';')[0];
}

async function error(response, status, code) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const payload = await response.json();
  assert.equal(payload.success, false);
  assert.equal(payload.error.code, code);
  assert.doesNotMatch(payload.error.message, /SELECT|synthetic duplicate|database fixture/);
  return payload;
}

function post(client, auth, body) {
  return client.request('/instructors', { ...auth, method: 'POST', body });
}

function patch(client, auth, path, body) {
  return client.request('/instructors' + path, { ...auth, method: 'PATCH', body });
}

const valid = { loginName: ' New-Instructor ', displayName: '  Nguyễn Văn Ánh  ', initialPassword };

test('all account APIs require an active admin and writes require CSRF', async t => {
  const client = await fixture(t);
  const instructor = await client.login('fixture-instructor');
  assert.equal(instructor.response.status, 200);
  for (const [path, method] of [
    ['/instructors', 'GET'], ['/instructors/' + instructorId, 'GET'], ['/instructors', 'POST'],
    ['/instructors/' + instructorId, 'PATCH'], ['/instructors/' + instructorId + '/status', 'PATCH']
  ]) {
    await error(await client.request(path, { method }), 401, 'AUTHENTICATION_REQUIRED');
    await error(await client.request(path, { ...instructor, method }), 403, 'FORBIDDEN');
  }
  const admin = await client.adminSession();
  assert.equal((await client.request('/instructors', admin)).status, 200);
  await error(await post(client, { ...admin, token: undefined }, valid), 403, 'INVALID_CSRF_TOKEN');
  await error(await patch(client, { ...admin, token: '0'.repeat(64) }, '/' + instructorId,
    { displayName: 'Changed' }), 403, 'INVALID_CSRF_TOKEN');
  await error(await patch(client, { ...admin, token: undefined }, '/' + instructorId + '/status',
    { active: false }), 403, 'INVALID_CSRF_TOKEN');
  client.users.get('1').active = 0;
  await error(await client.request('/instructors', admin), 401, 'AUTHENTICATION_REQUIRED');
});

test('creation normalizes the login, hashes the exact password, and returns only safe fields', async t => {
  const client = await fixture(t);
  const admin = await client.adminSession();
  const created = await post(client, admin, valid);
  assert.equal(created.status, 201);
  assert.equal(created.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await created.json(), {
    success: true, data: { instructor: { id: '20', loginName: 'new-instructor', displayName: 'Nguyễn Văn Ánh', active: true, createdAt: date } }
  });
  const row = client.users.get('20');
  assert.equal(row.role, 'instructor');
  assert.equal(row.active, 1);
  assert.ok(row.passwordHash !== initialPassword);
  assert.equal(await verifyPassword(initialPassword, row.passwordHash), true);
  assert.equal(await verifyPassword(initialPassword.trim(), row.passwordHash), false);
});

test('write validators reject role injection and invalid identifiers, names, passwords and statuses', async t => {
  const client = await fixture(t);
  const admin = await client.adminSession();
  for (const body of [
    ...['role', 'password_hash', 'owner_id', 'is_admin', 'active'].map(key => ({ ...valid, [key]: 'admin' })),
    { ...valid, loginName: 'fake@example.org' }, { ...valid, loginName: 'a'.repeat(121) },
    { ...valid, displayName: ' ' }, { ...valid, displayName: 'é'.repeat(161) },
    { ...valid, initialPassword: 'short' }, { ...valid, initialPassword: 'a'.repeat(1025) }
  ]) {
    await error(await post(client, admin, body), 400, 'INVALID_INSTRUCTOR_INPUT');
  }
  for (const badId of ['0', '01', '18446744073709551616']) {
    await error(await client.request('/instructors/' + badId, admin), 400, 'INVALID_ID');
  }
  const path = '/' + instructorId;
  for (const body of [{ displayName: 'Valid', role: 'admin' }, { displayName: ' ' }, { active: false }]) {
    await error(await patch(client, admin, path, body), 400, 'INVALID_INSTRUCTOR_INPUT');
  }
  for (const body of [{ active: 'false' }, { active: 0 }, { active: false, role: 'admin' }, {}]) {
    await error(await patch(client, admin, path + '/status', body), 400, 'INVALID_INSTRUCTOR_INPUT');
  }
});

test('only the login uniqueness constraint becomes a conflict; other failures stay generic', async t => {
  const client = await fixture(t, { repository: {
    async findById() { throw new Error('database fixture with SQL details'); }
  } });
  const admin = await client.adminSession();
  await error(await post(client, admin, { ...valid, loginName: ' FIXTURE-ADMIN ' }), 409, 'LOGIN_NAME_IN_USE');
  await error(await client.request('/instructors/1', admin), 500, 'INTERNAL_ERROR');
  const unrelated = await fixture(t, { repository: {
    async create() {
      throw Object.assign(new Error('database fixture duplicate'), {
        code: 'ER_DUP_ENTRY', sqlMessage: "Duplicate entry '(fixture)' for key 'users.PRIMARY'"
      });
    }
  } });
  await error(await post(unrelated, await unrelated.adminSession(), valid), 500, 'INTERNAL_ERROR');
});

test('listing paginates and filters, and detail conceals accounts with another role', async t => {
  const client = await fixture(t);
  const admin = await client.adminSession();
  const firstPage = await client.request('/instructors?pageSize=1', admin);
  assert.equal(firstPage.status, 200);
  const first = (await firstPage.json()).data;
  assert.deepEqual(first.pagination, { page: 1, pageSize: 1, hasNextPage: true });
  assert.equal(first.instructors[0].id, instructorId);
  const secondPage = await client.request('/instructors?page=2&pageSize=1', admin);
  assert.equal(secondPage.status, 200);
  const second = (await secondPage.json()).data;
  assert.deepEqual(second.pagination, { page: 2, pageSize: 1, hasNextPage: false });
  assert.equal(second.instructors[0].id, '3');
  const query = await client.request('/instructors?active=true&search=' + encodeURIComponent('%_'), admin);
  assert.equal(query.status, 200);
  assert.deepEqual((await query.json()).data.instructors.map(row => row.id), [instructorId]);
  for (const invalid of ['page=0', 'page=1&page=2', 'pageSize=101', 'page=1000001', 'active=1',
    'search=' + 'x'.repeat(121)]) {
    await error(await client.request('/instructors?' + invalid, admin), 400, 'INVALID_LIST_QUERY');
  }
  const detail = await client.request('/instructors/' + instructorId, admin);
  assert.equal(detail.status, 200);
  assert.equal((await detail.json()).data.instructor.id, instructorId);
  const missing = await error(await client.request('/instructors/999', admin), 404, 'NOT_FOUND');
  assert.deepEqual(await error(await client.request('/instructors/1', admin), 404, 'NOT_FOUND'), missing);
});

test('display-name and status updates are constrained and status changes affect subsequent auth', async t => {
  const client = await fixture(t);
  const admin = await client.adminSession();
  const instructor = await client.login('fixture-instructor');
  assert.equal(instructor.response.status, 200);
  const path = '/' + instructorId;
  const name = await patch(client, admin, path, { displayName: '  Tên mới  ' });
  assert.equal(name.status, 200);
  assert.deepEqual((await name.json()).data.instructor,
    { id: instructorId, loginName: 'fixture-instructor', displayName: 'Tên mới', active: true, createdAt: date });
  await error(await patch(client, admin, '/1/status', { active: false }), 404, 'NOT_FOUND');
  await error(await patch(client, admin, '/1', { displayName: 'Forbidden' }), 404, 'NOT_FOUND');
  assert.equal(client.users.get('1').active, 1);
  for (let run = 0; run < 2; run++) {
    const response = await patch(client, admin, path + '/status', { active: false });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).data.instructor.active, false);
  }
  await error(await client.request('/auth/me', instructor), 401, 'AUTHENTICATION_REQUIRED');
  await error((await client.login('fixture-instructor')).response, 401, 'INVALID_CREDENTIALS');
  const enabled = await patch(client, admin, path + '/status', { active: true });
  assert.equal(enabled.status, 200);
  assert.equal((await enabled.json()).data.instructor.active, true);
  assert.equal((await client.login('fixture-instructor')).response.status, 200);
});
