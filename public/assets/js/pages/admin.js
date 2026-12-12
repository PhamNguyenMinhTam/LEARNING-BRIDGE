import {api,write} from '../shared/api.js';
import {main,id,query,href,go,el,p,link,button,panel,badge,field,form,empty,pager,statuses,categories,choices,options,paths,
  confirmAction,state,errorText,historyList,issueList,icon} from '../shared/ui.js';
import {guideContent} from './learner.js';
function filters(keys){return Object.fromEntries(keys.filter(k=>query.has(k)).map(k=>[k,query.get(k)]));}
function updateRoute(input){go(location.pathname,Object.fromEntries(Object.entries(input).filter(([,v])=>v!=='')));}
const pageno=()=>query.get('page')??1;
function table(headers,rows){return el('div',{class:'table-wrap'},el('table',{},
  el('thead',{},el('tr',{},headers.map(h=>el('th',{scope:'col'},h)))),
  el('tbody',{},rows.map(row=>el('tr',{},row.map(cell=>el('td',{},cell)))))));}
const routes={reviews:'/admin/reviews.html',feedback:'/admin/feedback.html',accounts:'/admin/instructors.html',pilot:'/admin/pilot.html'};
export async function adminHome(){
  const [reviews,feedback]=await Promise.all([api('/reviews?pageSize=5'),api('/feedback?pageSize=5')]);
  const tasks=[
    ['Phản hồi',routes.feedback,feedback.pagination.total+' phản hồi đang mở','feedback'],
    ['Giảng viên',routes.accounts,'Quản lý tài khoản giảng viên','users'],
    ['Thí điểm',routes.pilot,'Xem số lượt được báo cáo','chart']
  ];
  main.replaceChildren(el('div',{class:'title-row'},el('h1',{},'Tổng quan quản trị'),
    link('Mở hàng đợi',routes.reviews,'button')),
    el('div',{class:'overview-grid'},panel('Đang chờ duyệt',reviews.guides.length?el('ul',{class:'workspace-list'},
      reviews.guides.map(g=>el('li',{},el('div',{class:'row'},link(g.title,href(paths.review,{id:g.id})),badge(statuses[g.status])),
        p(g.author.displayName,'muted')))):p('Chưa có cầu nối chờ duyệt.')),
      panel('Việc quản trị',tasks.map(([title,url,desc,symbol])=>link([icon(symbol),
        el('div',{},el('strong',{},title),p(desc,'muted'))],url,'workspace-task')))));
}
export async function accounts(){
  const input=filters(['search','active','page']);
  const data=await api(href('/instructors',input));
  const create=form([field('Tên đăng nhập','loginName','',{required:true,maxLength:120}),field('Tên hiển thị','displayName','',{required:true,maxLength:160}),
    field('Mật khẩu ban đầu','initialPassword','',{type:'password',required:true})],'Tạo tài khoản',async(v,node)=>{
      await write('/instructors','POST',v);node.reset();await accounts();
    });
  const rows=data.instructors.map(user=>{
    const statusBox=el('div',{'aria-live':'polite'});
    const endpoint='/instructors/'+user.id;
    return [user.displayName,user.loginName,badge(user.active?'Đang hoạt động':'Đã vô hiệu hóa',user.active?'good':'warn'),
      el('details',{},el('summary',{},'Quản lý'),form([field('Tên hiển thị','displayName',user.displayName,{required:true,maxLength:160})],
        'Lưu tên',async v=>{await write(endpoint,'PATCH',v);await accounts();}),
        button(user.active?'Vô hiệu hóa':'Kích hoạt',async()=>{
          if(!await confirmAction(user.active?'Giảng viên sẽ không thể đăng nhập. Nội dung đã xuất bản vẫn công khai.':'Cho phép giảng viên đăng nhập trở lại.',
            {title:user.active?'Vô hiệu hóa tài khoản':'Kích hoạt tài khoản',destructive:user.active}))return;
          try{await write(endpoint+'/status','PATCH',{active:!user.active});await accounts();}catch(e){statusBox.replaceChildren(state(errorText(e),'error'));}
        }),statusBox)];
  });
  main.replaceChildren(el('h1',{},'Tài khoản giảng viên'),
    form([field('Tìm theo tên','search',input.search,{maxLength:120}),
      field('Trạng thái','active',input.active,{choices:[['','Tất cả'],['true','Đang hoạt động'],['false','Đã vô hiệu hóa']]})],
      'Lọc',updateRoute,{className:'toolbar'}),
    el('div',{class:'overview-grid'},panel('Danh sách tài khoản',
      rows.length?table(['Tên','Tài khoản','Trạng thái','Thao tác'],rows):empty('Không tìm thấy giảng viên.'),pager(data.pagination)),
      panel('Tạo tài khoản',create)));
}
export async function reviews(){
  const input=filters(['status','subjectId','lessonId','page']);
  const [data,catalog]=await Promise.all([api(href('/reviews',input)),api('/subjects')]);
  const lessons=input.subjectId?(await api('/subjects/'+encodeURIComponent(input.subjectId)+'/lessons')).lessons:[];
  const subject=field('Môn học','subjectId',input.subjectId,{choices:choices(catalog.subjects,'Tất cả môn')});
  subject.querySelector('select').addEventListener('change',e=>updateRoute({status:e.target.form.elements.status.value,subjectId:e.target.value}));
  main.replaceChildren(el('h1',{},'Hàng đợi duyệt'),form([field('Trạng thái','status',input.status??'pending_review',{choices:options(statuses)}),
    subject,field('Bài học','lessonId',input.lessonId,{choices:choices(lessons,'Tất cả bài')})],'Lọc',updateRoute,{className:'toolbar'}),
    data.guides.length?table(['Cầu nối','Giảng viên','Trạng thái','Gửi duyệt'],data.guides.map(g=>[
      link(g.title,href(paths.review,{id:g.id})),g.author.displayName,badge(statuses[g.status]),g.submittedAt?new Date(g.submittedAt).toLocaleString('vi-VN'):'—'
    ])):empty('Không có cầu nối trong bộ lọc này.'),pager(data.pagination));
}
export async function review(){
  const endpoint='/reviews/'+encodeURIComponent(id);
  const [data,history]=await Promise.all([api(endpoint),api(href(endpoint+'/history',{page:pageno()}))]);
  async function act(path,body,confirmation){
    if(!await confirmAction(confirmation,{title:path==='approve'?'Duyệt và xuất bản':'Xác nhận quyết định',destructive:path==='hide'}))return false;
    try{await write(endpoint+'/'+path,'POST',body);await review();}
    catch(error){if(error.status===409){await review();main.prepend(state('Trạng thái đã đổi. Nội dung mới nhất đã được tải.','error'));return false;}throw error;}
  }
  const available=data.actions;
  const checks={contentReviewed:'Nội dung đã được xem xét',sourceAccessReviewed:'Đã xem xét khả năng truy cập nguồn',
    rightsInformationReviewed:'Đã xem xét thông tin quyền sử dụng',limitationsReviewed:'Đã xem xét giới hạn và khoảng trống'};
  const performedField=field('Có thẩm định chuyên môn?','performed','false',{choices:[['false','Không'],['true','Có']]});
  const reviewerField=field('Người thẩm định','reviewer','',{maxLength:240});
  const noteField=field('Ghi chú duyệt','note','',{type:'textarea',maxLength:4000});
  reviewerField.hidden=true;
  performedField.querySelector('select').addEventListener('change',event=>{
    const performed=event.target.value==='true';
    reviewerField.hidden=!performed;
    reviewerField.querySelector('input').required=performed;
    noteField.querySelector('textarea').required=performed;
  });
  const approve=available.approve&&form([
    el('fieldset',{class:'review-checks'},el('legend',{},'Xác nhận hành chính'),
      Object.entries(checks).map(([key,label])=>el('label',{class:'check'},el('input',{type:'checkbox',name:key,required:true}),label))),
    performedField,reviewerField,noteField],'Duyệt và xuất bản',input=>{
    const performed=input.performed==='true';
    return act('approve',{checks:Object.fromEntries(Object.keys(checks).map(k=>[k,input[k]==='on'])),
      subjectMatterReview:{performed,...(performed?{reviewer:input.reviewer.trim()}:{})},...(input.note.trim()?{note:input.note.trim()}:{})},
      'Xuất bản cầu nối này?');
  });
  const reason=(key,label)=>form([field('Lý do','reason','',{type:'textarea',required:true,maxLength:4000})],label,input=>act(key,input,label+'?'));
  main.replaceChildren(el('nav',{class:'breadcrumbs','aria-label':'Đường dẫn'},link('Hàng đợi duyệt',routes.reviews),' / Hồ sơ duyệt'),
    el('header',{class:'review-heading'},el('div',{},badge(statuses[data.guide.status]),el('h1',{},data.guide.title),
      p('Giảng viên: '+data.author.displayName,'page-context'),p(data.guide.audience,'page-context'),p(data.guide.scopeNote,'page-context')),
      link('Đến phần quyết định','#review-decision','button secondary')),
    el('div',{class:'split review-layout'},guideContent(data),el('aside',{class:'rail',id:'review-decision',tabIndex:-1},
      panel('Quyết định duyệt',p('Duyệt hành chính không xác nhận chuyên môn.','muted'),
        data.readiness.errors.length?el('div',{class:'callout error'},el('h3',{},'Cần xử lý trước khi duyệt'),issueList(data.readiness.errors)):null,
        data.readiness.warnings.length?el('details',{class:'review-warnings'},el('summary',{},'Lưu ý khi duyệt'),issueList(data.readiness.warnings)):null,
        approve,
        available.requestChanges&&el('details',{},el('summary',{},'Yêu cầu chỉnh sửa'),reason('request-changes','Gửi yêu cầu chỉnh sửa')),
        available.hide&&el('details',{},el('summary',{},'Ẩn hướng dẫn'),reason('hide','Ẩn khỏi công khai')),
        available.returnToDraft&&el('details',{},el('summary',{},'Đưa về bản nháp'),reason('return-to-draft','Đưa về bản nháp'))),
      el('details',{class:'panel review-history'},el('summary',{},'Lịch sử duyệt'),historyList(history.events),pager(history.pagination)))));
}
export async function feedback(){
  const item=query.get('id');
  if(item){
    const {feedback:f}=await api('/feedback/'+encodeURIComponent(item));
    main.replaceChildren(link('← Phản hồi',routes.feedback),el('h1',{},categories[f.category]),panel(f.guide.title,
      badge(statuses[f.guide.status]),badge(f.status==='open'?'Đang mở':'Đã xử lý'),p(f.resource?.title),p(f.message),
      f.resolver&&p('Đã xử lý bởi '+f.resolver.displayName),
      f.status==='open'&&form([],'Đánh dấu đã xử lý',async()=>{await write('/feedback/'+f.id+'/status','PATCH',{status:'resolved'});await feedback();})));
    return;
  }
  const input=filters(['status','category','page']);
  const data=await api(href('/feedback',input));
  main.replaceChildren(el('h1',{},'Phản hồi người học'),form([field('Trạng thái','status',input.status??'open',{choices:[['open','Đang mở'],['resolved','Đã xử lý']]}),
    field('Loại phản hồi','category',input.category,{choices:[['','Tất cả'],...options(categories)]})],'Lọc',updateRoute,{className:'toolbar'}),
    data.feedback.length?table(['Loại','Cầu nối','Phản hồi'],data.feedback.map(f=>[categories[f.category],
      [f.guide.title,' ',badge(statuses[f.guide.status])],link(f.message.length>72?f.message.slice(0,72)+'…':f.message,href(routes.feedback,{id:f.id}))])):
      empty('Không có phản hồi trong bộ lọc này.'),pager(data.pagination));
}
export async function pilot(){
  const input=filters(['from','to','guideId','eventType','page']);
  const data=await api(href('/pilot/summary',input));
  const {from,to}=data.filters;
  const kinds=[['','Tất cả'],['guide_view','Báo cáo xem cầu nối'],['resource_open','Báo cáo ý định mở tài nguyên']];
  const exportInput=Object.fromEntries(Object.entries({...input,from,to}).filter(([key])=>key!=='page'));
  const maxPages=Math.max(data.guides.pagination.totalPages,data.resources.pagination.totalPages);
  main.replaceChildren(el('h1',{},'Thống kê thí điểm'),p('Đếm sự kiện do máy khách báo cáo, không phải số người học hay lượt tải thành công. Khoảng ngày theo UTC.'),
    form([field('Từ ngày (UTC)','from',from,{type:'date',required:true}),field('Đến ngày (UTC)','to',to,{type:'date',required:true}),
      field('Mã cầu nối','guideId',input.guideId),field('Loại sự kiện','eventType',input.eventType,{choices:kinds})],'Xem thống kê',updateRoute,{className:'toolbar'}),
    panel('Tổng sự kiện báo cáo',badge('Xem cầu nối: '+data.totals.guideViews),badge('Ý định mở tài nguyên: '+data.totals.resourceOpens),
      link('Tải CSV tổng hợp',href('/api/pilot/export.csv',exportInput),'button secondary')),
    panel('Theo cầu nối',table(['Cầu nối','Trạng thái','Lượt xem báo cáo','Ý định mở'],data.guides.rows.map(r=>[r.title,statuses[r.status],r.guideViews,r.resourceOpens]))),
    panel('Theo tài nguyên',table(['Tài nguyên','Mã cầu nối','Ý định mở'],data.resources.rows.map(r=>[r.title,r.guideId,r.resourceOpens]))),
    pager({...data.guides.pagination,totalPages:maxPages}),el('details',{},el('summary',{},'Chi tiết theo ngày'),
      table(['Ngày UTC','Lượt xem báo cáo','Ý định mở'],data.daily.map(r=>[r.date,r.guideViews,r.resourceOpens]))));
}
