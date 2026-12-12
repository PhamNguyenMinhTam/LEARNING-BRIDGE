import { button, el } from '../shared/ui.js';

function character() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 200 155');
  svg.setAttribute('aria-hidden','true');
  const draw=(tag,attributes,parent=svg)=>{
    const element=document.createElementNS(svg.namespaceURI,tag);
    for(const [key,value] of Object.entries(attributes))element.setAttribute(key,value);
    parent.append(element);
    return element;
  };
  const trail=draw('g',{class:'bri-trail',fill:'#2454ff'});
  for(const [cx,cy,r] of [[11,108,4],[18,92,3],[8,81,2]])draw('circle',{cx,cy,r},trail);
  draw('path',{d:'M31 122V84a69 69 0 0 1 138 0v38h-40V93a29 29 0 0 0-58 0v29Z',fill:'#2454ff'});
  for(const [side,x,d] of [['left',43,'M43 95q-21 6-23-12'],['right',157,'M157 93q24 5 29-15']])
    draw('path',{class:'bri-arm '+side,d,fill:'none',stroke:'#2454ff','stroke-width':12,'stroke-linecap':'round',style:'transform-origin:'+x+'px 94px'});
  for(const x of [26,126])draw('rect',{x,y:116,width:48,height:18,rx:9,fill:'#1b40ca'});
  for(const x of [78,122]){
    draw('ellipse',{class:'bri-eye',cx:x,cy:56,rx:12,ry:14,fill:'white'});
    draw('circle',{class:'bri-pupil',cx:x+2,cy:59,r:5,fill:'#17204a'});
    draw('path',{class:'bri-lid',d:'M'+(x-11)+' 56q11 8 22 0',stroke:'#17204a','stroke-width':3,fill:'none'});
  }
  draw('path',{d:'M94 70q6 8 12 0',stroke:'#fff','stroke-width':3,'stroke-linecap':'round',fill:'none'});
  draw('path',{class:'bri-bookmark',d:'M128 92q24 4 42-11l8 14-11 15-4-8q-14 7-35 5Z',fill:'#f56c64'});
  return svg;
}

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const translate=({x,y})=>'translate3d('+x+'px,'+y+'px,0)';
const occupied='a,button,input,select,textarea,label,summary,p,h1,h2,h3,h4,legend,li,td,th,dialog,iframe,[role=alert],.learner-settings-body';
const inside=(a,b)=>a.x<b.right&&a.x+a.w>b.left&&a.y<b.bottom&&a.y+a.h>b.top;

