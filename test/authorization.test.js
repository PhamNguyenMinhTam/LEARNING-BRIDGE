import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import express from 'express';
import { requireAuthentication } from '../server/middleware/authenticate.js';
import { requireRoles } from '../server/middleware/authorize.js';
import { requireGuideAccess } from '../server/modules/bridges/bridge-access.js';
import { bridgeAccessDenial } from '../server/modules/bridges/bridge-policy.js';
import { requireResourceAccess } from '../server/modules/resources/resource-access.js';

const owner = { id: '9007199254740992', role: 'instructor' };
const other = { id: '9007199254740993', role: 'instructor' };
const admin = { id: '3', role: 'admin' };
const guideId = '18446744073709551615';
const guide = status => ({ id: guideId, ownerId: owner.id, status });
const states = ['draft', 'changes_requested', 'pending_review', 'published', 'hidden'];

test('public and internal reads distinguish publication, ownership and authentication', () => {
  for (const state of states) {
    const record = guide(state);
    assert.equal(bridgeAccessDenial('readPublic', undefined, record), state === 'published' ? null : 404);
    assert.equal(bridgeAccessDenial('readPublic', other, record), state === 'published' ? null : 404);
    assert.equal(bridgeAccessDenial('readInternal', undefined, record), 401);
    assert.equal(bridgeAccessDenial('readInternal', owner, record), null);
    assert.equal(bridgeAccessDenial('readInternal', other, record), 404);
    assert.equal(bridgeAccessDenial('readInternal', admin, record), null);
  }
});

test('owner operations apply only in their allowed guide states', () => {
  for (const [action, allowed] of [
    ['edit', ['draft', 'changes_requested']],
    ['submit', ['draft', 'changes_requested']],
    ['startRevision', ['published']]
  ]) {
    for (const state of states) {
      assert.equal(bridgeAccessDenial(action, owner, guide(state)), allowed.includes(state) ? null : 409);
      assert.equal(bridgeAccessDenial(action, other, guide(state)), 404);
      assert.equal(bridgeAccessDenial(action, admin, guide(state)), 403);
    }
  }
});

test('admin transitions apply only in their allowed guide states', () => {
  for (const [action, allowed] of [
    ['approve', 'pending_review'], ['requestChanges', 'pending_review'],
    ['hide', 'published'], ['returnToDraft', 'hidden']
  ]) {
    for (const state of states) {
      assert.equal(bridgeAccessDenial(action, admin, guide(state)), state === allowed ? null : 409);
      assert.equal(bridgeAccessDenial(action, owner, guide(state)), 403);
    }
  }
});

test('unknown actors, actions and states fail closed', () => {
  assert.equal(bridgeAccessDenial('edit', { ...owner, role: 'superuser' }, guide('draft')), 401);
  assert.equal(bridgeAccessDenial('constructor', admin, guide('published')), 403);
  assert.equal(bridgeAccessDenial('readPublic', owner, guide('archived')), 404);
  assert.equal(bridgeAccessDenial('readInternal', admin, guide('archived')), 409);
  assert.equal(bridgeAccessDenial('edit', owner, guide('archived')), 409);
  assert.equal(bridgeAccessDenial('edit', owner, { ...guide('draft'), ownerId: Number(owner.id) }), 404);
  assert.throws(() => requireRoles('superuser'), TypeError);
});

async function listen(t, app) {
  const server = createServer(app);
  const ready = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await ready;
  t.after(() => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  }));
  return `http://127.0.0.1:${server.address().port}`;
}

async function denial(response, status, code) {
  assert.equal(response.status, status);
  const body = await response.json();
  assert.deepEqual(Object.keys(body).sort(), ['error', 'success']);
  assert.equal(body.success, false);
  assert.deepEqual(Object.keys(body.error).sort(), ['code', 'message']);
  assert.equal(body.error.code, code);
  assert.doesNotMatch(body.error.message, /fixture|owner|draft|hidden|published|SELECT/);
  return body;
}

test('role guards only recognize an authenticated server-side principal', async t => {
  const app = express();
  const setActor = actor => (req, _res, next) => { req.user = actor; next(); };
  const done = (_req, res) => res.sendStatus(204);
  app.get('/anonymous', requireRoles('admin'), done);
  app.get('/instructor', setActor(owner), requireRoles('admin'), done);
  app.get('/admin', setActor(admin), requireRoles('instructor'), done);
  app.get('/unknown', setActor({ ...owner, role: 'superuser' }), requireRoles('admin'), done);
  app.get('/either', setActor(admin), requireRoles('admin', 'instructor'), done);
  const origin = await listen(t, app);

  await denial(await fetch(origin + '/anonymous?role=admin&userId=3', {
    headers: { 'X-Role': 'admin', 'X-User-ID': '3' }
  }), 401, 'AUTHENTICATION_REQUIRED');
  await denial(await fetch(origin + '/instructor'), 403, 'FORBIDDEN');
  await denial(await fetch(origin + '/admin'), 403, 'FORBIDDEN');
  await denial(await fetch(origin + '/unknown'), 401, 'AUTHENTICATION_REQUIRED');
  assert.equal((await fetch(origin + '/either')).status, 204);
});

