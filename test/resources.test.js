import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { before, test } from 'node:test';
import session from 'express-session';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/utils/password.js';
import { bridgeAccessDenial } from '../server/modules/bridges/bridge-policy.js';
import { createResourcesRepository } from '../server/modules/resources/resources.repository.js';
import { readResourceInput } from '../server/modules/resources/resources.validation.js';

const password = randomBytes(24).toString('hex');
const requestFetch = globalThis.fetch;
const url = 'https://example.org/Pointer/Intro?chapter=1%202#Part-A';
const valid = { title: '  Kiến thức con trỏ  ', externalUrl: url };
let passwordHash;
before(async () => { passwordHash = await hashPassword(password); });

test('external URL validation rejects unsafe destinations and preserves link details', () => {
  for (const externalUrl of [
    'javascript:alert(1)', 'data:text/plain,demo', 'file:///tmp/test', 'ftp://example.org/a',
    '/relative', '//example.org/', 'https://user@example.org/', 'https://@example.org/',
    'https://example.org/\tbad', 'https://example.org/\n', 'https://example.org/\u0085', 'https://localhost.',
    'http://box', 'http://teacher.local', 'http://server.home.arpa',
    'http://127.1', 'http://2130706433', 'http://10.0.0.1', 'http://172.31.0.1',
    'http://192.168.0.1', 'http://169.254.169.254', 'http://100.64.0.1',
    'http://[::1]', 'http://[::ffff:192.168.1.1]', 'http://[fd00::1]', 'http://[fe80::1]',
    'http://bad_host.example'
  ]) assert.equal(readResourceInput({ ...valid, externalUrl }, true), null, externalUrl);

  assert.deepEqual(readResourceInput(valid, true), {
    title: 'Kiến thức con trỏ', externalUrl: url, resourceRole: 'main_alternative'
  });
  assert.equal(readResourceInput({ ...valid, externalUrl: 'https://[2606:4700::1111]/' }, true).title,
    'Kiến thức con trỏ');
});

const states = ['draft', 'changes_requested', 'pending_review', 'published', 'hidden'];
async function fixture(t) {
  const guides = new Map(states.map((status, index) => {
    const id = String(index + 1);
    return [id, { id, ownerId: '1', status }];
  }));
  guides.set('6', { id: '6', ownerId: '2', status: 'published' });
  const pdf = {
    id: '8', guideId: '1', title: 'PDF', resourceType: 'uploaded_pdf', resourceRole: 'supplementary',
    storageKey: 'private fixture', originalFilename: 'private fixture', externalUrl: 'private fixture'
  };
  const rows = new Map([['8', pdf], ['9', {
    id: '9', guideId: '2', title: 'Other guide', resourceType: 'external_url', externalUrl: url
  }]]);
  const referenced = new Set();
  function edit(actorId, guideId, handler) {
    const denial = bridgeAccessDenial('edit', { id: actorId, role: 'instructor' }, guides.get(guideId));
    return denial ? { denial } : handler();
  }
  const scoped = (guideId, id) => rows.get(id)?.guideId === guideId ? rows.get(id) : undefined;
  function change(actorId, guideId, id, handler) {
    return edit(actorId, guideId, () => {
      const row = scoped(guideId, id);
      if (!row) return { denial: 404 };
      return handler(row);
    });
  }

  const users = ['instructor','instructor','admin'].map((role, index) => ({
    id: String(index + 1), role, isActive: 1, passwordHash, displayName: 'Fixture'
  }));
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
      bridgesRepository: { async findAuthorizationGuide(id) { return guides.get(id); } },
      resourcesRepository: {
        async list(guideId) { return [...rows.values()].filter(row => row.guideId === guideId); },
        async detail(guideId, id) {
          if (id === '500') throw new Error('SQL fixture detail');
          return scoped(guideId, id);
        },
        async create(actorId, guideId, input) {
          return edit(actorId, guideId, () => {
            const resource = { id: '100', guideId, resourceType: 'external_url', ...input };
            rows.set(resource.id, resource);
            return { resource };
          });
        },
        async update(actorId, guideId, id, input) {
          return change(actorId, guideId, id, row => {
            if (row.resourceType === 'uploaded_pdf' && Object.hasOwn(input, 'externalUrl')) {
              return { denial: 409, reason: 'type' };
            }
            Object.assign(row, input);
            return { resource: row };
          });
        },
        async remove(actorId, guideId, id) {
          return change(actorId, guideId, id, () => {
            if (referenced.has(id)) return { denial: 409, reason: 'referenced' };
            rows.delete(id);
            return {};
          });
        }
      }
    }
  });

  const server = createServer(app);
  const ready = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await ready;
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const origin = `http://127.0.0.1:${server.address().port}/api`;

  function request(path, auth = {}, method = 'GET', body) {
    return requestFetch(origin + path, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(auth.cookie ? { Cookie: auth.cookie } : {}),
        ...(auth.token ? { 'X-CSRF-Token': auth.token } : {})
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
  return { request, login, referenced };
}

async function result(response, status, code) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  if (status === 204) return assert.equal(await response.text(), '');
  const body = await response.json();
  if (code) {
    assert.equal(body.success, false);
    assert.equal(body.error.code, code);
    assert.doesNotMatch(body.error.message, /SQL fixture|private fixture/);
  } else {
    assert.equal(body.success, true);
    return body.data;
  }
}
const base = '/bridges/1/resources';

