import { button, el, p } from '../shared/ui.js';
import { createBri } from './bri-controller.js';
import { createLearnerAudio } from './learner-audio.js';
import { readPreferences, savePreferences } from './experience-preferences.js';

const reactions={
  search:['curious',['Bạn đang muốn học phần nào?','Thử tìm theo tên bài hoặc từ khóa nhé.']],
  subject:['happy',['Cùng khám phá môn này nhé!']],
  programming:['happy',['Cùng khám phá lập trình nhé!']],
  lesson:['pointing',['Xem cầu nối nào hợp với bài này nhé.']],
  guide:['pointing',['Xem phần hướng dẫn và giới hạn trước khi chọn tài liệu.']],
  results:['pointing',[]],
  requirement:['pointing',['Xem những nguồn phù hợp với mục tiêu này nhé.']],
  resource:['pointing',['Bạn có thể đọc theo vị trí được gợi ý.']],
  partial:['pointing',['Nguồn này đáp ứng một phần. Nhớ xem nội dung còn thiếu nhé!']],
  option:['looking',[]],
  feedback:['looking',['Bạn có thể góp ý mà không cần nêu tên.']],
  correct:['happy',['Đúng rồi! Xem thêm giải thích để hiểu rõ hơn nhé.']],
  retry:['reassuring',['Không sao, mình xem giải thích rồi thử lại nhé.']],
  empty:['curious',['Thử đổi từ khóa hoặc bớt một bộ lọc nhé.']],
  greeting:['greeting',['Chào bạn! Mình là Bri.','Bri ở đây nếu bạn muốn khám phá một bài học!']],
  success:['happy',['Cảm ơn bạn đã gửi phản hồi!']],
  error:['reassuring',['Bạn có thể thử lại khi kết nối ổn định.']]
};
const selector='[data-bri-target]';

export function announceLearnerReaction(type,target) {
  document.dispatchEvent(new CustomEvent('learner-reaction',{detail:{type,target}}));
}

