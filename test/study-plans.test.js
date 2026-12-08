import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import session from 'express-session';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/utils/password.js';
import { bridgeAccessDenial } from '../server/modules/bridges/bridge-policy.js';
import { updateRequirement } from '../server/modules/bridges/requirements.repository.js';
import { createStudyPlansRepository } from '../server/modules/bridges/study-plans.repository.js';

const actor = { id: '1', role: 'instructor' };
const guideId = '9007199254740993';
const input = { resourceId: '2', purpose: 'Read', readingInstruction: 'Section 2' };
const base = '/bridges/' + guideId;
const guide = status => ({ id: guideId, ownerId: '1', status });

test('summary PATCH validates the merged fields and leaves notes when assessment is cleared', async () => {
  let row = { id: '7', gapStatus: 'unresolved', unresolvedGap: 'Missing example', overallAssessment: 'Manual', supplementResourceId: null };
  let writes = 0;
  const db = { async execute(sql, params) {
    if (sql.includes('FROM learning_requirements')) return [[row]];
    if (sql.includes('FROM resources')) return [params[1] === '2' ? [{ id: '2' }] : []];
    writes++;
    for (const [column, field] of [['gap_status', 'gapStatus'], ['unresolved_gap', 'unresolvedGap'], ['supplement_resource_id', 'supplementResourceId']]) {
      if (sql.includes('SET ' + column)) row = { ...row, [field]: params[0] };
    }
    return [[]];
  } };
  assert.equal((await updateRequirement(db, guideId, '7', { gapStatus: 'none' })).reason, 'gapSummary');
  assert.equal((await updateRequirement(db, guideId, '7', { unresolvedGap: null })).reason, 'gapSummary');
  assert.equal((await updateRequirement(db, guideId, '7', { supplementResourceId: '999' })).denial, 404);
  assert.equal(writes, 0);
  assert.equal((await updateRequirement(db, guideId, '7', { gapStatus: null })).data.requirement.unresolvedGap, 'Missing example');
  assert.equal((await updateRequirement(db, guideId, '7', { supplementResourceId: '2' })).data.requirement.supplementResourceId, '2');
  assert.equal(row.overallAssessment, 'Manual');
});

test('study writes recheck the parent and mapping and roll back before releasing', async () => {
  let status = 'published';
  let eligible = 0;
  const events = [];
  const db = {
    async beginTransaction() { events.push('begin'); },
    async execute(sql) {
      if (sql.startsWith('SELECT role')) return [[{ active: 1, role: 'instructor' }]];
      if (sql.includes('FROM guides')) {
        assert.match(sql, /FOR UPDATE/);
        events.push('lock');
        return [[guide(status)]];
      }
      if (sql.includes('FROM resources')) return [[{ eligible }]];
      if (sql.includes('FROM study_steps')) return [[]];
      throw new Error('Fixture write failure');
    },
    async rollback() { events.push('rollback'); },
    release() { events.push('release'); }
  };
  const repository = createStudyPlansRepository({ async getConnection() { return db; } });
  assert.deepEqual(await repository.create('1', guideId, input), { denial: 409 });
  assert.deepEqual(events.splice(0), ['begin', 'lock', 'rollback', 'release']);
  status = 'draft';
  assert.deepEqual(await repository.create('1', guideId, input), { denial: 409, reason: 'unmapped' });
  assert.deepEqual(events.splice(0), ['begin', 'lock', 'rollback', 'release']);
  eligible = 1;
  await assert.rejects(repository.create('1', guideId, input), /Fixture write failure/);
  assert.deepEqual(events, ['begin', 'lock', 'rollback', 'release']);
});

