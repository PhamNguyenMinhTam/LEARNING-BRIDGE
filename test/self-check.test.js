import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import session from 'express-session';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/utils/password.js';
import { bridgeAccessDenial } from '../server/modules/bridges/bridge-policy.js';
import { readQuestionBody } from '../server/modules/bridges/self-check.validation.js';
import { createSelfCheckRepository } from '../server/modules/bridges/self-check.repository.js';
import { validateGuideReadiness, ReadinessStorageError } from '../server/modules/bridges/guide-readiness.js';
import { toGuidePreview } from '../server/modules/bridges/guide-preview.repository.js';
import { createPdfStorage, newStorageKey } from '../server/modules/resources/pdf-storage.js';

const guideId = '9007199254740993';
const owner = { id: '1', role: 'instructor' };
const draft = { id: guideId, ownerId: '1', status: 'draft' };
const seedOptions = [{ id: '10', position: 1, text: 'First', isCorrect: true }, { id: '11', position: 2, text: 'Second', isCorrect: false }];
const draftQuestion = { requirementId: '2', prompt: 'What does it store?' };
const checkPdf = async () => 'ok';

function complete() {
  return {
    guide: { id: guideId, status: 'draft', title: 'Pointer basics', audience: 'Beginners',
      priorKnowledge: 'None', scopeNote: 'Declaration', updatedAt: 'fixture-date' },
    subject: { id: '2', title: 'Programming' }, lesson: { id: '3', subjectId: '2', title: 'Pointers' },
    primaryMaterial: { title: 'Primary material', section: 'Section 1', url: null },
    author: { displayName: 'Fixture instructor' },
    requirements: [{ id: '2', position: 1, description: 'Explain address', gapStatus: 'unresolved',
      unresolvedGap: 'Practice is missing', overallAssessment: 'Manual judgment', supplementResourceId: null }],
    resources: [{ id: '4', guideId, title: 'Reading', description: 'Reference', attribution: 'Fixture',
      rightsDeclaration: 'Link only', resourceRole: 'main_alternative', resourceType: 'external_url',
      externalUrl: 'https://example.org/reference' }],
    mappings: [{ requirementId: '2', resourceId: '4', coverageLevel: 'partial', readingLocation: 'Heading', explanation: 'Manual' }],
    steps: [{ id: '5', resourceId: '4', position: 1, purpose: 'Review', readingInstruction: 'Read heading' }],
    questions: [{ ...draftQuestion, id: '6', position: 1, explanation: 'Because', options: seedOptions.map(row => ({ ...row })) }]
  };
}

test('question validation permits incomplete drafts and rejects invalid option sets', () => {
  assert.deepEqual(readQuestionBody(draftQuestion, true), draftQuestion);
  assert.deepEqual(readQuestionBody({ options: [], explanation: null }), { options: [], explanation: null });
  for (const input of [
    { options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: true }] },
    { options: [{ id: '9', text: 'A', isCorrect: true }, { id: '9', text: 'B', isCorrect: false }] },
    { options: [{ text: ' A ', isCorrect: false }, { text: 'A', isCorrect: true }] },
    { options: [{ text: ' ', isCorrect: false }] },
    { prompt: ' ' }, { requirementId: 2 }, { position: 1 }, { guideId }, { explanation: 'x'.repeat(8001) }
  ]) assert.equal(readQuestionBody(input), null);
  assert.equal(readQuestionBody({ ...draftQuestion, options: [{ id: '9', text: 'Fixture', isCorrect: true }] }, true), null);
});

test('readiness assesses content independently of state and does not fetch external links', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected fetch'); });
  const aggregate = complete();
  const copy = structuredClone(aggregate);
  const result = await validateGuideReadiness(aggregate, { checkPdf });
  assert.equal(result.contentValid, true);
  assert.equal(result.canSubmit, true);
  assert.ok(result.warnings.some(w => w.code === 'UNRESOLVED_GAP_DISCLOSED'));
  assert.ok(result.warnings.some(w => w.code === 'EXTERNAL_ACCESS_UNVERIFIED'));
  assert.deepEqual(aggregate, copy);
  aggregate.guide.status = 'published';
  const published = await validateGuideReadiness(aggregate, { checkPdf });
  assert.equal(published.contentValid, true);
  assert.equal(published.statusEligible, false);
  assert.equal(published.canSubmit, false);
  assert.equal(fetch.mock.callCount(), 0);
});

