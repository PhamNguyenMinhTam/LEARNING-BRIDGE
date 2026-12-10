import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import session from 'express-session';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/utils/password.js';
import { bridgeAccessDenial } from '../server/modules/bridges/bridge-policy.js';
import { createGuideLifecycleRepository } from '../server/modules/bridges/guide-lifecycle.repository.js';
import { ReadinessStorageError } from '../server/modules/bridges/guide-readiness.js';

const guideId = '9007199254740993';
const guide = { id: guideId, ownerId: '1', status: 'published' };

test('lifecycle writes lock the account and guide, roll back either failed write, and release', async () => {
  for (const failure of ['UPDATE', 'INSERT', null]) {
    const calls = [];
    const db = {
      async beginTransaction() { calls.push('begin'); },
      async execute(sql, values) {
        if (sql.includes('FROM users')) {
          assert.match(sql, /FOR UPDATE$/);
          calls.push('account');
          return [[{ role: 'instructor', active: 1 }]];
        }
        if (sql.includes('FROM guides AS g')) {
          assert.match(sql, /FOR UPDATE$/);
          calls.push('parent');
          return [[guide]];
        }
        const operation = sql.split(' ')[0];
        calls.push(operation);
        if (failure === operation) throw new Error('write failed');
        if (operation === 'UPDATE') {
          assert.deepEqual(values, ['draft', guideId, 'published']);
          return [{ affectedRows: 1 }];
        }
        if (operation === 'INSERT') {
          assert.deepEqual(values, [guideId, '1', 'start_revision', 'published', 'draft', null, null, null, null]);
          return [{}];
        }
        return [[{ updatedAt: 'content-time', occurredAt: 'event-time' }]];
      },
      async rollback() { calls.push('rollback'); },
      async commit() { calls.push('commit'); },
      release() { calls.push('release'); }
    };
    const lifecycle = createGuideLifecycleRepository({ async getConnection() { return db; } });
    const attempt = lifecycle.startRevision('1', guideId);
    if (failure) await assert.rejects(attempt, /write failed/);
    else assert.deepEqual((await attempt).data, { guideId, previousStatus: 'published', status: 'draft',
      action: 'start_revision', updatedAt: 'content-time', occurredAt: 'event-time' });
    const tail = failure === 'UPDATE' ? ['rollback'] : failure ? ['INSERT', 'rollback'] : ['INSERT', 'SELECT', 'commit'];
    assert.deepEqual(calls, ['begin', 'account', 'parent', 'UPDATE', ...tail, 'release']);
  }
});

