import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { before, test } from 'node:test';
import session from 'express-session';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/utils/password.js';
import { bridgeAccessDenial } from '../server/modules/bridges/bridge-policy.js';
import { createBridgesRepository } from '../server/modules/bridges/bridges.repository.js';

const password = randomBytes(24).toString('hex');
const owner = { id: '1', role: 'instructor' };
const other = { id: '2', role: 'instructor' };
const states = ['draft', 'changes_requested', 'pending_review', 'published', 'hidden'];
const firstId = '9007199254740993';
let passwordHash;
before(async () => { passwordHash = await hashPassword(password); });

function fakeAuthoring() {
  const guides = new Map(states.map((status, index) => {
    const id = index ? String(index + 1) : firstId;
    return [id, { id, title: status, status, ownerId: owner.id, lessonId: null, audience: null }];
  }));
  guides.set('99', { id: '99', title: 'private fixture', status: 'published', ownerId: other.id });
  const requirements = new Map();
  const referenced = new Set();
  let nextId = 100;
  let nextRequirementId = 100;
  const rows = id => requirements.get(id) ?? [];

  function edit(userId, id, action) {
    const guide = guides.get(id);
    const denial = bridgeAccessDenial('edit', { id: userId, role: 'instructor' }, guide);
    return denial ? { denial } : action(guide);
  }

  return {
    referenced,
    authoring: {
      subjectsRepository: { async list() { return [{ id: '1', title: 'Subject' }, { id: '2', title: 'Empty subject' }]; } },
      lessonsRepository: { async listForSubject(id) {
        if (!['1', '2'].includes(id)) return null;
        return {
          subject: { id, title: id === '1' ? 'Subject' : 'Empty subject' },
          lessons: id === '1' ? [{ id: '7', title: 'Lesson', subjectId: id }] : []
        };
      } },
      bridgesRepository: {
        async list(userId, { status, lessonId, page, pageSize }) {
          const all = [...guides.values()].filter(guide => guide.ownerId === userId
            && (status === undefined || status === guide.status) && (lessonId === undefined || lessonId === guide.lessonId));
          return {
            guides: all.slice((page - 1) * pageSize, page * pageSize),
            pagination: { page, pageSize, hasNextPage: all.length > page * pageSize }
          };
        },
        async detail(actor, id) {
          if (id === '500') throw new Error('SELECT private SQL fixture title');
          const guide = guides.get(id);
          const denial = bridgeAccessDenial('readInternal', actor, guide);
          return denial ? { denial } : { data: { guide, requirements: rows(id) } };
        },
        async create(userId, input) {
          if (input.lessonId && input.lessonId !== '7') return { denial: 400, reason: 'lesson' };
          const guide = { id: String(nextId++), ownerId: userId, status: 'draft', lessonId: null, audience: null, ...input };
          guides.set(guide.id, guide);
          return { data: { guide } };
        },
        async update(userId, id, input) {
          return edit(userId, id, guide => {
            if (input.lessonId && input.lessonId !== '7') return { denial: 400, reason: 'lesson' };
            Object.assign(guide, input);
            return { data: { guide } };
          });
        },
        async insertRequirement(userId, id, input) {
          return edit(userId, id, () => {
            const current = rows(id);
            const requirement = {
              id: String(nextRequirementId++), position: (current.at(-1)?.position ?? 0) + 1, ...input
            };
            requirements.set(id, [...current, requirement]);
            return { data: { requirement } };
          });
        },
        async updateRequirement(userId, id, requirementId, input) {
          return edit(userId, id, () => {
            const requirement = rows(id).find(row => row.id === requirementId);
            if (!requirement) return { denial: 404 };
            Object.assign(requirement, input);
            return { data: { requirement } };
          });
        },
        async deleteRequirement(userId, id, requirementId) {
          return edit(userId, id, () => {
            if (!rows(id).some(row => row.id === requirementId)) return { denial: 404 };
            if (referenced.has(requirementId)) return { denial: 409, reason: 'referenced' };
            requirements.set(id, rows(id).filter(row => row.id !== requirementId));
            return {};
          });
        },
        async reorderRequirements(userId, id, ids) {
          return edit(userId, id, () => {
            const byId = new Map(rows(id).map(row => [row.id, row]));
            if (ids.length !== byId.size || ids.some(key => !byId.has(key))) return { denial: 400, reason: 'order' };
            const ordered = ids.map((key, index) => ({ ...byId.get(key), position: index + 1 }));
            requirements.set(id, ordered);
            return { data: { requirements: ordered } };
          });
        }
      }
    }
  };
}

