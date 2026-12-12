import { write } from './api.js';
export const main = document.querySelector('main');
export const query = new URLSearchParams(location.search);
export const id = query.get('id');
export const statuses = { draft:'Bản nháp', pending_review:'Chờ duyệt', changes_requested:'Cần chỉnh sửa', published:'Đã xuất bản', hidden:'Đã ẩn' };
export const levels = { covered:'Đáp ứng', partial:'Đáp ứng một phần', not_covered:'Không đáp ứng' };
export const categories = { broken_link:'Liên kết bị lỗi', unclear_instruction:'Hướng dẫn chưa rõ', missing_content:'Thiếu nội dung', other:'Khác' };
export const paths = { search:'/learner/bridges.html', detail:'/learner/bridge-detail.html', login:'/auth/login.html',
  editor:'/instructor/bridge-editor.html', preview:'/instructor/bridge-preview.html', review:'/admin/review-detail.html' };
export const href = (path, params = {}) => path + (Object.keys(params).length ? '?' + new URLSearchParams(params) : '');
export const go = (path, params) => location.assign(href(path, params));
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key,value] of Object.entries(props)) {
    if (value == null) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2),value);
    else if (key in node && !key.startsWith('aria')) node[key] = value;
    else node.setAttribute(key,value);
  }
  for (const child of children.flat(Infinity)) if (child != null && child !== false) node.append(child instanceof Node ? child : String(child));
  return node;
}
export const link = (label,url,style) => el('a',{href:url,class:style},label);
export const button = (label, fn, style='secondary') => el('button',{type:'button',class:style,onclick:fn},label);
export const panel = (title,...children) => el('section',{class:'panel'},el('h2',{},title),children);
export const badge = (text, kind='') => el('span',{class:'pill '+(kind || ({
  'Đã xuất bản':'good','Đáp ứng':'good','Chờ duyệt':'warn','Cần chỉnh sửa':'warn',
  'Đáp ứng một phần':'warn','Không đáp ứng':'danger','Đã ẩn':'neutral'
})[text] || 'neutral')},text);
export const p = (value, className) => value ? el('p',{class:className},value) : null;
export function field(label,name,value='',options={}) {
  const { type='text', choices, required=false, maxLength, placeholder } = options;
  const input = choices ? el('select',{name,required},choices.map(([key,text]) =>
    el('option',{value:key,selected:String(value ?? '')===String(key)},text))) :
    el(type==='textarea'?'textarea':'input',{...(type==='textarea'?{}:{type}),name,value:value ?? '',required,maxLength,placeholder});
  return el('label',{},label,input);
}
export const choices = (items, label='Chọn…') => [['',label],...items.map(x=>[x.id,x.title])];
export const options = object => Object.entries(object);
export const values = form => Object.fromEntries(new FormData(form));
export function errorText(error) {
  if (error.code === 'RESOURCE_IN_USE') return 'Tài nguyên đang được tham chiếu. Không thể xóa.';
  if (error.status === 401) return 'Phiên đăng nhập đã hết hoặc thông tin đăng nhập chưa đúng.';
  if (error.status === 403) return 'Yêu cầu bị từ chối. Hãy kiểm tra quyền truy cập hoặc tải lại trang.';
  if (error.status === 404) return 'Không tìm thấy nội dung này.';
  if (error.status === 409) return 'Trạng thái đã đổi hoặc dữ liệu đang được tham chiếu. Hãy kiểm tra lại.';
  if (error.status === 400 || error.status === 422) return 'Một số dữ liệu chưa hợp lệ. Hãy kiểm tra các trường bắt buộc.';
  if (error.status === 429) return 'Bạn gửi quá nhiều yêu cầu. Vui lòng thử lại sau.';
  if ([413,415].includes(error.status)) return 'Kiểu hoặc kích thước dữ liệu không được hỗ trợ.';
  return 'Không thể hoàn thành yêu cầu. Vui lòng thử lại.';
}
export function state(text, kind='') { return el('p',{role:kind==='error'?'alert':'status',class:'callout '+kind},text); }
export function form(fields, label, action, { className, dirty=false, success='Đã lưu.' }={}) {
  const status = el('div',{'aria-live':'polite'});
  const submit = el('button',{type:'submit'},label);
  const node = el('form',{class:className,autocomplete:'off'},fields,submit,status);
  if (dirty) node.addEventListener('input',()=>{ node.dataset.dirty='true'; status.textContent='Có thay đổi chưa lưu.'; });
  node.addEventListener('submit',async event=>{
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled=true;
    submit.setAttribute('aria-busy','true');
    node.dispatchEvent(new Event('ui-form-state',{bubbles:true}));
    status.replaceChildren(state('Đang xử lý…'));
    try {
      if (await action(values(node),node) === false) {
        status.replaceChildren();
        return;
      }
      delete node.dataset.dirty;
      status.replaceChildren(state(success));
    } catch(error) {
      status.replaceChildren(state(errorText(error),'error'));
      if (error.issues?.length) status.append(issueList(error.issues));
      if (error.status===401) status.append(link('Đăng nhập lại',paths.login));
    } finally {
      submit.disabled=false;
      submit.removeAttribute('aria-busy');
      node.dispatchEvent(new Event('ui-form-state',{bubbles:true}));
    }
  });
  return node;
}
export function confirmAction(message, { title='Xác nhận thao tác', destructive=false } = {}) {
  return new Promise(resolve=>{
    const previous=document.activeElement;
    const dialog = el('dialog',{'aria-label':title},el('form',{method:'dialog'},
      el('div',{class:'dialog-head'},el('h2',{},title),
        el('button',{value:'cancel',class:'icon-button',title:'Đóng','aria-label':'Đóng'},icon('close'))),
      p(message),el('div',{class:'dialog-actions'},el('button',{value:'cancel',class:'secondary',autofocus:true},'Hủy'),
        el('button',{value:'yes',class:destructive?'danger-button':undefined},'Xác nhận'))));
    document.body.append(dialog);
    dialog.addEventListener('close',()=>{
      resolve(dialog.returnValue==='yes');
      dialog.remove();
      if (previous?.isConnected) previous.focus();
    },{once:true});
    dialog.showModal();
  });
}
export function pager(meta, path=location.pathname, params=Object.fromEntries(query)) {
  const {page,hasNextPage,totalPages}=meta;
  return el('nav',{'aria-label':'Phân trang',class:'row pagination'},
    page>1 && link('← Trang trước',href(path,{...params,page:page-1}),'button secondary'),
    el('span',{},'Trang '+page),
    (hasNextPage ?? page<totalPages) && link('Trang sau →',href(path,{...params,page:page+1}),'button secondary'));
}
export function bri(pose='welcome') {
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 200 155'); svg.setAttribute('aria-hidden','true'); svg.setAttribute('class','bri '+pose);
  const shape=(tag,attrs,parent=svg)=>{const s=document.createElementNS(ns,tag); Object.entries(attrs).forEach(([k,v])=>s.setAttribute(k,v));parent.append(s);return s;};
  shape('ellipse',{cx:100,cy:143,rx:70,ry:8,fill:'#17204a',opacity:.13});
  shape('path',{d:'M31 122V84a69 69 0 0 1 138 0v38h-40V93a29 29 0 0 0-58 0v29Z',fill:'#2454ff'});
  shape('rect',{x:26,y:116,width:48,height:18,rx:9,fill:'#1b40ca'});
  shape('rect',{x:126,y:116,width:48,height:18,rx:9,fill:'#1b40ca'});
  const eyes=shape('g',{class:'eyes'});
  for(const x of [78,122]){shape('ellipse',{cx:x,cy:58,rx:12,ry:14,fill:'white'},eyes);
    shape('circle',{cx:x+(pose==='curious'?4:2),cy:60,r:5,fill:'#17204a'},eyes);}
  shape('path',{d:'M94 69q6 8 12 0',fill:'none',stroke:'white','stroke-width':3,'stroke-linecap':'round'});
  shape('path',{d:'M128 93q23 3 42-11l8 14-11 15-4-8q-14 7-35 5Z',fill:'#f56c64',class:'scarf'});
  if(pose==='guiding'||pose==='celebration') shape('path',{d:'M175 39v20m-10-10h20',stroke:'#17204a','stroke-width':4,'stroke-linecap':'round'});
  return svg;
}
export function empty(text){ return el('div',{class:'panel empty'},bri('curious'),state(text)); }