test('existing authentication blocks a deactivated account before the role guard', async t => {
  const app = express();
  const account = { ...admin, displayName: 'Fixture', isActive: 1 };
  let destroyed = 0;
  app.get('/guarded', (req, _res, next) => {
    req.session = { userId: admin.id, destroy(callback) { destroyed++; callback(); } };
    next();
  }, requireAuthentication({ async findById() { return account; } }, () => {}),
  requireRoles('admin'), (_req, res) => res.sendStatus(204));
  const origin = await listen(t, app);

  assert.equal((await fetch(origin + '/guarded')).status, 204);
  account.isActive = 0;
  await denial(await fetch(origin + '/guarded'), 401, 'AUTHENTICATION_REQUIRED');
  assert.equal(destroyed, 1);
});

test('guide middleware validates exact BIGINTs and conceals private or missing records', async t => {
  const app = express();
  let lookups = 0;
  const repository = { async findAuthorizationGuide(id) {
    lookups++;
    if (id === '2') throw new Error('SELECT fixture hidden details');
    if (id === guideId) return { ...guide('draft'), title: 'Private fixture' };
  } };
  const setActor = actor => (req, _res, next) => { req.user = actor; next(); };
  const done = (req, res) => res.json(req.guide);
  app.get('/public/:guideId', requireGuideAccess(repository, 'readPublic'), done);
  app.get('/owner/:guideId', setActor(owner), requireGuideAccess(repository, 'edit'), done);
  app.get('/foreign/:guideId', setActor(other), requireGuideAccess(repository, 'readInternal'), done);
  const origin = await listen(t, app);

  for (const id of ['0', '01', '-9', '1e3', '10%0A', '18446744073709551616']) {
    await denial(await fetch(origin + '/owner/' + id), 400, 'INVALID_ID');
  }
  assert.equal(lookups, 0);
  const permitted = await fetch(origin + '/owner/' + guideId);
  assert.equal(permitted.status, 200);
  assert.deepEqual(await permitted.json(), guide('draft'));
  const concealed = await denial(await fetch(origin + '/foreign/' + guideId), 404, 'NOT_FOUND');
  const missing = await denial(await fetch(origin + '/foreign/1'), 404, 'NOT_FOUND');
  const privatePublic = await denial(await fetch(origin + '/public/' + guideId), 404, 'NOT_FOUND');
  assert.deepEqual(concealed, missing);
  assert.deepEqual(privatePublic, missing);
  await denial(await fetch(origin + '/owner/2'), 503, 'ACCESS_UNAVAILABLE');
});

test('resource middleware uses the actual parent and withholds private resource content', async t => {
  const app = express();
  app.use(express.json());
  const repository = { async findAuthorizationResource(id) {
    if (id === '2') throw new Error('SELECT fixture storage key');
    if (id === '3' || id === '4') {
      return {
        id, guideId, ownerId: owner.id, status: id === '3' ? 'draft' : 'published',
        storageKey: 'private fixture', externalUrl: 'https://example.org/private-fixture'
      };
    }
  } };
  const setActor = actor => (req, _res, next) => { req.user = actor; next(); };
  const done = (req, res) => res.json({ guide: req.guide, resource: req.resource });
  app.get('/public/:resourceId', requireResourceAccess(repository, 'readPublic'), done);
  app.get('/nested/:guideId/:resourceId', requireResourceAccess(repository, 'readPublic', { nested: true }), done);
  app.get('/owner/:resourceId', setActor(owner), requireResourceAccess(repository, 'readInternal'), done);
  app.get('/foreign/:resourceId', setActor(other), requireResourceAccess(repository, 'readInternal'), done);
  app.get('/admin/:resourceId', setActor(admin), requireResourceAccess(repository, 'readInternal'), done);
  app.post('/edit/:resourceId', setActor(owner), requireResourceAccess(repository, 'edit'), done);
  app.post('/admin/:resourceId', setActor(admin), requireResourceAccess(repository, 'edit'), done);
  const origin = await listen(t, app);

  const read = async (path, status) => {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200);
    const id = path.slice(path.lastIndexOf('/') + 1);
    assert.deepEqual(await response.json(), { guide: guide(status), resource: { id, guideId } });
  };
  await read('/public/4', 'published');
  await read('/owner/3', 'draft');
  await read('/admin/3', 'draft');
  await read('/nested/' + guideId + '/4', 'published');
  await denial(await fetch(origin + '/nested/9/4'), 404, 'NOT_FOUND');
  await denial(await fetch(origin + '/nested/01/4'), 400, 'INVALID_ID');
  await denial(await fetch(origin + '/public/3'), 404, 'NOT_FOUND');
  await denial(await fetch(origin + '/foreign/3'), 404, 'NOT_FOUND');
  await denial(await fetch(origin + '/public/5'), 404, 'NOT_FOUND');
  await denial(await fetch(origin + '/public/2'), 503, 'ACCESS_UNAVAILABLE');
  const edit = await fetch(origin + '/edit/3', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ guideId: '9', ownerId: other.id, role: 'admin' })
  });
  assert.equal(edit.status, 200);
  assert.deepEqual((await edit.json()).resource, { id: '3', guideId });
  await denial(await fetch(origin + '/edit/4', { method: 'POST' }), 409, 'INVALID_GUIDE_STATE');
  await denial(await fetch(origin + '/admin/3', { method: 'POST' }), 403, 'FORBIDDEN');
});
