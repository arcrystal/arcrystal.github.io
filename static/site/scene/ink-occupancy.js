import { INK_OCCUPANCY_PROGRAMS } from './glsl/ink-occupancy.js';
import { fillRadius, KEYS, END } from './living-ink-plan.js';
import { TALL,TYPES } from './staunton.js';

// Optical pigment units mapped into the fixed model-space cavity volumes.
// This conversion is shared by the capture ledger and numerical fixture.
export const OCCUPANCY=Object.freeze({desktop:24,hero:40,mobile:20,mobileHero:32,width:1024,massScale:163840,rate:4});
export function occupancyLayout(count=32,mobile=false,hero=0){
 let offset=0;const slots=Array.from({length:count},(_,id)=>{
  const n=id===hero?(mobile?OCCUPANCY.mobileHero:OCCUPANCY.hero):(mobile?OCCUPANCY.mobile:OCCUPANCY.desktop);
  const slot={id,offset,n,count:n*n*n,capacityOffset:0};offset+=Math.ceil(slot.count/256)*256;return slot;
 });
 const width=OCCUPANCY.width,height=Math.max(1,Math.ceil(offset/width));
 return {width,height,count:offset,slots};
}
export function occupancyIndex(slot,x,y,z){return slot.offset+x+slot.n*(y+slot.n*z);}
export function occupancyPoint(slot,x,y,z,height){return [(x+.5)/slot.n*1.1-.55,(y+.5)/slot.n*height,(z+.5)/slot.n*1.1-.55];}
export function acceptedShare(offer,capacity,mass){return offer>0?Math.min(1,Math.max(0,capacity-mass)/offer):0;}
export function pairWetting(a,b,capacityA,capacityB,dt,potentialA=0,potentialB=0){
 if(capacityA<=0||capacityB<=0)return 0;
 const pressure=b/capacityB-a/capacityA+.14*(1-Math.max(a/capacityA,b/capacityB))**2*Math.max(-1,Math.min(1,8*(potentialB-potentialA)));
 const flux=Math.min(capacityA,capacityB)*dt*32*pressure;
 return flux>0?Math.min(flux,b/6,(capacityA-a)/6):Math.max(flux,-a/6,-(capacityB-b)/6);
}

