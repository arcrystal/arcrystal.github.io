import { createBanks } from './ink-banks.js';
import { BANK_VS,BANK_FS } from './glsl/ink-banks.js';
import { ENTRAINMENT_VS, ENTRAINMENT_FS } from './glsl/ink-entrainment.js';
import { swimCamera, jetCamera, swimPoses } from './ink-swim.js';
import { inkLens } from './ink-assembly.js';
import { pigmentBounds, densityBounds } from './ink-material-bounds.js';
import { cloudContacts } from './ink-cloud-contact.js';
import { SCULPTURE_PERIOD } from './ink-material-clock.js';
import { headKernelSampling, CLOUD_GATHER_START,CLOUD_GATHER_END,CLOUD_SPLIT_END,CLOUD_DRAW_IN,inkHeadCells,INK_HEAD_MOMENT_BINS} from './ink-material-config.js';
import { VERTEX } from './glsl/index.js';
import { INK_MATERIAL_SPLAT_VS, INK_MATERIAL_SPLAT_FS, INK_MATERIAL_BODY_VS, INK_MATERIAL_BODY_FS, INK_MATERIAL_FIGURE_VS, INK_MATERIAL_FIGURE_FS, INK_MATERIAL_COMPOSITE_FS, HEAD_KERNEL_FIELDS, INK_MATERIAL_HEAD_KERNEL_VS, INK_MATERIAL_HEAD_KERNEL_FS, INK_MATERIAL_HEAD_DEPOSIT_VS, INK_MATERIAL_HEAD_DEPOSIT_FS, INK_MATERIAL_SHEET_VS, INK_MATERIAL_CURRENT_VS, INK_MATERIAL_CURRENT_FS, INK_MATERIAL_HEAD_PHASE_VS, INK_MATERIAL_HEAD_PHASE_FS, INK_MATERIAL_HEAD_PHASE_SUM_FS, INK_MATERIAL_PACKET_VS, INK_MATERIAL_PACKET_FS, INK_MATERIAL_HEAD_MASK_VS, INK_MATERIAL_HEAD_MASK_FS, INK_MATERIAL_BODY_BOUNDS_VS, INK_MATERIAL_BODY_BOUNDS_FS } from './glsl/ink-material.js';
import { smooth, tankCamera, PLUMES, PRECIPITATION } from './ink-tank.js';
import { TILE_RESERVE, plumeTileFraction } from './ink-tiles-plan.js';
import { carrierToTank, intakeFrame, materialPoses } from './ink-material-sampling.js';
import { TALL,TYPES } from './staunton.js';
import { INK_MATERIAL_HEAD_VS } from './glsl/ink-material-head.js';
import { INK_CLOUD_VOLUME_FS, cloudSourceLookup } from './glsl/ink-mushroom.js';
import { INK_TENDRIL_VS, INK_TENDRIL_FS, TENDRIL_VERTICES, TENDRIL_COUNT, INTAKE_COUNT, FEED_FILMS, FEED_CURLS } from './glsl/ink-tendrils.js';
import { INK_MATERIAL_HEAD_FS } from './glsl/ink-material-head-light.js';
import { INK_WATER_SHADOW_FS } from './glsl/ink-material-light.js';
import { INK_MATERIAL_SHEET_FS } from './glsl/ink-material-sheet-light.js';
import { MIST_GATHER_START,MIST_GATHER_END } from './ink-material-membrane.js';
import { createMembraneQuadrature } from './ink-material-transfer.js';
import { inkFineDisplay, inkMaterialLayout } from './ink-material-layout.js';
import { makeInkEddies } from './ink-material-eddies.js';
import { makeInkStudy } from './ink-material-folds.js';

