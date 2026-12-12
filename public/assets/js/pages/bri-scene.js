// Small procedural meshes rendered with WebGL. No models, textures, or runtime dependencies.
const tau = 2 * Math.PI;

function surface(rows, columns, sample) {
  const values = [];
  function vertex(u,v) { values.push(...sample(u / rows, v / columns)); }
  for (let u=0; u<rows; u++) for (let v=0; v<columns; v++) {
    vertex(u,v); vertex(u+1,v); vertex(u,v+1);
    vertex(u,v+1); vertex(u+1,v); vertex(u+1,v+1);
  }
  return new Float32Array(values);
}

function sphere() {
  return surface(10,16,(u,v)=>{
    const phi = Math.PI*u;
    const theta = tau*v;
    const result = [Math.sin(phi)*Math.cos(theta), Math.cos(phi), Math.sin(phi)*Math.sin(theta)];
    return [...result,...result];
  });
}

function bridge() {
  const radius=.75, leg=.78, arc=Math.PI*radius, length=2*leg+arc;
  return surface(32,16,(u,v)=>{
    const along = u*length;
    let x,y,nx,ny;
    if (along<leg) { x=-radius; y=-.85+along; nx=-1; ny=0; }
    else if (along>leg+arc) { x=radius; y=-.07-(along-leg-arc); nx=1; ny=0; }
    else {
      const angle=Math.PI-(along-leg)/radius;
      nx=Math.cos(angle); ny=Math.sin(angle);
      x=radius*nx; y=-.07+radius*ny;
    }
    const a=tau*v, radial=Math.cos(a), depth=Math.sin(a);
    return [x+.27*nx*radial,y+.27*ny*radial,.34*depth,nx*radial,ny*radial,depth];
  });
}

function bookmark() {
  const outline=[[-.8,1],[.8,1],[.8,-1],[0,-.58],[-.8,-1]];
  const values=[];
  function face(a,b,c,normal){for(const vertex of [a,b,c])values.push(...vertex,...normal);}
  for(const z of [-.7,.7])for(const [a,b,c] of [[0,1,3],[1,2,3],[0,3,4]]) {
    const side=[0,0,Math.sign(z)];
    face([...outline[a],z],[...outline[b],z],[...outline[c],z],side);
  }
  for(let i=0;i<outline.length;i++) {
    const a=outline[i],b=outline[(i+1)%outline.length];
    const normal=[a[1]-b[1],b[0]-a[0],0];
    face([...a,-.7],[...b,-.7],[...a,.7],normal);
    face([...a,.7],[...b,-.7],[...b,.7],normal);
  }
  return new Float32Array(values);
}

const vertexSource=`
attribute vec3 point;
attribute vec3 normal;
uniform vec3 offset, size;
uniform vec2 camera, aspect;
uniform float rotation, lift, breath;
varying vec3 lightNormal;
void main(){
  float s=sin(rotation), c=cos(rotation);
  mat2 turn=mat2(c,s,-s,c);
  vec3 model=point*size;
  model.xy=turn*model.xy;
  model+=offset;
  model.y=model.y*breath+lift;
  vec3 n=normal/size;
  n.xy=turn*n.xy;
  float sy=sin(camera.x), cy=cos(camera.x);
  float sx=sin(camera.y), cx=cos(camera.y);
  mat3 yaw=mat3(cy,0.,-sy,0.,1.,0.,sy,0.,cy);
  mat3 pitch=mat3(1.,0.,0.,0.,cx,sx,0.,-sx,cx);
  vec3 view=pitch*yaw*model;
  lightNormal=normalize(pitch*yaw*n);
  gl_Position=vec4(view.x*aspect.x,view.y*aspect.y,-.22*view.z,1.-.125*view.z);
}`;
const fragmentSource=`
precision mediump float;
uniform vec3 color;
varying vec3 lightNormal;
void main() {
  vec3 n=normalize(lightNormal);
  vec3 lamp=normalize(vec3(-.45,.7,.95));
  float diffuse=max(dot(n,lamp),0.);
  float sheen=pow(max(dot(n,normalize(lamp+vec3(0.,0.,1.))),0.),22.);
  gl_FragColor=vec4(color*(.63+.43*diffuse)+sheen*.13,1.);
}`;

function makeProgram(gl) {
  const shaders=[];
  const program=gl.createProgram();
  try {
    for(const [kind,source] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]) {
      const shader=gl.createShader(kind);
      shaders.push(shader);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error('Bri shader unavailable');
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error('Bri renderer unavailable');
    return program;
  } catch(error) {
    gl.deleteProgram(program);
    throw error;
  } finally {
    for(const shader of shaders)gl.deleteShader(shader);
  }
}

const cobalt=[.15,.36,1], deep=[.09,.22,.68], white=[.98,.98,1], ink=[.09,.10,.22], coral=[1,.37,.43];