export function startLearnerExperience(parent) {
  const prefs=readPreferences();
  const abort=new AbortController(), {signal}=abort;
  const system=matchMedia('(prefers-reduced-motion: reduce)');
  const reduced=()=>prefs.reduced||system.matches;
  const audio=createLearnerAudio(()=>prefs);
  document.body.classList.add('learner-experience');
  const dock=el('div',{class:'learner-mini-dock','aria-hidden':'true'});
  const audioNote=el('p',{class:'learner-audio-note',role:'status'});
  const controls=new Map(), messages=new Map();
  let hoverTimer, lastIntent=-Infinity, lastSpoken=-Infinity, lastType='', sleeping=false;
  function save(){savePreferences(prefs);updateControls();audio.sync();}
  function updateControls(){
    document.body.classList.toggle('learner-reduced',reduced());
    for(const [key,{input,label}] of controls){
      if(input.type==='checkbox')input.checked=key==='reduced'?reduced():prefs[key];
      else {input.value=prefs[key];label.textContent=prefs[key]+'%';}
    }
    controls.get('reduced').input.disabled=system.matches;
    quickMute.hidden=!(prefs.music||prefs.effects);
    quickMute.textContent=prefs.muted?'Bỏ tắt tiếng':'Tắt tiếng';
  }
  async function activate(){
    audioNote.textContent=await audio.activate()?'':'Trình duyệt chưa phát âm thanh. Bạn có thể thử lại.';
  }
  const settings=el('details',{class:'learner-settings'},el('summary',{},'Âm thanh & chuyển động'));
  function toggle(key,title){
    const input=el('input',{type:'checkbox'});
    controls.set(key,{input});
    input.addEventListener('change',()=>{
      prefs[key]=input.checked;
      if(key==='music'||key==='effects'){prefs.invited=true;invitation.hidden=true;}
      save();
      if(key==='reduced')bri.reset();
      if(input.checked&&(key==='music'||key==='effects'))void activate();
    },{signal});
    return el('label',{class:'check'},input,title);
  }
  function slider(key,title){
    const input=el('input',{type:'range',min:0,max:100,step:1});
    const label=el('span',{class:'muted'});
    controls.set(key,{input,label});
    input.addEventListener('input',()=>{prefs[key]=Number(input.value);save();},{signal});
    return el('label',{class:'learner-volume'},el('span',{},title,' · ',label),input);
  }
  settings.append(el('div',{class:'learner-settings-body'},toggle('reduced','Giảm chuyển động'),
    toggle('music','Nhạc nền'),slider('musicVolume','Âm lượng nhạc'),toggle('effects','Hiệu ứng âm thanh'),
    slider('effectsVolume','Âm lượng hiệu ứng'),toggle('muted','Tắt toàn bộ âm thanh'),
    button('Cho phép phát âm thanh',activate),audioNote));
  const invitation=el('div',{class:'learner-invitation',hidden:prefs.invited},p('Bật âm thanh để trải nghiệm cùng Bri?'),
    button('Bật âm thanh',()=>{prefs.invited=true;prefs.music=prefs.effects=true;prefs.muted=false;invitation.hidden=true;save();void activate();},''),
    button('Để sau',()=>{prefs.invited=true;invitation.hidden=true;save();}));
  const restButton=button('Cho Bri nghỉ',()=>{
    sleeping=!sleeping;clearTimeout(hoverTimer);
    restButton.textContent=sleeping?'Gọi Bri':'Cho Bri nghỉ';
    restButton.setAttribute('aria-pressed',String(sleeping));
    bri.rest(sleeping);
  });
  restButton.setAttribute('aria-pressed','false');
  const quickMute=button('Tắt tiếng',()=>{prefs.muted=!prefs.muted;save();});
  const tray=el('section',{class:'learner-experience-bar','aria-label':'Trải nghiệm cùng Bri'},
    el('div',{class:'learner-companion-controls'},dock,restButton,settings,quickMute),invitation);
  document.querySelector('#header').after(tray);

  const bri=createBri({fallback:dock,parent,reduced,signal,onGreeting:node=>{
    intent();
    respond('greeting',node,true);
  }});
  updateControls();

  function speak(type,show,force){
    const variants=reactions[type]?.[1];
    const now=performance.now();
    if(!variants?.length||(!force&&(now-lastSpoken<6500||(type===lastType&&now-lastSpoken<18000))))return;
    const number=messages.get(type)??0;
    if(show(variants[number%variants.length])){
      messages.set(type,number+1);
      lastSpoken=now;
      lastType=type;
    }
  }
  function typing(){return document.activeElement?.matches('textarea,input:not([type=radio],[type=checkbox],[type=range],[type=button]),[contenteditable=true]');}
  function modalOpen(){return Boolean(document.querySelector('dialog[open],[aria-modal=true]'));}
  function intent(){lastIntent=performance.now();clearTimeout(hoverTimer);}
  function respond(type,node,force=false){
    if(sleeping||document.hidden||modalOpen())return;
    const pose=reactions[type]?.[0];
    if(!pose)return;
    bri.react(node,pose,show=>speak(type,show,force));
  }
  function typeFor(node){return node.dataset.briTarget;}
  function targetAt(event){
    if(event.target.closest?.(':disabled,[aria-disabled=true],[inert]'))return null;
    return event.target.closest?.(selector);
  }

  parent.addEventListener('pointerover',event=>{
    if(event.pointerType!=='mouse'||typing()||performance.now()-lastIntent<700||modalOpen())return;
    const target=targetAt(event);
    if(!target||target.contains(event.relatedTarget))return;
    clearTimeout(hoverTimer);
    hoverTimer=setTimeout(()=>{if(!typing()&&!modalOpen())respond(typeFor(target),target);},180);
  },{signal,passive:true});
  parent.addEventListener('pointerout',event=>{
    const target=targetAt(event);
    if(target&&!target.contains(event.relatedTarget))clearTimeout(hoverTimer);
  },{signal,passive:true});
  parent.addEventListener('focusin',event=>{
    const target=targetAt(event);
    if(!target || (!event.target.matches(':focus-visible') && typeFor(target)!=='search'))return;
    if(matchMedia('(pointer: coarse)').matches && typeFor(target)!=='search')return;
    intent();respond(typeFor(target),target);
  },{signal});
  parent.addEventListener('input',()=>{
    if(typing()){intent();bri.reset();}
  },{signal});
  parent.addEventListener('click',event=>{
    const target=targetAt(event);
    if(!target||target.closest('[disabled],[aria-disabled=true]')||modalOpen())return;
    intent();
    const type=typeFor(target);
    if(type==='option'||type==='requirement')return; // Their settled UI events provide context.
    if(!typing()||type==='search')respond(type,target);
    if(['resource','partial','lesson','guide','subject','programming'].includes(type))audio.cue('open');
  },{signal});
  document.addEventListener('learner-reaction',({detail:{type,target}})=>{
    if(!reactions[type])return;
    intent();
    if(['correct','retry','success'].includes(type))audio.cue(type);
    if(!typing())respond(type,target);
  },{signal});
  system.addEventListener('change',()=>{updateControls();bri.reset();},{signal});
  document.addEventListener('visibilitychange',()=>{
    clearTimeout(hoverTimer);bri.reset();
    if(document.hidden)audio.pause();else audio.sync();
  },{signal});
  window.addEventListener('pagehide',event=>{
    clearTimeout(hoverTimer);audio.pause();bri.reset();
    if(!event.persisted){audio.dispose();abort.abort();}
  },{signal});
  window.addEventListener('pageshow',event=>{if(event.persisted){bri.reset();audio.sync();}},{signal});

  return { mounted(page){
    bri.reset();
    if(page==='search'){
      const result=parent.querySelector('.learner-results [data-bri-target]');
      if(result)respond('results',result);
      else respond('empty',parent.querySelector('.empty'));
    }
  }};
}