test('authoring uses the instructor owner, reads all states, and protects writes with CSRF', async t => {
  const client = await fixture(t);
  await result(await client.request(base), 401, 'AUTHENTICATION_REQUIRED');
  const owner = await client.login(1);
  const other = await client.login(2);
  const admin = await client.login(3);
  for (let id = 1; id <= states.length; id++) {
    const path = `/bridges/${id}/resources`;
    await result(await client.request(path, owner), 200);
    if (id > 2) await result(await client.request(path, owner, 'POST', valid), 409, 'INVALID_GUIDE_STATE');
  }
  await result(await client.request('/bridges/6/resources', owner), 404, 'NOT_FOUND');
  await result(await client.request(base, other), 404, 'NOT_FOUND');
  await result(await client.request(base, admin), 403, 'FORBIDDEN');
  await result(await client.request(base, admin, 'POST', valid), 403, 'FORBIDDEN');
  for (const [path, method, body] of [[base, 'POST', valid], [base + '/8', 'PATCH', valid], [base + '/8', 'DELETE']]) {
    await result(await client.request(path, { cookie: owner.cookie }, method, body), 403, 'INVALID_CSRF_TOKEN');
  }
});

test('external metadata is validated, preserved on PATCH, scoped to its guide, and never fetched', async t => {
  const client = await fixture(t);
  const owner = await client.login(1);
  let fetches = 0;
  globalThis.fetch = async () => { fetches++; throw new Error('External fetching is unexpected'); };
  t.after(() => { globalThis.fetch = requestFetch; });
  const created = (await result(await client.request(base, owner, 'POST', {
    ...valid, attribution: 'Publisher', rightsDeclaration: 'Link only'
  }), 201)).resource;
  assert.equal(created.resourceType, 'external_url');
  assert.equal(created.guideId, '1');
  assert.equal(created.externalUrl, url);
  assert.equal(created.resourceRole, 'main_alternative');
  const changed = (await result(await client.request(base + '/' + created.id, owner, 'PATCH', {
    attribution: null, languageNote: ' vi '
  }), 200)).resource;
  assert.equal(changed.attribution, null);
  assert.equal(changed.languageNote, 'vi');
  assert.equal(changed.externalUrl, url);
  assert.equal(changed.rightsDeclaration, 'Link only');
  for (const body of [{}, { externalUrl: null }, { title: null }, { resourceRole: 'owner' },
    ...['storageKey', 'guideId', 'ownerId', 'resourceType', 'publishedAt'].map(key => ({ [key]: 'fixture' }))]) {
    await result(await client.request(base + '/' + created.id, owner, 'PATCH', body), 400, 'INVALID_RESOURCE_INPUT');
  }
  for (const body of [{ title: 'No URL' }, { ...valid, storageKey: 'injected' }, { ...valid, title: '   ' }]) {
    await result(await client.request(base, owner, 'POST', body), 400, 'INVALID_RESOURCE_INPUT');
  }
  await result(await client.request(base + '/9', owner), 404, 'NOT_FOUND');
  await result(await client.request(base + '/9', owner, 'DELETE'), 404, 'NOT_FOUND');
  await result(await client.request(base + '/500', owner), 500, 'INTERNAL_ERROR');
  assert.equal(fetches, 0);

  client.referenced.add(created.id);
  await result(await client.request(base + '/' + created.id, owner, 'DELETE'), 409, 'RESOURCE_IN_USE');
  client.referenced.clear();
  await result(await client.request(base + '/' + created.id, owner, 'DELETE'), 204);
  await result(await client.request(base + '/' + created.id, owner), 404, 'NOT_FOUND');
});