test('plan issues preserve manual judgments and distinguish absent and negative mappings', async () => {
  const db = {
    async query() {},
    async commit() {},
    release() {},
    async execute(sql) {
      if (sql.includes('FROM guides')) return [[guide('hidden')]];
      if (sql.includes('FROM study_steps')) return [[{ id: '10', resourceId: '2' }, { id: '11', resourceId: '3' }]];
      if (sql.includes('FROM learning_requirements')) return [[
        { id: '7', gapStatus: null, unresolvedGap: 'Draft note', overallAssessment: 'Manual' },
        { id: '8', gapStatus: 'unresolved', unresolvedGap: null, overallAssessment: null }
      ]];
      return [[{ id: '2', mapped: 0, eligible: 0, title: 'Absent' }, { id: '3', mapped: 1, eligible: 0, title: 'Negative' }]];
    }
  };
  const repository = createStudyPlansRepository({ async getConnection() { return db; } });
  const { data } = await repository.read(actor, guideId, true);
  assert.deepEqual(data.guide, { id: guideId, status: 'hidden' });
  assert.equal(data.requirements[0].overallAssessment, 'Manual');
  assert.equal(data.requirements[0].unresolvedGap, 'Draft note');
  assert.deepEqual(data.issues.map(issue => issue.code), [
    'REQUIREMENT_NOT_ASSESSED', 'ASSESSMENT_EXPLANATION_MISSING', 'GAP_EXPLANATION_MISSING',
    'STEP_RESOURCE_NOT_MAPPED', 'STEP_RESOURCE_NOT_COVERING'
  ]);
  assert.equal(data.issues.at(-1).stepId, '11');
  assert.ok(data.resources.every(row => !Object.hasOwn(row, 'mapped') && !Object.hasOwn(row, 'externalUrl')));
});