test('readiness reports stable errors for missing components, bad references and invalid question fields', async () => {
  for (const [change, expected] of [
    [g => { g.guide.audience = null; }, 'GUIDE_FIELD_REQUIRED'],
    [g => { g.lesson = null; }, 'LESSON_REQUIRED'],
    [g => { g.primaryMaterial.section = null; }, 'PRIMARY_REFERENCE_REQUIRED'],
    [g => { g.requirements = []; }, 'NO_REQUIREMENTS'],
    [g => { g.resources = []; }, 'NO_USABLE_RESOURCES'],
    [g => { g.resources[0].attribution = null; }, 'RESOURCE_FIELD_REQUIRED'],
    [g => { g.mappings = []; }, 'NO_POSITIVE_MAPPING'],
    [g => { g.requirements[0].overallAssessment = null; }, 'ASSESSMENT_EXPLANATION_MISSING'],
    [g => { g.requirements[0].unresolvedGap = null; }, 'GAP_EXPLANATION_MISSING'],
    [g => { g.steps = []; }, 'NO_STUDY_STEPS'],
    [g => { g.mappings[0].coverageLevel = 'not_covered'; }, 'STEP_RESOURCE_NOT_COVERING'],
    [g => { g.questions = []; }, 'NO_SELF_CHECK_QUESTIONS'],
    [g => { g.questions[0].requirementId = '99'; }, 'QUESTION_REFERENCE_INVALID'],
    [g => { g.questions[0].options.length = 1; }, 'QUESTION_OPTIONS_INVALID'],
    [g => { g.questions[0].options[0].isCorrect = false; }, 'QUESTION_CORRECT_OPTION_REQUIRED'],
    [g => { g.questions[0].explanation = null; }, 'ANSWER_EXPLANATION_REQUIRED'],
    [g => { g.questions[0].options[1].position = 1; }, 'CONTENT_ORDER_INVALID']
  ]) {
    const data = complete();
    change(data);
    const result = await validateGuideReadiness(data, { checkPdf });
    assert.equal(result.canSubmit, false);
    assert.ok(result.errors.some(error => error.code === expected), expected);
  }
});

