import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import session from 'express-session';
import { createApp } from '../server/app.js';
import { readConfig } from '../server/config/env.js';
import { hashPassword } from '../server/utils/password.js';
import { readPilotFilters, readPilotEvent } from '../server/modules/pilot/pilot.validation.js';
import { createPilotRepository, maxExportRows } from '../server/modules/pilot/pilot.repository.js';
import { pilotCsv } from '../server/modules/pilot/pilot.service.js';

test('pilot flag is strict and dates use inclusive UTC calendar bounds', () => {
  const env = { DB_HOST: 'localhost', DB_USER: 'fixture', DB_NAME: 'fixture', DB_PASSWORD: '',
    SESSION_SECRET: 'fixture-secret-with-at-least-32-characters' };
  assert.equal(readConfig(env).pilot.enabled, false);
  assert.equal(readConfig({ ...env, PILOT_EVENTS_ENABLED: 'true' }).pilot.enabled, true);
  for (const value of ['FALSE', ' true ', 'yes', '']) {
    assert.throws(() => readConfig({ ...env, PILOT_EVENTS_ENABLED: value }), /PILOT_EVENTS_ENABLED/);
  }
  const leapDay = readPilotFilters({ from: '2024-02-29', to: '2024-02-29', page: '2' }, true);
  assert.equal(leapDay.endExclusive, '2024-03-01');
  assert.equal(leapDay.page, 2);
  assert.equal(readPilotFilters({ to: '2024-03-01' }, false).from, '2024-02-01');
  for (const input of [{ from: '2023-02-29' }, { to: '2024-04-31' }, { to: '2024-04-03Z' },
    { from: '2024-01-01', to: '2024-04-01' }, { from: '2024-01-02', to: '2024-01-01' },
    { eventType: 'download' }, { guideId: '0' }, { page: '1' }]) assert.equal(readPilotFilters(input, false), null);
  assert.ok(readPilotFilters({ from: '2024-01-01', to: '2024-03-30' }, false));
});

test('CSV neutralizes formulas and escapes delimiters, quotes and newlines; oversize output is rejected', () => {
  const row = { utcDate: '2024-01-01', eventType: 'resource_open', guideId: '9007199254740993',
    guideTitle: ' \u200b=1+2', resourceId: '2', resourceTitle: 'A,"B"\nC', eventCount: 7 };
  const csv = pilotCsv([row]);
  assert.ok(csv.includes(`"' \u200b=1+2","2","A,""B""\nC",7\r\n`));
  for (const formula of ['+1', '\t-1', '\u0001@SUM(1)', '\u00a0=1']) {
    assert.ok(pilotCsv([{ ...row, guideTitle: formula }]).includes(',"\'' + formula + '"'));
  }
  assert.equal(pilotCsv(Array(maxExportRows + 1).fill(row)), null);
  assert.equal(pilotCsv([{ ...row, guideTitle: 'a'.repeat(2 * 1024 * 1024) }]), null);
});

test('explicit event validation and failed insert rollback', async () => {
  const event = { eventType: 'guide_view', guideId: '1', resourceId: null };
  assert.deepEqual(readPilotEvent(event), event);
  for (const body of [{ ...event, resourceId: '2' }, { ...event, eventType: 'resource_open' },
    { ...event, occurredAt: '2024-01-01' }, { ...event, ip: 'fixture' }, { ...event, participantId: '2' }]) {
    assert.equal(readPilotEvent(body), null);
  }
  const calls = [];
  const repository = createPilotRepository({ async getConnection() {
    return { async beginTransaction() { calls.push('begin'); },
      async execute(sql) {
        if (sql.includes('FROM guides')) {
          assert.match(sql, /FOR UPDATE$/);
          calls.push('lock');
          return [[{ id: '1', ownerId: '5', status: 'published' }]];
        }
        assert.match(sql, /UTC_TIMESTAMP\(6\)/);
        calls.push('insert');
        throw new Error('fixture failure');
      },
      async rollback() { calls.push('rollback'); },
      release() { calls.push('release'); }
    };
  } });
  await assert.rejects(repository.record(event), /fixture failure/);
  assert.deepEqual(calls, ['begin', 'lock', 'insert', 'rollback', 'release']);
});