async function fixture(t) {
  const { authoring, referenced } = fakeAuthoring();
  const users = [
    { ...owner, loginName: 'owner-fixture' }, { ...other, loginName: 'other-fixture' },
    { id: '3', role: 'admin', loginName: 'admin-fixture' }
  ].map(user => ({ ...user, displayName: 'Fixture user', isActive: 1, passwordHash }));
  const app = createApp({
    checkDatabase: async () => {},
    auth: {
      store: new session.MemoryStore(),
      config: { secret: randomBytes(32).toString('hex'), secure: false, maxAgeMs: 60_000,
        loginMaxAttempts: 20, loginWindowMs: 60_000 },
      repository: {
        async findById(id) { return users.find(user => user.id === id); },
        async findByLoginName(name) { return users.find(user => user.loginName === name); }
      }
    },
    authoring
  });
  const server = createServer(app);
  const ready = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await ready;
  t.after(() => new Promise((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve())));
  const origin = `http://127.0.0.1:${server.address().port}/api`;

  function request(path, auth = {}, method = 'GET', body) {
    return fetch(origin + path, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(auth.cookie ? { Cookie: auth.cookie } : {}),
        ...(auth.token ? { 'X-CSRF-Token': auth.token } : {})
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  }

  async function login(loginName) {
    const csrf = await request('/auth/csrf');
    const response = await request('/auth/login', {
      cookie: csrf.headers.get('set-cookie').split(';')[0], token: (await csrf.json()).data.csrfToken
    }, 'POST', { loginName, password });
    assert.equal(response.status, 200);
    return { cookie: response.headers.get('set-cookie').split(';')[0], token: (await response.json()).data.csrfToken };
  }

  return { request, login, referenced };
}

async function result(response, status, code) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  if (status === 204) {
    assert.equal(await response.text(), '');
    return;
  }
  const body = await response.json();
  if (code) {
    assert.deepEqual(Object.keys(body).sort(), ['error', 'success']);
    assert.equal(body.success, false);
    assert.equal(body.error.code, code);
    assert.doesNotMatch(body.error.message, /SELECT|fixture title/);
  } else {
    assert.equal(body.success, true);
    return body.data;
  }
}

test('selection requires authentication, and authoring rejects admins and missing CSRF', async t => {
  const client = await fixture(t);
  await result(await client.request('/subjects'), 401, 'AUTHENTICATION_REQUIRED');
  await result(await client.request('/bridges'), 401, 'AUTHENTICATION_REQUIRED');
  const admin = await client.login('admin-fixture');
  const instructor = await client.login('owner-fixture');
  assert.equal((await result(await client.request('/subjects', admin), 200)).subjects.length, 2);
  const selection = await result(await client.request('/subjects/1/lessons', instructor), 200);
  assert.deepEqual(selection.lessons, [{ id: '7', title: 'Lesson', subjectId: '1' }]);
  assert.deepEqual((await result(await client.request('/subjects/2/lessons', admin), 200)).lessons, []);
  await result(await client.request('/subjects/99/lessons', admin), 404, 'NOT_FOUND');
  await result(await client.request('/subjects/01/lessons', admin), 400, 'INVALID_ID');

  const guidePath = '/bridges/' + firstId;
  for (const [method, path, body] of [
    ['POST', '/bridges', { title: 'Draft' }],
    ['PATCH', guidePath, { title: 'Draft' }],
    ['POST', guidePath + '/requirements', { description: 'Explain pointers' }],
    ['PATCH', guidePath + '/requirements/1', { description: 'Explain pointers' }],
    ['DELETE', guidePath + '/requirements/1'],
    ['PUT', guidePath + '/requirements/order', { requirementIds: [] }]
  ]) {
    await result(await client.request(path, admin, method, body), 403, 'FORBIDDEN');
    await result(await client.request(path, { cookie: instructor.cookie }, method, body), 403, 'INVALID_CSRF_TOKEN');
  }
});

