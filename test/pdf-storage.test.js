import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer, request as httpRequest } from 'node:http';
import { mkdtemp, readdir, rm, symlink, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { before, test } from 'node:test';
import session from 'express-session';
import { createApp } from '../server/app.js';
import { createPdfStorage, newStorageKey, safePdfName } from '../server/modules/resources/pdf-storage.js';
import { cleanupPdfStorage, cleanupGraceMs } from '../server/modules/resources/pdf-cleanup.js';
import { createResourcesRepository } from '../server/modules/resources/resources.repository.js';
import { hashPassword } from '../server/utils/password.js';

const contents = Buffer.from('%PDF-1.7\n%%EOF\n');
const password = randomBytes(24).toString('hex');
let passwordHash;
before(async () => { passwordHash = await hashPassword(password); });

async function temporary(t) {
  const root = await mkdtemp(join(tmpdir(), 'learning-bridge-pdf-'));
  const storage = createPdfStorage(root);
  await storage.initialize();
  t.after(() => rm(root, { recursive: true, force: true }));
  return { root, storage };
}

function form({ name = 'Mẫu.pdf', type = 'application/pdf', data = contents, extra = [] } = {}) {
  const body = new FormData();
  for (const [field, value] of [['title', 'Fixture PDF'], ['attribution', 'Fixture author'],
    ['rightsDeclaration', 'Fixture permission'], ...extra]) body.append(field, value);
  body.append('file', new Blob([data], { type }), name);
  return body;
}

async function fixture(t, afterCommit) {
  const { root, storage } = await temporary(t);
  const guide = { id: '1', ownerId: '1', status: 'draft' };
  const users = ['instructor', 'instructor', 'admin'].map((role, i) =>
    ({ id: String(i + 1), role, isActive: 1, displayName: 'Fixture', passwordHash }));
  const files = new Map([['8', { id: '8', guideId: '1', resourceType: 'external_url' }]]);
  const server = createServer(createApp({
    checkDatabase: async () => {},
    auth: {
      store: new session.MemoryStore(),
      config: { secret: randomBytes(32).toString('hex'), secure: false, maxAgeMs: 60_000,
        loginMaxAttempts: 20, loginWindowMs: 60_000 },
      repository: {
        async findById(id) { return users.find(user => user.id === id); },
        async findByLoginName(name) { return users.find(user => 'user-' + user.id === name); }
      }
    },
    authoring: {
      bridgesRepository: { async findAuthorizationGuide(id) { return id === '1' ? guide : undefined; } },
      pdf: { storage, maxBytes: 128, timeoutMs: 1500 },
      resourcesRepository: {
        async uploadPdf(_user, guideId, input) {
          await storage.promote(input.storageKey);
          const resource = { ...input, id: '9', guideId, resourceType: 'uploaded_pdf' };
          files.set(resource.id, resource);
          await afterCommit?.();
          return { resource };
        },
        async findFile(id) {
          const row = files.get(id);
          return row && { ...row, ownerId: guide.ownerId, status: guide.status };
        }
      }
    }
  }));
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port;
  function request(path, auth = {}, method = 'GET', body, headers = {}) {
    return fetch(origin + path, {
      method, body,
      headers: { ...(auth.cookie ? { Cookie: auth.cookie } : {}),
        ...(auth.token ? { 'X-CSRF-Token': auth.token } : {}), ...headers }
    });
  }
  async function login(id) {
    const challenge = await request('/api/auth/csrf');
    const response = await request('/api/auth/login', {
      cookie: challenge.headers.get('set-cookie').split(';')[0], token: (await challenge.json()).data.csrfToken
    }, 'POST', JSON.stringify({ loginName: 'user-' + id, password }), { 'Content-Type': 'application/json' });
    assert.equal(response.status, 200);
    return { cookie: response.headers.get('set-cookie').split(';')[0], token: (await response.json()).data.csrfToken };
  }
  return { root, storage, guide, files, users, origin, request, login };
}
const uploadPath = '/api/bridges/1/resources/pdf';
const filePath = '/api/resources/9/file';

async function expect(response, status, code) {
  assert.equal(response.status, status);
  if (code) assert.equal((await response.json()).error.code, code);
}

test('upload access checks precede multipart parsing', async t => {
  const client = await fixture(t);
  const owner = await client.login(1);
  const other = await client.login(2);
  const admin = await client.login(3);
  await expect(await client.request(uploadPath, {}, 'POST'), 401, 'AUTHENTICATION_REQUIRED');
  await expect(await client.request(uploadPath, { cookie: owner.cookie }, 'POST'), 403, 'INVALID_CSRF_TOKEN');
  await expect(await client.request(uploadPath, other, 'POST'), 404, 'NOT_FOUND');
  await expect(await client.request(uploadPath, admin, 'POST'), 403, 'FORBIDDEN');
  client.guide.status = 'pending_review';
  await expect(await client.request(uploadPath, owner, 'POST'), 409, 'INVALID_GUIDE_STATE');
  assert.deepEqual(await readdir(join(client.root, 'tmp')), []);
});

test('multipart stages one bounded PDF and removes rejected files', async t => {
  const client = await fixture(t);
  const owner = await client.login(1);
  for (const body of [form({ name: 'file.txt' }), form({ name: '../file.pdf' }), form({ type: 'text/plain' }),
    form({ data: Buffer.from('not a PDF') }), form({ data: Buffer.alloc(0) }),
    form({ extra: [['storageKey','ignored']] }), form({ extra: [['attribution','duplicate']] })]) {
    await expect(await client.request(uploadPath, owner, 'POST', body), 400, 'INVALID_PDF_UPLOAD');
  }
  const multiple = form();
  multiple.append('file', new Blob([contents], { type: 'application/pdf' }), 'extra.pdf');
  await expect(await client.request(uploadPath, owner, 'POST', multiple), 400, 'INVALID_PDF_UPLOAD');
  await expect(await client.request(uploadPath, owner, 'POST', form({ data: Buffer.alloc(129) })), 413, 'PDF_TOO_LARGE');
  await expect(await client.request(uploadPath, owner, 'POST', 'broken', { 'Content-Type': 'multipart/form-data' }),
    400, 'INVALID_PDF_UPLOAD');
  assert.deepEqual(await readdir(join(client.root, 'tmp')), []);
  const response = await client.request(uploadPath, owner, 'POST', form());
  await expect(response, 201);
  const resource = (await response.json()).data.resource;
  assert.equal(resource.resourceType, 'uploaded_pdf');
  assert.ok(!Object.hasOwn(resource, 'storageKey') && !Object.hasOwn(resource, 'originalFilename'));
  assert.equal((await readdir(join(client.root, 'uploads'))).length, 1);
});

test('GET and HEAD enforce visibility and never serve raw storage paths', async t => {
  const client = await fixture(t);
  const owner = await client.login(1);
  const other = await client.login(2);
  const admin = await client.login(3);
  const upload = await client.request(uploadPath, owner, 'POST', form());
  await expect(upload, 201);
  await upload.json();
  for (const method of ['GET', 'HEAD']) {
    await expect(await client.request(filePath, {}, method), 404);
    await expect(await client.request(filePath, other, method), 404);
    const response = await client.request(filePath, admin, method);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('content-type'), 'application/pdf');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(response.headers.get('content-disposition').startsWith('attachment;'));
    assert.ok(response.headers.get('content-disposition').includes('filename*='));
    assert.equal((await response.arrayBuffer()).byteLength, method === 'HEAD' ? 0 : contents.length);
  }
  const owned = await client.request(filePath, owner);
  await expect(owned, 200);
  await owned.arrayBuffer();
  client.users[0].isActive = 0;
  await expect(await client.request(filePath, owner), 404, 'NOT_FOUND');
  client.guide.status = 'published';
  const publicFile = await client.request(filePath + '?download=1');
  await expect(publicFile, 200);
  await publicFile.arrayBuffer();
  await expect(await client.request(filePath + '?download=0'), 400, 'INVALID_DOWNLOAD_QUERY');
  await expect(await client.request('/api/resources/8/file'), 409, 'RESOURCE_TYPE_NOT_SUPPORTED');
  await expect(await client.request('/storage/uploads/unknown.pdf'), 404);
  await expect(await client.request('/uploads/unknown.pdf'), 404);
  const row = client.files.get('9');
  await client.storage.remove('final', row.storageKey);
  await expect(await client.request(filePath), 404, 'NOT_FOUND');
  row.storageKey = '../../package.json';
  await expect(await client.request(filePath), 404, 'NOT_FOUND');
  assert.equal(safePdfName('folder/Mẫu\r\n.pdf'), 'Mẫu.pdf');
});

