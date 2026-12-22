// The scroll renderer hands off exactly one projected field, with the same
// orientation and clock. Only the compact illustration runs on the homepage.
import { DEFAULT_VIEW, HOME_PHASE, ROTATION, FLOW_RATE, TAU, RAD, pulsarPose, jetOnScreen, poleOnScreen, signal } from '../../../static/site/scene/pulsar-model.js';
import { drawField, PULSAR_JOB } from '../../../static/site/scene/pulsar-field.js';
import { arrivals, positionFix, TARGET } from './timing.js';

const ice='#7ef4f4', gold='#ffd188', muted='#9bb8c9';
const font='500 12px "JetBrains Mono",monospace';

function compile(gl) {
  const p=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,PULSAR_JOB.vs],[gl.FRAGMENT_SHADER,PULSAR_JOB.fs]]){
    const s=gl.createShader(type);
    gl.shaderSource(s,source);gl.compileShader(s);gl.attachShader(p,s);gl.deleteShader(s);
  }
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)){ gl.deleteProgram(p);return null; }
  const U={};
  for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
    const key=gl.getActiveUniform(p,i).name;
    U[key]=gl.getUniformLocation(p,key);
  }
  return {p,U};
}
function dot(ctx,x,y,r,color){
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
}
// A lightweight two-dimensional projection remains operable without WebGL.
function fallback(ctx,pose) {
  const { size, centre, angle, tilt, phase, flow }=pose;
  const [,axis]=jetOnScreen(pose), depth=Math.cos(angle);
  ctx.save();ctx.translate(...centre);
  ctx.scale(size,size);
  ctx.globalCompositeOperation='lighter';
  // Project each slow meridian between the same two spin poles. Its
  // broadest point passes in front of the star, then behind it.
  ctx.lineWidth=.004;
  for(let i=0;i<48;i++){
    const r=.27+.017*i, a=flow+2.4*Math.floor(i/4)-.85*r*r+.067*(i%4);
    const x=r*Math.sin(a), y=r*depth*Math.cos(a), h=.65*r*axis;
    ctx.strokeStyle=i%12<4?'#ffbb634c':'#4ad7ff57';
    ctx.globalAlpha=.71+.29*Math.cos(a);
    ctx.beginPath();ctx.moveTo(0,.066*axis);
    ctx.bezierCurveTo(.13*x,.13*y+h,x,y+.64*h,x,y);
    ctx.bezierCurveTo(x,y-.64*h,.13*x,.13*y-h,0,-.066*axis);
    ctx.stroke();
  }
  // The light travels out along each jet. Only the viewing angle can
  // foreshorten their common axis.
  for(let k=-1;k<=1;k+=2){
    const end=k*1.24*axis;
    const light=ctx.createLinearGradient(0,0,0,end);
    light.addColorStop(0,'#edffff');light.addColorStop(.55,'#6bbfff');light.addColorStop(1,'#2670ff00');
    ctx.strokeStyle=light;
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,end);
    for(let i=0;i<7;i++){
      ctx.lineWidth=.019+.005*i*i;
      ctx.globalAlpha=.78/(1+i*i);
      ctx.stroke();
    }
    const t=(phase/Math.PI)%1;
    ctx.globalAlpha=Math.sin(t*Math.PI)*Math.abs(axis);
    ctx.beginPath();ctx.ellipse(0,end*t,.037,.14*Math.abs(axis),0,0,TAU);ctx.fillStyle=light;ctx.fill();
  }
  const pulse=signal(phase,angle/RAD,tilt/RAD);
  ctx.globalAlpha=.72+.28*pulse;
  const g=ctx.createRadialGradient(0,0,0,0,0,.51);
  g.addColorStop(0,'white');g.addColorStop(.18,'#52c9ff');g.addColorStop(1,'#045faf00');
  dot(ctx,0,0,.51,g);
  // The two magnetic spots turn with the crust. Draw only the one on
  // our side, brightest at the instant the trace peaks.
  const [x,y]=poleOnScreen(pose);
  const z=depth*Math.cos(tilt)-axis*Math.sin(tilt)*Math.cos(phase);
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
  const star=ctx.createRadialGradient(0,0,0,0,0,.066);
  star.addColorStop(0,'#ccf7ff');star.addColorStop(.77,'#89d9ff');star.addColorStop(1,'#3483f9');
  dot(ctx,0,0,.066,star);
  ctx.globalAlpha=Math.min(1,4*Math.abs(z));
  const near=.056*Math.sign(z);
  dot(ctx,near*x,near*y,.024+.023*pulse,'white');
  ctx.restore();
}
function trace(ctx,w,h,v,daylight,compact){
  const left=6, span=w-16, base=compact?h-10:h*.8;
  const height=compact?base-8:h*.68;
  ctx.clearRect(0,0,w,h);
  ctx.fillStyle=daylight?'#0b396872':'#6899a47c';
  for(let i=0;i<=60;i++)ctx.fillRect(left+span*i/60,base+4,1,i%5===0?5:2);
  const gradient=ctx.createLinearGradient(0,0,w,0);
  const ink=daylight?'#083a75':'#40d9d5';
  gradient.addColorStop(0,ink+'00');
  // Keep the last two turns legible against the open sky. Only the
  // oldest turn falls away into the left edge of the instrument.
  if(compact)gradient.addColorStop(.3,ink+'bd');
  gradient.addColorStop(.55,ink+(compact?'ed':'ac'));
  gradient.addColorStop(1,daylight?'#002449':ice);
  ctx.beginPath();
  let y, strength;
  const points=Math.max(1,Math.ceil(span*(compact?2:1)));
  for(let i=0;i<=points;i++){
    const t=i/points;
    strength=signal(v.phase+(t-1)*TAU*3,v.angle,v.tilt);
    y=base-height*strength;
    ctx.lineTo(left+t*span,y);
  }
  ctx.strokeStyle=gradient;ctx.lineWidth=compact?1.85:1.45;ctx.stroke();
  const x=left+span;
  if(!compact){
    dot(ctx,x,y,5,'#ffe09940');dot(ctx,x,y,2.6,gold);
    return;
  }
  // Retain a little light beneath each measured crest. The live point
  // brightens from the last sample itself, even when scrubbing in reverse.
  ctx.lineTo(x,base);ctx.lineTo(left,base);
  ctx.fillStyle=gradient;ctx.globalAlpha=.21;ctx.fill();ctx.globalAlpha=1;
  if(strength>0){
    const glow=ctx.createRadialGradient(x,y,0,x,y,10);
    glow.addColorStop(0,'#fff9d8');
    glow.addColorStop(.38,daylight?'#fff4b6cc':'#ffca6ca8');
    glow.addColorStop(1,'#ffcf7200');
    ctx.globalAlpha=strength;dot(ctx,x,y,10,glow);ctx.globalAlpha=1;
  }
  dot(ctx,x,y,3+strength,daylight?'#082f5d':gold);
  dot(ctx,x,y,1.5+strength*1.25,daylight?gold:'#fff9df');
}
function rhythm(ctx,w,h,events,turns,fold){
  const left=w*.06, width=w-2*left;
  ctx.save();ctx.translate(left,0);ctx.font=font;
  ctx.fillStyle=muted;
  ctx.fillText(fold>.5?'Phase within one turn':'Photon arrivals',0,38);
  for(let i=0;i<=10;i++){
    ctx.fillStyle='#8cefff19';ctx.fillRect(width*i/10,56,1,h-105);
  }
  const counts=new Uint16Array(52);
  ctx.globalCompositeOperation='lighter';
  for(const hit of events){
    const raw=(hit.turn+hit.fraction)/turns;
    const x=(raw*(1-fold)+hit.fraction*fold);
    const y=h*(.18+.49*hit.y);
    ctx.fillStyle=hit.y>.65?'#ffc77eae':'#7eeaffaf';
    ctx.fillRect(x*width,y,1.8,1.8);
    counts[Math.floor(x*counts.length)]++;
  }
  const bar=width/counts.length, peak=Math.max(1,...counts);
  counts.forEach((n,i)=>{
    ctx.fillStyle='#67dfdcad';ctx.fillRect(bar*i,h-50,bar*.82,-.16*h*n/peak);
  });
  ctx.fillStyle=muted;ctx.fillText('0',0,h-22);
  ctx.textAlign='right';ctx.fillText(fold>.5?'1 turn':turns+' turns',width,h-22);
  ctx.restore();
}
function chart(ctx,w,h,fix,phase) {
  const r=.396*Math.min(w,h), scale=r/105;
  ctx.save();ctx.translate(w*.5,h*.5);
  ctx.font=font;ctx.textAlign='center';
  for(let i=1;i<=4;i++){
    ctx.beginPath();ctx.arc(0,0,r*i/4,0,TAU);ctx.strokeStyle='#9bcee92e';ctx.stroke();
  }
  ctx.save();ctx.clip();
  for(const [i,b] of fix.bands.entries()){
    ctx.save();ctx.rotate(b.angle);
    const d=b.offset*scale, band=fix.sigma*scale;
    ctx.fillStyle=i%2?'#ffc57520':'#3cfaeb24';ctx.fillRect(d-band,-r,2*band,2*r);
    ctx.fillStyle=i%2?'#ffc5759a':'#3cfaeb99';ctx.fillRect(d,-r,1,2*r);
    ctx.restore();
  }
  ctx.restore();
  for(const [i,b] of positionFix(4,1).bands.entries()){
    const x=b.x*r,y=b.y*r, color=i<fix.bands.length?(i%2?gold:ice):muted;
    if(i<fix.bands.length)dot(ctx,x,y,9+3*Math.cos(i+phase),color+'32');
    dot(ctx,x,y,3.6,color);ctx.fillStyle=color;
    ctx.fillText('P'+(i+1),x+b.x*18,y+b.y*19+4);
  }
  ctx.scale(scale,scale);
  ctx.translate(...TARGET);
  ctx.beginPath();ctx.moveTo(6,-4);ctx.lineTo(-3,-2);ctx.lineTo(-5,4);ctx.closePath();ctx.fillStyle='white';ctx.fill();
  ctx.translate(-TARGET[0],-TARGET[1]);
  if (fix.major) {
    ctx.translate(fix.x,fix.y);ctx.rotate(fix.rotation);
    ctx.beginPath();ctx.ellipse(0,0,fix.minor,fix.major,0,0,TAU);
    ctx.fillStyle='#ffe98847';ctx.fill();ctx.strokeStyle=gold;ctx.lineWidth=1.3/scale;ctx.stroke();
    dot(ctx,0,0,1.7/scale,gold);
  }
  ctx.restore();
}