test('drafts support a title alone and reject privilege fields or unknown lessons', async t => {
  const client = await fixture(t);
  const auth = await client.login('owner-fixture');
  const created = await result(await client.request('/bridges', auth, 'POST', { title: '   Giáo trình  ' }), 201);
  const { guide } = created;
  assert.equal(guide.title, 'Giáo trình');
  assert.equal(guide.ownerId, '1');
  assert.equal(guide.status, 'draft');
  assert.equal(guide.lessonId, null);
  assert.deepEqual((await result(await client.request('/bridges/' + guide.id, auth), 200)).requirements, []);
  for (const key of ['ownerId', 'status', 'role', 'reviewer', 'publishedAt']) {
    await result(await client.request('/bridges', auth, 'POST', { title: 'Valid', [key]: 'admin' }),
      400, 'INVALID_GUIDE_INPUT');
  }
  await result(await client.request('/bridges', auth, 'POST', { title: '   ' }), 400, 'INVALID_GUIDE_INPUT');
  await result(await client.request('/bridges', auth, 'POST', { title: 'Valid', lessonId: '999' }), 400, 'INVALID_LESSON');
});

test('listing and internal reads are owner-scoped across all states', async t => {
  const client = await fixture(t);
  const auth = await client.login('owner-fixture');
  const list = await result(await client.request('/bridges', auth), 200);
  assert.deepEqual(list.guides.map(guide => guide.status), states);
  assert.ok(list.guides.every(guide => guide.ownerId === '1'));
  for (const guide of list.guides) {
    const detail = await result(await client.request('/bridges/' + guide.id, auth), 200);
    assert.equal(detail.guide.status, guide.status);
  }
  const filtered = await result(await client.request('/bridges?status=draft&page=1&pageSize=1', auth), 200);
  assert.equal(filtered.guides[0].id, firstId);
  assert.deepEqual(filtered.pagination, { page: 1, pageSize: 1, hasNextPage: false });
  for (const query of ['ownerId=2', 'status=unknown', 'pageSize=101', 'lessonId=01', 'page=1&page=2']) {
    await result(await client.request('/bridges?' + query, auth), 400, 'INVALID_LIST_QUERY');
  }
  await result(await client.request('/bridges/99', auth), 404, 'NOT_FOUND');
  await result(await client.request('/bridges/500', auth), 500, 'INTERNAL_ERROR');
});

test('PATCH keeps omitted fields, preserves status, and rejects unsafe URLs', async t => {
  const client = await fixture(t);
  const auth = await client.login('owner-fixture');
  const base = '/bridges/' + firstId;
  const updated = await result(await client.request(base, auth, 'PATCH', {
    lessonId: '7', audience: '  Learners  ', primaryUrl: 'https://example.org/material'
  }), 200);
  assert.equal(updated.guide.title, 'draft');
  assert.equal(updated.guide.lessonId, '7');
  assert.equal(updated.guide.audience, 'Learners');
  const cleared = await result(await client.request(base, auth, 'PATCH', { lessonId: null }), 200);
  assert.equal(cleared.guide.lessonId, null);
  assert.equal(cleared.guide.primaryUrl, 'https://example.org/material');
  assert.equal(cleared.guide.status, 'draft');
  for (const body of [{}, { title: null }, { status: 'draft' }, { ownerId: '2' },
    ...['javascript:alert(1)', 'data:text/html,example', 'file:///tmp/demo', 'https://@example.org',
      'https://user@example.org'].map(primaryUrl => ({ primaryUrl }))]) {
    await result(await client.request(base, auth, 'PATCH', body), 400, 'INVALID_GUIDE_INPUT');
  }
  await result(await client.request(base, auth, 'PATCH', { lessonId: '8' }), 400, 'INVALID_LESSON');
  await result(await client.request('/bridges/2', auth, 'PATCH', { title: 'Updated' }), 200);
  for (const id of ['3', '4', '5']) {
    await result(await client.request('/bridges/' + id, auth, 'PATCH', { title: 'Blocked' }), 409, 'INVALID_GUIDE_STATE');
  }
});

