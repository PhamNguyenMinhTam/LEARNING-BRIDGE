import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import session from 'express-session';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/utils/password.js';
import { createReviewsRepository } from '../server/modules/reviews/reviews.repository.js';
import { readApproval, readReviewReason } from '../server/modules/reviews/reviews.validation.js';
import { ReadinessStorageError } from '../server/modules/bridges/guide-readiness.js';

const checks = { contentReviewed: true, sourceAccessReviewed: true, rightsInformationReviewed: true, limitationsReviewed: true };
const approval = { checks, subjectMatterReview: { performed: false } };

test('review reasons and approval attestations validate exact fields and attribution', () => {
  assert.deepEqual(readReviewReason({ reason: '  Cần bổ sung ví dụ. ' }), { reason: 'Cần bổ sung ví dụ.' });
  assert.equal(readReviewReason({ reason: '😺'.repeat(4001) }), null);
  assert.equal(readReviewReason({ reason: ' ', actorId: '1' }), null);
  assert.deepEqual(readApproval(approval), { ...approval, reason: null });
  const documented = { checks, subjectMatterReview: { performed: true, reviewer: ' Nguyễn An ' }, note: ' Đã duyệt. ' };
  assert.deepEqual(readApproval(documented), {
    checks, subjectMatterReview: { performed: true, reviewer: 'Nguyễn An' }, reason: 'Đã duyệt.'
  });
  for (const invalid of [
    { ...approval, status: 'published' }, { ...approval, actorId: '1' }, { ...approval, readiness: {} },
    { ...approval, checks: { ...checks, contentReviewed: false } },
    { ...approval, checks: { ...checks, extra: true } },
    { ...approval, subjectMatterReview: { performed: 'false' } },
    { ...approval, subjectMatterReview: { performed: false, reviewer: 'An' } },
    { ...documented, note: '' }, { ...documented, subjectMatterReview: { performed: true } }
  ]) assert.equal(readApproval(invalid), null);
});