export function createInkOccupancy(gl,mobile,programs,bindProfiles=()=>{}){
 let broken=!gl.getExtension('EXT_color_buffer_float'),sites=null,layout=null,grid=null,transfer=null,frames=0,pending=null,quality=mobile;
 const floatBlend=!!gl.getExtension('EXT_float_blend');
 const readiness=new Float32Array(32),ages=new Float32Array(32),minimum=new Float32Array(32);
 const infoData=new Float32Array(32*6*4),zeros=new Float32Array(4);
 const swap=a=>{const t=a[0];a[0]=a[1];a[1]=t;};
 function usable(){if(INK_OCCUPANCY_PROGRAMS.some(j=>programs[j.name]===null))broken=true;return !broken;}
 function ready(){return usable()&&INK_OCCUPANCY_PROGRAMS.every(j=>programs[j.name]);}
 function target(w,h,format,filter=gl.NEAREST){
  const texture=gl.createTexture(),fb=gl.createFramebuffer();gl.bindTexture(gl.TEXTURE_2D,texture);gl.texStorage2D(gl.TEXTURE_2D,1,format,w,h);
  for(const [p,v]of [[gl.TEXTURE_MIN_FILTER,filter],[gl.TEXTURE_MAG_FILTER,filter],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,p,v);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)broken=true;
  return {w,h,texture,fb};
 }
 function release(t){if(!t)return;gl.deleteTexture(t.texture);gl.deleteFramebuffer(t.fb);}
 function bindTexture(unit,texture,U,name){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(U[name],unit);}
 function base(p,out,textures={},uniforms){
  gl.bindFramebuffer(gl.FRAMEBUFFER,out.fb);gl.viewport(0,0,out.w,out.h);gl.useProgram(p.p);
  gl.uniform2f(p.U.uAtlasSize,layout.width,layout.height);
  let unit=0;for(const [key,texture]of Object.entries({uInfo:grid.info,uCapacity:grid.capacity.texture,uState:grid.state[0].texture,uIds:grid.ids,...textures}))bindTexture(unit++,texture,p.U,key);
  uniforms?.(p.U);return unit;
 }
 function pass(name,out,textures,uniforms){
  const p=programs['inkOcc'+name];if(!p)return;const units=base(p,out,textures,uniforms);gl.drawArrays(gl.TRIANGLES,0,3);
  for(let i=0;i<units;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,null);}gl.activeTexture(gl.TEXTURE0);
 }
 function info(){
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,grid.info);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,32,6,gl.RGBA,gl.FLOAT,infoData);gl.bindTexture(gl.TEXTURE_2D,null);
 }
 function disposeTransfer(){if(!transfer)return;for(const t of [transfer.offer,transfer.removal])release(t);transfer=null;}
 function dispose(){
  pending=null;
  disposeTransfer();if(grid){for(const t of [grid.capacity,...grid.state,grid.demand,grid.accepted,grid.partial,grid.partialMid,grid.stats,grid.queryTarget])release(t);for(const q of grid.queries)gl.deleteQuery(q);gl.deleteFramebuffer(grid.commitFB);gl.deleteTexture(grid.info);gl.deleteTexture(grid.ids);grid=null;}
  sites=null;layout=null;readiness.fill(0);ages.fill(0);minimum.fill(0);frames=0;
 }
 function prepare(next,phone=quality){
  if(!next||!ready())return false;if(grid&&sites===next&&quality===phone)return true;
  dispose();quality=phone;sites=next;layout=occupancyLayout(next.length,quality);
  const {width:W,height:H}=layout;
  const capacitySlots=[],byShape=new Map();let capacityCount=0;
  for(const slot of layout.slots){const s=next[slot.id],key=s.piece.type+':'+slot.n;let shared=byShape.get(key);if(!shared){shared={...slot,offset:capacityCount,site:s};capacityCount+=slot.count;byShape.set(key,shared);capacitySlots.push(shared);}slot.capacityOffset=shared.offset;}
  const capacityHeight=Math.max(1,Math.ceil(capacityCount/W));
  grid={capacity:target(W,capacityHeight,gl.RG16F),capacitySlots,state:[target(W,H,gl.RG16F),target(W,H,gl.RG16F)],
   demand:target(W,H,floatBlend?gl.R32F:gl.R16F),accepted:target(W,H,gl.R16F),partial:target(512,32,gl.RGBA32F),partialMid:target(16,32,gl.RGBA32F),stats:target(32,1,gl.RGBA32F),queryTarget:target(32,1,gl.RGBA8),info:gl.createTexture(),ids:gl.createTexture(),commitFB:gl.createFramebuffer(),queries:Array.from({length:32},()=>gl.createQuery())};
  infoData.fill(0);
  for(const [id,s]of next.entries()){
   const slot=layout.slots[id],type=s.piece.type,h=TALL[TYPES[type]];
   infoData.set([slot.offset,slot.n,h,Number(s.piece.black)],id*4);
   infoData.set([type,0,0,0],(32+id)*4);
   // A large projected inlet must not fill the featured cavity in one
   // frame. Normalize its uptake rather than revealing it with a timer.
   const intake=id===0?.025:id===1?.12:.6+.9*Math.max(0,Math.min(1,(s.formStart-.85)/.05));
   infoData.set([slot.capacityOffset,intake,0,0],(32*5+id)*4);
   for(let k=0;k<3;k++)infoData.set(s.nuclei.slice(3*k,3*k+3),(32*(k+2)+id)*4);
  }
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,grid.info);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,32,6);
  for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.NEAREST);
  const ids=new Uint8Array(Math.ceil(W*H/256));for(const slot of layout.slots)ids.fill(slot.id+1,slot.offset/256,Math.ceil((slot.offset+slot.count)/256));
  gl.bindTexture(gl.TEXTURE_2D,grid.ids);gl.texStorage2D(gl.TEXTURE_2D,1,gl.R8,ids.length,1);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,ids.length,1,gl.RED,gl.UNSIGNED_BYTE,ids);for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.NEAREST);
  const normalInfo=infoData.slice();infoData.fill(0);
  for(const [id,slot]of capacitySlots.entries()){const s=slot.site,h=TALL[TYPES[s.piece.type]];infoData.set([slot.offset,slot.n,h,Number(s.piece.black)],id*4);infoData.set([s.piece.type,0,0,0],(32+id)*4);for(let k=0;k<3;k++)infoData.set(s.nuclei.slice(3*k,3*k+3),(32*(k+2)+id)*4);}
  info();gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.disable(gl.SCISSOR_TEST);
  // Initialization is behind the loader. The actual board profiles define
  // cell capacities, so the knight's throat and crown retain their topology.
  pass('Capacity',grid.capacity,{},U=>{gl.uniform2f(U.uAtlasSize,W,capacityHeight);bindProfiles(U);});infoData.set(normalInfo);info();reset();
  const prime=programs.inkOccReady;base(prime,grid.queryTarget,{uStats:grid.stats.texture});gl.enable(gl.SCISSOR_TEST);
  for(let id=0;id<sites.length;id++){gl.scissor(id,0,1,1);gl.beginQuery(gl.ANY_SAMPLES_PASSED,grid.queries[id]);gl.drawArrays(gl.TRIANGLES,0,3);gl.endQuery(gl.ANY_SAMPLES_PASSED);}
  gl.disable(gl.SCISSOR_TEST);gl.bindFramebuffer(gl.FRAMEBUFFER,null);return usable();
 }
 function reset(){
  readiness.fill(0);ages.fill(0);minimum.fill(0);frames=0;
  pending=null;
  if(!grid)return;gl.disable(gl.SCISSOR_TEST);for(const t of [...grid.state,grid.demand,grid.accepted,grid.partial,grid.partialMid,grid.stats,transfer?.offer,transfer?.removal].filter(Boolean)){
   gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);gl.clearBufferfv(gl.COLOR,0,zeros);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 }
 function seed(P,meta,ledger){
  const ss=meta?.sites??sites;if(!prepare(ss))return false;
  const key=Math.max(0,Math.min(1,P/END))*(KEYS-1),lo=Math.floor(key),hi=Math.min(KEYS-1,lo+1);
  for(const [id,s]of sites.entries()){
   const growth=ledger?ledger[lo*sites.length+id]+(ledger[hi*sites.length+id]-ledger[lo*sites.length+id])*(key-lo):Math.max(0,Math.min(1,(P-s.birth)/s.duration));
   const age=growth>.999?1.1:Math.max(0,growth*.5);infoData.set([s.piece.type,fillRadius(s.piece.type,growth),growth,age],(32+id)*4);
   readiness[id]=growth;ages[id]=age;minimum[id]=growth>.999?1:0;
  }
  info();gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.disable(gl.SCISSOR_TEST);pass('Seed',grid.state[0]);pass('Seed',grid.state[1]);frames=0;
  if(floatBlend)pass('Render',grid.demand);
  pass('StatsPartial',grid.partial);pass('StatsMid',grid.partialMid,{uPartial:grid.partial.texture});pass('Stats',grid.stats,{uPartial:grid.partialMid.texture});
  pending=null;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);return true;
 }
 function poll(){
  if(!pending)return;
  // Bound driver IPC while keeping release latency below one short beat.
  for(let budget=0;budget<4&&pending;budget++){
   const index=pending.cursor,q=pending.queries[index];
   if(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))return;
   if(gl.getQueryParameter(q,gl.QUERY_RESULT)){
    const id=pending.ids[index];readiness[id]=1;ages[id]=1;minimum[id]=1;
   }
   pending.cursor++;
   if(pending.cursor===pending.queries.length)pending=null;
  }
 }
 function statsRead(P){
  pass('StatsPartial',grid.partial);pass('StatsMid',grid.partialMid,{uPartial:grid.partial.texture});pass('Stats',grid.stats,{uPartial:grid.partialMid.texture});
  if(pending)return;
  const ids=sites.map((site,id)=>id).filter(id=>P>=sites[id].formStart&&readiness[id]<.995).sort((a,b)=>sites[a].depart-sites[b].depart);
  if(!ids.length)return;
  const p=programs.inkOccReady,queries=[];base(p,grid.queryTarget,{uStats:grid.stats.texture});gl.enable(gl.SCISSOR_TEST);
  for(const id of ids){
   const q=grid.queries[id];queries.push(q);gl.scissor(id,0,1,1);
   gl.beginQuery(gl.ANY_SAMPLES_PASSED,q);gl.drawArrays(gl.TRIANGLES,0,3);gl.endQuery(gl.ANY_SAMPLES_PASSED);
  }
  gl.disable(gl.SCISSOR_TEST);pending={queries,ids,cursor:0};
 }
 function process({guide,source,w,h,sites:next,P=1.146,dt=1/60,massScale=OCCUPANCY.massScale}={}){
  if(!prepare(next??sites)||!guide||!source)return false;
  const long=256,k=long/Math.max(w,h),tw=Math.max(8,Math.round(w*k)),th=Math.max(8,Math.round(h*k));
  if(!transfer||transfer.w!==tw||transfer.h!==th){disposeTransfer();transfer={w:tw,h:th,offer:target(tw,th,gl.R16F),removal:target(tw,th,gl.RG16F)};}
  dt=Math.min(1/20,Math.max(0,dt));const rate=1-Math.exp(-OCCUPANCY.rate*dt);
  gl.disable(gl.BLEND);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST);
  const uniforms=U=>{gl.uniform2f(U.uTransferSize,tw,th);gl.uniform1f(U.uOfferRate,rate);};
  pass('Offer',transfer.offer,{uSource:source,uEntry:guide},uniforms);
  gl.bindFramebuffer(gl.FRAMEBUFFER,grid.demand.fb);gl.clearBufferfv(gl.COLOR,0,zeros);
  const splat=programs.inkOccSplat;const units=base(splat,grid.demand,{uEntry:guide,uOffer:transfer.offer.texture},U=>{uniforms(U);gl.uniform1f(U.uMassScale,massScale*w*h/(Math.min(w,h)**2*tw*th));});
  gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE);gl.drawArrays(gl.POINTS,0,tw*th*8);gl.disable(gl.BLEND);
  for(let i=0;i<units;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,null);}gl.activeTexture(gl.TEXTURE0);
  // The two attachments commit capacity and its accepted fraction together.
  gl.bindFramebuffer(gl.FRAMEBUFFER,grid.commitFB);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,grid.state[1].texture,0);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT1,gl.TEXTURE_2D,grid.accepted.texture,0);gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
  pass('Commit',{w:layout.width,h:layout.height,fb:grid.commitFB},{uDemand:grid.demand.texture});swap(grid.state);
  pass('Removal',transfer.removal,{uEntry:guide,uOffer:transfer.offer.texture,uAccepted:grid.accepted.texture},uniforms);
  // Capillary communication includes unresolved connected microchannels.
  // Longer links check every intervening cavity cell; diagonal links keep
  // a narrow carved neck connected at this deliberately small voxel grid.
  for(const stride of [1,4,-1]){pass('Wet',grid.state[1],{},U=>{gl.uniform1f(U.uDt,dt/3);gl.uniform1i(U.uWettingStride,stride);});swap(grid.state);}
  if((frames++%8)===0)statsRead(P);if(floatBlend)pass('Render',grid.demand);gl.bindFramebuffer(gl.FRAMEBUFFER,null);return {removal:transfer.removal.texture,fraction:true};
 }
 function bind(U,id){
  const slot=layout?.slots[id];gl.uniform1i(U.uPieceId,id+1);gl.uniform1i(U.uOccEnabled,Number(!!grid&&usable()));
  gl.uniform1i(U.uOccFull,Number(readiness[id]>.995&&minimum[id]>.975&&ages[id]>.8));
  gl.uniform1f(U.uOccFill,readiness[id]);gl.uniform1f(U.uOccInletWidth,id===0?.04:.085);gl.uniform1i(U.uHasOccStats,Number(!!grid));gl.uniform1i(U.uUsePackedVolume,Number(!!grid&&floatBlend));
  // Active sampler types must retain distinct units even when a branch is
  // disabled: WebGL validates them before evaluating the fallback shader.
  bindTexture(13,grid?.demand.texture??null,U,'uOccRenderTexture');
  bindTexture(12,grid?.stats.texture??null,U,'uOccStats');
  bindTexture(8,grid?.state[0].texture??null,U,'uOccupancy');bindTexture(9,grid?.capacity.texture??null,U,'uOccCapacity');
  if(!grid||!slot){gl.activeTexture(gl.TEXTURE0);return;}
  gl.uniform4f(U.uOccFrame,slot.offset,slot.n,layout.width,slot.capacityOffset);gl.activeTexture(gl.TEXTURE0);
 }
 function measure(){
  if(!grid)return null;gl.bindFramebuffer(gl.FRAMEBUFFER,grid.stats.fb);const data=new Float32Array(128);gl.readPixels(0,0,32,1,gl.RGBA,gl.FLOAT,data);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  return {filled:Array.from({length:sites.length},(_,i)=>data[4*i]),ages:Array.from({length:sites.length},(_,i)=>data[4*i+1]),minimum:Array.from({length:sites.length},(_,i)=>data[4*i+2])};
 }
 function inspect(){
  if(!grid)return null;const read=t=>{gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);const a=new Float32Array(t.w*t.h*4);gl.readPixels(0,0,t.w,t.h,gl.RGBA,gl.FLOAT,a);return a;};
  const state=read(grid.state[0]),capacity=read(grid.capacity);gl.bindFramebuffer(gl.FRAMEBUFFER,null);return {...layout,state,capacity,capacityWidth:grid.capacity.w,capacityHeight:grid.capacity.h,capacitySlots:grid.capacitySlots,readiness:Array.from(readiness),ages:Array.from(ages)};
 }
 const bytes=()=>grid?layout.width*layout.height*(8+(floatBlend?4:2)+2)+grid.capacity.w*grid.capacity.h*4+Math.ceil(layout.width*layout.height/256)+(512+16)*32*16+32*20+infoData.byteLength+(transfer?transfer.w*transfer.h*6:0):0;
 return {prepare,process,bind,seed,reset,dispose,inspect,ready,poll,measure,descriptor:id=>layout?.slots[id],complete:id=>readiness[id]>.995&&minimum[id]>.975&&ages[id]>.8,
  readiness,ages,get usable(){return usable();},get texture(){return grid?.state[0].texture??null;},get capacity(){return grid?.capacity.texture??null;},get removal(){return transfer?.removal.texture??null;},
  get version(){return Math.floor(frames/8);},
  get bytes(){return bytes();},get stats(){return {ready:ready(),frames,bytes:bytes(),completed:Array.from(readiness,(x,id)=>x>.995&&minimum[id]>.975&&ages[id]>.8),floatBlend};}};
}