let incoming;
export function mount(el,{compact=false,reducedMotion=false,motion}={}){
  const box=el.querySelector('.sx-pulsar-stage'), strip=el.querySelector('.sx-trace');
  const get=key=>el.querySelector('[data-'+key+']');
  const scope=new AbortController();
  const on=(node,type,f)=>node?.addEventListener(type,f,{signal:scope.signal});
  const preference=matchMedia('(prefers-reduced-motion: reduce)');
  const frozen=()=>preference.matches||(motion?.paused??reducedMotion);
  // The full experiment has a permanently dark instrument panel.
  const daySky=()=>compact && document.documentElement.dataset.theme==='light';
  const path=location.pathname;
  const saved=history.state?.pulsar || (!compact && location.hash==='#pulsar' && incoming);
  const v=el.pulsar={...DEFAULT_VIEW,phase:compact?HOME_PHASE:DEFAULT_VIEW.phase,...saved};
  incoming=null;
  const snapshot=()=>({...v});
  function remember(){
    if (location.pathname!==path)return;
    try{history.replaceState({...history.state,pulsar:snapshot()},'');}catch{}
  }
  on(document,'section-leave',({detail})=>{
    const link=detail?.link;
    // The page remains live during a slow fetch. Follow its clock all the
    // way to the outgoing snapshot rather than freezing the click instant.
    incoming=compact&&link?.hash==='#pulsar'&&el.closest('.band')?.contains(link)?v:null;
    remember();
  });
  const canvas=parent=>{
    const c=document.createElement('canvas');
    c.setAttribute('aria-hidden','true');parent.append(c);return c;
  };
  const field=canvas(box), plot=canvas(box), osc=canvas(strip);
  const ctx=plot.getContext('2d'), line=osc.getContext('2d');
  const gl=document.documentElement.classList.contains('no-gl')?null:
    field.getContext('webgl2',{alpha:true,depth:true,antialias:false,premultipliedAlpha:true});
  let program=gl&&compile(gl);
  on(field,'webglcontextlost',e=>{e.preventDefault();program=null;refresh();});
  on(field,'webglcontextrestored',()=>{program=compile(gl);refresh();});

  let visible=false,raf=0,last=0,mode='signal',fold=0,folded=false,count=1,turns=64,minutes=5;
  let events,fix,zoom=0,fromFold=false,W,H,tw,th;
  const play=get('toggle'), add=get('add'), foldButton=get('fold');
  const instructions={
    signal:el.querySelector('.sx-instruction')?.textContent,
    fold:'Fold the arrivals to line up photons from the same part of each turn. Try it with just a few rotations.',
    fix:'Each pulsar narrows the search to a band. Add another, then observe for longer. The amber ellipse is the estimate. The white arrow is the ship.',
  };
  function measure(){
    W=box.clientWidth;H=box.clientHeight;tw=strip.clientWidth;th=strip.clientHeight;
    const d=Math.min(devicePixelRatio,2);
    for(const c of [field,plot,osc]){
      c.width=Math.max(1,Math.round((c===osc?tw:W)*d));
      c.height=Math.max(1,Math.round((c===osc?th:H)*d));
    }
    ctx.setTransform(d,0,0,d,0,0);line.setTransform(d,0,0,d,0,0);
    refresh();
  }
  function refresh(){
    last=0;
    if(visible&&!el.inFlight&&!document.hidden&&!raf)raf=requestAnimationFrame(frame);
  }
  function frame(now){
    raf=0;
    if(!W||!H||!visible||el.inFlight||document.hidden)return;
    const dt=last?Math.min(.054,(now-last)*.001):0;
    last=now;
    const running=v.playing&&!frozen();
    if(running){
      v.phase=(v.phase+dt*ROTATION)%TAU;
      v.flow=(v.flow+dt*FLOW_RATE)%TAU;
    }
    const goal=+folded;
    fold=frozen()?goal:fold+Math.sign(goal-fold)*Math.min(Math.abs(goal-fold),dt*1.32);
    zoom=frozen()?0:Math.max(0,zoom-dt*1.45);
    ctx.clearRect(0,0,W,H);
    const showStar=mode==='signal'||(zoom>0&&!fromFold);
    if(showStar){
      const pose=pulsarPose(1.2,W,H,undefined,v);
      pose.size*=mode==='signal'?1:zoom*zoom;
      if(program){
        gl.viewport(0,0,field.width,field.height);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        drawField(gl,program,pose,W,H,W<600,daySky());
      }else fallback(ctx,pose);
      if(mode==='signal')trace(line,tw,th,v,daySky(),compact);
    }
    field.hidden=!program||!showStar;
    if(mode==='fold'||(zoom>0&&fromFold)){
      ctx.save();
      if(zoom>0){
        ctx.translate(W*.5*(1-zoom),H*.5*(1-zoom));
        ctx.scale(zoom,zoom);ctx.globalAlpha=zoom;
      }
      rhythm(ctx,W,H,events,turns,fold*fold*(3-2*fold));
      ctx.restore();
    }
    if(mode==='fix'){
      ctx.globalAlpha=1-zoom;
      chart(ctx,W,H,fix,v.phase);
      ctx.globalAlpha=1;
    }
    if((running&&mode!=='fold')||goal!==fold||zoom>0)raf=requestAnimationFrame(frame);
  }
  function update(){
    const active=mode==='signal';
    for(const [key,value,unit] of [['view',v.angle,'°'],['tilt',v.tilt,'°'],['turns',turns,''],['duration',minutes,' min']]){
      const input=get(key);
      if(input){input.value=value;input.nextElementSibling.textContent=value+unit;}
    }
    let reading='No pulse at this angle';
    const hi=signal(0,v.angle,v.tilt),lo=signal(Math.PI,v.angle,v.tilt);
    if(Math.abs(hi-lo)<1e-6&&v.angle*v.tilt===0)reading=hi?'Steady light':reading;
    else if(hi||lo)reading=hi&&lo?'Two pulses per turn':'One pulse per turn';
    if(!compact){
      el.querySelectorAll('[data-panel]').forEach(p=>p.hidden=p.dataset.panel!==mode);
      el.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));
      el.querySelector('.sx-instruction').textContent=instructions[mode];
      play.hidden=frozen()||mode==='fold';
      play.textContent=v.playing?'Pause':'Play';
      strip.style.visibility=active?'visible':'hidden';
      if(mode==='fold'){
        events=arrivals(v.angle,v.tilt,turns);
        foldButton.textContent=folded?'Unfold':'Fold arrivals';
        foldButton.setAttribute('aria-pressed',folded);
        reading=events.length+' photons · '+turns+' turns';
      }else if(mode==='fix'){
        fix=positionFix(count,minutes);add.textContent=count===4?'Start again':'Add pulsar';
        reading=count+' of 4 pulsars · '+(fix.major?'±'+fix.major.toFixed(1)+' km on the long axis':'One direction');
      }
    }else get('view').style.setProperty('--view-position',v.angle/180*100+'%');
    get('reading').textContent=reading;
    refresh();
  }
  if (compact) {
    on(document,'themechange',refresh);
    el.drawSignal=P=>{
      if(!tw||!th)return;
      const {phase,angle,tilt}=pulsarPose(P,W,H,undefined,v);
      trace(line,tw,th,{phase,angle:angle*180/Math.PI,tilt:tilt*180/Math.PI},daySky(),compact);
    };
    el.syncPulsar=()=>{
      // Draw the exact release frame inside the same animation callback.
      last=0;cancelAnimationFrame(raf);raf=0;frame(performance.now());
    };
  }
  for(const [key,change] of [['view',x=>v.angle=x],['tilt',x=>v.tilt=x],['turns',x=>turns=x],['duration',x=>minutes=x]]){
    on(get(key),'input',e=>{change(+e.target.value);update();});
    on(get(key),'change',remember);
  }
  for(const button of el.querySelectorAll('[data-mode]')){
    on(button,'click',()=>{
      fromFold=mode==='fold';
      zoom=button.dataset.mode==='fix'&&mode!=='fix'&&v.playing?1:0;
      mode=button.dataset.mode;update();
    });
  }
  on(foldButton,'click',()=>{folded=!folded;update();});
  on(add,'click',()=>{count=count%4+1;update();});
  on(play,'click',()=>{v.playing=!v.playing;remember();update();});
  on(get('reset'),'click',()=>{
    Object.assign(v,DEFAULT_VIEW);
    count=1;minutes=5;turns=64;folded=false;zoom=fold=0;update();remember();
  });
  const resize=new ResizeObserver(measure);
  const observer=new IntersectionObserver(([e])=>{visible=e.isIntersecting;refresh();});
  observer.observe(el);resize.observe(box);resize.observe(strip);
  on(document,'visibilitychange',refresh);on(preference,'change',update);
  const unsubscribe=motion?.subscribe(update);
  measure();update();
  if(saved){
    const rect=box.getBoundingClientRect();
    visible=rect.top<innerHeight&&rect.bottom>0;
    if(visible)frame(performance.now());
  }
  return {destroy(){
    if(incoming===v)remember();
    scope.abort();unsubscribe?.();resize.disconnect();observer.disconnect();
    cancelAnimationFrame(raf);if(program)gl.deleteProgram(program.p);
    for(const c of [field,plot,osc])c.remove();
    delete el.pulsar;delete el.syncPulsar;delete el.drawSignal;
  }};
}
