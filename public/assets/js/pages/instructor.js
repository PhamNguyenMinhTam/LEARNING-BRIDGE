import {api,write} from '../shared/api.js';
import {main,id,query,href,go,el,p,link,button,panel,badge,field,form,empty,pager,statuses,choices,options,paths,levels,confirmAction,state,errorText,historyList,issueList} from '../shared/ui.js';
import {guideContent} from './learner.js';
const base='/bridges/'+encodeURIComponent(id);
const ownPath='/instructor/bridges.html';
const editable=s=>['draft','changes_requested'].includes(s);
const sectionNames={basics:'Thông tin',requirements:'Yêu cầu',resources:'Tài nguyên',coverage:'Đối chiếu',study:'Lộ trình',questions:'Tự kiểm tra'};
const pageSection=Object.hasOwn(sectionNames,query.get('section'))?query.get('section'):'basics';
const editorLink=(guideId,section)=>href(paths.editor,{id:guideId,...(section?{section}:{})});
function guideRows(rows){
  return rows.length?el('ul',{class:'workspace-list'},rows.map(g=>el('li',{},el('div',{class:'row'},
    el('div',{},el('strong',{},g.title),' ',badge(statuses[g.status])),
    link(editable(g.status)?'Soạn nội dung':'Xem nội bộ',editable(g.status)?editorLink(g.id):href(paths.preview,{id:g.id}),'button secondary')
  )))):empty('Không có cầu nối trong danh sách này.');
}
export async function instructorHome(){
  const [recent,revision]=await Promise.all([api('/bridges?pageSize=6'),api('/bridges?status=changes_requested&pageSize=6')]);
  main.replaceChildren(el('div',{class:'title-row'},el('h1',{},'Tổng quan giảng viên'),
    link('Tạo cầu nối',paths.editor,'button')),
    el('div',{class:'overview-grid'},panel('Cập nhật gần đây',guideRows(recent.guides),link('Xem tất cả cầu nối',ownPath)),
      panel('Cần chỉnh sửa',guideRows(revision.guides))));
}
export async function own(){
  const status=query.get('status')??'';
  const data=await api(href('/bridges',{page:query.get('page')??1,...(status?{status}:{})}));
  main.replaceChildren(el('div',{class:'title-row'},el('h1',{},'Cầu nối của tôi'),link('Tạo cầu nối',paths.editor,'button')),
    el('nav',{class:'row section-tabs','aria-label':'Trạng thái'},[['','Tất cả'],...options(statuses)].map(([key,label])=>
      el('a',{href:href(ownPath,key?{status:key}:{}),class:'button','aria-current':key===status?'page':undefined},label))),
    el('section',{class:'panel','aria-label':'Danh sách cầu nối'},guideRows(data.guides)),pager(data.pagination));
}
const textField=(label,key,value,required=false)=>field(label,key,value,{type:'textarea',maxLength:8000,required});
const clean=input=>Object.fromEntries(Object.entries(input).map(([key,value])=>[key,typeof value==='string'?value.trim()||null:value]));
const resourceRoles=[['main_alternative','Tài liệu thay thế chính'],['supplementary','Tài liệu bổ sung']];
const fieldsForResource=(r={},pdf=false)=>[field('Tiêu đề','title',r.title,{required:true,maxLength:240}),
  !pdf&&field('Đường dẫn nguồn','externalUrl',r.externalUrl,{type:'url',required:true,maxLength:2048}),
  textField('Mô tả','description',r.description),textField('Nguồn và tác giả','attribution',r.attribution,pdf),
  textField('Khai báo quyền sử dụng','rightsDeclaration',r.rightsDeclaration,pdf),
  field('Vai trò','resourceRole',r.resourceRole??'main_alternative',{choices:resourceRoles}),
  field('Ngôn ngữ','languageNote',r.languageNote,{maxLength:120}),field('Phiên bản','editionNote',r.editionNote,{maxLength:120})];