test('study-plan routes use the instructor session, owner policy, CSRF and exact write fields', async t => {
  const password = randomBytes(24).toString('hex');
  const passwordHash = await hashPassword(password);
  const users = ['instructor','instructor','admin'].map((role,index) =>
    ({ id: String(index+1), role, displayName: 'Fixture', isActive: 1, passwordHash }));
  const steps = [];
  let state = 'draft';
  const allowed = (user, action, id) => bridgeAccessDenial(action, user, id === guideId ? guide(state) : undefined);
  function write(actorId, id, op) {
    const denial = allowed(users.find(u => u.id === actorId), 'edit', id);
    return denial ? { denial } : op();
  }
  const app = createApp({
    checkDatabase: async () => {},
    auth: { store: new session.MemoryStore(), config: { secret: randomBytes(32).toString('hex'), secure: false,
      maxAgeMs: 60_000, loginMaxAttempts: 20, loginWindowMs: 60_000 },
    repository: { async findById(id) { return users.find(u=>u.id===id); },
      async findByLoginName(name) { return users.find(u=>'user-'+u.id===name); } } },
    authoring: { bridgesRepository: {}, studyPlansRepository: {
      async read(user, id, plan) {
        const denial = allowed(user,'readInternal', id);
        return denial ? { denial } : { data: plan ? { guide: { id, status: state }, steps } : { steps } };
      },
      async create(actorId,id,data) {
        return write(actorId,id,()=>{
          if(data.resourceId==='9') return { denial:404 };
          if(data.resourceId==='8') return { denial:409, reason:'unmapped' };
          const step={id:String(10+steps.length),position:steps.length+1,...data};
          steps.push(step);
          return { data:{step} };
        });
      },
      async update(actorId,id,stepId,data) {
        return write(actorId,id,()=>{
          const step=steps.find(x=>x.id===stepId);
          if(!step) return { denial:404 };
          Object.assign(step,data);
          return { data:{step} };
        });
      },
      async remove(actorId,id,stepId) {
        return write(actorId,id,()=>{
          const index=steps.findIndex(x=>x.id===stepId);
          if(index<0) return { denial:404 };
          steps.splice(index,1);
          return {};
        });
      },
      async reorder(actorId,id,ids) {
        return write(actorId,id,()=>{
          if(ids.length!==steps.length||ids.some(key=>!steps.some(s=>s.id===key))) return {denial:400,reason:'order'};
          const ordered=ids.map((key,index)=>({...steps.find(s=>s.id===key),position:index+1}));
          steps.splice(0,steps.length,...ordered);
          return {data:{steps}};
        });
      }
    } }
  });
  const server=createServer(app);
  const listening=once(server,'listening');
  server.listen(0,'127.0.0.1');
  await listening;
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin='http://127.0.0.1:'+server.address().port+'/api';
  const req=(path, auth={}, method='GET', body)=>fetch(origin+path,{method,headers:{
    ...(auth.cookie?{Cookie:auth.cookie}:{}), ...(auth.token?{'X-CSRF-Token':auth.token}:{}),
    ...(body===undefined?{}:{'Content-Type':'application/json'})
  },body:body===undefined?undefined:JSON.stringify(body)});
  async function login(id) {
    const csrf=await req('/auth/csrf');
    const response=await req('/auth/login',{cookie:csrf.headers.get('set-cookie').split(';')[0],
      token:(await csrf.json()).data.csrfToken},'POST',{loginName:'user-'+id,password});
    assert.equal(response.status,200);
    return {cookie:response.headers.get('set-cookie').split(';')[0],token:(await response.json()).data.csrfToken};
  }
  async function expect(response,status,code) {
    assert.equal(response.status,status);
    assert.equal(response.headers.get('cache-control'),'no-store');
    if(status===204) return;
    const body=await response.json();
    if(code) assert.equal(body.error.code,code);
    return body.data;
  }
  const path=base+'/study-steps';
  await expect(await req(path),401,'AUTHENTICATION_REQUIRED');
  const owner=await login(1), other=await login(2), admin=await login(3);
  await expect(await req(path,other),404,'NOT_FOUND');
  await expect(await req(path,admin,'POST',input),403,'FORBIDDEN');
  for(const [method,endpoint,data] of [['POST',path,input],['PATCH',path+'/10',{purpose:'Review'}],
    ['DELETE',path+'/10'],['PUT',path+'/order',{stepIds:[]}]]) {
    await expect(await req(endpoint,{cookie:owner.cookie},method,data),403,'INVALID_CSRF_TOKEN');
  }
  for(const status of ['draft','changes_requested','pending_review','published','hidden']) {
    state=status;
    assert.equal((await expect(await req(base+'/study-plan',owner),200)).guide.status,status);
    if(!['draft','changes_requested'].includes(status)) await expect(await req(path,owner,'POST',input),409,'INVALID_GUIDE_STATE');
  }
  state='draft';
  for(const body of [{...input,purpose:' '},{...input,readingInstruction:'x'.repeat(8001)},{...input,position:2},
    {...input,guideId:'1'},{...input,resourceId:2}]) {
    await expect(await req(path,owner,'POST',body),400,'INVALID_STUDY_STEP_INPUT');
  }
  await expect(await req(path,owner,'POST',{...input,resourceId:'9'}),404,'NOT_FOUND');
  await expect(await req(path,owner,'POST',{...input,resourceId:'8'}),409,'STEP_RESOURCE_NOT_ELIGIBLE');
  for(let i=0;i<2;i++) await expect(await req(path,owner,'POST',input),201);
  const edited=await expect(await req(path+'/10',owner,'PATCH',{prerequisiteNote:null}),200);
  assert.equal(edited.step.purpose,'Read');
  for(const ids of [['10'],['10','10'],['10','99']]) {
    await expect(await req(path+'/order',owner,'PUT',{stepIds:ids}),400,'INVALID_STUDY_STEP_ORDER');
  }
  const ordered=await expect(await req(path+'/order',owner,'PUT',{stepIds:['11','10']}),200);
  assert.deepEqual(ordered.steps.map(x=>x.id),['11','10']);
  await expect(await req(path+'/99',owner,'DELETE'),404,'NOT_FOUND');
  await expect(await req(path+'/10',owner,'DELETE'),204);
});
