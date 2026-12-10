import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import session from 'express-session';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/utils/password.js';
import { createFeedbackRepository } from '../server/modules/feedback/feedback.repository.js';

test('public feedback isolates identity, validates origin and payload, and protects admin operations', async t => {
  const password = 'fixture-password';
  const passwordHash = await hashPassword(password);
  const users = ['instructor', 'admin'].map((role, index) =>
    ({ id: String(index + 1), role, displayName: 'Fixture', isActive: 1, passwordHash }));
  const submitted = [];
  const row = { id: '9', category: 'other', message: 'Fixture text', status: 'open',
    guideId: '1', guideTitle: 'Guide', guideStatus: 'hidden', resourceId: null, resolvedAt: null,
    resolverName: null, passwordHash: 'private' };
  let query;
  const origin = 'https://learn.example.org';
  const app = createApp({
    checkDatabase: async () => {},
    feedbackConfig: { origin, clientLimit: 40, globalLimit: 50 },
    feedbackRepository: {
      async submit(id, data) {
        if (id === '3') throw new Error('SQL diagnostic');
        if (id !== '1' || (data.resourceId && data.resourceId !== '8')) return { denial: 404 };
        submitted.push(data);
        return {};
      },
      async list(input) { query = input; return { rows: [row], total: 1 }; },
      async detail(id) { return id === '9' ? row : null; },
      async resolve(actorId, id) {
        assert.equal(actorId, '2');
        return id === '9' ? { row: { ...row, status: 'resolved', resolverName: 'Admin fixture' } } : { denial: 404 };
      }
    },
    auth: { store: new session.MemoryStore(), config: { secret: 'fixture-only-secret', secure: false,
      maxAgeMs: 60_000, loginMaxAttempts: 20, loginWindowMs: 60_000 },
      repository: { async findById(id) { return users.find(u => u.id === id); },
        async findByLoginName(name) { return users.find(u => 'fixture-' + u.role === name); } } }
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  function call(path, method = 'GET', body, headers = {}) {
    const requestHeaders = body === undefined ? headers : { 'Content-Type': 'application/json', ...headers };
    return fetch(base + path, { method, headers: requestHeaders, body: body === undefined ? undefined : JSON.stringify(body) });
  }
  async function login(role) {
    const csrf = await call('/auth/csrf');
    const result = await call('/auth/login', 'POST', { loginName: 'fixture-' + role, password },
      { Cookie: csrf.headers.get('set-cookie').split(';')[0], 'X-CSRF-Token': (await csrf.json()).data.csrfToken });
    assert.equal(result.status, 200);
    return { Cookie: result.headers.get('set-cookie').split(';')[0], 'X-CSRF-Token': (await result.json()).data.csrfToken };
  }
  async function expect(response, status, code) {
    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const body = await response.json();
    if (code) assert.equal(body.error.code, code);
    return body;
  }
  const path = '/public/bridges/1/feedback';
  const body = { category: 'other', message: '  Phản hồi  ' };
  const publicResponse = await call(path, 'POST', body);
  assert.equal(publicResponse.headers.get('set-cookie'), null);
  assert.deepEqual((await expect(publicResponse, 201)).data, { accepted: true });
  const admin = await login('admin'), instructor = await login('instructor');
  for (const category of ['broken_link', 'unclear_instruction', 'missing_content']) {
    const response = await call(path, 'POST', { ...body, category, resourceId: '8' },
      { Origin: origin, Cookie: instructor.Cookie, 'Sec-Fetch-Site': 'same-origin' });
    assert.equal(response.headers.get('set-cookie'), null);
    await expect(response, 201);
  }
  assert.deepEqual(submitted[0], { category: 'other', message: 'Phản hồi', resourceId: null });
  assert.deepEqual(Object.keys(submitted[1]).sort(), ['category', 'message', 'resourceId']);
  await expect(await call(path, 'POST', body, { Origin: 'https://elsewhere.example.org' }), 403);
  await expect(await call(path, 'POST', body, { Origin: origin, 'Sec-Fetch-Site': 'cross-site' }), 403);
  await expect(await call(path, 'POST', body, { 'Content-Type': 'text/plain' }), 415);
  await expect(await call(path, 'POST', { ...body, message: 'a'.repeat(17000) }), 413);
  for (const invalid of [{}, { ...body, authorId: '1' }, { ...body, message: ' ' },
    { ...body, message: '🐱'.repeat(1001) }, { ...body, resourceId: 8 }, { ...body, category: 'unknown' }]) {
    await expect(await call(path, 'POST', invalid), 400);
  }
  await expect(await call(path, 'POST', { ...body, resourceId: '99' }), 404);
  await expect(await call('/public/bridges/2/feedback', 'POST', body), 404);
  await expect(await call('/public/bridges/0/feedback', 'POST', body), 400);
  assert.deepEqual((await expect(await call('/public/bridges/3/feedback', 'POST', body), 500)).error,
    { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' });
  await expect(await call('/feedback/9'), 401);
  await expect(await call('/feedback/9', 'GET', undefined, instructor), 403);
  await expect(await call('/feedback/9/status', 'PATCH', { status: 'resolved' }, { Cookie: admin.Cookie }), 403);
  await expect(await call('/feedback/9/status', 'PATCH', { status: 'open' }, admin), 400);
  await expect(await call('/feedback/9/status', 'PATCH', { status: 'resolved', resolvedBy: '1' }, admin), 400);
  const resolved = (await expect(await call('/feedback/9/status', 'PATCH', { status: 'resolved' }, admin), 200)).data.feedback;
  assert.equal(resolved.status, 'resolved');
  assert.deepEqual(resolved.resolver, { displayName: 'Admin fixture' });
  const list = (await expect(await call('/feedback?category=other&guideId=1&pageSize=1', 'GET', undefined, admin), 200)).data;
  assert.deepEqual(query, { category: 'other', status: 'open', guideId: '1', resourceId: undefined, page: 1, pageSize: 1 });
  assert.equal(list.feedback[0].guide.status, 'hidden');
  assert.ok(!Object.hasOwn(list.feedback[0], 'passwordHash'));
  await expect(await call('/feedback?status=all', 'GET', undefined, admin), 400);
  await expect(await call('/feedback/10', 'GET', undefined, admin), 404);
  await expect(await call('/public/bridges/1/feedback'), 404);
});

test('submission rate limit rejects repeat requests before another write', async t => {
  let writes = 0;
  const app = createApp({ checkDatabase: async () => {}, feedbackConfig: { clientLimit: 1, globalLimit: 2 },
    feedbackRepository: { async submit() { writes++; return {}; } } });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port + '/api/public/bridges/1/feedback';
  const send = () => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ category: 'other', message: 'Fixture' }) });
  const first = await send();
  assert.equal(first.status, 201);
  await first.json();
  for (let attempt = 0; attempt < 2; attempt++) {
    const blocked = await send();
    assert.equal(blocked.status, 429);
    assert.equal((await blocked.json()).error.code, 'RATE_LIMITED');
  }
  assert.equal(writes, 1);
});

test('submission locks published guide, rolls back failed inserts, and releases the connection', async () => {
  const calls = [];
  const connection = {
    async beginTransaction() { calls.push('begin'); },
    async execute(sql) {
      if (sql.includes('FROM guides')) {
        assert.match(sql, /FOR UPDATE$/);
        calls.push('guide');
        return [[{ id: '1', ownerId: '2', status: 'published' }]];
      }
      calls.push('insert');
      throw new Error('fixture insert failure');
    },
    async rollback() { calls.push('rollback'); },
    release() { calls.push('release'); }
  };
  const repository = createFeedbackRepository({ async getConnection() { return connection; } });
  await assert.rejects(repository.submit('1', { category: 'other', message: 'Fixture', resourceId: null }),
    /fixture insert failure/);
  assert.deepEqual(calls, ['begin', 'guide', 'insert', 'rollback', 'release']);
});
