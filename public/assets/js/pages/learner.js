import {api,reportEvent} from '../shared/api.js';
import {main,query,id,paths,href,go,el,p,link,panel,badge,field,form,empty,pager,bri,levels,categories,choices,options} from '../shared/ui.js';
const subjectPath='/learner/subjects.html', lessonPath='/learner/lessons.html';
const pub='/public';
const searchForm=()=>form([field('Bạn muốn học gì?','q',query.get('q'),{maxLength:120})],'Tìm cầu nối',({q})=>go(paths.search,q.trim()?{q:q.trim()}:{}),{className:'toolbar'});
function graphic(i){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 56 44');svg.setAttribute('aria-hidden','true');
  const part=document.createElementNS(svg.namespaceURI,'path');
  part.setAttribute('d',['M8 32h40M12 32V20a16 16 0 0 1 32 0v12M22 32V22a6 6 0 0 1 12 0v10','M6 10l22 7 22-7v24l-22 7-22-7zM28 17v24','M8 24l20-17 20 17-20 16zM18 24h20'][i%3]);
  part.setAttribute('stroke','#2454ff');part.setAttribute('stroke-width','3');part.setAttribute('fill','none');svg.append(part);return svg;
}
function subjectTiles(items){return el('div',{class:'grid'},items.map((s,i)=>link([graphic(i),el('h3',{},s.title),p(s.publishedGuideCount+' cầu nối')],href(lessonPath,{id:s.id}),'card tile tint'+i%4)));}
export async function home(){
  main.replaceChildren(el('section',{class:'hero'},el('div',{},p('HỌC THEO CÁCH CỦA BẠN','eyebrow'),
    el('h1',{},'Một nguồn học khác. Một cách để tiếp tục.'),p('Tìm tài liệu thay thế, xem phần nào phù hợp và đọc đúng chỗ cần học.'),searchForm()),
    el('div',{class:'hero-art'},bri('welcome'))),
    el('div',{class:'title-row'},el('h2',{},'Khám phá theo môn'),link('Tất cả môn học',subjectPath)),
    el('div',{id:'home-catalog'},p('Đang tải môn học…')),
    panel('Ba bước để tiếp tục học',el('div',{class:'grid'},
      ...[['Chọn bài học','Tìm bài bạn đang học.'],['Đối chiếu tài liệu','Xem phần đáp ứng và khoảng trống.'],['Đọc theo lộ trình','Mở đúng mục và tự kiểm tra.']].map(([title,desc],i)=>el('div',{class:'card tint'+i},graphic(i),el('h3',{},title),p(desc))))));
  const {subjects}=await api(pub+'/subjects?pageSize=3');
  document.querySelector('#home-catalog').replaceChildren(subjects.length?subjectTiles(subjects):empty('Chưa có môn học nào được xuất bản.'));
}
export async function subjects(){
  const data=await api(href(pub+'/subjects',{page:query.get('page')??1}));
  main.replaceChildren(el('h1',{},'Khám phá môn học'),data.subjects.length?subjectTiles(data.subjects):empty('Chưa có môn học công khai.'),pager(data.pagination));
}
export async function lessons(){
  const data=await api(href(pub+'/subjects/'+encodeURIComponent(id)+'/lessons',{page:query.get('page')??1}));
  const catalog=await catalogItems(pub+'/subjects','subjects');
  const subject=catalog.find(row=>row.id===id);
  main.replaceChildren(link('Môn học',subjectPath),el('h1',{},subject?.title??'Bài học'),
    el('div',{class:'grid'},data.lessons.map((row,i)=>link([graphic(i),el('h3',{},row.title),p(row.publishedGuideCount+' cầu nối')],
      href(paths.search,{subjectId:id,lessonId:row.id}),'card tile tint'+i%4))),pager(data.pagination));
}
export async function catalogItems(path,key){
  const rows=[];
  let page=1;
  while(true){
    const data=await api(href(path,{page,pageSize:100}));
    rows.push(...data[key]);
    if(page>=data.pagination.totalPages) return rows;
    page++;
  }
}
export async function search(){
  const filters=Object.fromEntries(['q','subjectId','lessonId','page'].filter(key=>query.has(key)).map(key=>[key,query.get(key)]));
  const [data,subjects]=await Promise.all([api(href(pub+'/bridges',filters)),catalogItems(pub+'/subjects','subjects')]);
  const current=filters.subjectId;
  const lessons=current&&subjects.some(s=>s.id===current)?await catalogItems(pub+'/subjects/'+current+'/lessons','lessons'):[];
  const subjectField=field('Môn học','subjectId',current,{choices:choices(subjects,'Tất cả môn')});
  const lessonField=field('Bài học','lessonId',filters.lessonId,{choices:choices(lessons,'Tất cả bài')});
  subjectField.querySelector('select').addEventListener('change',event=>go(paths.search,Object.fromEntries(
    Object.entries({q:event.target.form.elements.q.value,subjectId:event.target.value}).filter(([,v])=>v))));
  main.replaceChildren(el('h1',{},'Tìm cầu nối'),form([field('Từ khóa','q',filters.q,{maxLength:120}),subjectField,lessonField],'Tìm',
    input=>go(paths.search,Object.fromEntries(Object.entries(input).filter(([,value])=>value.trim()))),{className:'toolbar'}),
    p(data.pagination.total+' kết quả','muted'),data.guides.length?el('div',{class:'grid'},data.guides.map(g=>el('article',{class:'card'},
      badge(g.lesson?.title??'Hướng dẫn'),el('h2',{},link(g.title,href(paths.detail,{id:g.id}))),p(g.audience),p(g.scope),
      g.primaryMaterial.title&&p('Tài liệu chính: '+g.primaryMaterial.title,'muted')))):empty('Không tìm thấy cầu nối phù hợp.'),pager(data.pagination));
}
function trustedUrl(raw){
  if(typeof raw!=='string'||!/^https?:\/\//i.test(raw))return null;
  try{const url=new URL(raw,location.origin);if(['http:','https:'].includes(url.protocol)&&!url.username&&!url.password)return url.href;}catch{}
  return null;
}
function resourceCard(resource,mapping,track) {
  const pdf=/^\/api\/resources\/[1-9]\d*\/file$/.test(resource.fileUrl??'');
  const url=pdf?resource.fileUrl:resource.externalUrl&&trustedUrl(resource.externalUrl);
  return el('article',{class:'card'},el('h3',{},resource.title),
    mapping!==undefined&&badge(mapping?levels[mapping.coverageLevel]:'Chưa đối chiếu',mapping?.coverageLevel==='not_covered'?'danger':mapping?.coverageLevel==='covered'?'good':'warn'),
    p(mapping?.readingLocation&&'Vị trí đọc: '+mapping.readingLocation),p(mapping?.explanation),p(resource.description),
    p(resource.attribution&&'Nguồn: '+resource.attribution),p(resource.rightsDeclaration&&'Quyền sử dụng khai báo: '+resource.rightsDeclaration,'muted'),
    url&&el('a',{href:url,class:'button secondary',target:'_blank',rel:'noopener noreferrer',onclick:()=>track?.(resource.id)},pdf?'Mở PDF':'Mở trang nguồn ↗'));
}
export function guideContent(data,{learner=false,track}={}){
  const {guide,primaryMaterial,requirements,resources,mappings,steps,questions}=data;
  const reference=trustedUrl(primaryMaterial.url);
  const resourceMap=new Map(resources.map(r=>[r.id,r]));
  const body=el('div',{class:'stack'},
    panel('Tài liệu chính',p([primaryMaterial.title,primaryMaterial.creator,primaryMaterial.edition,primaryMaterial.section].filter(Boolean).join(' · ')),
      reference&&el('a',{href:reference,target:'_blank',rel:'noopener noreferrer'},'Xem tài liệu chính ↗'),p(guide.priorKnowledge&&'Kiến thức cần có: '+guide.priorKnowledge)),
    el('section',{class:'panel requirement-panel',id:'requirements'},el('h2',{},'Yêu cầu và đối chiếu'),
      requirements.map((r,i)=>el('details',{open:i===0},el('summary',{},r.description),
        p(r.overallAssessment),r.gapStatus==='unresolved'&&badge('Còn khoảng trống','warn'),p(r.unresolvedGap),
        r.supplementResourceId&&p('Tài nguyên bổ sung: '+(resourceMap.get(r.supplementResourceId)?.title??'')),
        el('div',{class:'grid'},resources.map(resource=>resourceCard(resource,mappings.find(m=>m.requirementId===r.id&&m.resourceId===resource.id)??null,track)))))),
    el('section',{class:'panel',id:'resources'},el('h2',{},'Tài nguyên'),el('div',{class:'grid'},resources.map(r=>resourceCard(r,undefined,track)))),
    el('section',{class:'panel',id:'study'},el('h2',{},'Lộ trình đọc'),el('ol',{},steps.map(s=>el('li',{},
      el('strong',{},resourceMap.get(s.resourceId)?.title??''),p(s.purpose),p(s.readingInstruction),p(s.prerequisiteNote),
      resourceMap.has(s.resourceId)&&resourceCard(resourceMap.get(s.resourceId),undefined,track))))),
    el('section',{class:'panel',id:'questions'},el('h2',{},'Tự kiểm tra'),questions.map(q=>{
      if(!learner)return el('details',{},el('summary',{},q.prompt),el('ul',{},q.options.map(o=>el('li',{},o.text,o.isCorrect?' ✓ Đáp án':''))),p(q.explanation));
      const answer=el('div',{'aria-live':'polite'});
      return el('fieldset',{},el('legend',{},q.prompt),q.options.map(o=>el('label',{class:'check'},el('input',{type:'radio',name:'q'+q.id,value:o.id,onchange:()=>answer.replaceChildren(stateAnswer(o.isCorrect,q.explanation))}),o.text)),answer);
    })));
  return body;
}
function stateAnswer(correct,explanation){return el('div',{class:'callout'},el('strong',{},correct?'Đúng rồi!':'Hãy đọc lời giải và thử lại.'),p(explanation),correct&&el('span',{class:'tiny-bri'},bri('celebration')));}
export async function detail(){
  const data=await api(pub+'/bridges/'+encodeURIComponent(id));
  const notice=el('div',{role:'status'});
  const track=r=>void reportEvent('resource_open',data.guide.id,r);
  const content=guideContent(data,{learner:true,track});
  content.append(el('section',{class:'panel',id:'feedback'},el('h2',{},'Gửi phản hồi'),p('Bạn có thể báo vấn đề mà không cần cung cấp tên hoặc email.'),
    form([field('Loại phản hồi','category','unclear_instruction',{choices:options(categories)}),
      field('Tài nguyên liên quan','resourceId','',{choices:choices(data.resources,'Toàn bộ cầu nối')}),
      field('Nội dung','message','',{type:'textarea',required:true,maxLength:1000})],'Gửi phản hồi',async(input,node)=>{
      await api(pub+'/bridges/'+data.guide.id+'/feedback',{method:'POST',body:{...input,resourceId:input.resourceId||null}});
      node.reset();
    },{success:'Đã gửi phản hồi. Cảm ơn bạn!'})));
  main.replaceChildren(link('← Tìm cầu nối',paths.search),p([data.subject?.title,data.lesson?.title].filter(Boolean).join(' / '),'eyebrow'),
    el('h1',{},data.guide.title),p('Giảng viên: '+data.author.displayName),p(data.guide.audience&&'Dành cho: '+data.guide.audience),p(data.guide.scopeNote),
    notice,el('div',{class:'split'},content,el('aside',{class:'card rail'},el('h3',{},'Trong cầu nối'),[['requirements','Yêu cầu và đối chiếu'],['resources','Tài nguyên'],['study','Lộ trình đọc'],['questions','Tự kiểm tra'],['feedback','Phản hồi']].map(([key,title])=>link(title,'#'+key)))));
  if(await reportEvent('guide_view',data.guide.id)) notice.append(p('Bản thí điểm ghi nhận lượt xem và ý định mở tài nguyên, không lưu danh tính người học.','muted'));
}