test('requirements are scoped to their guide, support summaries, and require an exact reorder set', async t => {
  const client = await fixture(t);
  const auth = await client.login('owner-fixture');
  const base = '/bridges/' + firstId + '/requirements';
  const insert = async description => (await result(await client.request(base, auth, 'POST', { description }), 201)).requirement;
  const first = await insert('Read a pointer declaration');
  const second = await insert('Explain indirection');
  assert.equal(second.position, 2);
  await result(await client.request(base, auth, 'POST', { description: 'x', guideId: '2' }),
    400, 'INVALID_REQUIREMENT_INPUT');

  const updated = await result(await client.request(base + '/' + first.id, auth, 'PATCH', {
    overallAssessment: 'Some sources apply', gapStatus: 'unresolved', unresolvedGap: 'No worked example'
  }), 200);
  assert.equal(updated.requirement.description, first.description);
  assert.equal(updated.requirement.gapStatus, 'unresolved');
  for (const invalid of [{ position: 1 }, { gapStatus: 'partial' }, { description: '   ' }]) {
    await result(await client.request(base + '/' + first.id, auth, 'PATCH', invalid), 400, 'INVALID_REQUIREMENT_INPUT');
  }
  await result(await client.request('/bridges/2/requirements/' + first.id, auth, 'PATCH', { description: 'Mismatch' }),
    404, 'NOT_FOUND');
  const alien = (await result(await client.request('/bridges/2/requirements', auth, 'POST', {
    description: 'Different parent'
  }), 201)).requirement;
  for (const ids of [[first.id], [first.id, first.id], [first.id, '999'], [first.id, alien.id], [1, second.id]]) {
    await result(await client.request(base + '/order', auth, 'PUT', { requirementIds: ids }), 400, 'INVALID_REQUIREMENT_ORDER');
  }
  const ordered = await result(await client.request(base + '/order', auth, 'PUT', {
    requirementIds: [second.id, first.id]
  }), 200);
  assert.deepEqual(ordered.requirements.map(row => [row.id, row.position]), [[second.id, 1], [first.id, 2]]);

  client.referenced.add(first.id);
  await result(await client.request(base + '/' + first.id, auth, 'DELETE'), 409, 'REQUIREMENT_REFERENCED');
  await result(await client.request('/bridges/2/requirements/' + second.id, auth, 'DELETE'), 404, 'NOT_FOUND');
  await result(await client.request(base + '/' + second.id, auth, 'DELETE'), 204);
  const detail = await result(await client.request('/bridges/' + firstId, auth), 200);
  assert.deepEqual(detail.requirements.map(row => row.id), [first.id]);
});

test('transaction rechecks active instructor and locked parent, and rolls back failures', async () => {
  let calls = [];
  let status = 'published';
  let active = 1;
  const connection = {
    async beginTransaction() { calls.push('begin'); },
    async execute(sql) {
      if (sql.startsWith('SELECT role')) {
        calls.push('lock-actor');
        assert.match(sql, /FOR UPDATE/);
        return [[{ role: 'instructor', active }]];
      }
      if (sql.includes('FROM guides')) {
        calls.push('lock-guide');
        assert.match(sql, /FOR UPDATE/);
        return [[{ id: firstId, ownerId: owner.id, status }]];
      }
      calls.push('write');
      throw new Error('injected SQL failure');
    },
    async commit() { calls.push('commit'); },
    async rollback() { calls.push('rollback'); },
    release() { calls.push('release'); }
  };
  const repository = createBridgesRepository({ async getConnection() { return connection; } });
  assert.deepEqual(await repository.update(owner.id, firstId, { title: 'Change' }), { denial: 409 });
  assert.deepEqual(calls, ['begin', 'lock-actor', 'lock-guide', 'rollback', 'release']);
  calls = [];
  active = 0;
  assert.deepEqual(await repository.update(owner.id, firstId, { title: 'Change' }), { denial: 401 });
  assert.deepEqual(calls, ['begin', 'lock-actor', 'rollback', 'release']);
  calls = [];
  active = 1;
  status = 'draft';
  await assert.rejects(repository.update(owner.id, firstId, { title: 'Change' }), /injected SQL failure/);
  assert.deepEqual(calls, ['begin', 'lock-actor', 'lock-guide', 'write', 'rollback', 'release']);
});