const sibling=relative=>import.meta.resolve?import.meta.resolve(relative):new URL(relative,import.meta.url).href;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function createInkMaterial(gl,coarse=false){
 let failed=!gl.getExtension('EXT_color_buffer_float'),disposed=false,worker=null,meta=null,ledger=null,massBook=null,tileBook=null;
 let externalBudget=0,aspect=0,mobile=false,configuredHeadCells=0,records=[],received=0,done=false,warmed=false,targets=null,referenceReady=false,bodySettled=false,bodyHadMaterial=false,currentFrameReady=false,poses=[];
 let headFrameTexture=null,quadratureTexture=null,quadratureBytes=0,headFrames=null,headCount=0,sheetCount=0,sheetOffset=0,nodeBytes=0,headFrameBytes=0,headStart=1,headsEmpty=true,headVolumeActive=false;
 let nodeTexture=null,siteTexture=null,keyTexture=null,keyBase=-99,bytes=0,lastSample=0,version=0,massCurves=[],diagnostics=null,keyPadding=null,prepProgress=0;
 let view=tankCamera(0),contactAspect=0,contactField=null;
 const freeScale=new Float32Array(PLUMES.length).fill(1),piecePigmentLeft=new Float64Array(PLUMES.length);
 const cloudIntakes=new Float32Array(PLUMES.length*8);
 const siteData=new Float32Array(32*2*4);
 let intakeRest=0;
 const sourcesByDepth=new Float32Array(32*4),collectorFolds=new Float32Array(32*4);
 const collectors=new Float32Array(32*4);
 const plyPose=new Float32Array(32*4),plyView=new Float32Array(32*3);
 const intakeFolds=new Float32Array(32*4),growth=new Float32Array(32*2);
 const bodyTimes=new Float32Array(32),programs={},zero=new Float32Array(4),boundsEmpty=new Float32Array(4).fill(65504);
 const vao=gl.createVertexArray(),textureLimit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
 let compactDisplay=false,pigmentOnly=false,layersOccupied=false;
 let eddies=null,folds=null,foldImage=null;
 const headCellsFor=phone=>inkHeadCells(phone,textureLimit);
 // Compiling the volume and its optical passes can outlast a loading frame.
 // Keep at most two links in flight, and reflect one completed program per
 // prepare call. Drivers without parallel completion get one link per turn.
 const parallel=gl.getExtension('KHR_parallel_shader_compile'),pending=[];
 const banks=createBanks();
 const sources=[
  ['bank',BANK_VS,BANK_FS],
  ['splat',INK_MATERIAL_SPLAT_VS,INK_MATERIAL_SPLAT_FS],
  ['body',INK_MATERIAL_BODY_VS,INK_MATERIAL_BODY_FS],
  ['figure',INK_MATERIAL_FIGURE_VS,INK_MATERIAL_FIGURE_FS],
  ['entrainment',ENTRAINMENT_VS,ENTRAINMENT_FS],
  ['composite',VERTEX,INK_MATERIAL_COMPOSITE_FS],
  ['waterShadow',VERTEX,INK_WATER_SHADOW_FS],
  ['headDeposit',INK_MATERIAL_HEAD_DEPOSIT_VS,INK_MATERIAL_HEAD_DEPOSIT_FS],
  ['headKernel',INK_MATERIAL_HEAD_KERNEL_VS,INK_MATERIAL_HEAD_KERNEL_FS,HEAD_KERNEL_FIELDS],
  ['cloudVolume',VERTEX,INK_CLOUD_VOLUME_FS],
  ['headLight',INK_MATERIAL_HEAD_VS,INK_MATERIAL_HEAD_FS],
  ['tendril',INK_TENDRIL_VS,INK_TENDRIL_FS],
  ['sheet',INK_MATERIAL_SHEET_VS,INK_MATERIAL_SHEET_FS],
  ['current',INK_MATERIAL_CURRENT_VS,INK_MATERIAL_CURRENT_FS],
  ['headPhase',INK_MATERIAL_HEAD_PHASE_VS,INK_MATERIAL_HEAD_PHASE_FS],
  ['headPhaseSum',VERTEX,INK_MATERIAL_HEAD_PHASE_SUM_FS],
  ['packet',INK_MATERIAL_PACKET_VS,INK_MATERIAL_PACKET_FS],
  ['headMask',INK_MATERIAL_HEAD_MASK_VS,INK_MATERIAL_HEAD_MASK_FS],
  ['bodyBounds',INK_MATERIAL_BODY_BOUNDS_VS,INK_MATERIAL_BODY_BOUNDS_FS],
 ];
 let nextProgram=0,programsReady=false;
 function releaseLink(link){
  for(const shader of link.shaders)gl.deleteShader(shader);
  if(link.p)gl.deleteProgram(link.p);
 }
 function startLink([name,vs,fs,feedback]){
  const link={name,p:gl.createProgram(),shaders:[]};
  pending.push(link);
  if(!link.p)return false;
  for(const [kind,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
   const shader=gl.createShader(kind);
   if(!shader)return false;
   link.shaders.push(shader);
   gl.shaderSource(shader,source);gl.compileShader(shader);gl.attachShader(link.p,shader);
  }
  if(feedback)gl.transformFeedbackVaryings(link.p,feedback,gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(link.p);
  return true;
 }
 function preparePrograms(){
  if(nextProgram<sources.length&&pending.length<(parallel?2:1)){
   if(!startLink(sources[nextProgram++])){failed=!gl.isContextLost();return;}
  }
  const link=pending[0];
  if(gl.isContextLost()||(parallel&&!gl.getProgramParameter(link.p,parallel.COMPLETION_STATUS_KHR)))return;
  if(!gl.getProgramParameter(link.p,gl.LINK_STATUS)){
   if(!gl.isContextLost()){
    console.warn(`Ink material ${link.name}:`,...link.shaders.map(s=>gl.getShaderInfoLog(s)),gl.getProgramInfoLog(link.p));
    failed=true;
   }
   return;
  }
  const U={},count=gl.getProgramParameter(link.p,gl.ACTIVE_UNIFORMS);
  for(let i=0;i<count;i++){
   const uniform=gl.getActiveUniform(link.p,i);
   if(!uniform){failed=!gl.isContextLost();return;}
   const key=uniform.name.replace(/\[0\]$/,'');
   U[key]=gl.getUniformLocation(link.p,key);
  }
  if(gl.isContextLost())return;
  programs[link.name]={p:link.p,U};link.p=null;
  releaseLink(pending.shift());
  programsReady=nextProgram===sources.length&&!pending.length;
 }
 function params(type,filter=gl.NEAREST){for(const [k,v]of [[gl.TEXTURE_MIN_FILTER,filter],[gl.TEXTURE_MAG_FILTER,filter],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(type,k,v);}
 function tex2(w,h,format,data=null,type=gl.FLOAT,channels=gl.RGBA){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,format,w,h);params(gl.TEXTURE_2D);if(data)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,w,h,channels,type,data);return t;}
 function target(w,h,format=gl.RGBA8,count=1,depth=false,optional=false,chart=false){
  const fb=gl.createFramebuffer(),textures=[];gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  for(let i=0;i<count;i++){const t=tex2(w,h,chart&&i===2?gl.RGBA16F:format);gl.bindTexture(gl.TEXTURE_2D,t);params(gl.TEXTURE_2D,format===gl.RGBA32F?gl.NEAREST:gl.LINEAR);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t,0);textures.push(t);}
  gl.drawBuffers(textures.map((_,i)=>gl.COLOR_ATTACHMENT0+i));let depthTexture=null;
  if(depth){depthTexture=tex2(w,h,gl.DEPTH_COMPONENT24);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depthTexture,0);}
  const result={w,h,fb,textures,depthTexture};
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
   if(optional){release(result);return null;}
   failed=true;
  }
  return result;
 }
 function release(t){if(!t)return;gl.deleteFramebuffer(t.fb);for(const x of t.textures??[])gl.deleteTexture(x);if(t.depthTexture)gl.deleteTexture(t.depthTexture);}
 function clear(t){gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);gl.viewport(0,0,t.w,t.h);for(let i=0;i<t.textures.length;i++)gl.clearBufferfv(gl.COLOR,i,zero);if(t.depthTexture){gl.clearDepth(1);gl.clear(gl.DEPTH_BUFFER_BIT);}}
 function releaseTargets(){if(!targets)return;for(const name of ['body','bodyBounds','reference','heads','capLit','headMask','headPhase','headPhaseParts','current','packets','figures','waterShadow','composite'])release(targets[name]);gl.deleteVertexArray(targets.kernelVao);gl.deleteBuffer(targets.kernels);gl.deleteBuffer(targets.corners);gl.deleteBuffer(targets.sheetIndices);gl.deleteTexture(targets.density);targets.layerFB.forEach(f=>gl.deleteFramebuffer(f));targets=null;referenceReady=false;bodySettled=false;bodyHadMaterial=false;currentFrameReady=false;}
 function cancel(){bytes=0;poses=[];headFrames=null;configuredHeadCells=0;headCount=sheetCount=sheetOffset=nodeBytes=headFrameBytes=quadratureBytes=0;worker?.terminate();worker=null;records=[];prepProgress=0;meta=ledger=massBook=tileBook=null;massCurves=[];diagnostics=null;keyPadding=null;done=warmed=false;received=0;keyBase=-99;referenceReady=false;for(const t of [nodeTexture,siteTexture,keyTexture,headFrameTexture,quadratureTexture])if(t)gl.deleteTexture(t);nodeTexture=siteTexture=keyTexture=headFrameTexture=quadratureTexture=null;releaseTargets();}
 function metadata(next){
  meta=next;version++;const n=next.count,heads=[],sheets=[];
  for(let i=0;i<n;i++){if(next.nodeData[i*16+14]<0)sheets.push(i);else if(next.nodeData[i*16+14]===i&&next.nodeData[i*16+15]===i)heads.push(i);}
  sheets.sort((a,b)=>PRECIPITATION[next.nodeData[a*16+3]].z-PRECIPITATION[next.nodeData[b*16+3]].z);
  headCount=heads.length;sheetCount=sheets.length;sheetOffset=n*4+headCount;
  headStart=Math.min(...heads.concat(sheets).map(id=>next.nodeData[id*16+8]));const rows=Math.ceil((n*4+headCount+sheetCount)/256),nodes=new Float32Array(256*rows*4);nodes.set(next.nodeData);
  const sourceOrdinals=new Uint16Array(next.plumeCount);
  heads.forEach((id,i)=>{
   const at=(n*4+i)*4,source=next.nodeData[id*16+3]%next.plumeCount;
   nodes[at]=id;nodes[at+1]=sourceOrdinals[source]++%INK_HEAD_MOMENT_BINS;
  });
  sheets.forEach((id,i)=>nodes[(sheetOffset+i)*4]=id);nodeBytes=nodes.byteLength;nodeTexture=tex2(256,rows,gl.RGBA32F,nodes);
  siteTexture=tex2(32,2,gl.RGBA32F);intakeRest=0;
  const quadrature=createMembraneQuadrature(next.nodeData);quadratureBytes=quadrature.data.byteLength;quadratureTexture=tex2(quadrature.width,2,gl.RGBA32F,quadrature.data);
  keyPadding=new Uint16Array(256*Math.ceil(n*2/256)*4);keyTexture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D_ARRAY,keyTexture);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,gl.RGBA16UI,256,Math.ceil(n*2/256),4);params(gl.TEXTURE_2D_ARRAY);
 }
 function updateIntakes(){
  // The texture is constant during the free plunge and again once the
  // last figure sets. Upload the boundary pose only once in either direction.
  const rest=bodyTimes.every((t,i)=>t>=meta.sites[i].depart)?1:
    bodyTimes.every((t,i)=>t<=meta.sites[i].wake.start)?-1:0;
  if(rest&&rest===intakeRest)return;
  intakeRest=rest;
  // Keep branch identity through the banks. Re-sorting by screen height
  // while the lobes turn in depth would exchange two streams in one frame.
  meta.sites.forEach((site,i)=>{
   const s=intakeFrame(site,bodyTimes[i]);
   siteData.set([s.x,s.y,s.z,s.size],i*4);
   siteData.set([TALL[TYPES[s.piece.type]],s.piece.spin+s.turn,.45*s.turn,s.formStart],128+i*4);
   cloudIntakes.set([...carrierToTank(s.x,s.y,s.z,aspect),s.formStart],8*s.plume+(s.wake.upper?0:4));
  });
  gl.bindTexture(gl.TEXTURE_2D,siteTexture);
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,32,2,gl.RGBA,gl.FLOAT,siteData);
 }
 function uploadHeadFrames(data){
  headFrames=data;const count=meta.plumeCount,width=count*2,rows=meta.keys+1,padded=new Float32Array(width*rows*4);padded.set(data);
  const order=Array.from({length:count},(_,i)=>i).sort((a,b)=>data[a*8+2]-data[b*8+2]);
  for(let i=0;i<count;i++){const at=meta.keys*count*8+i*8;padded[at]=order[i];padded[at+1]=(1+TILE_RESERVE)*meta.plumeMass[i]*meta.plumeHeadFractions[i];padded[at+2]=meta.plumeHits[i];padded[at+3]=(meta.headFrameOwners?.[i]??-1)+1;}
  headFrameBytes=padded.byteLength;if(targets)bytes+=headFrameBytes;headFrameTexture=tex2(width,rows,gl.RGBA32F,padded);
 }
 // Adjacent triangles share the same bicubic chart evaluations. An indexed
 // grid evaluates each material vertex once per cell while preserving the
 // winding, triangle order and positions of the original tessellation.
 function sheetIndexBuffer(divisions){
  const indices=[];
  for(let y=0;y<divisions;y++)for(let x=0;x<divisions;x++){
   const lower=y*(divisions+1)+x,upper=lower+divisions+1;
   indices.push(lower,lower+1,upper,upper,lower+1,upper+1);
  }
  const buffer=gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,Uint8Array.from(indices),gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return buffer;
 }
 // Seven vec4s per moving parcel, shared by every XY quad in its Z stack.
 // WebGL requires an active, undivided vertex stream for instanced draws.
 function kernelGeometry(slices){
  const kernelVao=gl.createVertexArray(),kernels=gl.createBuffer(),corners=gl.createBuffer();
  const stride=HEAD_KERNEL_FIELDS.length*16;
  gl.bindVertexArray(kernelVao);gl.bindBuffer(gl.ARRAY_BUFFER,kernels);
  gl.bufferData(gl.ARRAY_BUFFER,Math.max(1,headCount)*stride,gl.DYNAMIC_COPY);
  for(let i=0;i<HEAD_KERNEL_FIELDS.length;i++){
   gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,stride,i*16);gl.vertexAttribDivisor(i,slices);
  }
  const at=HEAD_KERNEL_FIELDS.length;
  gl.bindBuffer(gl.ARRAY_BUFFER,corners);gl.bufferData(gl.ARRAY_BUFFER,Uint8Array.of(0,1,2,3),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,1,gl.UNSIGNED_BYTE,false,0,0);
  gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,null);
  return {kernelVao,kernels,corners};
 }
 function resize(w,h,localCaps=targets?.layout.localCaps??true){
  const displayDpr=!compactDisplay&&inkFineDisplay(mobile,textureLimit,globalThis.navigator?.deviceMemory)
   ?Math.min(gl.drawingBufferWidth/w,gl.drawingBufferHeight/h):0;
  let layout;
  try{layout=inkMaterialLayout({w,h,dpr:globalThis.devicePixelRatio||1,displayDpr,mobile,localCaps,textureLimit,count:meta.count,headCount,sheetCount,headCells:meta.headCells??configuredHeadCells,keys:meta.keys,plumeCount:meta.plumeCount,quadratureBytes,externalBytes:externalBudget});}
  catch(error){console.warn('Ink material allocation:',error.message);failed=true;cancel();return false;}
  const {dw,dh,fw,fh,cw,ch,layers,n,aw,ah,headN,headW,headH,maskN}=layout;
  const sameFields=targets&&targets.dw===dw&&targets.dh===dh&&targets.waterShadow.w===layout.shadowW&&targets.waterShadow.h===layout.shadowH;
  const sameFigures=targets?.figures?.w===fw&&targets.figures.h===fh;
  const sameOutput=targets?.composite?.w===cw&&targets.composite.h===layout.ch&&targets.composite.textures.length===(layout.chart?3:2);
  if(sameFields&&sameFigures&&sameOutput&&Boolean(targets.capLit)===localCaps){targets.layout=layout;return true;}
  // Trade the finished cloud atlas for the receiver's color and depth.
  // Release first in either direction; keep the baked fields and history.
  if(sameFields){
   if(!sameOutput){release(targets.composite);targets.composite=null;}
   if(!sameFigures){release(targets.figures);targets.figures=null;}
   if(!localCaps){release(targets.capLit);targets.capLit=null;}
  }else{
   releaseTargets();headsEmpty=true;layersOccupied=false;
   const density=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D_ARRAY,density);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,gl.RGBA16F,dw,dh,layers);params(gl.TEXTURE_2D_ARRAY,gl.LINEAR);
   const layerFB=[];for(let i=0;i<layers;i++){const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,density,0,i);layerFB.push(f);}
   targets={layout,sheetIndices:sheetIndexBuffer(layout.sheetDivisions),dw,dh,layers,n,aw,ah,headN,headW,headH,maskN,density,layerFB,waterShadow:target(layout.shadowW,layout.shadowH,gl.R8),heads:target(headW,headH,gl.R16F),headMask:target(meta.plumeCount*maskN,maskN,gl.RG8),headPhase:target(meta.plumeCount,1,gl.RG16F),headPhaseParts:target(meta.plumeCount,INK_HEAD_MOMENT_BINS,gl.RG16F),current:target(256,layout.currentRows,gl.RGBA32F),packets:target(256,layout.packetRows,gl.RGBA32F),body:target(aw,ah,gl.RG16F),bodyBounds:target(32,1,gl.RGBA16F,2),reference:target(aw,ah,gl.RG16F),figures:null,composite:null,capLit:null,...kernelGeometry(headN)};
   for(const name of ['body','bodyBounds','reference','heads','headMask','headPhase','headPhaseParts','current','packets','waterShadow'])clear(targets[name]);
  }
  if(localCaps&&!targets.capLit){
   targets.capLit=target(layout.capW,Math.floor(layout.capH/2),gl.RGBA16F);
   clear(targets.capLit);
  }
  if(!targets.figures){targets.figures=target(fw,fh,gl.RGBA8,1,true);clear(targets.figures);}
  if(!targets.composite){
   targets.composite=target(cw,layout.ch,gl.RGBA8,layout.chart?3:2,false,layout.chart||layout.displayBytes>0,layout.chart);
   if(!targets.composite){
    if(gl.isContextLost())return false;
    compactDisplay=true;
    return resize(w,h,localCaps);
   }
   clear(targets.composite);
  }
  targets.layout=layout;
  bytes=layout.materialBytes-layout.frameBytes+headFrameBytes;return !failed;
 }
 function prepare(w,h,board,externalBytes=0){
  externalBudget=Math.max(0,externalBytes);
  if(disposed||failed||gl.isContextLost())return false;
  if(!programsReady)preparePrograms();
  if(failed||gl.isContextLost())return false;
  const phone=coarse||w<700,a=w/h,headCells=headCellsFor(phone);
  // These shareable material coordinates survive an aspect-ratio rebake.
  // Prepare them behind the same loading screen as the volume history.
  if(!eddies){
   eddies=makeInkEddies(gl);
   foldImage=new Image();
   foldImage.src=sibling('./data/ink-folds.webp');
  }
  if(foldImage?.complete){folds=makeInkStudy(gl,foldImage);foldImage=null;}
  if(!meta&&!worker||phone!==mobile||Math.abs(a-aspect)>1e-6||configuredHeadCells!==headCells){
   cancel();aspect=a;mobile=phone;configuredHeadCells=headCells;let job;try{job=new Worker(sibling('./ink-material-worker.js'),{type:'module'});}catch(error){failed=true;return false;}worker=job;
   job.onmessage=({data})=>{if(worker!==job||disposed||gl.isContextLost())return;if(data.failed){console.warn(data.error);failed=true;job.terminate();worker=null;return;}if(Number.isFinite(data.preparing))prepProgress=clamp(data.preparing,0,1);if(data.meta)metadata(data.meta);if(data.records){records[data.key]=data.records;received++;}if(data.done){uploadHeadFrames(data.headFrames);ledger=data.ledger;meta.ledger=ledger;meta.tileDonors=data.tileDonors;massBook=data.massBook;tileBook=data.tileBook;diagnostics=data.diagnostics??null;meta.diagnostics=diagnostics;massCurves=Array.from({length:32},(_,i)=>({times:meta.times,values:Float32Array.from({length:meta.keys},(_,k)=>ledger[k*32+i])}));version++;done=true;job.terminate();worker=null;}};
   job.onerror=e=>{if(worker!==job||disposed||gl.isContextLost())return;console.warn('Ink material preparation:',e.message);failed=true;job.terminate();worker=null;};job.postMessage({aspect:a,mobile:phone,headCells,planner:sibling('./ink-material-plan.js'),cache:sibling('./worker-cache.js')});
  }
  if(!programsReady)return false;
  if(meta&&!resize(w,h))return false;
  if(done&&received===meta.keys&&board?.ready()&&folds&&!warmed){bodyTimes.fill(meta.end);updateIntakes();uploadKeys(meta.keys-2);drawBodies(meta.end,true);warmed=true;}
  return ready();
 }
 function bind(unit,type,texture,U,name){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(type,texture);gl.uniform1i(U[name],unit);}
 function bindSmoke(U,state){
  bind(11,gl.TEXTURE_3D,eddies,U,'uInkEddies');
  bind(12,gl.TEXTURE_2D,folds,U,'uInkFolds');
  gl.uniform1f(U.uJetDrift,state.heldSeconds??0);
 }
 function uploadKeys(key){
  const base=clamp(key-1,0,meta.keys-4);if(base===keyBase)return;
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D_ARRAY,keyTexture);const rows=Math.ceil(meta.count*2/256),size=256*rows*4;
  // Retain overlapping history layers on forward and backward seeks.
  for(let k=base;k<base+4;k++){
   if(k>=keyBase&&k<keyBase+4)continue;
   const source=records[k];if(!source)return;
   let data=source;
   if(data.length!==size){keyPadding.set(source);data=keyPadding;}
   gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,k&3,256,rows,1,gl.RGBA_INTEGER,gl.UNSIGNED_SHORT,data);
  }
  keyBase=base;
 }
 function nodeUniforms(p,P){
  gl.useProgram(p.p);const U=p.U;bind(0,gl.TEXTURE_2D_ARRAY,keyTexture,U,'uKeys');bind(1,gl.TEXTURE_2D,nodeTexture,U,'uNodes');bind(2,gl.TEXTURE_2D,siteTexture,U,'uSites');bind(3,gl.TEXTURE_2D,headFrameTexture,U,'uHeadFrames');bind(8,gl.TEXTURE_2D,targets.headPhase.textures[0],U,'uHeadPhase');bind(7,gl.TEXTURE_2D,targets.current.textures[0],U,'uCurrent');gl.uniform1fv(U.uFreeScale,freeScale);gl.uniform1i(U.uUseCurrent,currentFrameReady?1:0);gl.uniform1i(U.uHeadCells,targets.headN);gl.uniform1f(U.uHeadSampling,headKernelSampling(mobile,targets.headN));
  gl.uniform3fv(U.uBoundsMin,meta.boundsMin);gl.uniform3fv(U.uBoundsMax,meta.boundsMax);gl.uniform1f(U.uTangentScale,meta.tangentScale);gl.uniform1f(U.uEnd,meta.end);gl.uniform1f(U.uProgress,P);gl.uniform1f(U.uMaterialP,lastSample);gl.uniform1f(U.uAspect,aspect);gl.uniform1i(U.uBaseKey,keyBase);gl.uniform1i(U.uCount,meta.count);gl.uniform1i(U.uKeyCount,meta.keys);gl.uniform1fv(U.uBodyTimes,bodyTimes);gl.uniform4fv(U.uCam,view);
 }
 function drawBodies(P,reference=false,usePackets=false,settled=false){
  const p=programs.body,t=reference?targets.reference:targets.body;gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST);clear(t);nodeUniforms(p,P);const U=p.U;
  gl.uniform1i(U.uSettled,4);gl.bindVertexArray(vao);
  if(settled&&referenceReady){
   // Full attachment has phase one. Its density and phase moment are both
   // the immutable reference field, already deposited on this exact grid.
   gl.uniform1i(U.uBodyMode,4);bind(4,gl.TEXTURE_2D,targets.reference.textures[0],U,'uSettled');
   gl.disable(gl.BLEND);gl.drawArrays(gl.TRIANGLES,0,3);return;
  }
  gl.uniform1i(U.uCells,targets.n);gl.uniform1i(U.uAtlasWidth,targets.aw);gl.uniform1i(U.uAtlasHeight,targets.ah);gl.uniform1i(U.uReference,reference?1:0);gl.uniform1i(U.uUseCurrent,usePackets?1:0);gl.uniform1i(U.uBodyMode,settled?3:usePackets?1:0);gl.uniform1i(U.uSheetOffset,sheetOffset);bind(4,gl.TEXTURE_2D,targets.packets.textures[0],U,'uPackets');bind(7,gl.TEXTURE_2D,targets.current.textures[0],U,'uCurrent');
  gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,meta.count*4);
  if(usePackets){gl.uniform1i(U.uBodyMode,2);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,sheetCount*4*4);}
  gl.disable(gl.BLEND);
  if(reference)referenceReady=true;
 }
 function clearBodyBounds(){
  const t=targets.bodyBounds;gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);gl.viewport(0,0,t.w,t.h);
  gl.clearBufferfv(gl.COLOR,0,boundsEmpty);gl.clearBufferfv(gl.COLOR,1,boundsEmpty);
 }
 function drawBodyBounds(P,usePackets,settled){
  const p=programs.bodyBounds;gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST);clearBodyBounds();nodeUniforms(p,P);const U=p.U;
  gl.uniform1i(U.uCells,targets.n);gl.uniform1i(U.uUseCurrent,usePackets?1:0);gl.uniform1i(U.uBodyMode,settled?3:usePackets?1:0);gl.uniform1i(U.uSheetOffset,sheetOffset);bind(4,gl.TEXTURE_2D,targets.packets.textures[0],U,'uPackets');
  gl.enable(gl.BLEND);gl.blendEquation(gl.MIN);gl.blendFunc(gl.ONE,gl.ONE);gl.drawArrays(gl.POINTS,0,meta.count);
  if(usePackets){gl.uniform1i(U.uBodyMode,2);gl.drawArrays(gl.POINTS,0,sheetCount*4);}
  gl.disable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);
 }
 function drawPackets(P){
  const p=programs.packet;clear(targets.packets);nodeUniforms(p,P);const U=p.U;
  bind(7,gl.TEXTURE_2D,targets.current.textures[0],U,'uCurrent');bind(9,gl.TEXTURE_2D,quadratureTexture,U,'uQuadrature');
  gl.uniform1i(U.uSheetOffset,sheetOffset);gl.uniform1i(U.uSheetCount,sheetCount);gl.uniform1i(U.uCells,targets.n);gl.drawArrays(gl.POINTS,0,sheetCount*4);
 }
 function drawHeadPhase(P){
  const p=programs.headPhase;gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST);clear(targets.headPhaseParts);nodeUniforms(p,P);
  gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE);gl.drawArrays(gl.POINTS,0,headCount);gl.disable(gl.BLEND);
  clear(targets.headPhase);const sum=programs.headPhaseSum;gl.useProgram(sum.p);bind(0,gl.TEXTURE_2D,targets.headPhaseParts.textures[0],sum.U,'uMoments');gl.drawArrays(gl.TRIANGLES,0,3);
 }
 function drawHeadMask(P,swim){
  const p=programs.headMask;gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST);clear(targets.headMask);nodeUniforms(p,P);
  gl.uniformMatrix4fv(p.U.uSwim,false,swim);gl.uniform1i(p.U.uMaskCells,targets.maskN);gl.enable(gl.BLEND);gl.blendEquation(gl.MAX);gl.blendFunc(gl.ONE,gl.ONE);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,headCount);gl.disable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);
 }
 function drawHeadVolume(P){
  const t=targets.heads,p=programs.headDeposit;
  gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST);
  clear(t);nodeUniforms(programs.headKernel,P);
  gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,targets.kernels);
  gl.enable(gl.RASTERIZER_DISCARD);gl.beginTransformFeedback(gl.POINTS);
  gl.drawArrays(gl.POINTS,0,headCount);gl.endTransformFeedback();gl.disable(gl.RASTERIZER_DISCARD);
  gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);
  gl.bindVertexArray(targets.kernelVao);gl.useProgram(p.p);
  gl.uniform1i(p.U.uHeadCells,targets.headN);gl.uniform1f(p.U.uAspect,aspect);gl.uniform2f(p.U.uAtlasSize,t.w,t.h);
  gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,headCount*targets.headN);
  gl.disable(gl.BLEND);gl.bindVertexArray(vao);
 }
 function massAt(id,q){if(!ledger)return 0;const k=clamp(q/meta.end*(meta.keys-1),0,meta.keys-1),a=Math.floor(k),b=Math.min(meta.keys-1,a+1);return ledger[a*32+id]+(ledger[b*32+id]-ledger[a*32+id])*(k-a);}
 function draw(P,w,h,box,time,board,state={}){
  if(!ready())return false;
  view=tankCamera(state.cameraP??P);externalBudget=Math.max(0,state.externalBytes??externalBudget);
  lastSample=state.materialP??P;
  // Parked circulation can oscillate across the last lip frame. Keep its
  // resources warm until the scroll anchor has cleared that whole interval.
  const localCaps=lastSample<CLOUD_GATHER_END||(targets.layout.localCaps&&P<CLOUD_GATHER_END+.02);
  if(!resize(w,h,localCaps))return false;
  currentFrameReady=false;bodyTimes.set(state.bodyTimes??Array(32).fill(lastSample));
  updateIntakes();
  // Each group's square supply shares the free ink until a branch withdraws
  // it. Never add that reserve to the volume deposited into a chess piece.
  piecePigmentLeft.fill(0);
  const turn=(state.sculptureSeconds??0)*2*Math.PI/SCULPTURE_PERIOD;
  let allCollected=true,anyCollected=false;
  for(let i=0;i<32;i++){
   const mass=massAt(i,bodyTimes[i]),site=meta.sites[i];
   piecePigmentLeft[site.plume]+=meta.targetMass[i]*(1-mass);
   if(mass<1)allCollected=false;
   if(mass>0)anyCollected=true;
   growth[2*i]=(bodyTimes[i]-site.formStart)/(site.formEnd-site.formStart);
   growth[2*i+1]=site.piece.type;
   intakeFolds[4*i]=mass;intakeFolds[4*i+1]=turn;
   intakeFolds[4*i+2]=site.seed;intakeFolds[4*i+3]=Number(!site.piece.black);
  }
  for(const plume of PLUMES){
   const i=plume.id;
   const remaining=state.tileReserve?.[i]??TILE_RESERVE*(1-plumeTileFraction(lastSample,i,plume.file,plume.white));
   freeScale[i]=piecePigmentLeft[i]>1e-12?1+remaining*meta.plumeMass[i]/piecePigmentLeft[i]:1;
  }
  const key=Math.floor(lastSample/meta.end*(meta.keys-1));uploadKeys(key);gl.bindVertexArray(vao);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST);
  if(!referenceReady){const saved=bodyTimes.slice();bodyTimes.fill(meta.end);drawBodies(meta.end,true);bodyTimes.set(saved);}
  const ridge=state.drawRidge && lastSample<cloudIntakes[7]+CLOUD_DRAW_IN;
  const cameraP=state.cameraP??P;
  const swim=swimCamera(cameraP,w/h),jet=jetCamera(swim);
  const world=state.poses??materialPoses(meta,P,w,h,box,undefined,bodyTimes);
  poses=swimPoses(world,swim,w,h);
  // At intake the chart is no longer tied to the falling jet. Carry it
  // in the same frame as its receiving sculpture, including on rewind.
  for(let i=0;i<poses.length;i++){
   const p=poses[i];
   collectors.set([p.x/w,p.y/h,p.z,p.hidden?0:p.pixels/h],4*i);
   // Keep the incoming films registered with the receiving profile,
   // including the off-axis perspective during the close passes.
   plyPose.set([p.spin,p.roll,p.elev,p.distance],4*i);
   plyView.set([p.slopeX??0,p.slopeY??0,p.visibility??1],3*i);
  }
  const freeHead=lastSample<CLOUD_SPLIT_END;
  const needsHeads=P>headStart&&!allCollected;
  const tendrils=needsHeads && lastSample>.18;
  pigmentOnly=!ridge&&!tendrils&&!anyCollected&&!(state.tilesActive??state.drawTiles);
  const gathering=lastSample>CLOUD_GATHER_START;
  if(needsHeads&&sheetCount&&(gathering||anyCollected)){clear(targets.current);nodeUniforms(programs.current,P);gl.uniform1f(programs.current.U.uJetDrift,state.heldSeconds??0);gl.drawArrays(gl.POINTS,0,meta.count);currentFrameReady=true;
   // Quadrature is only read by the attached share of a membrane.
   if(anyCollected)drawPackets(P);}
  // Once all represented material reaches its exact targets, this density
  // cache is stationary. Camera flight still renders every frame; reversing
  // into collection immediately reconstructs the earlier cache again.
  if(!anyCollected){if(bodyHadMaterial){clear(targets.body);clearBodyBounds();}bodyHadMaterial=false;bodySettled=false;}
  else if(!allCollected||!bodySettled){drawBodies(P,false,needsHeads&&sheetCount>0,allCollected);drawBodyBounds(P,needsHeads&&sheetCount>0,allCollected);bodySettled=allCollected;bodyHadMaterial=true;}
  if(needsHeads){
   drawHeadPhase(P);
   if(gathering){if(freeHead)drawHeadMask(P,jet);drawHeadVolume(P);}
   if(freeHead&&lastSample<CLOUD_GATHER_END){
    const t=targets.capLit,p=programs.cloudVolume,U=p.U;
    gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);gl.viewport(0,0,t.w,t.h);
    gl.disable(gl.BLEND);gl.useProgram(p.p);bindSmoke(U,state);
    if(contactAspect!==aspect){contactField=cloudContacts(aspect,1);contactAspect=aspect;}
    const contact=contactField.at(lastSample);
    gl.uniform4fv(U.uContactFace,contact.face);gl.uniform4fv(U.uContactFlow,contact.flow);
    gl.uniform1f(U.uBloomP,state.bloomP??1);
    gl.uniform4fv(U.uCloudIntakes,cloudIntakes);
    gl.uniform2i(U.uAtlasSize,t.w,t.h);
    gl.uniform1f(U.uAspect,aspect);
    gl.uniform1f(U.uMaterialP,lastSample);gl.uniform1i(U.uCapCells,targets.layout.capN);
    gl.drawArrays(gl.TRIANGLES,0,3);
   }
  }else if(!headsEmpty)clear(targets.headPhase);
  if(!gathering||!needsHeads){
   if(headVolumeActive)clear(targets.heads);
  }
  headVolumeActive=needsHeads&&gathering;
  headsEmpty=!needsHeads;
  // The receiver and its depth use the closer view. Keep the free
  // volume at its native tank pitch, shading only rays that can reach
  // the lens directly or through a shadow. Clear full fields on seeks.
  const lens=inkLens(state.cameraP??0),[cx,cy,zoom]=lens;
  const layout=targets.layout;
  const shadowGrowth=clamp((lastSample-.22)/.42,0,1);
  const reach=.065+.14*shadowGrowth*shadowGrowth*(3-2*shadowGrowth);
  const crop=zoom>1?pigmentBounds(lens,layout,aspect,reach):null;
  if(gathering&&!allCollected){
   const area=crop&&densityBounds(crop,layout);
   const splat=programs.splat;nodeUniforms(splat,P);gl.uniform4fv(splat.U.uCollector,collectors);gl.uniform1i(splat.U.uLayerCount,targets.layers);
   gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.blendEquation(gl.FUNC_ADD);
   for(let z=0;z<targets.layers;z++){
    gl.bindFramebuffer(gl.FRAMEBUFFER,targets.layerFB[z]);gl.viewport(0,0,targets.dw,targets.dh);
    gl.clearBufferfv(gl.COLOR,0,zero);
    if(area){gl.enable(gl.SCISSOR_TEST);gl.scissor(...area);}
    gl.uniform1i(splat.U.uLayer,z);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,meta.count);
    if(area)gl.disable(gl.SCISSOR_TEST);
   }
   gl.disable(gl.BLEND);
  }else if(layersOccupied){
   for(const fb of targets.layerFB){gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.clearBufferfv(gl.COLOR,0,zero);}
  }
  layersOccupied=gathering&&!allCollected;
  clear(targets.figures);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.depthMask(true);
  // Write the moving fold's material depth. The cloud march divides its
  // pigment at this sheet, so the far lip can actually pass behind the nose.
  if(ridge){state.drawRidge(cloudIntakes.subarray(4,8));gl.bindVertexArray(vao);}
  if(state.drawTiles){state.drawTiles({P,w,h,box,lens,swim,poses:world,materialP:lastSample,bodyTimes,meta,foldTexture:folds,sculptureSeconds:state.sculptureSeconds,fw:targets.figures.w,fh:targets.figures.h});gl.bindVertexArray(vao);}
  const f=programs.figure;gl.useProgram(f.p);gl.uniform1f(f.U.uCameraP,state.cameraP??P);board.bindPieceProfiles(f.U);bind(0,gl.TEXTURE_2D,targets.body.textures[0],f.U,'uBody');bind(1,gl.TEXTURE_2D,targets.reference.textures[0],f.U,'uReference');bind(2,gl.TEXTURE_2D,targets.bodyBounds.textures[0],f.U,'uBodyMin');bind(3,gl.TEXTURE_2D,targets.bodyBounds.textures[1],f.U,'uBodyNegMax');
  board.preparePieceLighting?.(state.boardPosition,poses,meta.sites);
  gl.uniform1i(f.U.uCells,targets.n);gl.uniform1i(f.U.uAtlasWidth,targets.aw);gl.uniform1f(f.U.uDenseDensity,meta.denseDensity??1);bind(11,gl.TEXTURE_3D,eddies,f.U,'uRollVolume');bind(8,gl.TEXTURE_2D,folds,f.U,'uWallStudy');gl.uniform1f(f.U.uFoldTime,state.sculptureSeconds??state.heldSeconds??0);gl.uniform1f(f.U.uStudies,0);board.bindPieceMaterial?.(f.U);gl.uniform1f(f.U.uMagnification,zoom);gl.uniform2f(f.U.uSize,targets.figures.w,targets.figures.h);const ratio=targets.figures.w/w;gl.enable(gl.SCISSOR_TEST);
  // Open curls transmit the squares and the farther figures behind them.
  // Draw back to front with premultiplied coverage and retain the closest
  // material depth for the free-volume compositor.
  const farToNear=poses.map((_,id)=>id).sort((a,b)=>poses[a].z-poses[b].z);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  for(const i of farToNear){
   const p=poses[i],site=meta.sites[i],mass=intakeFolds[4*i];if(p.hidden||p.flight>=1||mass<.0001)continue;
   const x=(p.x+(p.x-cx*w)*(zoom-1))*ratio;
   const y=(p.y+(p.y-cy*h)*(zoom-1))*ratio;
   const radius=Math.ceil(p.pixels*zoom*ratio*1.05);
   if(x+radius<0||y+radius<0||x-radius>targets.figures.w||y-radius>targets.figures.h)continue;
   const landLight=clamp(p.flight,0,1),lightT=clamp((landLight-.65)/.35,0,1);
   const landingBlend=board.bindPieceLighting?lightT**3*(10+lightT*(-15+6*lightT)):0;
   if(landingBlend>0)board.bindPieceLighting(f.U,p.slot,meta.sites[i].piece);
   gl.scissor(Math.floor(x-radius),Math.floor(y-radius),2*radius+2,2*radius+2);
   gl.uniform1i(f.U.uBodyId,i);gl.uniform1f(f.U.uSculptSeed,site.seed);gl.uniform1f(f.U.uSculptureYaw,site.piece.spin+site.turn);
   gl.uniform3f(f.U.uDepositionTimes,site.formStart,site.formEnd,site.land);gl.uniform1f(f.U.uVariant,p.slot);gl.uniform1f(f.U.uMassFraction,mass);gl.uniform1f(f.U.uNearFade,p.visibility??1);gl.uniform1f(f.U.uMaterialP,bodyTimes[i]);
   gl.uniform1f(f.U.uLandingBlend,landingBlend);
   gl.uniform4f(f.U.uPose,x,y,p.pixels*zoom*ratio,p.distance);gl.uniform4f(f.U.uTurn,p.spin,p.roll,p.elev,p.flight);
   gl.uniform4f(f.U.uModel,p.type,Number(p.black),p.tall,p.z);gl.uniform2f(f.U.uSlope,p.slopeX,p.slopeY);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  }
  gl.disable(gl.SCISSOR_TEST);
  // A translucent wisp in front of a piece needs the piece's colour
  // behind it. Blend the wisps last, testing against the settled ink, so
  // even a nearly clear edge never punches through to the water.
  if(tendrils){
   const {p,U}=programs.tendril;
   gl.useProgram(p);gl.uniform1f(U.uAspect,aspect);gl.uniform4fv(U.uCam,view);
   gl.uniformMatrix4fv(U.uSwim,false,jet);
   gl.uniform3fv(U.uInkLens,lens);gl.uniform1f(U.uFilmHeight,targets.figures.h*zoom);
   gl.uniform1f(U.uMaterialP,lastSample);gl.uniform1f(U.uJetDrift,state.heldSeconds??0);
   gl.uniform1f(U.uBloomP,state.bloomP??1);gl.uniform4fv(U.uCloudIntakes,cloudIntakes);
   bind(2,gl.TEXTURE_2D,siteTexture,U,'uSites');
   gl.uniform4fv(U.uCollector,collectors);
   gl.uniform4fv(U.uPlyPose,plyPose);gl.uniform3fv(U.uPlyView,plyView);
   gl.uniform4fv(U.uIntake,intakeFolds);gl.uniform2fv(U.uGrowth,growth);
   bind(8,gl.TEXTURE_2D,folds,U,'uInkFolds');
   bind(11,gl.TEXTURE_3D,eddies,U,'uInkEddies');
   gl.uniform1i(U.uFeeding,0);
   const count=TENDRIL_COUNT+(lastSample>.65?INTAKE_COUNT:0);
   // The two faces of a rolled sheet overlap. Resolve their translucent
   // colour before recording the nearest depth for the volume march.
   if(lastSample<.828){
    gl.depthMask(false);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,TENDRIL_VERTICES,count);
    gl.depthMask(true);
    if(lastSample<.705){
     gl.colorMask(false,false,false,false);gl.uniform1i(U.uDepthPass,1);
     gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,TENDRIL_VERTICES,count);
     gl.colorMask(true,true,true,true);gl.uniform1i(U.uDepthPass,0);
    }
   }
  }
  gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
  clear(targets.composite);
  if(crop){gl.enable(gl.SCISSOR_TEST);gl.scissor(...crop);}
  if(layout.chart||pigmentOnly)gl.drawBuffers(pigmentOnly?[gl.COLOR_ATTACHMENT0]:[gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
  const pixelWidth=layout.cw,pixelHeight=layout.ch;
  gl.viewport(0,0,pixelWidth,pixelHeight);
  if(layersOccupied){
   const c=programs.composite;gl.useProgram(c.p);gl.uniform3fv(c.U.uInkLens,lens);gl.uniform1f(c.U.uMaterialP,lastSample);gl.uniform1i(c.U.uNoReceiver,pigmentOnly);bind(0,gl.TEXTURE_2D_ARRAY,targets.density,c.U,'uDensity');bind(1,gl.TEXTURE_2D,targets.figures.textures[0],c.U,'uFigures');bind(2,gl.TEXTURE_2D,targets.figures.depthTexture,c.U,'uDepth');gl.uniform2f(c.U.uSize,pixelWidth,pixelHeight);gl.uniform1i(c.U.uLayerCount,targets.layers);gl.drawArrays(gl.TRIANGLES,0,3);
  }
  if(!pigmentOnly&&lastSample>.44&&lastSample<1.022){
   const count=banks.collect(world,meta.sites,intakeFolds,lastSample,turn,swim);
   const bank=programs.bank,U=bank.U;
   gl.useProgram(bank.p);
   gl.uniform4fv(U.uBank,banks.volumes);gl.uniform4fv(U.uDye,banks.dyes);
   gl.uniformMatrix4fv(U.uSwim,false,swim);gl.uniform3fv(U.uInkLens,lens);
   gl.uniform1f(U.uAspect,aspect);gl.uniform2f(U.uSize,pixelWidth,pixelHeight);
   gl.uniform1f(U.uTurn,turn);
   bind(4,gl.TEXTURE_2D,targets.figures.depthTexture,U,'uDepth');
   bind(5,gl.TEXTURE_2D,targets.figures.textures[0],U,'uFigures');
   bind(8,gl.TEXTURE_2D,folds,U,'uStudy');bind(11,gl.TEXTURE_3D,eddies,U,'uEddy');
   gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);gl.disable(gl.BLEND);
  }
  if(!pigmentOnly&&lastSample>.628&&lastSample<1.042){
   // Resolve the entrained water at the pigment pitch. Scatter according
   // to the amount still arriving at this collector, never its screen size.
   for(let n=0;n<farToNear.length;n++){
    const i=farToNear[n],p=poses[i],m=intakeFolds[4*i],site=meta.sites[i],j=4*n;
    const age=clamp((bodyTimes[i]-site.formStart+.062)/.095,0,1);
    const wet=clamp((site.formEnd+.021-bodyTimes[i])/.092,0,1);
    const weight=age*age*(3-2*age)*wet*wet*(3-2*wet)*(1-p.flight);
    sourcesByDepth[j]=p.x/w;sourcesByDepth[j+1]=p.y/h;sourcesByDepth[j+2]=p.z;
    sourcesByDepth[j+3]=p.pixels*p.tall/h;
    collectorFolds[j]=site.seed;collectorFolds[j+1]=Number(!p.black);
    collectorFolds[j+2]=m;collectorFolds[j+3]=p.hidden?0:weight*(p.black?.96:1.50)*(p.visibility??1);
   }
   const current=programs.entrainment,U=current.U;
   gl.useProgram(current.p);gl.uniform3fv(U.uInkLens,lens);gl.uniform1f(U.uAngle,turn);gl.uniform1f(U.uAspect,aspect);
   gl.uniform1f(U.uMaterialP,lastSample);
   gl.uniform4fv(U.uSource,sourcesByDepth);gl.uniform4fv(U.uFold,collectorFolds);
   gl.uniform2f(U.uSize,pixelWidth,pixelHeight);
   bind(4,gl.TEXTURE_2D,targets.figures.depthTexture,U,'uDepth');
   bind(5,gl.TEXTURE_2D,targets.figures.textures[0],U,'uFigures');
   bind(11,gl.TEXTURE_3D,eddies,U,'uRollVolume');
   gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,2*farToNear.length);gl.disable(gl.BLEND);
  }
  if(needsHeads&&freeHead){
  if(layout.chart)gl.drawBuffers([gl.COLOR_ATTACHMENT0,pigmentOnly?gl.NONE:gl.COLOR_ATTACHMENT1,gl.COLOR_ATTACHMENT2]);
  const hLight=programs.headLight;gl.useProgram(hLight.p);const HU=hLight.U;
  gl.uniformMatrix4fv(HU.uSwim,false,jet);
  gl.uniform3fv(HU.uInkLens,lens);gl.uniform4fv(HU.uCloudIntakes,cloudIntakes);
  gl.uniform1f(HU.uBloomP,state.bloomP??1);
  gl.uniform1f(HU.uIntakeTurn,turn);
  bindSmoke(HU,state);gl.uniform1i(HU.uNoReceiver,pigmentOnly);
  bind(15,gl.TEXTURE_2D,(targets.capLit??targets.heads).textures[0],HU,'uCloudVolume');
  gl.uniform1i(HU.uCapCells,targets.layout.capN);
  bind(0,gl.TEXTURE_2D,targets.heads.textures[0],HU,'uHeads');bind(1,gl.TEXTURE_2D,targets.figures.depthTexture,HU,'uDepth');bind(2,gl.TEXTURE_2D,targets.figures.textures[0],HU,'uFigures');bind(3,gl.TEXTURE_2D,headFrameTexture,HU,'uHeadFrames');bind(4,gl.TEXTURE_2D,targets.headPhase.textures[0],HU,'uHeadPhase');bind(5,gl.TEXTURE_2D,targets.headMask.textures[0],HU,'uHeadMask');gl.uniform1i(HU.uMaskCells,targets.maskN);
  gl.uniform2f(HU.uSize,pixelWidth,pixelHeight);gl.uniform1i(HU.uHeadCells,targets.headN);gl.uniform1i(HU.uKeyCount,meta.keys);gl.uniform1f(HU.uEnd,meta.end);gl.uniform1f(HU.uMaterialP,lastSample);gl.uniform1f(HU.uProgress,P);gl.uniform1fv(HU.uBodyTimes,bodyTimes);gl.uniform1f(HU.uAspect,aspect);gl.uniform4fv(HU.uCam,view);
  gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,meta.plumeCount);gl.disable(gl.BLEND);
  if(layout.chart)gl.drawBuffers(pigmentOnly?[gl.COLOR_ATTACHMENT0]:[gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
  }
  if(needsHeads&&sheetCount&&gathering){const sheet=programs.sheet;nodeUniforms(sheet,P);const U=sheet.U;gl.uniform4fv(U.uCollector,collectors);
   bindSmoke(U,state);gl.uniform3fv(U.uInkLens,lens);gl.uniform1i(U.uNoReceiver,pigmentOnly);
   bind(4,gl.TEXTURE_2D,targets.figures.depthTexture,U,'uDepth');bind(5,gl.TEXTURE_2D,targets.figures.textures[0],U,'uFigures');
   bind(6,gl.TEXTURE_2D,targets.heads.textures[0],U,'uHeads');
   bind(7,gl.TEXTURE_2D,targets.current.textures[0],U,'uCurrent');
   bind(10,gl.TEXTURE_2D,targets.packets.textures[0],U,'uPackets');
   gl.uniform2f(U.uSize,pixelWidth,pixelHeight);gl.uniform1i(U.uSheetOffset,sheetOffset);const divisions=targets.layout.sheetDivisions;gl.uniform1i(U.uSheetDivisions,divisions);
   gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   // Each parcel clock lies between the impact clock and its owner's
   // clock. Draw both representations only during their actual overlap.
   if(Math.max(P,...bodyTimes)>MIST_GATHER_START){
    gl.uniform1i(U.uMistSamples,0);
    gl.drawElementsInstanced(gl.TRIANGLES,6*divisions*divisions,gl.UNSIGNED_BYTE,0,sheetCount);
   }
   if(Math.min(P,...bodyTimes)<MIST_GATHER_END){
    const samples=mobile?2:3;
    gl.uniform1i(U.uMistSamples,samples);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,sheetCount*samples*samples);
   }
   gl.disable(gl.BLEND);
  }
  if(crop)gl.disable(gl.SCISSOR_TEST);
  if(layout.chart)gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1,gl.COLOR_ATTACHMENT2]);
  else if(pigmentOnly)gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
  if((state.cameraP??P)>.52&&(state.cameraP??P)<.95){
   const t=targets.waterShadow,s=programs.waterShadow;
   gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);gl.viewport(0,0,t.w,t.h);gl.useProgram(s.p);
   bind(0,gl.TEXTURE_2D,targets.composite.textures[0],s.U,'uPigment');
   gl.uniform2f(s.U.uShadowSize,t.w,t.h);
   gl.uniform1f(s.U.uAspect,aspect);
   gl.uniform1f(s.U.uReach,reach);
   gl.drawArrays(gl.TRIANGLES,0,3);
  }
  if(tendrils&&lastSample>.65&&anyCollected&&!allCollected){
   // Diffuse curls inherit the surface depth, never contribute to it.
   // Split the bath at the actual wet skin before adding this fine
   // scattering. Otherwise even a translucent edge cuts a hard hole
   // through the much lower resolution foreground plume.
   const {p,U}=programs.tendril,t=targets.figures;
   gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);gl.viewport(0,0,t.w,t.h);gl.useProgram(p);
   bind(2,gl.TEXTURE_2D,siteTexture,U,'uSites');
   bind(8,gl.TEXTURE_2D,folds,U,'uInkFolds');
   bind(11,gl.TEXTURE_3D,eddies,U,'uInkEddies');
   gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   gl.enable(gl.DEPTH_TEST);gl.depthMask(false);
   gl.uniform1i(U.uFeeding,1);
   gl.drawArraysInstanced(gl.TRIANGLE_STRIP,TENDRIL_VERTICES,4,FEED_CURLS);
   gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,TENDRIL_VERTICES,FEED_FILMS);
   gl.depthMask(true);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
  }
  gl.bindVertexArray(null);gl.activeTexture(gl.TEXTURE0);gl.bindFramebuffer(gl.FRAMEBUFFER,null);return true;
 }
 function inspect(){
  if(!targets)return null;
  // Before intake, read extinction from the rolling clouds. The parcel
  // volume only starts receiving material when the first plume divides.
  const free=lastSample<=CLOUD_GATHER_START&&targets.capLit;
  const sourceAt=free?cloudSourceLookup(targets.layout.capN,free.w):x=>Math.floor(x/(targets.headN+2));
  let bodyValues=null;
  const summary=(t,perSource=false)=>{
   gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);const d=new Float32Array(t.w*t.h*4);gl.readPixels(0,0,t.w,t.h,gl.RGBA,gl.FLOAT,d);
   const sources=perSource?Array.from({length:meta.plumeCount},(_,source)=>({source,sum:0,max:0,nonzero:0})):null;let sum=0,max=0;
   for(let i=0;i<d.length;i+=4){const value=d[i];sum+=value;max=Math.max(max,value);
    if(sources&&value>0){
     const pixel=i/4,entry=sources[sourceAt(pixel%t.w,Math.floor(pixel/t.w))];
     if(entry){entry.sum+=value;entry.max=Math.max(entry.max,value);entry.nonzero++;}
    }
   }
   let referenceMatch=null;if(t===targets.body)bodyValues=d;else if(t===targets.reference&&bodyValues){let changed=0;for(let i=0;i<d.length;i+=4)if(d[i]!==bodyValues[i])changed++;referenceMatch={valuesCompared:d.length/4,changed,identical:changed===0};}
   return{sum,max,error:gl.getError(),...(referenceMatch?{referenceMatch}:{}),...(sources?{sources}:{})};
  };gl.bindFramebuffer(gl.FRAMEBUFFER,targets.headPhase.fb);const phaseData=new Float32Array(meta.plumeCount*4);gl.readPixels(0,0,meta.plumeCount,1,gl.RGBA,gl.FLOAT,phaseData);const coreMoments=Array.from({length:meta.plumeCount},(_,i)=>({mass:phaseData[i*4]/4096,phase:phaseData[i*4]>0?phaseData[i*4+1]/phaseData[i*4]:0}));const out={coreMoments,freeScale:Array.from(freeScale),headMomentBins:targets.headPhaseParts.h,heads:summary(free||targets.heads,true),body:summary(targets.body),reference:summary(targets.reference),layer:summary({fb:targets.layerFB[targets.layers-1],w:targets.dw,h:targets.dh}),node:Array.from(meta.nodeData.slice(0,16)),sample:Array.from(records[Math.floor(lastSample/meta.end*(meta.keys-1))].slice(0,8)),uniformTime:gl.getUniform(programs.splat.p,programs.splat.U.uBodyTimes),base:keyBase};gl.bindFramebuffer(gl.FRAMEBUFFER,null);return out;}
 function ready(){return !disposed&&!failed&&warmed&&done&&!!targets&&!!folds;}
 return {prepare,draw,ready,inspect,failed:()=>failed,progress:()=>failed||ready()?1:Math.min(.99,prepProgress*.7+(received/(meta?.keys||96))*.2+.09*(nextProgram-pending.length)/sources.length),
  get version(){return version;},get pigmentOnly(){return pigmentOnly;},get massCurves(){return massCurves;},get meta(){return meta;},get tilePlan(){return {meta,records};},get ledger(){return ledger;},get poses(){return poses;},get textures(){return targets?{rear:targets.composite.textures[0],front:targets.composite.textures[1],chart:targets.composite.textures[2],folds,waterShadow:targets.waterShadow.textures[0],figures:targets.figures.textures[0],figureDepth:targets.figures.depthTexture}:null;},
  stats:(detailed=false)=>{const fractions=Array.from({length:32},(_,i)=>massAt(i,bodyTimes[i])),completed=fractions.map(x=>x>.999);return {ready:ready(),settledCache:bodySettled,sites:meta?.sites,headNodes:headCount,headCells:targets?.headN??configuredHeadCells,sheetNodes:sheetCount,nodes:meta?.count||0,keys:received,materialP:lastSample,gpuBytes:bytes,allocation:targets?.layout??null,simulationBytes:bytes,cpuBytes:records.reduce((s,r)=>s+(r?.byteLength||0),0)+(meta?.nodeData.byteLength||0)+(ledger?.byteLength||0)+(massBook?.byteLength||0)+(tileBook?.byteLength||0)+(meta?.tileDonors?.byteLength||0)+(headFrames?.byteLength||0)+(keyPadding?.byteLength||0)+massCurves.reduce((s,c)=>s+c.values.byteLength,0),diagnostics,...(detailed?{reconstruction:inspect(),tileBook}:{}),collectedFractions:fractions,completed:completed.filter(Boolean).length,occupancy:{completed,minimum:Math.min(...fractions),readiness:fractions,filled:fractions},fluid:{layers:targets?.layers||0,steps:0,age:0},massTotals:meta?.colorMass?Array.from(meta.colorMass):[]};},
  dispose(){if(disposed)return;disposed=true;cancel();for(const t of [eddies,folds])if(t)gl.deleteTexture(t);eddies=folds=foldImage=null;pending.splice(0).forEach(releaseLink);for(const p of Object.values(programs))gl.deleteProgram(p.p);gl.deleteVertexArray(vao);}
 };
}
