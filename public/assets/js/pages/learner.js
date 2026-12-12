import {api,reportEvent} from '../shared/api.js';
import {main,query,id,paths,href,go,el,p,link,panel,badge,field,form,pager,levels,categories,choices,options} from '../shared/ui.js';
import { announceLearnerReaction } from './learner-experience.js';
const subjectPath='/learner/subjects.html', lessonPath='/learner/lessons.html';
const pub='/public';
const empty=message=>el('div',{class:'panel empty'},el('p',{role:'status'},message));
function searchField(label,value){
  const control=field(label,'q',value,{type:'search',maxLength:120,placeholder:'Ví dụ: Con trỏ…'});
  control.querySelector('input').dataset.briTarget='search';
  return control;
}
const searchForm=()=>form([searchField('Bạn muốn học gì?',query.get('q'))],
  'Tìm cầu nối',({q})=>go(paths.search,q.trim()?{q:q.trim()}:{}),{className:'toolbar'});
function graphic(i){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 116 78');svg.setAttribute('aria-hidden','true');
  svg.classList.add('learner-art');
  const draw=(tag,props)=>{
    const node=document.createElementNS(svg.namespaceURI,tag);
    for(const [key,value] of Object.entries(props))node.setAttribute(key,value);
    svg.append(node);
  };
  draw('circle',{cx:54,cy:40,r:31,fill:['#b9dcff','#b8e9ce','#ffd1eb'][i%3]});
  draw('path',{d:'M2 62Q48 24 113 61',fill:'none',stroke:'#2454ff','stroke-dasharray':'3 5',opacity:.45});
  draw('path',{d:[
    'M24 22h63v36H24zM32 31l10 8-10 8m16 0h13m30 11 7 7H13l7-7',
    'M20 23q19-6 35 7 16-13 35-7v33q-17-3-35 8-18-11-35-8zm35 7v34m-25-28 15 4m20 0 15-4',
    'M25 54h60M31 54V38a24 24 0 0 1 48 0v16M45 54V40a10 10 0 0 1 20 0v14m-39 7h59'
  ][i%3],fill:'#fff9',stroke:'#2454ff','stroke-width':3,'stroke-linejoin':'round','stroke-linecap':'round'});
  draw('path',{d:'M94 8v13m-6-6h12m6 17v9m-4-5h8',stroke:'#ec6a63','stroke-width':3,'stroke-linecap':'round'});
  return svg;
}
function tile(content,url,style,kind='guide') {
  const card=link(content,url,style);
  card.dataset.briTarget=kind;
  return card;
}
function subjectTiles(items){return el('div',{class:'grid learner-cards'},items.map((s,i)=>tile([graphic(i),el('h3',{},s.title),p(s.publishedGuideCount+' cầu nối')],href(lessonPath,{id:s.id}),'card tile tint'+i%4,/lập trình|programming/i.test(s.title)?'programming':'subject')));}
export async function home(){
  main.replaceChildren(el('section',{class:'hero'},el('div',{class:'hero-copy'},
    el('h1',{},'Một nguồn học khác. ',el('span',{},'Một cách để ',el('em',{class:'hero-emphasis'},'tiếp tục.'))),
    p('Tìm tài liệu thay thế và biết chính xác nên đọc phần nào.','hero-summary'),searchForm()),
    el('div',{class:'hero-art learner-hero-art','data-bri-dock':''},el('div',{class:'hero-scene first'},graphic(1)),el('div',{class:'hero-route','aria-hidden':'true'}),el('div',{class:'hero-scene second'},graphic(0)))),
    el('section',{class:'home-discovery'},
      el('div',{class:'title-row'},el('h2',{},'Khám phá theo môn'),link('Tất cả môn học →',subjectPath)),
      el('div',{id:'home-catalog'},p('Đang tải môn học…'))),
    el('section',{class:'home-method'},el('h2',{},'Cách dùng cầu nối'),el('ol',{},
      ...[['Chọn bài học','Tìm chủ đề đang học.'],['Đối chiếu tài liệu','Xem phần đáp ứng và khoảng trống.'],['Đọc theo lộ trình','Mở đúng mục và tự kiểm tra.']]
        .map(([title,desc])=>el('li',{},el('h3',{},title),p(desc))))));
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
  main.replaceChildren(el('nav',{class:'breadcrumbs','aria-label':'Đường dẫn'},link('Môn học',subjectPath),' / ',subject?.title??'Bài học'),
    el('h1',{},subject?.title??'Bài học'),
    el('div',{class:'grid learner-cards learner-route-list'},data.lessons.map((row,i)=>tile([graphic(i),el('h3',{},row.title),p(row.publishedGuideCount+' cầu nối')],
      href(paths.search,{subjectId:id,lessonId:row.id}),'card tile tint'+i%4,'lesson'))),pager(data.pagination));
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
  main.replaceChildren(el('h1',{},'Tìm cầu nối'),form([searchField('Từ khóa',filters.q),subjectField,lessonField],'Tìm',
    input=>go(paths.search,Object.fromEntries(Object.entries(input).filter(([,value])=>value.trim()))),{className:'toolbar'}),
    p(data.pagination.total+' kết quả','muted'),data.guides.length?el('div',{class:'grid learner-results'},data.guides.map((g,index)=>el('article',{class:'card result-card',style:'--entry:'+Math.min(index,5)*28+'ms'},
      badge(g.lesson?.title??'Hướng dẫn'),el('h2',{},tile(g.title,href(paths.detail,{id:g.id}))),
      el('dl',{class:'result-facts'},[['Dành cho',g.audience],['Phạm vi',g.scope],['Tài liệu chính',g.primaryMaterial.title]]
        .filter(([,value])=>value).map(([label,value])=>el('div',{},el('dt',{},label),el('dd',{},value))))))):
      empty('Không tìm thấy cầu nối phù hợp.'),pager(data.pagination));
}
function trustedUrl(raw){
  if(typeof raw!=='string'||!/^https?:\/\//i.test(raw))return null;
  try{const url=new URL(raw,location.origin);if(['http:','https:'].includes(url.protocol)&&!url.username&&!url.password)return url.href;}catch{}
  return null;
}
function resourceLink(resource,track,reaction='resource') {
  const pdf=/^\/api\/resources\/[1-9]\d*\/file$/.test(resource.fileUrl??'');
  const url=pdf?resource.fileUrl:resource.externalUrl&&trustedUrl(resource.externalUrl);
  return url&&el('a',{href:url,class:'resource-open',target:'_blank',rel:'noopener noreferrer',
    ...(track?{'data-bri-target':reaction}:{}),onclick:()=>track?.(resource.id)},pdf?'Mở PDF ↗':'Mở trang nguồn ↗');
}
function resourceCard(resource,mapping,track) {
  const reaction=mapping?.coverageLevel==='partial'?'partial':'resource';
  return el('article',{class:'card',...(track?{'data-resource-card':resource.id,'data-bri-target':reaction}:{})},el('h3',{},resource.title),
    mapping!==undefined&&badge(mapping?levels[mapping.coverageLevel]:'Chưa đối chiếu',mapping?.coverageLevel==='not_covered'?'danger':mapping?.coverageLevel==='covered'?'good':'warn'),
    track&&mapping===undefined&&el('span',{class:'pill good','data-related-label':'',hidden:true},'Liên quan đến yêu cầu đang chọn'),
    p(mapping?.readingLocation&&'Vị trí đọc: '+mapping.readingLocation),p(mapping?.explanation),p(resource.description),
    p(resource.attribution&&'Nguồn: '+resource.attribution),p(resource.rightsDeclaration&&'Quyền sử dụng khai báo: '+resource.rightsDeclaration,'muted'),
    resourceLink(resource,track,reaction));
}
export function guideContent(data,{learner=false,track}={}){
  const {guide,primaryMaterial,requirements,resources,mappings,steps,questions}=data;
  const reference=trustedUrl(primaryMaterial.url);
  const resourceMap=new Map(resources.map(r=>[r.id,r]));
  const primary=[p([primaryMaterial.title,primaryMaterial.creator,primaryMaterial.edition,primaryMaterial.section].filter(Boolean).join(' · ')),
    reference&&el('a',{href:reference,target:'_blank',rel:'noopener noreferrer'},'Xem tài liệu chính ↗'),
    p(guide.priorKnowledge&&'Kiến thức cần có: '+guide.priorKnowledge)];
  function requirementCards(requirementId){
    const matched=new Map(mappings.filter(m=>m.requirementId===requirementId).map(m=>[m.resourceId,m]));
    const cards=list=>el('div',{class:'grid guide-resource-grid'},list.map(resource=>resourceCard(resource,matched.get(resource.id)??null,track)));
    if(!learner)return cards(resources);
    const assessed=resources.filter(resource=>matched.has(resource.id));
    const unassessed=resources.filter(resource=>!matched.has(resource.id));
    return [assessed.length?cards(assessed):p('Chưa có tài nguyên được đối chiếu cho yêu cầu này.','muted'),
      unassessed.length?el('details',{class:'unassessed-resources'},el('summary',{},unassessed.length+' tài nguyên chưa đối chiếu'),cards(unassessed)):null];
  }
  const body=el('div',{class:'stack'},
    learner?el('details',{class:'primary-reference panel'},el('summary',{},'Tài liệu chính và kiến thức cần có'),primary):
      panel('Tài liệu chính',primary),
    el('section',{class:'panel requirement-panel',id:'requirements'},el('h2',{},'Yêu cầu và đối chiếu'),
      requirements.map((r,i)=>el('details',{open:i===0,...(learner?{'data-requirement':r.id}:{})},el('summary',learner?{'data-bri-target':'requirement'}:{},r.description),
        r.overallAssessment&&el('p',{},learner&&el('strong',{},'Đánh giá tổng thể: '),r.overallAssessment),
        r.gapStatus==='unresolved'&&badge('Còn khoảng trống','warn'),p(r.unresolvedGap),
        r.supplementResourceId&&p('Tài nguyên bổ sung: '+(resourceMap.get(r.supplementResourceId)?.title??'')),
        requirementCards(r.id)))),
    el('section',{class:'panel',id:'resources'},el('h2',{},'Tài nguyên'),el('div',{class:'grid guide-resource-grid'},resources.map(r=>resourceCard(r,undefined,track)))),
    el('section',{class:'panel',id:'study'},el('h2',{},'Lộ trình đọc'),el('ol',{},steps.map(s=>el('li',{class:learner?'learner-step':undefined},
      el('strong',{},resourceMap.get(s.resourceId)?.title??''),p(s.purpose),p(s.readingInstruction),p(s.prerequisiteNote),
      resourceMap.has(s.resourceId)&&(learner?resourceLink(resourceMap.get(s.resourceId),track):
        resourceCard(resourceMap.get(s.resourceId),undefined,track)))))),
    el('section',{class:'panel',id:'questions'},el('h2',{},'Tự kiểm tra'),questions.map(q=>{
      if(!learner)return el('details',{},el('summary',{},q.prompt),el('ul',{},q.options.map(o=>el('li',{},o.text,o.isCorrect?' ✓ Đáp án':''))),p(q.explanation));
      const answer=el('div',{'aria-live':'polite'});
      return el('fieldset',{class:'learner-question'},el('legend',{},q.prompt),q.options.map(o=>el('label',{class:'check','data-bri-target':'option'},el('input',{type:'radio',name:'q'+q.id,value:o.id,onchange:event=>{
        answer.replaceChildren(stateAnswer(o.isCorrect,q.explanation));
        announceLearnerReaction(o.isCorrect?'correct':'retry',event.target.closest('label'));
      }}),o.text)),answer);
    })));
  return body;
}
function stateAnswer(correct,explanation){return el('div',{class:'callout learner-answer '+(correct?'correct':'retry')},
  el('strong',{},correct?'Đúng rồi!':'Hãy đọc lời giải và thử lại.'),p(explanation),
  correct&&el('span',{class:'answer-sparks','aria-hidden':'true'},'✦  ✧  ✦'));}
export async function detail(){
  const data=await api(pub+'/bridges/'+encodeURIComponent(id));
  const notice=el('div',{role:'status'});
  const track=r=>void reportEvent('resource_open',data.guide.id,r);
  const content=guideContent(data,{learner:true,track});
  function highlight(requirement) {
    const cards=content.querySelectorAll('[data-resource-card]');
    for(const card of cards) {
      const mapping=data.mappings.find(row=>row.requirementId===requirement && row.resourceId===card.dataset.resourceCard);
      const related=['covered','partial'].includes(mapping?.coverageLevel);
      card.classList.toggle('learner-related',related);
      const label=card.querySelector('[data-related-label]');
      if(label)label.hidden=!related;
    }
  }
  content.addEventListener('toggle',event=>{
    if(!event.target.matches('[data-requirement]')||!event.target.open)return;
    highlight(event.target.dataset.requirement);
    announceLearnerReaction('requirement',event.target.querySelector('summary'));
  },true);
  highlight(data.requirements[0]?.id);
  content.append(el('section',{class:'panel',id:'feedback','data-bri-target':'feedback'},el('h2',{},'Gửi phản hồi'),p('Bạn có thể báo vấn đề mà không cần cung cấp tên hoặc email.'),
    form([field('Loại phản hồi','category','unclear_instruction',{choices:options(categories)}),
      field('Tài nguyên liên quan','resourceId','',{choices:choices(data.resources,'Toàn bộ cầu nối')}),
      field('Nội dung','message','',{type:'textarea',required:true,maxLength:1000})],'Gửi phản hồi',async(input,node)=>{
      try {
        await api(pub+'/bridges/'+data.guide.id+'/feedback',{method:'POST',body:{...input,resourceId:input.resourceId||null}});
        node.reset();
        announceLearnerReaction('success',node);
      } catch(error) {
        announceLearnerReaction('error',node);
        throw error;
      }
    },{success:'Đã gửi phản hồi. Cảm ơn bạn!'})));
  main.replaceChildren(el('nav',{class:'breadcrumbs','aria-label':'Đường dẫn'},link('Môn học',subjectPath),' / ',
    data.subject&&link(data.subject.title,href(lessonPath,{id:data.subject.id})),
    data.lesson&&[' / ',link(data.lesson.title,href(paths.search,{subjectId:data.subject.id,lessonId:data.lesson.id}))]),
    el('header',{class:'learner-guide-header'},
      el('h1',{},data.guide.title),p('Giảng viên: '+data.author.displayName),p(data.guide.audience&&'Dành cho: '+data.guide.audience),p(data.guide.scopeNote)),
    notice,el('div',{class:'split'},content,el('aside',{class:'card rail'},el('h3',{},'Trong cầu nối'),[['requirements','Yêu cầu và đối chiếu'],['resources','Tài nguyên'],['study','Lộ trình đọc'],['questions','Tự kiểm tra'],['feedback','Phản hồi']].map(([key,title])=>link(title,'#'+key)))));
  if(await reportEvent('guide_view',data.guide.id)) notice.append(p('Bản thí điểm ghi nhận lượt xem và ý định mở tài nguyên, không lưu danh tính người học.','muted'));
}