export async function editor(){
  if(!id){
    main.replaceChildren(el('div',{class:'narrow'},panel('Tạo cầu nối',form([field('Tiêu đề','title','',{required:true,maxLength:240})],
      'Tạo bản nháp',async input=>{const {guide}=await write('/bridges','POST',input);go(paths.editor,{id:guide.id});}))));
    return;
  }
  const load=()=>api(base+'/preview');
  let data=await load();
  if(!editable(data.guide.status)){go(paths.preview,{id});return;}
  const target=el('div',{id:'editor-content','data-section':pageSection});
  const notice=el('div',{'aria-live':'polite'});
  const actionHint=el('p',{class:'muted editor-save-status','aria-live':'polite'},'Chọn mục cần lưu.');
  let selectedForm;
  function enabledForm() {
    if(selectedForm?.isConnected && !selectedForm.closest('details:not([open])'))return selectedForm;
    const forms=[...target.querySelectorAll('form')].filter(node=>!node.closest('details:not([open])'));
    return forms.length===1 ? forms[0] : undefined;
  }
  const saveAction=button('Lưu thay đổi',()=>enabledForm()?.requestSubmit(),'');
  function syncSave() {
    const current=enabledForm();
    const saving=Boolean(current?.querySelector('button[aria-busy="true"]'));
    saveAction.disabled=!current||saving;
    saveAction.textContent=saving?'Đang lưu…':'Lưu thay đổi';
    saveAction.setAttribute('aria-busy',String(saving));
  }
  target.addEventListener('ui-form-state',syncSave);
  target.addEventListener('focusin',event=>{
    const current=event.target.closest('form');
    if(current)selectedForm=current;
    syncSave();
  });
  target.addEventListener('toggle',syncSave,true);
  target.addEventListener('input',()=>{
    if(actionHint.textContent!=='Có thay đổi chưa lưu.')actionHint.textContent='Có thay đổi chưa lưu.';
  });
  async function refresh(){
    try{data=await load();await render();actionHint.textContent='Đã lưu thay đổi.';notice.replaceChildren(state('Đã lưu thay đổi.'));target.focus();}
    catch{notice.replaceChildren(state('Thao tác đã lưu nhưng chưa tải lại được dữ liệu. Hãy tải lại trang.','error'));}
  }
  async function preserveOtherForms(node){
    return ![...target.querySelectorAll('[data-dirty]')].some(form=>form!==node) ||
      confirmAction('Mục khác đang có thay đổi chưa lưu. Bạn có muốn bỏ những thay đổi đó?');
  }
  const guarded=(fn)=>async()=>{try{if(target.querySelector('[data-dirty]')&&!await confirmAction('Bỏ thay đổi chưa lưu trong mục này?'))return;await fn();}
    catch(e){notice.replaceChildren(state(errorText(e),'error'));}};
  const remove=(endpoint)=>button('Xóa',guarded(async()=>{
    if(await confirmAction('Mục này sẽ bị xóa khỏi cầu nối.',{title:'Xóa mục',destructive:true})){
      await write(endpoint,'DELETE');await refresh();
    }
  }),'danger-button');
  const editForm=(inputs,label,endpoint,method,transform=clean)=>form(inputs,label,async(input,node)=>{
    if(!await preserveOtherForms(node))return false;
    await write(endpoint,method,transform(input,node));
    delete node.dataset.dirty;
    await refresh();
  },{dirty:true});
  function orderControls(rows,index,collection,key){
    return [-1,1].map(move=>{const next=index+move;
      const control=button(move<0?'↑ Lên':'↓ Xuống',guarded(async()=>{
        const ids=rows.map(r=>r.id);
        const selector='[data-editor-item="'+CSS.escape(rows[index].id)+'"]';
        const before=target.querySelector(selector)?.getBoundingClientRect().top;
        [ids[index],ids[next]]=[ids[next],ids[index]];
        await write(base+'/'+collection+'/order','PUT',{[key]:ids});await refresh();
        const row=target.querySelector(selector);
        if(row){
          row.open=true;
          if(before!==undefined && !matchMedia('(prefers-reduced-motion: reduce)').matches && row.animate){
            const delta=Math.max(-130,Math.min(130,before-row.getBoundingClientRect().top));
            row.animate([{transform:'translateY('+delta+'px)'},{transform:'translateY(0)'}],
              {duration:280,easing:'ease-out'});
          }
          row.querySelector('summary').focus();
        }
      }));
      control.disabled=next<0||next>=rows.length;return control;
    });
  }
  function itemList(rows,collection,orderKey,createEditor,title,makeEdit){
    return panel(title,rows.map((r,index)=>el('details',{'data-editor-item':r.id},el('summary',{},r.description??r.title??r.purpose??r.prompt),
      makeEdit(r),el('div',{class:'row'},orderKey&&orderControls(rows,index,collection,orderKey),remove(base+'/'+collection+'/'+r.id)))),
      el('details',{open:rows.length===0},el('summary',{},'Thêm mới'),createEditor));
  }
  async function render(){
    const {guide,primaryMaterial,requirements,resources,mappings,steps,questions}=data;
    const resChoices=choices(resources);
    const reqChoices=choices(requirements.map(r=>({id:r.id,title:r.description})));
    let content;
    if(pageSection==='basics'){
      const {subjects}=await api('/subjects');
      const groups=await Promise.all(subjects.map(async s=>({title:s.title,...await api('/subjects/'+s.id+'/lessons')})));
      const lessonChoices=[['','Chưa chọn'],...groups.flatMap(group=>group.lessons.map(l=>[l.id,group.title+' · '+l.title]))];
      content=panel('Thông tin cơ bản',editForm([
        el('fieldset',{class:'editor-field-group'},el('legend',{},'Bài học và đối tượng'),
          el('div',{class:'field-pair'},field('Tiêu đề','title',guide.title,{required:true,maxLength:240}),
            field('Bài học','lessonId',data.lesson?.id,{choices:lessonChoices})),
          textField('Dành cho','audience',guide.audience),textField('Kiến thức cần có','priorKnowledge',guide.priorKnowledge),
          textField('Phạm vi và giới hạn','scopeNote',guide.scopeNote)),
        el('fieldset',{class:'editor-field-group'},el('legend',{},'Tài liệu tham chiếu'),
          field('Tài liệu chính','primaryTitle',primaryMaterial.title,{maxLength:240}),
          el('div',{class:'field-pair'},field('Tác giả tài liệu','primaryCreator',primaryMaterial.creator,{maxLength:240}),
            field('Ấn bản','primaryEdition',primaryMaterial.edition,{maxLength:120})),
          field('Chương hoặc mục','primarySection',primaryMaterial.section,{maxLength:240}),
          field('Liên kết tài liệu chính','primaryUrl',primaryMaterial.url,{type:'url',maxLength:2048}))],
        'Lưu bản nháp',base,'PATCH'));
    }
    if(pageSection==='requirements'){
      const path=base+'/requirements';
      content=itemList(requirements,'requirements','requirementIds',
        editForm([textField('Yêu cầu học tập','description','',true)],'Thêm yêu cầu',path,'POST'),
        'Yêu cầu học tập',r=>editForm([textField('Yêu cầu học tập','description',r.description,true),
          textField('Đánh giá tổng thể','overallAssessment',r.overallAssessment),
          field('Khoảng trống','gapStatus',r.gapStatus,{choices:[['','Chưa đánh giá'],['none','Không còn khoảng trống'],['unresolved','Còn khoảng trống']]}),
          textField('Mô tả khoảng trống','unresolvedGap',r.unresolvedGap),
          field('Tài nguyên bổ sung','supplementResourceId',r.supplementResourceId,{choices:resChoices})],
          'Lưu yêu cầu',path+'/'+r.id,'PATCH'));
    }
    if(pageSection==='resources'){
      const path=base+'/resources';
      const upload=form([el('label',{},'Tệp PDF',el('input',{name:'file',type:'file',accept:'application/pdf,.pdf',required:true})),
        fieldsForResource({},true)],'Tải lên',async(_,node)=>{
        if(!await preserveOtherForms(node))return false;
        const body=new FormData(node);
        for(const [key,value] of [...body])if(typeof value==='string'&&!value.trim())body.delete(key);
        await write(path+'/pdf','POST',body);delete node.dataset.dirty;await refresh();
      },{dirty:true});
      content=el('div',{},itemList(resources,'resources',null,editForm(fieldsForResource(),'Thêm liên kết',path,'POST'),
        'Tài nguyên học tập',r=>editForm(fieldsForResource(r,r.resourceType==='uploaded_pdf'),'Lưu thông tin',path+'/'+r.id,'PATCH')),
        panel('Tải PDF',p('Giới hạn mặc định 10 MiB. Chỉ tải tài liệu bạn có quyền chia sẻ.'),upload));
    }
    if(pageSection==='coverage'){
      const inspector=el('div',{class:'matrix-inspector'});
      function inspect(requirementId,resourceId){
        if(!requirementId||!resourceId){inspector.replaceChildren(state('Chọn yêu cầu và tài nguyên.'));return;}
        const mapping=mappings.find(m=>m.requirementId===requirementId&&m.resourceId===resourceId);
        const path=base+'/coverage-mappings/'+requirementId+'/'+resourceId;
        inspector.replaceChildren(panel('Chi tiết đối chiếu',badge(mapping?levels[mapping.coverageLevel]:'Chưa đối chiếu'),
          editForm([field('Mức đáp ứng','coverageLevel',mapping?.coverageLevel??'partial',{choices:options(levels)}),
            field('Vị trí đọc','readingLocation',mapping?.readingLocation,{maxLength:400}),textField('Giải thích','explanation',mapping?.explanation,true)],
            'Lưu đối chiếu',path,'PUT'),mapping&&remove(path)));
        inspector.querySelector('select')?.focus();
      }
      const eachCell=(r,s)=>{
        const cell=button(levels[mappings.find(m=>m.requirementId===r.id&&m.resourceId===s.id)?.coverageLevel]??'Chưa đối chiếu',
          guarded(()=>{
            target.querySelectorAll('.matrix [aria-pressed=true]').forEach(node=>node.setAttribute('aria-pressed','false'));
            cell.setAttribute('aria-pressed','true');
            inspect(r.id,s.id);
          }));
        cell.setAttribute('aria-pressed','false');
        return cell;
      };
      const selectors=form([field('Yêu cầu','requirementId','',{choices:reqChoices,required:true}),
        field('Tài nguyên','resourceId','',{choices:resChoices,required:true})],'Mở đối chiếu',input=>inspect(input.requirementId,input.resourceId),{success:'Đã mở đối chiếu.'});
      content=el('div',{},panel('Đối chiếu theo yêu cầu',p('Đánh giá tổng thể nằm ở mục Yêu cầu. Các ô trống chưa được đối chiếu.'),
        requirements.length&&resources.length?el('div',{class:'table-wrap matrix-desktop'},el('table',{class:'matrix'},
          el('thead',{},el('tr',{},el('th',{scope:'col'},'Yêu cầu'),resources.map(s=>el('th',{scope:'col'},s.title)))),
          el('tbody',{},requirements.map(r=>el('tr',{},el('th',{scope:'row'},r.description),resources.map(s=>el('td',{},eachCell(r,s)))))))):empty('Thêm yêu cầu và tài nguyên trước.'),
        el('div',{class:'mobile-only'},selectors)),inspector);
    }
    if(pageSection==='study'){
      const eligible=choices(resources.filter(r=>mappings.some(m=>m.resourceId===r.id&&['covered','partial'].includes(m.coverageLevel))));
      const make=(s={})=>editForm([field('Tài nguyên','resourceId',s.resourceId,{choices:eligible,required:true}),
        textField('Mục đích','purpose',s.purpose,true),textField('Hướng dẫn đọc','readingInstruction',s.readingInstruction,true),
        textField('Ghi chú trước khi đọc','prerequisiteNote',s.prerequisiteNote)],s.id?'Lưu bước':'Thêm bước',
        base+'/study-steps'+(s.id?'/'+s.id:''),s.id?'PATCH':'POST');
      content=el('div',{},state('Chỉ chọn tài nguyên có đối chiếu đáp ứng hoặc đáp ứng một phần.'),itemList(steps,'study-steps','stepIds',make(),'Lộ trình đọc',make));
    }
    if(pageSection==='questions'){
      function make(q={}){
        const slots=el('div',{class:'stack'});
        const initial=q.options??[];
        const save=editForm([field('Yêu cầu','requirementId',q.requirementId,{choices:reqChoices,required:true}),
          textField('Câu hỏi','prompt',q.prompt,true),textField('Lời giải','explanation',q.explanation),
          slots,button('Thêm lựa chọn',()=>{if(slots.children.length<8){add();save.dataset.dirty='true';}}),
          button('Bỏ đánh dấu đáp án',()=>{slots.querySelectorAll('input[type=radio]').forEach(r=>r.checked=false);save.dataset.dirty='true';})],
          q.id?'Lưu câu hỏi':'Thêm câu hỏi',base+'/self-check-questions'+(q.id?'/'+q.id:''),q.id?'PATCH':'POST',input=>({
            requirementId:input.requirementId,prompt:input.prompt.trim(),explanation:input.explanation.trim()||null,
            options:[...slots.children].flatMap(row=>{
              const text=row.querySelector('input[type=text]').value.trim();
              return text?[{...(row.dataset.id?{id:row.dataset.id}:{}),text,isCorrect:row.querySelector('input[type=radio]').checked}]:[];
            })
          }));
        function add(option={}){
          const row=el('div',{class:'card stack'},field('Nội dung lựa chọn','choice',option.text,{maxLength:500,required:Boolean(option.id)}),
            el('label',{class:'check'},el('input',{type:'radio',name:'correct',checked:option.isCorrect}),'Đáp án đúng'),
            button('Bỏ lựa chọn',()=>{row.remove();save.dataset.dirty='true';}));
          if(option.id)row.dataset.id=option.id;
          slots.append(row);
        }
        initial.forEach(add);
        if(!initial.length){add();add();}
        return save;
      }
      content=el('div',{},state('Bản nháp có thể chưa đủ lựa chọn. Trước khi gửi duyệt, cần ít nhất hai lựa chọn, một đáp án đúng và lời giải.'),
        itemList(questions,'self-check-questions','questionIds',make(),'Câu hỏi tự kiểm tra',make));
    }
    target.tabIndex=-1;
    target.replaceChildren(content);
    syncSave();
  }
  main.replaceChildren(el('nav',{class:'breadcrumbs','aria-label':'Đường dẫn'},link('Cầu nối của tôi',ownPath),' / Soạn thảo'),
    el('div',{class:'title-row'},el('div',{},badge(statuses[data.guide.status]),el('h1',{},data.guide.title))),
    el('nav',{class:'row section-tabs','aria-label':'Các mục soạn thảo'},Object.entries(sectionNames).map(([key,title])=>
      el('a',{href:editorLink(id,key),class:'button','aria-current':pageSection===key?'page':undefined},title))),
    el('div',{class:'editor-actions'},actionHint,el('div',{class:'row'},link('Xem trước',href(paths.preview,{id}),'button secondary'),saveAction)),
    notice,target);
  await render();
}

