const choreography = {
  idle: '', greeting: 'wave', flying: 'trail', curious: 'look', pointing: 'point',
  thinking: 'ponder', celebrating: 'bounce', reassuring: 'nod', resting: ''
};

function character() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 200 155');
  svg.setAttribute('aria-hidden', 'true');
  const draw = (tag, attributes, parent = svg) => {
    const element = document.createElementNS(svg.namespaceURI, tag);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    parent.append(element);
    return element;
  };
  const trail = draw('g', {class:'bri-trail',fill:'#2454ff'});
  for (const [cx,cy,r] of [[12,104,4],[20,90,3],[8,82,2]]) draw('circle',{cx,cy,r},trail);
  draw('path',{class:'bri-body',d:'M31 122V84a69 69 0 0 1 138 0v38h-40V93a29 29 0 0 0-58 0v29Z',fill:'#2454ff'});
  draw('path',{class:'bri-arm left',d:'M42 92q-20 6-21-12',fill:'none',stroke:'#2454ff','stroke-width':12,'stroke-linecap':'round'});
  draw('path',{class:'bri-arm right',d:'M158 93q24 5 28-15',fill:'none',stroke:'#2454ff','stroke-width':12,'stroke-linecap':'round'});
  for (const x of [26,126]) draw('rect',{class:'bri-foot',x,y:116,width:48,height:18,rx:9,fill:'#1b40ca'});
  const eyes = draw('g',{class:'bri-eyes'});
  for (const x of [78,122]) {
    draw('ellipse',{cx:x,cy:57,rx:12,ry:14,fill:'#fff'},eyes);
    draw('circle',{class:'bri-pupil',cx:x+2,cy:59,r:5,fill:'#17204a'},eyes);
    draw('path',{class:'bri-lid',d:'M'+(x-11)+' 57q11 8 22 0',stroke:'#17204a','stroke-width':2.5,fill:'none'},eyes);
  }
  draw('path',{d:'M94 70q6 7 12 0',fill:'none',stroke:'white','stroke-width':3,'stroke-linecap':'round'});
  draw('path',{class:'bri-bookmark',d:'M128 92q24 4 42-11l8 14-11 15-4-8q-14 7-35 5Z',fill:'#f56c64'});
  return svg;
}

const clamp = (number, min, max) => Math.max(min,Math.min(max,number));

export function createBri({ fallback, parent, reduced, signal }) {
  const buddy = document.createElement('div');
  buddy.className = 'learner-bri';
  buddy.append(character());
  let scene, requestedScene=false, disposed=false;
  let dock = fallback, flight, settling, follow, x = 0, y = 0, state, lastReaction, lastReactionAt = -Infinity;
  dock.append(buddy);

  function pose(name, force = false) {
    if (!force && name === state) return;
    state = name;
    buddy.dataset.state = name;
    buddy.dataset.gesture = choreography[name];
    scene?.wake();
  }

  function motionAllowed() { return !reduced() && !document.hidden; }
  function edgeAllowed() {
    const boundary = parent.getBoundingClientRect();
    return dock === fallback && window.innerWidth - boundary.right >= 86;
  }
  function cancel() {
    clearTimeout(settling);
    clearTimeout(follow);
    settling=follow=undefined;
    if (flight) {
      const current = getComputedStyle(buddy).transform;
      const matrix = current === 'none' ? null : new DOMMatrixReadOnly(current);
      if (matrix) { x = matrix.m41; y = matrix.m42; }
      flight.cancel();
      flight = undefined;
      buddy.style.transform = point(x,y);
    }
  }
  function point(tx,ty) { return 'translate3d('+tx+'px,'+ty+'px,0)'; }

  function move(tx,ty,landing,arc=16) {
    cancel();
    if (!motionAllowed() || !buddy.animate) { pose(landing); return; }
    const distance = Math.hypot(tx-x,ty-y);
    if (distance < 5) { pose(landing,true); return; }
    pose('flying');
    const animation = buddy.animate([
      {transform:point(x,y)}, {transform:point((x+tx)/2-arc,(y+ty)/2-8),offset:.52},
      {transform:point(tx,ty)}
    ],{duration:clamp(260 + distance*.68,300,760),easing:'cubic-bezier(.22,.72,.28,1)',fill:'forwards'});
    flight = animation;
    animation.onfinish = () => {
      if (flight !== animation) return;
      flight = undefined;
      x=tx; y=ty;
      buddy.style.transform=point(x,y);
      animation.cancel();
      pose(landing);
    };
  }

  function sync() {
    cancel();
    x=y=0;
    buddy.style.transform='';
    buddy.classList.toggle('edge',!reduced() && edgeAllowed());
    pose(reduced()?'resting':'idle');
    scene?.wake();
  }

  function relocate() {
    dock = parent.querySelector('[data-bri-dock]') ?? fallback;
    dock.append(buddy);
    sync();
    if (!requestedScene) {
      requestedScene=true;
      requestAnimationFrame(()=>requestAnimationFrame(async()=>{
        if(disposed || signal.aborted)return;
        try {
          const { mountBriScene }=await import('./bri-scene.js');
          if(!disposed && !signal.aborted)scene=mountBriScene(buddy,{reduced,getState:()=>state});
        } catch { /* Keep the static SVG when the renderer does not start. */ }
      }));
    }
  }

  function welcome() {
    relocate();
    if (dock === fallback || !motionAllowed()) return;
    const box = dock.getBoundingClientRect(), figure = buddy.getBoundingClientRect();
    x = clamp((box.width-figure.width)/2-12,0,105);
    y = -clamp((box.height-figure.height)/2-8,0,46);
    buddy.style.transform = point(x,y);
    move(0,0,'greeting',-3);
    settling = setTimeout(()=>pose('idle'),1400);
  }

  function react(name, target, travel=false) {
    if (document.hidden || document.querySelector('dialog[open]')) return;
    if (name === lastReaction && performance.now() - lastReactionAt < 180) return;
    lastReaction = name;
    lastReactionAt = performance.now();
    const rect = target?.getBoundingClientRect();
    buddy.style.setProperty('--look',rect && rect.left < buddy.getBoundingClientRect().left ? '-4px' : '3px');
    if (travel && buddy.classList.contains('edge') && rect && rect.bottom>0 && rect.top<innerHeight && motionAllowed()) {
      const targetY = clamp((rect.top+rect.bottom)/2,100,innerHeight-115);
      move(0,targetY-(innerHeight-83),name,7);
      follow=setTimeout(()=>move(0,0,'idle',5),1250);
    } else {
      cancel();
      pose(name,true);
    }
    settling=setTimeout(()=>{if(!flight && !follow)pose('idle');},950);
  }

  window.addEventListener('resize',sync,{signal,passive:true});
  window.addEventListener('scroll',()=>{
    if (buddy.classList.contains('edge') && (flight || y)) {
      clearTimeout(follow);
      follow=setTimeout(()=>move(0,0,'idle',4),90);
    }
  },{signal,passive:true});
  return {
    relocate, welcome, react,
    sync(){sync();scene?.setPaused(false);},
    pause(){sync();scene?.setPaused(true);},
    dispose(){disposed=true;cancel();scene?.dispose();buddy.remove();}
  };
}
