import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { before, test } from 'node:test';
import session from 'express-session';
import { createApp } from '../server/app.js';
import { createAuthRepository } from '../server/modules/auth/auth.repository.js';
import { hashPassword, verifyPassword } from '../server/utils/password.js';

const originalPassword = ' old-fixture ';
const config = {
  secret: randomBytes(32).toString('hex'), secure: false,
  maxAgeMs: 30 * 60_000, loginWindowMs: 60_000, loginMaxAttempts: 20
};
let passwordHash;

before(async () => {
  passwordHash = await hashPassword(originalPassword);
});

async function fixture(t, overrides = {}) {
  const person = { id: '7', displayName: 'Fixture instructor', role: 'instructor', isActive: 1, passwordHash };
  const people = new Map([
    ['instructor', person],
    ['inactive', { ...person, isActive: 0 }],
    ['malformed', { ...person, passwordHash: 'DEMO-NOT-A-HASH' }],
    ['unsupported', { ...person, role: 'learner' }],
    ['admin', { ...person, id: '8', displayName: 'Fixture admin', role: 'admin' }]
  ]);
  const store = overrides.store ?? new session.MemoryStore();
  const repository = {
    async findByLoginName(loginName) { return people.get(loginName); },
    async findById(id) { return [...people.values()].find(user => user.id === id); },
    ...overrides.repository
  };
  const app = createApp({
    checkDatabase: async () => {},
    trustProxy: overrides.trustProxy,
    auth: { repository, store, config: { ...config, ...overrides.config } }
  });
  const server = createServer(app);
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  }));
  await listening;
  const origin = `http://127.0.0.1:${server.address().port}/api/auth`;
  return {
    person,
    store,
    request(endpoint, { method, body, token, cookie, headers } = {}) {
      return fetch(origin + endpoint, {
        method,
        body: body === undefined ? undefined : JSON.stringify(body),
        headers: {
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(token ? { 'X-CSRF-Token': token } : {}),
          ...(cookie ? { Cookie: cookie } : {}),
          ...headers
        }
      });
    }
  };
}

function cookieFrom(response) {
  return response.headers.get('set-cookie')?.split(';')[0];
}

async function begin(client) {
  const response = await client.request('/csrf');
  assert.equal(response.status, 200);
  const cookie = cookieFrom(response);
  const { data } = await response.json();
  assert.ok(cookie?.startsWith('learning_bridge.sid='));
  assert.ok(/^[a-f0-9]{64}$/.test(data.csrfToken));
  return { cookie, token: data.csrfToken, header: response.headers.get('set-cookie') };
}

function login(client, sessionState, body = { loginName: ' Instructor ', password: originalPassword }) {
  return client.request('/login', { method: 'POST', body, ...sessionState });
}

async function errorCode(response, status, code) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const result = await response.json();
  assert.deepEqual(Object.keys(result).sort(), ['error', 'success']);
  assert.equal(result.success, false);
  assert.equal(result.error.code, code);
  assert.ok(!result.error.message.includes('internal fixture'));
  return result;
}

test('scrypt handles exact passwords and rejects malformed or placeholder hashes', async () => {
  assert.equal(await verifyPassword(originalPassword, passwordHash), true);
  assert.equal(await verifyPassword(originalPassword.trim(), passwordHash), false);
  assert.equal(await verifyPassword(originalPassword, 'DEMO-NOT-A-HASH'), false);
  assert.equal(await verifyPassword(originalPassword, passwordHash.replace('32768', '999999999')), false);
  assert.ok(await hashPassword(originalPassword) !== passwordHash);
});

test('missing and invalid CSRF fail; invalid login input receives 400', async t => {
  const client = await fixture(t);
  const state = await begin(client);
  await errorCode(await login(client, {}), 403, 'INVALID_CSRF_TOKEN');
  await errorCode(await login(client, { ...state, token: '0'.repeat(64) }), 403, 'INVALID_CSRF_TOKEN');
  for (const body of [
    { email: 'sample@example.org', password: 'example' },
    { loginName: ['instructor'], password: 'example' },
    { loginName: 'instructor', password: 'a'.repeat(1025) }
  ]) {
    await errorCode(await login(client, state, body), 400, 'INVALID_LOGIN_INPUT');
  }
});

test('unknown, wrong-password, inactive, unsupported and malformed hash errors are identical', async t => {
  const client = await fixture(t);
  const state = await begin(client);
  for (const [loginName, password] of [
    ['unknown', originalPassword], ['instructor', 'wrong'], ['inactive', originalPassword],
    ['unsupported', originalPassword], ['malformed', originalPassword]
  ]) {
    const payload = await errorCode(await login(client, state, { loginName, password }),
      401, 'INVALID_CREDENTIALS');
    assert.equal(payload.error.message, 'Invalid login name or password.');
  }
});