export function createBri({fallback,parent,reduced,signal,onGreeting}) {
  const layer=el('div',{class:'bri-layer'});
  const actor=button(character(),()=>onGreeting(actor),'bri-actor');
  actor.setAttribute('aria-label','Chào Bri');
  actor.hidden=true;
  const caption=el('span');
  const close=button('×',hideSpeech,'bri-close');
  close.setAttribute('aria-label','Đóng lời nhắn của Bri');
  const bubble=el('div',{class:'bri-popup',hidden:true},caption,close);
  layer.append(actor,bubble);
  fallback.after(layer);
  let flight, restTimer, speechTimer, viewportTimer, current, target, asleep=false, point;
  let destination, action=0;

  function modalOpen(){ return Boolean(document.querySelector('dialog[open],[aria-modal=true]')); }
  function visibleRect(node) {
    if(!node?.isConnected||node.closest('[hidden],:disabled,[aria-disabled=true],[inert]'))return null;
    const box=node.getBoundingClientRect();
    return box.width && box.height && box.right>0 && box.left<innerWidth && box.bottom>0 && box.top<innerHeight ? box : null;
  }
  function hideSpeech(){clearTimeout(speechTimer);bubble.hidden=true;}
  bubble.addEventListener('focusin',()=>clearTimeout(speechTimer),{signal});
  bubble.addEventListener('focusout',event=>{
    if(!bubble.contains(event.relatedTarget))speechTimer=setTimeout(hideSpeech,2200);
  },{signal});
  function stop(){
    if(!flight)return;
    const transform=getComputedStyle(actor).transform;
    if(transform!=='none'){
      const matrix=new DOMMatrixReadOnly(transform);
      point={x:matrix.m41,y:matrix.m42};
    }
    flight.cancel();
    flight=undefined;
    if(point)actor.style.transform=translate(point);
  }

  function clear(box, avoid) {
    if (box.x < 5 || box.y < 5 || box.x + box.w > document.documentElement.clientWidth - 5 ||
      box.y + box.h > innerHeight - 5 || (avoid && inside(box,avoid))) return false;
    const focus=document.activeElement;
    if(focus?.matches(occupied) && !layer.contains(focus) && inside(box,focus.getBoundingClientRect()))return false;
    for(const fx of [.08,.5,.92])for(const fy of [.1,.5,.9]){
      const elements=document.elementsFromPoint(box.x+box.w*fx,box.y+box.h*fy);
      const underlying=elements.find(item=>!layer.contains(item));
      if(underlying?.closest(occupied))return false;
      if(underlying?.matches('article,section,div,main') &&
        [...underlying.childNodes].some(node=>node.nodeType===Node.TEXT_NODE && node.textContent.trim()))return false;
    }
    return true;
  }

  function beside(rect,w,h) {
    const maxX=document.documentElement.clientWidth-w-6;
    const x=clamp((rect.left+rect.right-w)/2,6,maxX);
    const y=clamp((rect.top+rect.bottom-h)/2,6,innerHeight-h-6);
    return [{x:rect.right+9,y,w,h},{x:rect.left-w-9,y,w,h},{x,y:rect.top-h-8,w,h},
      {x,y:rect.bottom+8,w,h},{x:clamp(rect.right-w,6,maxX),y:rect.top-h-8,w,h},
      {x:clamp(rect.left,6,maxX),y:rect.bottom+8,w,h}];
  }

  function docking(w,h,avoid) {
    const slot=visibleRect(fallback);
    if(slot){
      const candidate={x:slot.left+(slot.width-w)/2,y:slot.top+(slot.height-h)/2,w,h};
      if(clear(candidate,avoid))return candidate;
    }
    const right=document.documentElement.clientWidth-w-8;
    const y=avoid?clamp((avoid.top+avoid.bottom-h)/2,8,innerHeight-h-8):innerHeight-h-10;
    return [{x:right,y,w,h},{x:8,y,w,h},{x:right,y:innerHeight-h-10,w,h},{x:8,y:innerHeight-h-10,w,h}]
      .find(box=>clear(box,avoid));
  }

  function locate(node,useHero=false) {
    const rect=visibleRect(node);
    const compact=matchMedia('(pointer: coarse), (max-width: 760px)').matches;
    const hero=useHero&&visibleRect(parent.querySelector('[data-bri-dock]'));
    if(hero){
      const w=Math.min(hero.width*.60,220), h=w*.775;
      const candidate={x:hero.left+(hero.width-w)/2,y:hero.top+(hero.height-h)/2,w,h};
      if(clear(candidate,null))return candidate;
    }
    const w=compact?46:62,h=w*.775;
    return (rect&&beside(rect,w,h).find(candidate=>clear(candidate,rect)))||docking(w,h,rect);
  }

  function speech(message, avoid) {
    if(!message||!destination||modalOpen())return false;
    caption.textContent=message;
    bubble.hidden=false;
    const {width,height}=bubble.getBoundingClientRect();
    const box=destination;
    const rect={left:box.x,right:box.x+box.w,top:box.y,bottom:box.y+box.h};
    const nearTarget=avoid?beside(avoid,width,height):[];
    const corners=avoid?[{
      x:clamp(box.x,6,document.documentElement.clientWidth-width-6),y:avoid.bottom+12,w:width,h:height
    },{
      x:clamp(box.x,6,document.documentElement.clientWidth-width-6),y:avoid.top-height-12,w:width,h:height
    }]:[];
    const candidate=[...beside(rect,width,height),...corners,...nearTarget]
      .filter(item=>Math.hypot(item.x-box.x,item.y-box.y)<320)
      .find(item=>clear(item,avoid)&&!inside(item,rect));
    if(!candidate){hideSpeech();return false;}
    bubble.style.transform=translate(candidate);
    speechTimer=setTimeout(hideSpeech,4100);
    return true;
  }

  function place(box,pose,arrive,{animate=true}={}) {
    stop();
    const focus=document.activeElement;
    if(focus?.matches('input,textarea,select,[contenteditable=true]') && !layer.contains(focus)){
      const {left,top,right,bottom}=focus.getBoundingClientRect();
      layer.style.clipPath='polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, '+
        left+'px '+top+'px, '+left+'px '+bottom+'px, '+right+'px '+bottom+'px, '+right+'px '+top+'px, '+left+'px '+top+'px, 0 0)';
    } else layer.style.clipPath='';
    actor.hidden=!box;
    if(!box){point=destination=null;return;}
    const old=point;
    destination=box;
    actor.style.width=box.w+'px';
    actor.style.height=box.h+'px';
    function done(){
      point=box;
      actor.style.transform=translate(box);
      actor.dataset.pose=pose;
      arrive?.();
    }
    const dx=old?box.x-old.x:0, dy=old?box.y-old.y:0;
    const distance=Math.hypot(dx,dy);
    if(!old || !animate || reduced() || distance<8 || !actor.animate){done();return;}
    actor.dataset.pose='flying';
    const tilt=dx<0?-10:10;
    const peak={x:(old.x+box.x)/2,y:clamp((old.y+box.y)/2-Math.min(25,distance*.12),6,innerHeight-box.h-6)};
    const playing=actor.animate([
      {transform:translate(old)}, {transform:translate(peak)+' rotate('+tilt+'deg)',offset:.48},
      {transform:translate(box)}
    ],{duration:clamp(350+distance*.51,350,matchMedia('(pointer: coarse)').matches?535:850),
      easing:'cubic-bezier(.22,.68,.25,1)',fill:'forwards'});
    flight=playing;
    playing.onfinish=()=>{
      if(flight!==playing)return;
      flight=undefined;
      done();
      playing.cancel();
    };
  }

  function reset({animate=false}={}) {
    ++action;
    hideSpeech();clearTimeout(restTimer);
    current=target=null;
    if(asleep||document.hidden||modalOpen()){place(null,'resting');return;}
    place(locate(null,true),'resting',null,{animate});
  }

  function react(node,pose,onArrival) {
    if(asleep||document.hidden||modalOpen())return;
    const rect=visibleRect(node);
    const self=node===actor;
    if(node&&!rect&&!self)return;
    const token=++action;
    hideSpeech();clearTimeout(restTimer);clearTimeout(viewportTimer);
    current=pose;
    target=node;
    if(rect)actor.style.setProperty('--gaze',(rect.left<(point?.x??innerWidth/2)?-4:4)+'px');
    const aimed=self?(rect?destination:locate(null,true)):locate(node);
    place(aimed,pose,()=>{
      if(token!==action||modalOpen())return;
      onArrival?.(message=>speech(message,visibleRect(node)));
      restTimer=setTimeout(()=>reset({animate:true}),4600);
    },{animate:!self||Boolean(rect)});
  }

  function resize(){
    clearTimeout(viewportTimer);
    viewportTimer=setTimeout(()=>{
      if(asleep||document.hidden||modalOpen()){reset();return;}
      hideSpeech();
      if(target&&visibleRect(target)&&current) {
        const box=layer.contains(target)?locate(null,true):locate(target);
        place(box,current,undefined,{animate:false});
      } else reset();
    },75);
  }

  window.addEventListener('resize',resize,{signal,passive:true});
  window.addEventListener('scroll',resize,{signal,passive:true,capture:true});
  document.addEventListener('focusin',event=>{
    const next=event.target;
    if(layer.contains(next)||!next.matches(occupied))return;
    const bounds=next.getBoundingClientRect();
    if(destination&&inside(destination,bounds))reset();
    if(!bubble.hidden){
      const box=bubble.getBoundingClientRect();
      if(inside({x:box.left,y:box.top,w:box.width,h:box.height},bounds))hideSpeech();
    }
  },{signal});
  const observer=new MutationObserver(()=>{
    if(modalOpen())reset();
    else if(actor.hidden&&!asleep&&!document.hidden)reset();
  });
  observer.observe(document.body,{subtree:true,attributeFilter:['open','aria-modal'],childList:true});
  signal.addEventListener('abort',()=>{
    observer.disconnect();
    clearTimeout(viewportTimer);
    reset();
    layer.remove();
  },{once:true});

  return {
    react, reset,
    rest(value){asleep=value;reset();},
    dismiss:hideSpeech
  };
}