export async function preview(){
  const [data,readiness,history]=await Promise.all([api(base+'/preview'),api(base+'/readiness'),api(href(base+'/history',{page:query.get('page')??1}))]);
  const action=(label,path,body,message)=>form([],label,async()=>{
    if(!await confirmAction(message))return false;
    await write(base+path,'POST',body);location.reload();
  },{success:'Đã xử lý yêu cầu.'});
  main.replaceChildren(badge('Xem trước nội bộ'),badge(statuses[data.guide.status]),el('h1',{},data.guide.title),
    el('div',{class:'split'},guideContent(data),el('aside',{class:'rail'},
      panel('Mức sẵn sàng',el('h3',{},'Mục cần hoàn thành'),readiness.errors.length?issueList(readiness.errors):p('Không có lỗi chặn.'),
        el('h3',{},'Lưu ý'),issueList(readiness.warnings),
        editable(data.guide.status)&&el('nav',{class:'nav'},Object.entries(sectionNames).map(([key,title])=>link(title,editorLink(id,key)))),
        readiness.canSubmit&&action('Gửi duyệt','/submit',{},'Gửi cầu nối này để quản trị viên duyệt?'),
        data.guide.status==='published'&&action('Bắt đầu chỉnh sửa','/start-revision',{acknowledgePublicRemoval:true},'Cầu nối sẽ ngừng truy cập công khai. Bạn xác nhận chuyển về bản nháp?')),
      panel('Lịch sử duyệt',history.events.length?historyList(history.events):p('Chưa có hoạt động duyệt.'),pager(history.pagination)))));
}