async function until(check) {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (await check()) return;
    await delay(20);
  }
  throw new Error('Timed out waiting for fixture state.');
}

test('disconnect during upload removes the staged file', async t => {
  const client = await fixture(t);
  const owner = await client.login(1);
  const request = httpRequest(client.origin + uploadPath, { method: 'POST', headers: {
    Cookie: owner.cookie, 'X-CSRF-Token': owner.token, 'Content-Type': 'multipart/form-data; boundary=test-boundary'
  } });
  request.on('error', () => {});
  request.write('--test-boundary\r\nContent-Disposition: form-data; name="file"; filename="test.pdf"\r\nContent-Type: application/pdf\r\n\r\n%PDF-1.7\n');
  try {
    await until(async () => (await readdir(join(client.root, 'tmp'))).length === 1);
  } finally {
    request.destroy();
  }
  await until(async () => (await readdir(join(client.root, 'tmp'))).length === 0);
  assert.deepEqual(await readdir(join(client.root, 'uploads')), []);
});

test('upload rollback, uncertain commits and confirmed commits handle files differently', async t => {
  const { storage } = await temporary(t);
  for (const mode of ['insert-failure', 'commit-failure', 'success']) {
    const key = newStorageKey();
    const staged = await storage.stage(key);
    await staged.writeFile(contents);
    await staged.close();
    let released = false;
    const db = {
      async beginTransaction() {},
      async rollback() {},
      async commit() { if (mode === 'commit-failure') throw new Error('Fixture commit failed'); },
      release() { released = true; },
      async execute(sql) {
        if (sql.startsWith('SELECT role')) return [[{ active: 1, role: 'instructor' }]];
        if (sql.includes('FROM guides')) return [[{ id: '1', ownerId: '1', status: 'draft' }]];
        if (sql.includes('COUNT(*)')) return [[{ total: 0 }]];
        if (sql.includes('INSERT') && mode === 'insert-failure') throw new Error('Fixture insert failed');
        if (sql.includes('LAST_INSERT_ID')) return [[{ id: '2', resourceType: 'uploaded_pdf' }]];
        return [[]];
      }
    };
    const repository = createResourcesRepository({ async getConnection() { return db; } }, storage);
    const action = repository.uploadPdf('1', '1', {
      title: 'Fixture', resourceRole: 'main_alternative', attribution: 'Fixture',
      rightsDeclaration: 'Fixture', storageKey: key, originalFilename: 'test.pdf', fileSizeBytes: contents.length
    });
    if (mode === 'success') await action;
    else await assert.rejects(action, /Fixture/);
    assert.ok(released);
    await storage.remove('staged', key);
    if (mode === 'insert-failure') await assert.rejects(storage.openFile('final', key), { code: 'ENOENT' });
    else await (await storage.openFile('final', key)).handle.close();
  }
});

