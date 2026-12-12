import {api,write} from './api.js';
import {main,nav,el,field,form,paths,p,panel,button,link,state,errorText} from './ui.js';
import * as learner from '../pages/learner.js';
import * as instructor from '../pages/instructor.js';
import * as admin from '../pages/admin.js';
import { announceLearnerReaction, startLearnerExperience } from '../pages/learner-experience.js';

async function login(){
  const password=field('Mật khẩu','password','',{type:'password',required:true});
  password.querySelector('input').autocomplete='current-password';
  const loginName=field('Tên đăng nhập','loginName','',{required:true,maxLength:120});
  loginName.querySelector('input').autocomplete='username';
  loginName.querySelector('input').spellcheck=false;
  const toggle=button('Hiện mật khẩu',()=>{
    const input=password.querySelector('input');
    input.type=input.type==='password'?'text':'password';
    toggle.textContent=input.type==='password'?'Hiện mật khẩu':'Ẩn mật khẩu';
  });
  main.replaceChildren(el('div',{class:'narrow'},panel('Đăng nhập',
    p('Dành cho giảng viên và quản trị viên.'),
    form([loginName,password,toggle],'Đăng nhập',async input=>{
      const {user}=await write('/auth/login','POST',input);
      location.replace('/'+(user.role==='admin'?'admin':'instructor')+'/dashboard.html');
    }),link('← Về trang học tập','/'))));
}
async function start(){
  const key=document.body.dataset.page;
  const role=Object.hasOwn(instructor,key)?'instructor':Object.hasOwn(admin,key)?'admin':null;
  if(role){
    document.body.classList.add('workspace');
    try{
      const {user}=await api('/auth/me');
      if(user.role!==role){location.replace('/'+user.role+'/dashboard.html');return;}
    }catch(e){if(e.status===401){location.replace(paths.login);return;}throw e;}
  }
  nav(role);
  const render=key==='login'?login:role==='admin'?admin[key]:role==='instructor'?instructor[key]:learner[key];
  const experience=!role && key!=='login' && render ? startLearnerExperience(main) : null;
  if(experience) announceLearnerReaction('loading',main);
  if(render)await render();
  experience?.mounted(key);
  if(role)window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
}
start().catch(error=>{
  if(main.querySelector('section'))main.prepend(state(errorText(error),'error'),button('Thử lại',()=>location.reload()));
  else main.replaceChildren(el('h1',{},'Không thể tải trang'),state(errorText(error),'error'),
    button('Thử lại',()=>location.reload()),' ',link('Về trang chủ','/'));
  announceLearnerReaction('error',main);
});
