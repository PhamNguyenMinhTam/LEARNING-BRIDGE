import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import session from 'express-session';
import { createApp } from '../server/app.js';
import { createDiscoveryRepository } from '../server/modules/discovery/discovery.repository.js';
import { hashPassword } from '../server/utils/password.js';
import { newStorageKey } from '../server/modules/resources/pdf-storage.js';

test('discovery validates queries, serves explicit fields, and never uses an auth session or ETag', async t => {
  let input;
  const forbidden = () => { throw new Error('Discovery must not access sessions or authentication'); };
  const store = new session.MemoryStore();
  const password = 'fixture-password';
  const passwordHash = await hashPassword(password);
  const users = ['instructor', 'admin'].map((role, index) =>
    ({ id: String(index + 1), role, displayName: 'Fixture', isActive: 1, passwordHash }));
  const authRepository = {
    async findById(id) { return users.find(user => user.id === id); },
    async findByLoginName(role) { return users.find(user => 'fixture-' + user.role === role); }
  };
  let visibility = 'published';
  const detailId = '9007199254740993';
  const aggregate = {
    guide: { id: detailId, title: 'Pointers', priorKnowledge: 'Variables', scopeNote: 'Live local objects', privateNote: 'private' },
    subject: { id: '1', title: 'Programming' }, lesson: { id: '2', subjectId: '1', title: 'Pointers' },
    primaryMaterial: { title: 'Textbook', edition: '2', url: 'https://example.org/textbook' },
    author: { displayName: 'Fixture', email: 'private' },
    requirements: [{ id: '3', position: 1, overallAssessment: 'Partial', gapStatus: 'unresolved',
      unresolvedGap: 'Practice needed', supplementResourceId: '5' }],
    resources: [{ id: '4', resourceType: 'external_url', externalUrl: 'https://example.org/reference' },
      { id: '5', resourceType: 'uploaded_pdf', storageKey: Buffer.from(newStorageKey()),
        originalFilename: 'folder/Handout.pdf', mediaType: 'application/pdf', fileSizeBytes: '16' }],
    mappings: [{ requirementId: '3', resourceId: '4', coverageLevel: 'not_covered', readingLocation: null }],
    steps: [{ id: '6', resourceId: '5', position: 1, readingInstruction: 'Read page 2' }],
    questions: [{ id: '7', requirementId: '3', position: 1, prompt: 'Which address?', explanation: 'Reason',
      options: [{ id: '8', position: 1, text: 'A', isCorrect: true }, { id: '9', position: 2, text: 'B', isCorrect: false }] }],
    readiness: { private: true }, actions: { private: true }
  };
  const app = createApp({
    checkDatabase: async () => {},
    auth: { store, repository: authRepository, config: { secret: 'test-only-secret', secure: false, maxAgeMs: 60_000,
      loginMaxAttempts: 20, loginWindowMs: 60_000 } },
    authoring: { bridgesRepository: {} },
    reviewsRepository: {},
    discoveryRepository: {
      async detail(id) {
        if (id === '42') throw new Error('SELECT private data');
        return id === detailId && visibility === 'published' ? aggregate : null;
      },
      async subjects() { return { rows: [{ id: '1', title: 'Public', publishedGuideCount: 1, privateCount: 4 }], total: 1 }; },
      async lessons(id) {
        return id === '1'
          ? { rows: [{ id: '2', title: 'Public lesson', publishedGuideCount: 1 }], total: 1 }
          : { rows: [], total: 0 };
      },
      async guides(query) {
        input = query;
        if (query.keyword === 'failure') throw new Error('SELECT private_fixture FROM users');
        return { rows: query.page > 1 ? [] : [{
          id: '9007199254740993', title: 'Hàm', audience: 'Beginners', scope: 'Test',
          subjectId: '1', subjectTitle: 'Public', lessonId: '2', lessonTitle: 'Public lesson',
          primaryTitle: 'Reference', primaryEdition: null, instructorName: 'Fixture', updatedAt: 'fixture-date',
          storageKey: 'unsafe', passwordHash: 'unsafe', isActive: 0, questions: ['unsafe']
        }], total: 1 };
      }
    }
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port + '/api';
  async function login(role) {
    const csrf = await fetch(origin + '/auth/csrf');
    const response = await fetch(origin + '/auth/login', {
      method: 'POST', headers: { Cookie: csrf.headers.get('set-cookie').split(';')[0],
        'X-CSRF-Token': (await csrf.json()).data.csrfToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({ loginName: 'fixture-' + role, password })
    });
    assert.equal(response.status, 200);
    await response.json();
    return response.headers.get('set-cookie').split(';')[0];
  }
  async function get(path, status, headers = {}) {
    const res = await fetch(origin + '/public' + path, { headers });
    assert.equal(res.status, status);
    assert.equal(res.headers.get('set-cookie'), null);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    if (status === 200) assert.equal(res.headers.get('etag'), null);
    return res.json();
  }
  const subjects = (await get('/subjects', 200)).data;
  assert.deepEqual(subjects, { subjects: [{ id: '1', title: 'Public', publishedGuideCount: 1 }],
    pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 } });
  assert.equal((await get('/subjects/1/lessons', 200)).data.lessons[0].title, 'Public lesson');
  assert.deepEqual(await get('/subjects/3/lessons', 404), await get('/subjects/4/lessons', 404));
  await get('/subjects/-1/lessons', 400);
  const path = '/bridges?subjectId=1&lessonId=2&q=' + encodeURIComponent('  Hàm %_!  ');
  const result = (await get(path, 200)).data;
  assert.deepEqual(input, { subjectId: '1', lessonId: '2', keyword: 'Hàm %_!', page: 1, pageSize: 20 });
  assert.deepEqual(result.guides[0], {
    id: '9007199254740993', title: 'Hàm', audience: 'Beginners', scope: 'Test',
    subject: { id: '1', title: 'Public' }, lesson: { id: '2', title: 'Public lesson' },
    primaryMaterial: { title: 'Reference', edition: null }, instructor: { displayName: 'Fixture' }, updatedAt: 'fixture-date'
  });
  const cookies = [await login('instructor'), await login('admin')];
  t.mock.method(store, 'get', forbidden);
  t.mock.method(authRepository, 'findById', forbidden);
  for (const cookie of cookies) {
    assert.deepEqual((await get(path, 200, { Cookie: cookie, 'If-None-Match': '*' })).data, result);
  }
  const detailPath = '/bridges/' + detailId;
  const detail = (await get(detailPath, 200)).data;
  assert.equal(detail.guide.priorKnowledge, 'Variables');
  assert.deepEqual(detail.author, { displayName: 'Fixture' });
  assert.equal(detail.requirements[0].unresolvedGap, 'Practice needed');
  assert.deepEqual(detail.mappings.map(row => [row.resourceId, row.coverageLevel]), [['4', 'not_covered']]);
  assert.equal(detail.resources[0].externalUrl, 'https://example.org/reference');
  assert.deepEqual(detail.resources[1], { id: '5', resourceType: 'uploaded_pdf', fileUrl: '/api/resources/5/file',
    filename: 'Handout.pdf', mediaType: 'application/pdf', fileSizeBytes: '16' });
  assert.equal(detail.questions[0].explanation, 'Reason');
  assert.deepEqual(detail.questions[0].options.map(row => row.isCorrect), [true, false]);
  assert.ok(!JSON.stringify(detail).includes('private'));
  for (const status of ['draft', 'hidden', 'pending_review', 'changes_requested']) {
    visibility = status;
    for (const cookie of cookies) await get(detailPath, 404, { Cookie: cookie });
  }
  visibility = 'published';
  await get('/bridges/0', 400);
  assert.equal((await get('/bridges/42', 500)).error.code, 'INTERNAL_ERROR');
  aggregate.resources[0].externalUrl = 'https://localhost/private';
  assert.equal((await get(detailPath, 503)).error.code, 'PUBLIC_GUIDE_UNAVAILABLE');
  aggregate.resources[0].externalUrl = 'https://example.org/reference';
  aggregate.steps[0].resourceId = '99';
  assert.equal((await get(detailPath, 503)).error.code, 'PUBLIC_GUIDE_UNAVAILABLE');
  const empty = (await get('/bridges?q=%20&page=2&pageSize=1', 200)).data;
  assert.equal(input.keyword, '');
  assert.deepEqual(empty, { guides: [], pagination: { page: 2, pageSize: 1, total: 1, totalPages: 1 } });
  for (const query of ['subjectId=18446744073709551616', 'lessonId=x', 'q=a&q=b', 'page=1.5', 'page=-1',
    'page=1000001', 'pageSize=0', 'pageSize=101', 'status=draft', 'q=' + 'a'.repeat(121)]) {
    await get('/bridges?' + query, 400);
  }
  assert.deepEqual((await get('/bridges?q=failure', 500)).error,
    { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' });
  await get('/bridges/43', 404);
  for (const path of ['/subjects', '/reviews', '/bridges']) {
    const res = await fetch(origin + path);
    assert.equal(res.status, 401);
    await res.text();
  }
});

test('public detail applies publication in the parent SQL before reading any children', async () => {
  let queries = 0;
  const repository = createDiscoveryRepository({ async getConnection() {
    return {
      async query() {},
      async execute(sql, values) {
        queries++;
        assert.match(sql, /WHERE g.id = CAST\(\? AS UNSIGNED\) AND g.status = 'published'/);
        assert.deepEqual(values, ['9007199254740993']);
        return [[]];
      },
      async commit() {},
      release() {}
    };
  } });
  assert.equal(await repository.detail('9007199254740993'), null);
  assert.equal(queries, 1);
});

test('guide search binds literal patterns, counts and pages on one read-only connection', async () => {
  const calls = [];
  const connection = {
    async query(sql) { calls.push(sql); },
    async execute(sql, values) {
      calls.push(values);
      assert.match(sql, /g.status = 'published'/);
      assert.match(sql, /s.id = CAST\(\? AS UNSIGNED\).*l.id = CAST\(\? AS UNSIGNED\)/s);
      assert.equal((sql.match(/ESCAPE '!'/g) ?? []).length, 4);
      if (sql.startsWith('SELECT COUNT')) return [[{ total: 6 }]];
      assert.match(sql, /ORDER BY g.id DESC LIMIT \? OFFSET \?$/);
      return [[{ id: '1' }]];
    },
    async commit() { calls.push('commit'); },
    release() { calls.push('release'); }
  };
  const repository = createDiscoveryRepository({ async getConnection() { return connection; } });
  const result = await repository.guides({ keyword: '%_!\\', subjectId: '1', lessonId: '2', page: 2, pageSize: 2 });
  const pattern = '%!%!_!!\\%';
  const bindings = ['1', '2', pattern, pattern, pattern, pattern];
  assert.deepEqual(result, { rows: [{ id: '1' }], total: 6 });
  assert.deepEqual(calls, ['SET TRANSACTION ISOLATION LEVEL REPEATABLE READ',
    'START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY', bindings, [...bindings, 2, 2], 'commit', 'release']);
});