test('preview hides file internals and PDF readiness distinguishes missing files from unavailable storage', async t => {
  const aggregate = complete();
  const key = newStorageKey();
  aggregate.resources.push({ ...aggregate.resources[0], id: '8', title: 'PDF', resourceType: 'uploaded_pdf',
    externalUrl: null, storageKey: Buffer.from(key), originalFilename: 'fixture.pdf', mediaType: 'application/pdf',
    fileSizeBytes: '16' });
  const pdf = toGuidePreview(aggregate).resources[1];
  assert.equal(pdf.fileUrl, '/api/resources/8/file');
  for (const field of ['storageKey', 'originalFilename', 'mediaType', 'fileSizeBytes']) {
    assert.equal(Object.hasOwn(pdf, field), false);
  }
  const root = await mkdtemp(join(tmpdir(), 'lb-readiness-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const storage = createPdfStorage(root);
  await assert.rejects(validateGuideReadiness(aggregate, { checkPdf: storage.checkStoredPdf }), ReadinessStorageError);
  await storage.initialize();
  const missing = await validateGuideReadiness(aggregate, { checkPdf: storage.checkStoredPdf });
  assert.ok(missing.errors.some(error => error.code === 'PDF_FILE_MISSING' && error.resourceId === '8'));
  assert.ok(missing.warnings.some(warning => warning.code === 'RESOURCE_NOT_USED' && warning.resourceId === '8'));
});

test('question mutations recheck locked state and roll back on storage errors', async () => {
  let status = 'published';
  const events = [];
  const db = {
    async beginTransaction() { events.push('begin'); },
    async execute(sql) {
      if (sql.startsWith('SELECT role')) return [[{ active: 1, role: 'instructor' }]];
      if (sql.includes('FROM guides')) {
        assert.match(sql, /FOR UPDATE/);
        events.push('lock');
        return [[{ ...draft, status }]];
      }
      if (sql.startsWith('SELECT id FROM self_check_questions')) return [[{ id: '6' }]];
      if (sql.startsWith('DELETE FROM self_check_options')) { events.push('delete-options'); return [[]]; }
      throw new Error('Fixture question delete failure');
    },
    async rollback() { events.push('rollback'); },
    release() { events.push('release'); }
  };
  const repository = createSelfCheckRepository({ async getConnection() { return db; } });
  assert.deepEqual(await repository.remove('1', guideId, '6'), { denial: 409 });
  assert.deepEqual(events.splice(0), ['begin','lock','rollback','release']);
  status = 'draft';
  await assert.rejects(repository.remove('1', guideId, '6'), /Fixture/);
  assert.deepEqual(events, ['begin','lock','delete-options','rollback','release']);
});

test('self-check, preview and readiness routes enforce session, owner, role and CSRF', async t => {
  const password = randomBytes(24).toString('hex');
  const passwordHash = await hashPassword(password);
  const data = complete();
  const users = ['instructor','instructor','admin'].map((role,index) =>
    ({ id: String(index+1), role, displayName: 'Fixture', isActive: 1, passwordHash }));
  const allowed = (actor,id,action) => bridgeAccessDenial(action,actor,id===guideId?{...draft,status:data.guide.status}:undefined);
  function write(actorId,id,operation) {
    const denial=allowed(users.find(u=>u.id===actorId),id,'edit');
    return denial?{denial}:operation();
  }
  const app=createApp({
    checkDatabase: async()=>{},
    auth: {store:new session.MemoryStore(),config:{secret:randomBytes(32).toString('hex'),secure:false,
      maxAgeMs:60_000,loginMaxAttempts:20,loginWindowMs:60_000},
    repository:{async findById(id){return users.find(u=>u.id===id);},async findByLoginName(name){return users.find(u=>'user-'+u.id===name);}}},
    authoring:{bridgesRepository:{},selfCheck:{
      questions:{
        async read(actor,id){const denial=allowed(actor,id,'readInternal');return denial?{denial}:{data:{questions:data.questions}};},
        async create(actorId,id,input){return write(actorId,id,()=>({data:{question:{id:'7',...input,options:input.options??[]}}}));},
        async update(actorId,id,questionId,input){return write(actorId,id,()=>{
          if(input.options?.some(o=>o.id&&!['10','11'].includes(o.id))) return {denial:404};
          return {data:{question:{id:questionId,...input}}};
        });},
        async remove(actorId,id){return write(actorId,id,()=>({}));},
        async reorder(actorId,id,ids){return write(actorId,id,()=>ids.length===1&&ids[0]==='6'?{data:{questions:data.questions}}:{denial:400,reason:'order'});}
      },
      preview:{async read(actor,id){const denial=allowed(actor,id,'readInternal');return denial?{denial}:{data};}},
      checkPdf:async()=>{throw new Error('internal fixture storage details');}
    }}
  });
  const server=createServer(app), ready=once(server,'listening');
  server.listen(0,'127.0.0.1');
  await ready;
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin='http://127.0.0.1:'+server.address().port+'/api';
  const send=(path,auth={},method='GET',body)=>fetch(origin+path,{method,headers:{
    ...(auth.cookie?{Cookie:auth.cookie}:{}),...(auth.token?{'X-CSRF-Token':auth.token}:{}),
    ...(body===undefined?{}:{'Content-Type':'application/json'})
  },body:body===undefined?undefined:JSON.stringify(body)});
  async function login(id) {
    const csrf=await send('/auth/csrf');
    const response=await send('/auth/login',{cookie:csrf.headers.get('set-cookie').split(';')[0],
      token:(await csrf.json()).data.csrfToken},'POST',{loginName:'user-'+id,password});
    assert.equal(response.status,200);
    return {cookie:response.headers.get('set-cookie').split(';')[0],token:(await response.json()).data.csrfToken};
  }
  async function expect(res,status,code) {
    assert.equal(res.status,status);
    assert.equal(res.headers.get('cache-control'),'no-store');
    if(status===204) return;
    const body=await res.json();
    if(code) {
      assert.equal(body.error.code,code);
      assert.ok(!body.error.message.includes('fixture'));
    }
    return body.data;
  }
  const base='/bridges/'+guideId, path=base+'/self-check-questions';
  await expect(await send(base+'/preview'),401,'AUTHENTICATION_REQUIRED');
  const active=await login(1), other=await login(2), admin=await login(3);
  await expect(await send(base+'/readiness',other),404,'NOT_FOUND');
  await expect(await send(path,admin,'POST',draftQuestion),403,'FORBIDDEN');
  for(const [method,endpoint,body] of [['POST',path,draftQuestion],['PATCH',path+'/6',{prompt:'Change'}],
    ['DELETE',path+'/6'],['PUT',path+'/order',{questionIds:['6']}]]){
    await expect(await send(endpoint,{cookie:active.cookie},method,body),403,'INVALID_CSRF_TOKEN');
  }
  for(const status of ['draft','changes_requested','pending_review','published','hidden']){
    data.guide.status=status;
    const previewed=await expect(await send(base+'/preview',active),200);
    assert.equal(previewed.guide.status,status);
    assert.equal(previewed.questions[0].options[0].isCorrect,true);
    await expect(await send(path,active),200);
    if(!['draft','changes_requested'].includes(status)) await expect(await send(path,active,'POST',draftQuestion),409,'INVALID_GUIDE_STATE');
  }
  data.guide.status='draft';
  const question=(await expect(await send(path,active,'POST',draftQuestion),201)).question;
  assert.deepEqual(question.options,[]);
  await expect(await send(path+'/6',active,'PATCH',{options:[{id:'99',text:'Unknown',isCorrect:false}]}),404,'NOT_FOUND');
  await expect(await send(path+'/order',active,'PUT',{questionIds:['6','6']}),400,'INVALID_QUESTION_ORDER');
  await expect(await send(path+'/order',active,'PUT',{questionIds:['6']}),200);
  await expect(await send(path+'/6',active,'DELETE'),204);
  assert.equal((await expect(await send(base+'/readiness',active),200)).canSubmit,true);
  data.resources.push({...data.resources[0],id:'8',resourceType:'uploaded_pdf',externalUrl:null,storageKey:newStorageKey(),
    originalFilename:'fixture.pdf',mediaType:'application/pdf',fileSizeBytes:'16'});
  await expect(await send(base+'/readiness',active),503,'READINESS_UNAVAILABLE');
});