test('a lost HTTP response after simulated commit retains the final file', async t => {
  const abort = new AbortController();
  const client = await fixture(t, () => abort.abort());
  const owner = await client.login(1);
  await assert.rejects(fetch(client.origin + uploadPath, {
    method: 'POST', body: form(), signal: abort.signal,
    headers: { Cookie: owner.cookie, 'X-CSRF-Token': owner.token }
  }), { name: 'AbortError' });
  await until(async () => (await readdir(join(client.root, 'tmp'))).length === 0);
  const row = client.files.get('9');
  assert.ok(row);
  await (await client.storage.openFile('final', row.storageKey)).handle.close();
});

test('referenced PDF deletion preserves the file and post-commit cleanup failure leaves an orphan', async t => {
  const { storage } = await temporary(t);
  const key = newStorageKey();
  const staged = await storage.stage(key);
  await staged.writeFile(contents);
  await staged.close();
  await storage.promote(key);
  let referenced = true;
  let committed = false;
  let removalAttempted = false;
  const db = {
    async beginTransaction() {},
    async rollback() {},
    async commit() { committed = true; },
    release() {},
    async execute(sql) {
      if (sql.startsWith('SELECT role')) return [[{ active: 1, role: 'instructor' }]];
      if (sql.includes('FROM guides')) return [[{ id: '1', ownerId: '1', status: 'draft' }]];
      if (sql.startsWith('SELECT resource_type')) {
        return [[{ resourceType: 'uploaded_pdf', storageKey: Buffer.from(key) }]];
      }
      if (sql.startsWith('DELETE') && referenced) {
        throw Object.assign(new Error('Synthetic reference'), { code: 'ER_ROW_IS_REFERENCED_2' });
      }
      return [[]];
    }
  };
  const repository = createResourcesRepository({ async getConnection() { return db; } }, {
    async remove(kind, generatedKey) {
      assert.ok(committed && kind === 'final' && generatedKey === key);
      removalAttempted = true;
      throw new Error('Synthetic filesystem failure');
    }
  });
  assert.deepEqual(await repository.remove('1', '1', '2'), { denial: 409, reason: 'referenced' });
  assert.equal(removalAttempted, false);
  referenced = false;
  assert.deepEqual(await repository.remove('1', '1', '2'), {});
  assert.equal(removalAttempted, true);
  await (await storage.openFile('final', key)).handle.close();
});

