import { button, el, p } from '../shared/ui.js';
import { createBri } from './bri-controller.js';
import { createLearnerAudio } from './learner-audio.js';
import { readPreferences, savePreferences } from './experience-preferences.js';

const lines = {
  search:'Bạn muốn học phần nào hôm nay?',
  empty:'Thử một từ khóa ngắn hơn hoặc bỏ bớt bộ lọc nhé.',
  resource:'Bạn có thể đọc theo vị trí được gợi ý.',
  success:'Cảm ơn bạn đã gửi phản hồi!',
  error:'Bạn có thể thử lại khi kết nối ổn định.'
};

export function announceLearnerReaction(type, target) {
  document.dispatchEvent(new CustomEvent('learner-reaction',{detail:{type,target}}));
}

export function startLearnerExperience(parent) {
  const prefs = readPreferences();
  const abort = new AbortController();
  const { signal } = abort;
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => prefs.reduced || system.matches;
  const audio = createLearnerAudio(() => prefs);
  document.body.classList.add('learner-experience');
  const dock = el('div',{class:'learner-mini-dock','aria-hidden':'true'});
  const caption = el('span',{},'');
  const bubble = el('div',{class:'bri-speech',hidden:true},caption,
    button('Đóng',()=>{bubble.hidden=true;}));
  const audioNote = el('p',{class:'learner-audio-note',role:'status'});
  const controls = new Map();
  let hideBubble, hoverTimer, lastIntent=-Infinity, lastBubble='', lastSpoken=-Infinity;

  function save() {
    savePreferences(prefs);
    updateControls();
    audio.sync();
  }
  function updateControls() {
    document.body.classList.toggle('learner-reduced',reduced());
    for (const [key,{input,label}] of controls) {
      if (input.type === 'checkbox') input.checked = key==='reduced' ? reduced() : prefs[key];
      else { input.value = prefs[key]; label.textContent=prefs[key]+'%'; }
    }
    const motion = controls.get('reduced').input;
    motion.disabled = system.matches;
    rest.textContent = prefs.bri?'Cho Bri nghỉ':'Gọi Bri';
    rest.setAttribute('aria-pressed',String(!prefs.bri));
  }
  async function activate() {
    audioNote.textContent = await audio.activate() ? '' : 'Trình duyệt chưa phát âm thanh. Bạn có thể thử lại.';
  }

  const rest = button('Cho Bri nghỉ',()=>{
    prefs.bri=!prefs.bri;
    bubble.hidden=true;
    save();
    bri.sync();
  });
  const settings = el('details',{class:'learner-settings'},el('summary',{},'Tùy chọn trải nghiệm'));
  const settingsBody = el('div',{class:'learner-settings-body'});
  function toggle(key,title,suffix) {
    const input=el('input',{type:'checkbox'});
    controls.set(key,{input});
    input.addEventListener('change',()=>{
      prefs[key]=input.checked;
      if (key==='music'||key==='effects') {
        prefs.invited=true;
        invitation.hidden=true;
      }
      if (key==='reduced'||key==='bri') bri.sync();
      save();
      if (input.checked && (key==='music'||key==='effects')) void activate();
    },{signal});
    return el('label',{class:'check'},input,title,suffix&&el('small',{},suffix));
  }
  function slider(key,title) {
    const input=el('input',{type:'range',min:0,max:100,step:1});
    const label=el('span',{class:'muted'});
    controls.set(key,{input,label});
    input.addEventListener('input',()=>{prefs[key]=Number(input.value);save();},{signal});
    return el('label',{class:'learner-volume'},el('span',{},title,' · ',label),input);
  }
  settingsBody.append(toggle('bri','Bri hoạt động'),toggle('reduced','Giảm chuyển động'),
    toggle('music','Nhạc nền'),slider('musicVolume','Âm lượng nhạc'),
    toggle('effects','Hiệu ứng âm thanh'),slider('effectsVolume','Âm lượng hiệu ứng'),
    toggle('muted','Tắt toàn bộ âm thanh'),button('Cho phép phát âm thanh',activate),audioNote);
  settings.append(settingsBody);

  const invitation=el('div',{class:'learner-invitation',hidden:prefs.invited},
    p('Bật âm thanh để trải nghiệm cùng Bri?'),
    button('Bật âm thanh',()=>{
      prefs.invited=true; prefs.music=true; prefs.effects=true; prefs.muted=false;
      invitation.hidden=true; save(); void activate();
    },''),
    button('Để sau',()=>{prefs.invited=true; invitation.hidden=true; save();}));
  const tray=el('section',{class:'learner-experience-bar','aria-label':'Trải nghiệm cùng Bri'},
    el('div',{class:'learner-companion-controls'},dock,rest,settings),invitation,bubble);
  document.querySelector('#header').after(tray);

  const bri=createBri({fallback:dock,parent,reduced,active:()=>prefs.bri,signal});
  updateControls();

  function speak(type) {
    if(!prefs.bri || !lines[type] || performance.now()-lastSpoken<4200 || lastBubble===type ||
      document.querySelector('dialog[open]')) return;
    lastBubble=type;
    lastSpoken=performance.now();
    caption.textContent=lines[type];
    bubble.dataset.kind=type;
    bubble.hidden=false;
    clearTimeout(hideBubble);
    hideBubble=setTimeout(()=>{bubble.hidden=true;},3800);
  }
  function typing() { return document.activeElement?.matches('input:not([type=radio],[type=checkbox]),textarea,[contenteditable=true]'); }
  function intent() { lastIntent=performance.now(); clearTimeout(hoverTimer); }

  parent.addEventListener('pointerover',event=>{
    if(event.pointerType!=='mouse'||typing()||performance.now()-lastIntent<850) return;
    const target=event.target.closest('[data-bri-card]');
    if(!target||target.contains(event.relatedTarget))return;
    clearTimeout(hoverTimer);
    hoverTimer=setTimeout(()=>bri.react('curious',target),115);
  },{signal,passive:true});

  parent.addEventListener('pointerout',event=>{
    const target=event.target.closest('[data-bri-card]');
    if(target&&!target.contains(event.relatedTarget))clearTimeout(hoverTimer);
  },{signal,passive:true});
  parent.addEventListener('focusin',event=>{
    const target=event.target;
    if(target.matches('input[name=q]')) {intent();bri.react('curious',target);speak('search');}
    else if(target.matches('[data-bri-card]')) {intent();bri.react('curious',target);}
  },{signal});

  parent.addEventListener('click',event=>{
    const target=event.target.closest('a,button,summary');
    if(!target||target.matches('button:disabled')||target.closest('dialog'))return;
    intent();
    if(target.matches('[data-bri-resource]')) {
      bri.react('pointing',target,true);speak('resource');audio.cue('open');
    } else if (target.matches('[data-bri-card],summary')) {
      bri.react('pointing',target,target.matches('[data-bri-card]'));audio.cue('open');
    } else if (!target.matches('button[type=submit]')) audio.cue('click');
  },{signal});
  parent.addEventListener('submit',event=>{
    if(!event.target.querySelector('input[name=q]'))return;
    intent();bri.react('pointing',event.target,true);audio.cue('open');
  },{signal});
  document.addEventListener('learner-reaction',({detail:{type,target}})=>{
    intent();
    const poses={loading:'thinking',correct:'celebrating',retry:'reassuring',success:'celebrating',error:'reassuring',
      results:'pointing',empty:'curious',requirement:'pointing'};
    if(poses[type])bri.react(poses[type],target,type==='requirement'||type==='results');
    if(['correct','retry','success'].includes(type))audio.cue(type);
    if(['success','error','empty'].includes(type))speak(type);
  },{signal});

  system.addEventListener('change',()=>{updateControls();bri.sync();},{signal});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){clearTimeout(hoverTimer);bri.pause();audio.pause();}
    else audio.sync();
  },{signal});
  window.addEventListener('pagehide',event=>{
    clearTimeout(hoverTimer);clearTimeout(hideBubble);bri.pause();audio.pause();
    if(!event.persisted){audio.dispose();bri.dispose();abort.abort();}
  },{signal});
  window.addEventListener('pageshow',event=>{if(event.persisted){bri.sync();audio.sync();}},{signal});

  return {
    mounted(page) {
      if(page==='home')bri.welcome();
      else {
        bri.relocate();
        if(page==='search') {
          const results=parent.querySelector('.learner-results');
          if(results)announceLearnerReaction('results',results);
          else announceLearnerReaction('empty',parent);
        }
      }
    }
  };
}
