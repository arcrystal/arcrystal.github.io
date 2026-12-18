import { DENSITY, PRECISION, PS_PER_RADIUS, scanPath } from './imaging-model.js';
import { drawImaging } from './imaging-draw.js';
import { opticsStage } from './optics-stage.js';

export function mount(el,options={}) {
  const find=s=>el.querySelector('[data-'+s+']');
  const density=find('density'),precision=find('precision');
  const scan=find('scan'),turn=find('turn-room'),reset=find('reset');
  const status=find('optics-status'),counter=find('spots');
  // A browser that cannot start module workers keeps the illustrated
  // fallback. Never move the reconstruction onto its main thread.
  let worker;
  try {
    worker=new Worker(new URL('./imaging-worker.js'+new URL(import.meta.url).search,import.meta.url),{type:'module'});
  } catch {
    el.setAttribute('data-optics-static','');
    return {destroy(){el.removeAttribute('data-optics-static');}};
  }
  const stage=opticsStage(el,options,draw,freeze);
  const state={turn:0,count:0,travel:0,cloud:[],history:[]};
  let id=0,busy=false,elapsed=0,target=0,drag=null;
  status.setAttribute('role','status');
  // The preceding output is itself labelable. Associate each native
  // slider explicitly so its caption and units both reach assistive tech.
  for(const input of [density,precision]) {
    input.id='optics-'+(input===density?'density':'precision');
    input.parentElement.htmlFor=input.id;
  }

  function update() {
    const n=state.spots.length;
    scan.textContent=state.active?'Pause':state.count===n?'Scan again':state.count?(stage.frozen?'Finish scan':'Resume'):'Scan wall';
    turn.setAttribute('aria-pressed',String(target>.5));
    turn.textContent=target>.5?'Hide knight':'Rotate room';
    const message=state.active?'Scanning the wall for echoes.':state.count===n?
      (target>.5?'Compare the knight with the measured image.':'Rotate the room to see behind the partition.'):
      state.count?'Scan paused.':'Start a scan to collect the returning light.';
    if(status.textContent!==message)status.textContent=message;
    counter.textContent=state.count+' / '+n+' spots';
    stage.wake();
  }

  function request(count) {
    if(busy || count<=state.count)return;
    busy=true;
    worker.postMessage({id,count,sendObject:!state.object,
      density:state.count?0:state.density,precision:state.precision});
  }

  function begin() {
    id++;
    busy=false;
    const n=DENSITY[density.valueAsNumber], ps=PRECISION[precision.valueAsNumber];
    density.parentElement.querySelector('output').textContent=n+' × '+n;
    precision.parentElement.querySelector('output').textContent=ps+' ps';
    density.setAttribute('aria-valuetext',n+' by '+n+' wall spots');
    precision.setAttribute('aria-valuetext',ps+' picosecond time bins');
    Object.assign(state,{count:0,cloud:[],bins:[],history:[],spots:scanPath(n),density:n,precision:ps,active:true});
    elapsed=0;
    update();
  }

  stage.on(worker,'message',({data})=>{
    if(data.id!==id)return;
    busy=false;
    const {count,bins,cloud}=data;
    if(data.object)state.object=data.object;
    Object.assign(state,{count,bins,cloud});
    const peak=bins.indexOf(Math.max(...bins));
    state.history.unshift({spot:state.spots[count-1],radius:peak*state.precision/PS_PER_RADIUS});
    state.history.length=Math.min(5,state.history.length);
    if(count===state.spots.length)state.active=false;
    update();
  });
  stage.on(worker,'error',event=>{
    event.preventDefault();
    el.setAttribute('data-optics-static','');
    worker.terminate();
    stage.destroy();
    status.textContent='The still shows a hidden knight reconstructed from echoes of light.';
  });

  function freeze(frozen) {
    if(frozen){state.turn=target;state.active=false;}
    update();
  }
  function aim(value) {
    target=Math.min(1,Math.max(0,value));
    if(stage.frozen)state.turn=target;
    update();
  }
  stage.on(turn,'click',()=>aim(+(target<=.5)));
  stage.on(stage.canvas,'pointerdown',e=>{
    if(e.button || !e.isPrimary)return;
    stage.canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,angle:target};
  });
  stage.on(stage.canvas,'pointermove',e=>{
    if(!drag||!e.isPrimary)return;
    state.turn=target=Math.min(1,Math.max(0,drag.angle+(e.clientX-drag.x)/Math.min(360,el.clientWidth*.60)));
    update();
  });
  stage.on(stage.canvas,'lostpointercapture',()=>{drag=null;});
  for(const input of [density,precision])stage.on(input,'input',begin);
  stage.on(scan,'click',()=>{
    if(!state.active && state.count===state.spots.length)begin();
    else {state.active=!state.active;update();}
  });
  stage.on(reset,'click',()=>{
    density.value=density.defaultValue;
    precision.value=precision.defaultValue;
    aim(0);
    begin();
  });
  function draw(ctx,w,h,dt) {
    if(state.active) {
      const n=state.spots.length;
      elapsed+=dt;
      const t=Math.min(1,elapsed/(5+.18*state.density));
      const want=stage.frozen?n:Math.min(n,1+Math.floor(n*t*t));
      request(want);
      state.travel=1-Math.abs(2*(elapsed*2.4%1)-1);
    }
    if(state.turn!==target) {
      const dist=target-state.turn;
      const step=Math.max(.38,Math.abs(dist)*4.4)*dt;
      state.turn+=Math.sign(dist)*Math.min(step,Math.abs(dist));
    }
    if(!state.object)return false;
    drawImaging(ctx,w,h,state);
    if(!el.hasAttribute('data-ready'))el.setAttribute('data-ready','');
    return state.active||state.turn!==target;
  }
  begin();
  return {destroy(){worker.terminate();stage.destroy();el.removeAttribute('data-optics-static');}};
}