test('pilot collection is opt-in and admin reports are protected', async t => {
  const events = [];
  const origins = [];
  const password = 'fixture-password';
  const passwordHash = await hashPassword(password);
  const users = ['admin', 'instructor'].map((role, i) =>
    ({ id: String(i + 1), role, isActive: 1, displayName: 'Fixture', passwordHash }));
  let exportRows = [];
  const repository = {
    async record(input) {
      if (input.guideId === '2') return { denial: 404 };
      if (input.guideId === '3') throw new Error('private SQL fixture');
      events.push(input);
      return {};
    },
    async summary() {
      return { daily: [{ utcDate: '2024-01-01', guideViews: '2', resourceOpens: '1' }],
        guides: [], resources: [], totalGuides: 1, totalResources: 1 };
    },
    async exportRows() { return exportRows; }
  };
  const origin = 'https://learn.example.org';
  for (const pilotConfig of [undefined, { enabled: true, origin, clientLimit: 7, globalLimit: 10 }]) {
    const app = createApp({ checkDatabase: async () => {}, pilotRepository: repository, pilotConfig,
      discoveryRepository: { async detail() { return null; } },
      authoring: { bridgesRepository: {}, resourcesRepository: {
        async findFile() { return { id: '3', guideId: '1', ownerId: '2', status: 'published',
          resourceType: 'uploaded_pdf', fileSizeBytes: '4', originalFilename: 'fixture.pdf' }; }
      }, pdf: { storage: { async openFile() {
        return { stat: { size: 4 }, handle: { async close() {}, createReadStream() { return Readable.from(['%PDF']); } } };
      } } } },
      auth: { store: new session.MemoryStore(), config: { secret: 'fixture-only-secret', secure: false,
        maxAgeMs: 60_000, loginMaxAttempts: 20, loginWindowMs: 60_000 },
        repository: { async findById(id) { return users.find(u => u.id === id); },
          async findByLoginName(login) { return users.find(u => 'fixture-' + u.role === login); } } } });
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    origins.push('http://127.0.0.1:' + server.address().port + '/api');
  }
  const [disabled, enabled] = origins;
  const path = '/public/pilot-events';
  const event = { eventType: 'guide_view', guideId: '1', resourceId: null };
  function send(base, url, method = 'GET', body, headers = {}) {
    return fetch(base + url, { method, body: JSON.stringify(body),
      headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers } });
  }
  async function login(base, role) {
    const csrf = await send(base, '/auth/csrf');
    const response = await send(base, '/auth/login', 'POST', { loginName: 'fixture-' + role, password }, {
      Cookie: csrf.headers.get('set-cookie').split(';')[0], 'X-CSRF-Token': (await csrf.json()).data.csrfToken
    });
    assert.equal(response.status, 200);
    await response.json();
    return { Cookie: response.headers.get('set-cookie').split(';')[0] };
  }
  async function check(response, status, code) {
    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const body = await response.json();
    if (code) assert.equal(body.error.code, code);
    return body;
  }
  await check(await send(disabled, path, 'POST', event), 503, 'PILOT_COLLECTION_DISABLED');
  assert.equal(events.length, 0);
  const summary = '/pilot/summary?from=2024-01-01&to=2024-01-02&page=2';
  const exportPath = '/pilot/export.csv?from=2024-01-01&to=2024-01-02';
  for (const url of [summary, exportPath]) await check(await send(disabled, url), 401);
  const admin = await login(disabled, 'admin');
  const instructor = await login(disabled, 'instructor');
  for (const url of [summary, exportPath]) await check(await send(disabled, url, 'GET', undefined, instructor), 403);
  const report = (await check(await send(disabled, summary, 'GET', undefined, admin), 200)).data;
  assert.deepEqual(report.totals, { guideViews: 2, resourceOpens: 1 });
  assert.deepEqual(report.daily[1], { date: '2024-01-02', guideViews: 0, resourceOpens: 0 });
  assert.equal(report.guides.pagination.total, 1);
  const csv = await send(disabled, exportPath, 'GET', undefined, admin);
  assert.match(csv.headers.get('content-disposition'), /pilot-reported-events\.csv/);
  assert.match(await csv.text(), /^utc_date,event_type/);
  exportRows = Array(maxExportRows + 1).fill({});
  await check(await send(disabled, exportPath, 'GET', undefined, admin), 422, 'PILOT_EXPORT_TOO_LARGE');
  await check(await send(enabled, '/public/bridges/1'), 404);
  const pdf = await send(enabled, '/resources/3/file');
  assert.equal(pdf.status, 200);
  assert.equal(await pdf.text(), '%PDF');
  assert.equal(events.length, 0);
  const owner = await login(enabled, 'instructor');
  const recorded = await send(enabled, path, 'POST', event);
  assert.equal(recorded.headers.get('set-cookie'), null);
  assert.deepEqual((await check(recorded, 201)).data, { accepted: true });
  const resourceEvent = { eventType: 'resource_open', guideId: '1', resourceId: '3' };
  const resource = await send(enabled, path, 'POST', resourceEvent, { ...owner, Origin: origin });
  assert.equal(resource.headers.get('set-cookie'), null);
  await check(resource, 201);
  assert.deepEqual(events, [event, resourceEvent]);
  await check(await send(enabled, path, 'POST', event, { Origin: 'https://elsewhere.example.org' }), 403);
  await check(await send(enabled, path, 'POST', event, { 'Sec-Fetch-Site': 'cross-site' }), 403);
  await check(await send(enabled, path, 'POST', event, { 'Content-Type': 'text/plain' }), 415);
  await check(await send(enabled, path, 'POST', { ...event, extra: 'a'.repeat(3000) }), 413);
  await check(await send(enabled, path, 'POST', { ...event, userId: '1' }), 400);
  await check(await send(enabled, path, 'POST', { ...event, guideId: '2' }), 404);
  await check(await send(enabled, path, 'POST', { ...event, guideId: '3' }), 500, 'INTERNAL_ERROR');
  await check(await send(enabled, path, 'POST', event), 429, 'RATE_LIMITED');
  assert.equal(events.length, 2);
});