const iconPaths={
  home:'M3 10 12 3l9 7v10H3z M9 20v-7h6v7', book:'M3 5h6l3 2 3-2h6v14h-6l-3 2-3-2H3zM12 7v14',
  search:'M15 15l6 6 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0z', users:'M16 21v-3a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v3m18 0v-3a4 4 0 0 0-3-4M13 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm4-3a3 3 0 0 1 0 6',
  review:'M6 4h12v17H6z M9 9h6 M9 13h6 M9 17h3', feedback:'M3 4h18v12H9l-6 4z M7 8h10 M7 12h6',
  chart:'M4 3v17h17 M8 16v-4 M13 16V7 M18 16V4', exit:'M10 4H4v16h6 M9 12h12m-4-4 4 4-4 4',
  menu:'M4 6h16 M4 12h16 M4 18h16', close:'m6 6 12 12 M18 6 6 18'
};
export function icon(name) {
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  svg.classList.add('ui-icon');
  const path=document.createElementNS(ns,'path');
  path.setAttribute('d',iconPaths[name]??iconPaths.book);
  svg.append(path);
  return svg;
}

export function nav(role) {
  const links = role==='instructor' ? [['Tổng quan','/instructor/dashboard.html','home'],['Cầu nối của tôi','/instructor/bridges.html','book']] :
    role==='admin' ? [['Tổng quan','/admin/dashboard.html','home'],['Hàng đợi duyệt','/admin/reviews.html','review'],
      ['Giảng viên','/admin/instructors.html','users'],['Phản hồi','/admin/feedback.html','feedback'],['Thí điểm','/admin/pilot.html','chart']] :
    [['Trang chủ','/','home'],['Môn học','/learner/subjects.html','book'],['Tìm cầu nối',paths.search,'search'],['Đăng nhập',paths.login,'exit']];
  const navList=el('nav',{id:'primary-navigation',class:'nav','aria-label':'Điều hướng chính'},links.map(([text,url,symbol])=>{
    const here=location.pathname===url;
    const related=(url==='/instructor/bridges.html'&&/bridge-(editor|preview)/.test(location.pathname)) ||
      (url==='/admin/reviews.html'&&location.pathname===paths.review);
    return el('a',{href:url,'aria-current':here?'page':related?'location':undefined},icon(symbol),text);
  }));
  const brand=link([el('span',{class:'mark','aria-hidden':'true'},'⌒'),el('span',{},'Learning Bridge')],'/', 'brand');
  const header=document.querySelector('#header');
  if(!role){
    header.replaceChildren(el('div',{class:'bar public-bar'},brand,navList));
    return;
  }
  const toggle=button(icon('menu'),()=>{
    const open=header.classList.toggle('menu-open');
    toggle.setAttribute('aria-expanded',String(open));
  },'icon-button workspace-menu');
  toggle.setAttribute('aria-label','Menu điều hướng');toggle.setAttribute('aria-controls',navList.id);
  toggle.title='Menu điều hướng';
  toggle.setAttribute('aria-expanded','false');
  const signOut=button([icon('exit'),'Đăng xuất'],async()=>{
    try{await write('/auth/logout','POST');location.replace(paths.login);}
    catch(e){main.prepend(state(errorText(e),'error'));}
  },'secondary');
  header.replaceChildren(el('div',{class:'bar workspace-bar'},
    el('div',{class:'workspace-brand'},brand,toggle),
    p(role==='admin'?'Quản trị viên':'Giảng viên','workspace-label'),
    navList,el('div',{class:'workspace-links'},link([icon('book'),'Khu học tập'],'/'),signOut)));
}
const issueLabels={GUIDE_FIELD_REQUIRED:'Điền thông tin bắt buộc của cầu nối', LESSON_REQUIRED:'Chọn bài học',
  PRIMARY_REFERENCE_REQUIRED:'Bổ sung tài liệu chính', NO_REQUIREMENTS:'Thêm yêu cầu học tập', NO_USABLE_RESOURCES:'Thêm tài nguyên phù hợp',
  NO_POSITIVE_MAPPING:'Thêm đối chiếu đáp ứng hoặc đáp ứng một phần', NO_SELF_CHECK_QUESTIONS:'Thêm câu hỏi tự kiểm tra',
  ACADEMIC_CORRECTNESS_UNVERIFIED:'Tính đúng đắn học thuật cần được kiểm tra', EXTERNAL_ACCESS_UNVERIFIED:'Cần kiểm tra truy cập nguồn ngoài',
  UNRESOLVED_GAP_DISCLOSED:'Có khoảng trống đã công bố', RESOURCE_NOT_USED:'Có tài nguyên chưa dùng trong lộ trình',
  REQUIREMENT_WITHOUT_SELF_CHECK:'Có yêu cầu chưa có câu hỏi trực tiếp'};
export function issueList(items=[]){return el('ul',{},items.map(item=>el('li',{},issueLabels[item.code] ?? 'Cần kiểm tra mục liên quan',item.field?' ('+item.field+')':'')));}
export function historyList(events=[]){
  const names={submit:'Gửi duyệt',resubmit:'Gửi lại',approve:'Xuất bản',request_changes:'Yêu cầu chỉnh sửa',start_revision:'Bắt đầu chỉnh sửa',hide:'Ẩn',return_to_draft:'Đưa về bản nháp'};
  return el('ol',{},events.map(e=>el('li',{},el('strong',{},names[e.action]??e.action),' · '+e.actor.displayName,
    ' · '+new Date(e.occurredAt).toLocaleString('vi-VN'),p(e.reason))));
}
window.addEventListener('beforeunload',event=>{if(document.querySelector('[data-dirty]')) {event.preventDefault(); event.returnValue='';}});