test('lifecycle HTTP enforces auth, ownership, CSRF, exact bodies, readiness errors and history pagination', async t => {
  const password = 'fixture-only-password';
  const passwordHash = await hashPassword(password);
  const users = ['instructor', 'instructor', 'admin'].map((role, i) =>
    ({ id: String(i + 1), role, isActive: 1, displayName: 'Fixture', passwordHash }));
  const find = id => users.find(user => user.id === id);
  const target = id => id === guideId ? guide : undefined;
  let outcome;
  const lifecycle = {
    async submit(id, targetId) {
      const denial = bridgeAccessDenial('submit', find(id), target(targetId));
      if (denial) return { denial };
      if (outcome instanceof Error) throw outcome;
      return outcome;
    },
    async startRevision(id, targetId) {
      const denial = bridgeAccessDenial('startRevision', find(id), target(targetId));
      return denial ? { denial } : { data: { status: 'draft' } };
    },
    async history(actor, targetId, pagination) {
      const denial = bridgeAccessDenial('readInternal', actor, target(targetId));
      return denial ? { denial } : { data: { events: [], pagination } };
    }
  };
  const app = createApp({
    checkDatabase: async () => {},
    auth: { store: new session.MemoryStore(), config: { secret: randomBytes(32).toString('hex'), secure: false,
      maxAgeMs: 60_000, loginMaxAttempts: 20, loginWindowMs: 60_000 },
    repository: { async findById(id) { return find(id); }, async findByLoginName(name) { return find(name.slice(5)); } } },
    authoring: { bridgesRepository: {}, lifecycle }
  });
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port + '/api';
  function send(path, auth = {}, method = 'GET', body, contentType = 'application/json') {
    return fetch(origin + path, { method, headers: {
      ...(auth.cookie ? { Cookie: auth.cookie } : {}), ...(auth.token ? { 'X-CSRF-Token': auth.token } : {}),
      ...(body === undefined ? {} : { 'Content-Type': contentType })
    }, body: body === undefined ? undefined : JSON.stringify(body) });
  }
  async function login(id) {
    const csrf = await send('/auth/csrf');
    const response = await send('/auth/login', { cookie: csrf.headers.get('set-cookie').split(';')[0],
      token: (await csrf.json()).data.csrfToken }, 'POST', { loginName: 'user-' + id, password });
    assert.equal(response.status, 200);
    return { cookie: response.headers.get('set-cookie').split(';')[0], token: (await response.json()).data.csrfToken };
  }
  async function expect(response, status, code) {
    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const body = await response.json();
    if (code) assert.equal(body.error.code, code);
    return body;
  }

  const base = '/bridges/' + guideId;
  const submit = base + '/submit';
  const revise = base + '/start-revision';
  const history = base + '/history';
  const acknowledgement = { acknowledgePublicRemoval: true };
  await expect(await send(history), 401, 'AUTHENTICATION_REQUIRED');
  const owner = await login(1), other = await login(2), admin = await login(3);
  await expect(await send(history, admin), 403, 'FORBIDDEN');
  await expect(await send(submit, admin, 'POST'), 403, 'FORBIDDEN');
  await expect(await send(history, other), 404, 'NOT_FOUND');
  await expect(await send(submit, other, 'POST'), 404, 'NOT_FOUND');
  await expect(await send(revise, other, 'POST', acknowledgement), 404, 'NOT_FOUND');
  await expect(await send('/bridges/0/history', owner), 400, 'INVALID_ID');
  await expect(await send(history + '?pageSize=101', owner), 400, 'INVALID_LIST_QUERY');
  assert.deepEqual((await expect(await send(history + '?page=2&pageSize=1', owner), 200)).data.pagination,
    { page: 2, pageSize: 1 });
  for (const path of [submit, revise]) {
    await expect(await send(path, { cookie: owner.cookie }, 'POST'), 403, 'INVALID_CSRF_TOKEN');
  }
  for (const body of [{ status: 'published' }, { ownerId: '2' }, { readiness: { canSubmit: true } }, []]) {
    await expect(await send(submit, owner, 'POST', body), 400, 'INVALID_SUBMISSION_BODY');
  }
  await expect(await send(submit, owner, 'POST', {}, 'text/plain'), 400, 'INVALID_SUBMISSION_BODY');
  for (const body of [undefined, {}, { acknowledgePublicRemoval: false }, { ...acknowledgement, status: 'draft' }]) {
    await expect(await send(revise, owner, 'POST', body), 400, 'PUBLIC_REMOVAL_ACKNOWLEDGEMENT_REQUIRED');
  }
  await expect(await send(revise, owner, 'POST', acknowledgement), 200);
  for (const status of ['pending_review', 'published', 'hidden']) {
    guide.status = status;
    await expect(await send(submit, owner, 'POST'), 409, 'INVALID_GUIDE_STATE');
    if (status !== 'published') await expect(await send(revise, owner, 'POST', acknowledgement), 409);
  }
  guide.status = 'draft';
  const errors = [{ code: 'PDF_FILE_MISSING', resourceId: '13' }];
  outcome = { denial: 422, readiness: { errors, warnings: [] } };
  assert.deepEqual((await expect(await send(submit, owner, 'POST'), 422, 'GUIDE_NOT_READY')).error.errors, errors);
  outcome = new ReadinessStorageError('private fixture details');
  await expect(await send(submit, owner, 'POST', {}), 503, 'READINESS_UNAVAILABLE');
  find('1').isActive = 0;
  await expect(await send(history, owner), 401, 'AUTHENTICATION_REQUIRED');
});