test('PDF metadata excludes file internals while allowing descriptive updates and deletion', async t => {
  const client = await fixture(t);
  const owner = await client.login(1);
  const pdf = (await result(await client.request(base + '/8', owner), 200)).resource;
  assert.equal(pdf.resourceType, 'uploaded_pdf');
  assert.equal(pdf.externalUrl, null);
  assert.equal(Object.hasOwn(pdf, 'storageKey'), false);
  assert.equal(Object.hasOwn(pdf, 'originalFilename'), false);
  await result(await client.request(base + '/8', owner, 'PATCH', { storageKey: 'fixture' }), 400, 'INVALID_RESOURCE_INPUT');
  await result(await client.request(base + '/8', owner, 'PATCH', { externalUrl: url }), 409, 'RESOURCE_TYPE_NOT_SUPPORTED');
  const updated = (await result(await client.request(base + '/8', owner, 'PATCH', { title: 'Change' }), 200)).resource;
  assert.equal(updated.title, 'Change');
  assert.equal(updated.resourceType, 'uploaded_pdf');
  await result(await client.request(base + '/8', owner, 'DELETE'), 204);
});

test('resource writes lock the parent, enforce the limit, and roll back database failures', async () => {
  let count = 50;
  let state = 'draft';
  let events = [];
  const db = {
    async beginTransaction() { events.push('begin'); },
    async execute(sql) {
      if (sql.startsWith('SELECT role')) return [[{ active: 1, role: 'instructor' }]];
      if (sql.includes('FROM guides')) {
        assert.match(sql, /FOR UPDATE/);
        events.push('locked-guide');
        return [[{ id: '1', ownerId: '1', status: state }]];
      }
      if (sql.includes('COUNT(*)')) return [[{ total: count }]];
      if (sql.startsWith('INSERT')) throw new Error('Fixture insert failed');
      throw new Error('Unexpected operation');
    },
    async rollback() { events.push('rollback'); },
    release() { events.push('release'); }
  };
  const repository = createResourcesRepository({ async getConnection() { return db; } });
  const input = readResourceInput(valid, true);
  assert.deepEqual(await repository.create('1', '1', input), { denial: 409, reason: 'limit' });
  assert.deepEqual(events, ['begin','locked-guide','rollback','release']);
  events = [];
  state = 'published';
  assert.deepEqual(await repository.create('1', '1', input), { denial: 409 });
  assert.deepEqual(events, ['begin','locked-guide','rollback','release']);
  events = [];
  state = 'draft';
  count = 49;
  await assert.rejects(repository.create('1', '1', input), /Fixture insert failed/);
  assert.deepEqual(events, ['begin','locked-guide','rollback','release']);
});