test('login rotates both session and CSRF; logout invalidates the authenticated session', async t => {
  const client = await fixture(t);
  const anonymous = await client.request('/me');
  await errorCode(anonymous, 401, 'AUTHENTICATION_REQUIRED');
  assert.equal(anonymous.headers.has('set-cookie'), false);
  const state = await begin(client);
  assert.ok(/Path=\//.test(state.header));
  assert.ok(/HttpOnly/i.test(state.header));
  assert.ok(/SameSite=Lax/i.test(state.header));
  assert.ok(/Expires=/i.test(state.header));
  assert.ok(!/(?:^|;\s*)Secure(?:;|$)/i.test(state.header));
  const response = await login(client, state);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const authenticatedCookie = cookieFrom(response);
  const { data } = await response.json();
  assert.ok(authenticatedCookie && authenticatedCookie !== state.cookie);
  assert.ok(data.csrfToken !== state.token);
  assert.deepEqual(data.user, { id: '7', displayName: 'Fixture instructor', role: 'instructor' });

  await errorCode(await client.request('/me', { cookie: state.cookie }), 401, 'AUTHENTICATION_REQUIRED');
  await errorCode(await client.request('/logout', {
    method: 'POST', cookie: authenticatedCookie, token: state.token
  }), 403, 'INVALID_CSRF_TOKEN');
  const me = await client.request('/me', { cookie: authenticatedCookie });
  assert.equal(me.status, 200);
  assert.deepEqual((await me.json()).data.user, data.user);

  const signOut = await client.request('/logout', {
    method: 'POST', cookie: authenticatedCookie, token: data.csrfToken
  });
  assert.equal(signOut.status, 200);
  assert.ok(/learning_bridge\.sid=;/.test(signOut.headers.get('set-cookie')));
  assert.ok(/Path=\/.*HttpOnly.*SameSite=Lax/i.test(signOut.headers.get('set-cookie')));
  await errorCode(await client.request('/me', { cookie: authenticatedCookie }), 401, 'AUTHENTICATION_REQUIRED');
});

test('/me reads live account state and removes a deactivated session', async t => {
  const client = await fixture(t);
  const state = await begin(client);
  const response = await login(client, state);
  assert.equal(response.status, 200);
  const cookie = cookieFrom(response);
  await response.json();
  client.person.displayName = 'Updated name';
  const current = await client.request('/me', { cookie });
  assert.equal((await current.json()).data.user.displayName, 'Updated name');

  client.person.isActive = 0;
  const denied = await client.request('/me', { cookie });
  await errorCode(denied, 401, 'AUTHENTICATION_REQUIRED');
  assert.ok(/learning_bridge\.sid=;/.test(denied.headers.get('set-cookie')));
  client.person.isActive = 1;
  await errorCode(await client.request('/me', { cookie }), 401, 'AUTHENTICATION_REQUIRED');
});

test('production cookies are Secure over a configured HTTPS proxy', async t => {
  const client = await fixture(t, { config: { secure: true }, trustProxy: '127.0.0.1' });
  await errorCode(await client.request('/csrf'), 403, 'HTTPS_REQUIRED');
  const response = await client.request('/csrf', { headers: { 'X-Forwarded-Proto': 'https' } });
  assert.equal(response.status, 200);
  assert.ok(/(?:^|;\s*)Secure(?:;|$)/i.test(response.headers.get('set-cookie')));
  await response.json();
});

test('the login limiter returns a generic 429 without another auth attempt', async t => {
  let lookups = 0;
  const client = await fixture(t, {
    config: { loginMaxAttempts: 1 },
    repository: { async findByLoginName() { lookups++; } }
  });
  const state = await begin(client);
  await errorCode(await login(client, state), 401, 'INVALID_CREDENTIALS');
  await errorCode(await login(client, state), 429, 'RATE_LIMITED');
  assert.equal(lookups, 1);
});

test('database and session load failures return generic 503 errors', async t => {
  const client = await fixture(t, {
    repository: { async findByLoginName() { throw new Error('internal fixture query'); } }
  });
  const state = await begin(client);
  await errorCode(await login(client, state), 503, 'AUTH_UNAVAILABLE');
  client.store.get = (_id, callback) => callback(new Error('internal fixture store'));
  await errorCode(await client.request('/me', { cookie: state.cookie }), 503, 'AUTH_UNAVAILABLE');
});

test('failed session writes do not claim login or logout success', async t => {
  const client = await fixture(t);
  const firstState = await begin(client);
  const save = client.store.set;
  client.store.set = (_id, _data, callback) => callback(new Error('internal fixture save'));
  const unsaved = await login(client, firstState);
  await errorCode(unsaved, 503, 'AUTH_UNAVAILABLE');
  assert.equal(unsaved.headers.has('set-cookie'), false);
  client.store.set = save;

  const secondState = await begin(client);
  const signedIn = await login(client, secondState, { loginName: 'admin', password: originalPassword });
  assert.equal(signedIn.status, 200);
  const cookie = cookieFrom(signedIn);
  const { data } = await signedIn.json();
  assert.equal(data.user.role, 'admin');
  client.store.destroy = (_id, callback) => callback(new Error('internal fixture destroy'));
  const signOut = await client.request('/logout', { method: 'POST', cookie, token: data.csrfToken });
  await errorCode(signOut, 503, 'AUTH_UNAVAILABLE');
  const current = await client.request('/me', { cookie });
  assert.equal(current.status, 200);
  await current.json();
});

test('initial provisioning refuses an existing admin or a claimed login name', async () => {
  for (const [scenario, expected] of [
    [{ adminExists: true }, 'admin_exists'],
    [{ adminExists: false, loginTaken: true }, 'login_in_use']
  ]) {
    let inserted = false;
    let closed = false;
    const connection = {
      async execute(sql, params) {
        if (sql.includes('GET_LOCK')) return [[{ acquired: 1 }]];
        if (sql.includes("role = 'admin'")) return [scenario.adminExists ? [{ exists: 1 }] : []];
        if (sql.startsWith('SELECT 1 FROM users')) {
          assert.deepEqual(params, ['fixture-instructor']);
          return [scenario.loginTaken ? [{ exists: 1 }] : []];
        }
        inserted = true;
        return [{ affectedRows: 1 }];
      },
      destroy() { closed = true; }
    };
    const repository = createAuthRepository({ async getConnection() { return connection; } });
    const result = await repository.createInitialAdmin({
      loginName: 'fixture-instructor', displayName: 'Fixture', passwordHash: 'unused mock value'
    });
    assert.equal(result, expected);
    assert.equal(inserted, false);
    assert.equal(closed, true);
  }
});