test('cleanup honors grace, reference rechecks, dry run, and the maintenance lock', async t => {
  const { storage, root } = await temporary(t);
  const aged = new Date(Date.now() - cleanupGraceMs - 5000);
  const orphan = newStorageKey();
  const referenced = newStorageKey();
  const fresh = newStorageKey();
  for (const key of [orphan, referenced, fresh]) {
    const handle = await storage.stage(key);
    await handle.writeFile(contents);
    await handle.close();
    await storage.promote(key);
    if (key !== fresh) await utimes(join(root, 'tmp', key + '.part'), aged, aged);
  }
  const symbolic = newStorageKey();
  try {
    await symlink(join(root, 'uploads', referenced), join(root, 'uploads', symbolic), 'file');
    await assert.rejects(storage.openFile('final', symbolic));
  } catch (error) {
    if (!['EPERM', 'EACCES', 'ENOSYS'].includes(error.code)) throw error;
  }
  const unlock = await storage.acquireMaintenanceLock();
  await assert.rejects(storage.acquireMaintenanceLock(), { code: 'EEXIST' });
  await unlock();

  const repository = { async referencesStorageKey(key) { return key === referenced; } };
  const scan = await cleanupPdfStorage({ storage, repository });
  assert.deepEqual(scan.final, [orphan]);
  assert.equal(scan.removed, 0);
  await assert.rejects(cleanupPdfStorage({ storage, apply: true, repository: {
    async referencesStorageKey() { throw new Error('Fixture unavailable'); }
  } }), /Fixture/);
  await (await storage.openFile('final', orphan)).handle.close();
  let calls = 0;
  const recheck = await cleanupPdfStorage({ storage, apply: true, repository: {
    async referencesStorageKey(key) { return key === referenced || ++calls > 1; }
  } });
  assert.equal(recheck.removed, 2);
  await (await storage.openFile('final', orphan)).handle.close();
  assert.equal((await cleanupPdfStorage({ storage, apply: true, repository })).removed, 1);
  await (await storage.openFile('final', referenced)).handle.close();
  await (await storage.openFile('final', fresh)).handle.close();
});
