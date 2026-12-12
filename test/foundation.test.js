import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import express from 'express';
import { createApp } from '../server/app.js';
import { checkDatabase } from '../server/config/database.js';
import { ConfigError, readConfig } from '../server/config/env.js';
import { errorHandler } from '../server/middleware/error-handler.js';

const fakeEnv = {
  DB_HOST: '127.0.0.1',
  DB_USER: 'test_user',
  DB_PASSWORD: '',
  DB_NAME: 'test_database',
  SESSION_SECRET: 'x'.repeat(32)
};

test('configuration accepts explicit empty development password and applies defaults', () => {
  const config = readConfig(fakeEnv);
  assert.equal(config.mode, 'development');
  assert.equal(config.host, '127.0.0.1');
  assert.equal(config.port, 3000);
  assert.equal(config.db.port, 3306);
  assert.equal(config.db.connectionLimit, 5);
  assert.equal(config.db.password, '');
});

test('configuration rejects missing settings and invalid values with safe messages', () => {
  for (const name of ['DB_HOST', 'DB_USER', 'DB_NAME', 'DB_PASSWORD', 'SESSION_SECRET']) {
    assert.throws(() => readConfig({ ...fakeEnv, [name]: undefined }),
      error => error instanceof ConfigError && error.message.includes(name));
  }
  for (const [name, value] of [
    ['PORT', '65536'], ['PORT', '0'], ['DB_PORT', '3e3'], ['DB_PORT', '1.5'],
    ['DB_CONNECTION_LIMIT', '-1'], ['NODE_ENV', 'staging'], ['HOST', ' '],
    ['SESSION_SECRET', 'short'], ['SESSION_MAX_AGE_MINUTES', '1441'],
    ['AUTH_LOGIN_MAX_ATTEMPTS', '0'], ['TRUST_PROXY', 'true'], ['TRUST_PROXY', '0.0.0.0/0']
  ]) {
    assert.throws(() => readConfig({ ...fakeEnv, [name]: value }),
      error => error instanceof ConfigError && error.message.includes(name));
  }
  assert.throws(() => readConfig({ ...fakeEnv, NODE_ENV: 'production' }), /DB_PASSWORD/);
});

test('database probe sets session UTC and releases connections on success and failure', async () => {
  const statements = [];
  let releases = 0;
  let fail = false;
  const connection = {
    async query(sql) {
      statements.push(sql);
      if (fail && sql === 'SELECT 1') throw new Error('test connection failure');
    },
    release() { releases++; }
  };
  const pool = { async getConnection() { return connection; } };

  await checkDatabase(pool);
  fail = true;
  await assert.rejects(checkDatabase(pool), /test connection failure/);
  assert.deepEqual(statements, [
    "SET SESSION time_zone = '+00:00'", 'SELECT 1',
    "SET SESSION time_zone = '+00:00'", 'SELECT 1'
  ]);
  assert.equal(releases, 2);
});

test('database probe times out and disposes of a late connection', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const { promise, resolve } = Promise.withResolvers();
  let destroyed = false;
  const connection = { destroy() { destroyed = true; } };
  const failure = assert.rejects(checkDatabase({ getConnection: () => promise }),
    { code: 'DB_PROBE_TIMEOUT' });

  context.mock.timers.tick(3000);
  await failure;
  resolve(connection);
  await Promise.resolve();
  assert.equal(destroyed, true);
});

const servers = [];
let origin;
let failureOrigin;
let errorOrigin;
let probeCalls = 0;

async function listen(app) {
  const server = createServer(app);
  servers.push(server);
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;
  return `http://127.0.0.1:${server.address().port}`;
}

before(async () => {
  origin = await listen(createApp({ checkDatabase: async () => { probeCalls++; } }));
  failureOrigin = await listen(createApp({
    checkDatabase: async () => { throw new Error('Private driver diagnostic'); }
  }));

  const fixture = express();
  fixture.get('/error', () => { throw new Error('Private unexpected diagnostic'); });
  fixture.use(errorHandler);
  errorOrigin = await listen(fixture);
});

after(async () => {
  await Promise.all(servers.filter(server => server.listening).map(server =>
    new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    })
  ));
});

async function assertError(response, status, code, message) {
  assert.equal(response.status, status);
  assert.deepEqual(await response.json(), { success: false, error: { code, message } });
}

test('health returns liveness without checking the database', async () => {
  const before = probeCalls;
  const response = await fetch(origin + '/api/health');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true, data: { status: 'ok' } });
  assert.equal(probeCalls, before);
});

test('readiness checks the injected database probe', async () => {
  const before = probeCalls;
  const response = await fetch(origin + '/api/ready');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true, data: { status: 'ready' } });
  assert.equal(probeCalls, before + 1);
});

test('readiness failure returns 503 with a generic message', async () => {
  await assertError(await fetch(failureOrigin + '/api/ready'), 503,
    'DATABASE_UNAVAILABLE', 'Database connectivity is unavailable.');
});

test('unknown API routes return 404 JSON', async () => {
  for (const path of ['/api', '/api/unknown', '/api/bridges']) {
    await assertError(await fetch(origin + path), 404, 'NOT_FOUND', 'API route not found.');
  }
});

test('malformed and oversized JSON receive safe error envelopes', async () => {
  const post = body => fetch(origin + '/api/unknown', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body
  });
  await assertError(await post('{"broken":'), 400, 'INVALID_JSON', 'Request body must be valid JSON.');
  await assertError(await post(JSON.stringify({ text: 'a'.repeat(33000) })), 413,
    'PAYLOAD_TOO_LARGE', 'Request body exceeds the allowed size.');
});

test('unexpected errors receive a generic 500 response', async () => {
  await assertError(await fetch(errorOrigin + '/error'), 500,
    'INTERNAL_ERROR', 'An unexpected error occurred.');
});

test('only existing public files are served', async () => {
  const home = await fetch(origin + '/');
  assert.equal(home.status, 200);
  assert.match(await home.text(), /<title>Trang chủ · Learning Bridge<\/title>/);

  const dashboard = await fetch(origin + '/instructor/dashboard.html');
  assert.equal(dashboard.status, 200);
  assert.match(await dashboard.text(), /data-page="instructorHome"/);
  assert.equal((await fetch(origin + '/assets/js/shared/app.js')).status, 200);

  for (const path of [
    '/.env.example', '/.git/config', '/server/server.js', '/storage/uploads/.gitkeep',
    '/database/schema.sql', '/docs/architecture.md', '/assets/images/.gitkeep',
    '/.local-demo/demo-access.txt', '/.local-demo/demo.env', '/missing.html'
  ]) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 404, path);
    assert.equal(await response.text(), 'Page not found.');
  }
});