test('admin route guards and responses cover permissions, filters, CSRF, readiness, and service faults', async t => {
  const password = 'fixture-password';
  const passwordHash = await hashPassword(password);
  const users = [
    { id: '1', role: 'admin', isActive: 1, displayName: 'Fixture admin', passwordHash },
    { id: '2', role: 'instructor', isActive: 1, displayName: 'Fixture instructor', passwordHash }
  ];
  const find = id => users.find(u => u.id === id);
  let outcome = { data: {} };
  const app = createApp({
    checkDatabase: async () => {},
    auth: { store: new session.MemoryStore(),
      config: { secret: randomBytes(32).toString('hex'), secure: false,
        maxAgeMs: 60_000, loginMaxAttempts: 20, loginWindowMs: 60_000 },
      repository: { async findById(id) { return find(id); }, async findByLoginName(name) { return find(name.slice(5)); } } },
    reviewsRepository: {
      async list(query) { return { data: query }; },
      async detail() { return outcome; },
      async history(_actor, _id, query) { return { data: query }; },
      async approve(_actor, _id, body) {
        if (!readApproval(body)) return { invalidInput: true, denial: 400 };
        if (outcome instanceof Error) throw outcome;
        return outcome;
      },
      async moderate(_actor, _id, operation, body) { return { data: { operation, ...body } }; }
    }
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port + '/api';
  const send = (path, auth = {}, method = 'GET', body) => fetch(origin + path, {
    method, headers: { ...(auth.cookie ? { Cookie: auth.cookie } : {}), ...(auth.token ? { 'X-CSRF-Token': auth.token } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: JSON.stringify(body)
  });
  async function login(id) {
    const csrf = await send('/auth/csrf');
    const auth = { cookie: csrf.headers.get('set-cookie').split(';')[0], token: (await csrf.json()).data.csrfToken };
    const loggedIn = await send('/auth/login', auth, 'POST', { loginName: 'user-' + id, password });
    assert.equal(loggedIn.status, 200);
    return { cookie: loggedIn.headers.get('set-cookie').split(';')[0], token: (await loggedIn.json()).data.csrfToken };
  }
  async function expect(response, status, code) {
    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const body = await response.json();
    if (code) assert.equal(body.error.code, code);
    return body;
  }
  const detail = '/reviews/9007199254740993';
  await expect(await send('/reviews'), 401, 'AUTHENTICATION_REQUIRED');
  const admin = await login(1), instructor = await login(2);
  await expect(await send(detail, instructor), 403, 'FORBIDDEN');
  assert.deepEqual((await expect(await send('/reviews', admin), 200)).data, { page: 1, pageSize: 20, status: 'pending_review' });
  assert.deepEqual((await expect(await send('/reviews?status=hidden&subjectId=2&lessonId=3&page=2&pageSize=1', admin), 200)).data,
    { page: 2, pageSize: 1, status: 'hidden', subjectId: '2', lessonId: '3' });
  for (const query of ['status=unknown', 'status=draft&status=hidden', 'subjectId=0', 'pageSize=101']) {
    await expect(await send('/reviews?' + query, admin), 400, 'INVALID_LIST_QUERY');
  }
  await expect(await send('/reviews/0', admin), 400, 'INVALID_ID');
  assert.deepEqual((await expect(await send(detail + '/history?pageSize=1', admin), 200)).data, { page: 1, pageSize: 1 });
  for (const suffix of ['/approve', '/request-changes', '/hide', '/return-to-draft']) {
    await expect(await send(detail + suffix, instructor, 'POST', approval), 403, 'FORBIDDEN');
    await expect(await send(detail + suffix, { cookie: admin.cookie }, 'POST', approval), 403, 'INVALID_CSRF_TOKEN');
  }
  for (const suffix of ['/request-changes', '/hide', '/return-to-draft']) {
    await expect(await send(detail + suffix, admin, 'POST', { reason: ' ', actorId: '2' }), 400, 'INVALID_REVIEW_REASON');
    await expect(await send(detail + suffix, admin, 'POST', { reason: 'Cần sửa.' }), 200);
  }
  await expect(await send(detail + '/approve', admin, 'POST', {}), 400, 'INVALID_APPROVAL');
  outcome = { denial: 409 };
  await expect(await send(detail + '/approve', admin, 'POST', approval), 409, 'INVALID_GUIDE_STATE');
  const errors = [{ code: 'PDF_FILE_MISSING', resourceId: '9' }];
  outcome = { denial: 422, readiness: { errors, warnings: [] } };
  assert.deepEqual((await expect(await send(detail + '/approve', admin, 'POST', approval), 422, 'GUIDE_NOT_READY')).error.errors, errors);
  outcome = new ReadinessStorageError('private details');
  await expect(await send(detail + '/approve', admin, 'POST', approval), 503, 'READINESS_UNAVAILABLE');
  users[0].isActive = 0;
  await expect(await send(detail, admin), 401, 'AUTHENTICATION_REQUIRED');
});

test('moderation checks the locked admin and guide, rolls back a failed history insert and releases the connection', async () => {
  const calls = [];
  const connection = {
    async beginTransaction() { calls.push('begin'); },
    async execute(sql, values) {
      if (sql.includes('FROM users')) {
        calls.push('actor');
        assert.match(sql, /FOR UPDATE$/);
        return [[{ role: 'admin', active: 1 }]];
      }
      if (sql.includes('FROM guides')) {
        calls.push('guide');
        assert.match(sql, /FOR UPDATE$/);
        return [[{ id: '9', ownerId: '2', status: 'published' }]];
      }
      if (sql.startsWith('UPDATE')) {
        calls.push('update');
        assert.deepEqual(values, ['hidden', '9', 'published']);
        return [{ affectedRows: 1 }];
      }
      calls.push('event');
      assert.deepEqual(values, ['9', '1', 'hide', 'published', 'hidden', 'Broken source', null, null, null]);
      throw new Error('event failure');
    },
    async rollback() { calls.push('rollback'); },
    release() { calls.push('release'); }
  };
  const repository = createReviewsRepository({ async getConnection() { return connection; } });
  await assert.rejects(repository.moderate('1', '9', 'hide', { reason: 'Broken source' }), /event failure/);
  assert.deepEqual(calls, ['begin', 'actor', 'guide', 'update', 'event', 'rollback', 'release']);
});
