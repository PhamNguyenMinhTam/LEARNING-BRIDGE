import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { before, test } from 'node:test';
import session from 'express-session';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/utils/password.js';
import { bridgeAccessDenial } from '../server/modules/bridges/bridge-policy.js';
import { createCoverageRepository } from '../server/modules/bridges/coverage.repository.js';

const password = randomBytes(24).toString('hex');
const guideId = '9007199254740993';
const base = '/bridges/' + guideId;
const states = ['draft', 'changes_requested', 'pending_review', 'published', 'hidden'];
const partial = { coverageLevel: 'partial', readingLocation: '  Mục 2  ', explanation: '  Covers one part.  ' };
const absentCoverage = { coverageLevel: 'not_covered', explanation: 'This does not teach the skill.' };
let passwordHash;
before(async () => { passwordHash = await hashPassword(password); });

async function fixture(t) {
  const users = ['instructor', 'instructor', 'admin'].map((role, index) => ({
    id: String(index + 1), role, displayName: 'Fixture', isActive: 1, passwordHash
  }));
  const guide = { id: guideId, ownerId: '1', status: 'draft' };
  const requirements = [{ id: '10', position: 1, description: 'First' }, { id: '9', position: 2, description: 'Second' }];
  const resources = [{ id: '2', title: 'Link', resourceType: 'external_url', resourceRole: 'main_alternative' },
    { id: '11', title: 'PDF', resourceType: 'uploaded_pdf', resourceRole: 'supplementary' }];
  const mappings = new Map();
  function check(actor, action, id) {
    return bridgeAccessDenial(action, actor, id === guideId ? guide : undefined);
  }
  function write(actorId, id, requirementId, resourceId, operation) {
    const denial = check(users.find(user => user.id === actorId), 'edit', id);
    if (denial) return { denial };
    if (!requirements.some(row => row.id === requirementId) || !resources.some(row => row.id === resourceId)) {
      return { denial: 404 };
    }
    return operation(requirementId + '/' + resourceId);
  }
  const app = createApp({
    checkDatabase: async () => {},
    auth: {
      store: new session.MemoryStore(),
      config: { secret: randomBytes(32).toString('hex'), secure: false, maxAgeMs: 60_000,
        loginMaxAttempts: 20, loginWindowMs: 60_000 },
      repository: {
        async findById(id) { return users.find(user => user.id === id); },
        async findByLoginName(name) { return users.find(user => name === 'user-' + user.id); }
      }
    },
    authoring: {
      bridgesRepository: {},
      coverageRepository: {
        async read(actor, id, matrix) {
          if (id === '500') throw new Error('SELECT private fixture');
          const denial = check(actor, 'readInternal', id);
          if (denial) return { denial };
          const rows = [...mappings.values()];
          return { data: matrix ? { guide: { id, status: guide.status }, requirements, resources, mappings: rows }
            : { mappings: rows } };
        },
        async put(actorId, id, requirementId, resourceId, input) {
          return write(actorId, id, requirementId, resourceId, key => {
            const created = !mappings.has(key);
            const mapping = { requirementId, resourceId, ...input };
            mappings.set(key, mapping);
            return { created, data: { mapping } };
          });
        },
        async remove(actorId, id, requirementId, resourceId) {
          return write(actorId, id, requirementId, resourceId, key => ({ changed: mappings.delete(key) }));
        }
      }
    }
  });
  const server = createServer(app);
  const ready = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await ready;
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port + '/api';
  function request(path, auth = {}, method = 'GET', body) {
    return fetch(origin + path, { method,
      headers: {
        ...(auth.cookie ? { Cookie: auth.cookie } : {}),
        ...(auth.token ? { 'X-CSRF-Token': auth.token } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  }
  async function login(id) {
    const csrf = await request('/auth/csrf');
    const response = await request('/auth/login', {
      cookie: csrf.headers.get('set-cookie').split(';')[0], token: (await csrf.json()).data.csrfToken
    }, 'POST', { loginName: 'user-' + id, password });
    assert.equal(response.status, 200);
    return { cookie: response.headers.get('set-cookie').split(';')[0], token: (await response.json()).data.csrfToken };
  }
  return { request, login, guide };
}

async function outcome(response, status, code) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  if (status === 204) return assert.equal(await response.text(), '');
  const body = await response.json();
  if (code) {
    assert.equal(body.success, false);
    assert.equal(body.error.code, code);
    assert.doesNotMatch(body.error.message, /SELECT|private fixture/);
  } else {
    assert.equal(body.success, true);
    return body.data;
  }
}

test('coverage authoring enforces ownership, roles, CSRF and editable states', async t => {
  const client = await fixture(t);
  const owner = await client.login(1);
  const other = await client.login(2);
  const admin = await client.login(3);
  const list = base + '/coverage-mappings';
  const pair = list + '/10/2';
  await outcome(await client.request(list), 401, 'AUTHENTICATION_REQUIRED');
  await outcome(await client.request(list, admin), 403, 'FORBIDDEN');
  await outcome(await client.request(pair, admin, 'PUT', partial), 403, 'FORBIDDEN');
  await outcome(await client.request(list, other), 404, 'NOT_FOUND');
  await outcome(await client.request(pair, other, 'DELETE'), 404, 'NOT_FOUND');
  for (const method of ['PUT', 'DELETE']) {
    await outcome(await client.request(pair, { cookie: owner.cookie }, method, partial), 403, 'INVALID_CSRF_TOKEN');
  }
  for (const status of states) {
    client.guide.status = status;
    assert.equal((await outcome(await client.request(base + '/coverage-matrix', owner), 200)).guide.status, status);
    if (['draft', 'changes_requested'].includes(status)) {
      await outcome(await client.request(pair, owner, 'PUT', partial), status === 'draft' ? 201 : 200);
    } else {
      await outcome(await client.request(pair, owner, 'PUT', partial), 409, 'INVALID_GUIDE_STATE');
      await outcome(await client.request(pair, owner, 'DELETE'), 409, 'INVALID_GUIDE_STATE');
    }
  }
  await outcome(await client.request('/bridges/500/coverage-matrix', owner), 500, 'INTERNAL_ERROR');
});

test('PUT validates fields and replaces a unique pair without conflating absence and not_covered', async t => {
  const client = await fixture(t);
  const owner = await client.login(1);
  const list = base + '/coverage-mappings';
  const pair = list + '/10/2';
  for (const body of [{}, { ...partial, coverageLevel: 'unmapped' },
    { ...partial, explanation: ' ' }, { ...partial, readingLocation: null },
    { ...absentCoverage, readingLocation: '' }, { ...partial, readingLocation: 'a'.repeat(401) },
    ...['guideId', 'requirementId', 'resourceId', 'ownerId', 'reviewer', 'verified'].map(key => ({ ...partial, [key]: '2' }))]) {
    await outcome(await client.request(pair, owner, 'PUT', body), 400, 'INVALID_COVERAGE_INPUT');
  }
  await outcome(await client.request(list + '/01/2', owner, 'PUT', partial), 400, 'INVALID_ID');
  await outcome(await client.request(list + '/10/99', owner, 'PUT', partial), 404, 'NOT_FOUND');
  await outcome(await client.request(list + '/99/2', owner, 'DELETE'), 404, 'NOT_FOUND');
  const created = await outcome(await client.request(pair, owner, 'PUT', partial), 201);
  assert.equal(created.mapping.readingLocation, 'Mục 2');
  const covered = await outcome(await client.request(pair, owner, 'PUT', { ...partial, coverageLevel: 'covered' }), 200);
  assert.equal(covered.mapping.coverageLevel, 'covered');
  const replaced = await outcome(await client.request(pair, owner, 'PUT', absentCoverage), 200);
  assert.equal(replaced.mapping.readingLocation, null);
  await outcome(await client.request(pair, owner, 'PUT', absentCoverage), 200);
  const matrix = await outcome(await client.request(base + '/coverage-matrix', owner), 200);
  assert.deepEqual(matrix.requirements.map(row => row.id), ['10', '9']);
  assert.deepEqual(matrix.resources.map(row => row.id), ['2', '11']);
  assert.ok(matrix.resources.every(row => !Object.hasOwn(row, 'externalUrl') && !Object.hasOwn(row, 'storageKey')));
  assert.deepEqual(matrix.mappings, [replaced.mapping]);
  assert.equal(matrix.mappings[0].coverageLevel, 'not_covered');

  await outcome(await client.request(pair, owner, 'DELETE'), 204);
  await outcome(await client.request(pair, owner, 'DELETE'), 204);
  assert.deepEqual((await outcome(await client.request(list, owner), 200)).mappings, []);
  const after = await outcome(await client.request(base + '/coverage-matrix', owner), 200);
  assert.equal(after.requirements.length, 2);
  assert.equal(after.resources.length, 2);
});

test('mutation transaction locks and rechecks the parent and rolls back before releasing', async () => {
  let status = 'published';
  const events = [];
  const db = {
    async beginTransaction() { events.push('begin'); },
    async execute(sql) {
      if (sql.startsWith('SELECT role')) return [[{ active: 1, role: 'instructor' }]];
      if (sql.includes('FROM guides')) {
        assert.match(sql, /FOR UPDATE/);
        events.push('lock');
        return [[{ id: guideId, ownerId: '1', status }]];
      }
      if (sql.includes('JOIN resources')) return [[{ exists: 1 }]];
      throw new Error('Fixture query failure');
    },
    async rollback() { events.push('rollback'); },
    release() { events.push('release'); }
  };
  const repo = createCoverageRepository({ async getConnection() { return db; } });
  assert.deepEqual(await repo.remove('1', guideId, '10', '2'), { denial: 409 });
  assert.deepEqual(events.splice(0), ['begin', 'lock', 'rollback', 'release']);
  status = 'draft';
  await assert.rejects(repo.remove('1', guideId, '10', '2'), /Fixture query failure/);
  assert.deepEqual(events, ['begin', 'lock', 'rollback', 'release']);
});