export function mountBriScene(host,{ reduced, getState }) {
  const canvas=document.createElement('canvas');
  canvas.className='bri-canvas';
  canvas.setAttribute('aria-hidden','true');
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,powerPreference:'low-power'});
  if(!gl)return null;
  let program;
  try { program=makeProgram(gl); } catch { return null; }
  const buffers = [bridge(),sphere(),bookmark()].map(data=>{
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    return {buffer,vertices:data.length/6};
  });
  const uniforms=Object.fromEntries(['offset','size','camera','aspect','rotation','lift','breath','color']
    .map(key=>[key,gl.getUniformLocation(program,key)]));
  const locations=['point','normal'].map(key=>gl.getAttribLocation(program,key));
  let frame=0, visible=true, paused=false, lost=false, last=0, currentState='', since=0;
  let angle=-.27;
  canvas.width=160;
  canvas.height=124;
  host.append(canvas);
  host.classList.add('has-3d');
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0,0,0,0);
  for(const location of locations)gl.enableVertexAttribArray(location);

  function draw(mesh,offset,size,color,rotation=0) {
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);
    gl.vertexAttribPointer(locations[0],3,gl.FLOAT,false,24,0);
    gl.vertexAttribPointer(locations[1],3,gl.FLOAT,false,24,12);
    gl.uniform3fv(uniforms.offset,offset);
    gl.uniform3fv(uniforms.size,size);
    gl.uniform3fv(uniforms.color,color);
    gl.uniform1f(uniforms.rotation,rotation);
    gl.drawArrays(gl.TRIANGLES,0,mesh.vertices);
  }

  function render(now) {
    const state=getState() ?? 'idle';
    if(currentState!==state){currentState=state;since=now;}
    const t=(now-since)/1000, clock=now/1000, still=reduced();
    const reaction=still?0:Math.sin(Math.PI*Math.min(t/.48,1));
    const active=state==='celebrating' || state==='flying';
    const jump=t<.08 ? -.06*Math.sin(Math.PI*t/.08) : .23*Math.sin(Math.PI*Math.min((t-.08)/.4,1));
    const lift=still ? 0 : state==='celebrating' ? jump : active ? .14*reaction : Math.sin(clock*1.9)*.035;
    const wave=still ? 0 : state==='greeting' ? Math.sin(t*15)*.4 : state==='pointing' ? .55 : active ? Math.sin(clock*11)*.15 : 0;
    const target=state==='curious'?-.49:state==='pointing'?.14:state==='greeting'?-.08:-.27;
    angle=still?-.27:angle+(target-angle)*.16;
    const blink=still?1:clock%5.2>5.04?.14:1;
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(uniforms.camera,angle,-.16);
    gl.uniform2f(uniforms.aspect,.66,.86);
    gl.uniform1f(uniforms.lift,lift+.045);
    gl.uniform1f(uniforms.breath,still?1:1+Math.sin(clock*2)*.023);
    draw(buffers[0],[0,0,0],[1,1,1],cobalt);
    const orb=(offset,size,color,rotation)=>draw(buffers[1],offset,size,color,rotation);
    for(const side of [-1,1]) {
      orb([side*.75,-.84,.055],[.34,.17,.39],deep);
      const arm=side===1?wave:-wave*.55;
      orb([side*1.04,-.26+.14*arm,.008],[.27,.105,.12],cobalt,side*arm);
      orb([side*1.25,-.24+.23*arm,.009],[.115,.116,.106],cobalt);
      orb([side*.28,.66,.28],[.152,.167*blink,.105],white);
      orb([side*.28+(state==='pointing'?.033:0),.64,.373],[.075,.089*blink,.04],ink);
      orb([side*.28-.015,.68,.407],[.023,.023*blink,.009],white);
    }
    orb([.73,-.31,.299],[.28,.111,.087],coral,.19);
    draw(buffers[2],[.98,-.41,.31],[.12,.22,.049],coral,-.54-wave*.23);
    orb([.05,.39,.337],[.064,state==='reassuring'?.033:.047,.018],ink);
  }

  function tick(now) {
    frame=0;
    if (!visible || paused || lost || document.hidden) return;
    if (now-last>=33 || reduced()) { last=now;render(now); }
    if (!reduced() && now-since<4000) frame=requestAnimationFrame(tick);
  }
  function wake() {
    if (frame) cancelAnimationFrame(frame);
    frame=0;
    if (visible && !paused && !lost && !document.hidden)frame=requestAnimationFrame(tick);
  }
  const life=new AbortController();
  document.addEventListener('visibilitychange',wake,{signal:life.signal});
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    lost=true; wake(); host.classList.remove('has-3d');
  },{signal:life.signal});
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;wake();});
  observer.observe(host);
  const resize=new ResizeObserver(([entry])=>{
    const {width,height}=entry.contentRect;
    if (!width||!height)return;
    const compact=innerWidth<=760 || width<160;
    const scale=Math.min(devicePixelRatio||1,compact?1.25:1.6);
    canvas.width=Math.max(1,Math.round(width*scale));
    canvas.height=Math.max(1,Math.round(height*scale));
    gl.viewport(0,0,canvas.width,canvas.height);
    wake();
  });
  resize.observe(host);
  wake();
  return {
    wake,
    setPaused(value){paused=value;wake();},
    dispose(){
      life.abort(); observer.disconnect(); resize.disconnect();
      paused=true;wake();
      for(const {buffer} of buffers)gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      canvas.remove();host.classList.remove('has-3d');
    }
  };
}
