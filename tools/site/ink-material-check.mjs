#!/usr/bin/env node
// Actual GPU elapsed queries, separately reported from animation-frame cadence.
// Unsupported timer-query hardware is reported explicitly, never replaced by rAF.
// node tools/site/ink-material-check.mjs --out /tmp/ink-gpu.json [--base URL] [--size 1440x900@2] [--secs 24]
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
import {launch,parseSize,REPO_ROOT} from './cdp.mjs';
const {values:o}=parseArgs({options:{base:{type:'string',default:'http://127.0.0.1:8100'},size:{type:'string',default:'1440x900@2'},secs:{type:'string',default:'24'},out:{type:'string',default:'/tmp/ink-gpu.json'},'source-root':{type:'string',default:REPO_ROOT}}});
const sources=()=>Object.fromEntries(['ink-material.js','ink-material-plan.js','ink-material-sampling.js','ink-sculpture.js','ink-assembly.js','ink-swim.js','ink-field.js','ink-banks.js','glsl/ink-banks.js','glsl/ink-entrainment.js','ink-material-config.js','ink-material-support.js','ink-material-anatomy.js','ink-material-membrane.js','ink-material-transfer.js','ink-material-bounds.js','ink-material-layout.js','ink-material-clock.js','ink-material-worker.js','worker-cache.js','scene.js','transit.js','living-ink.js','ink-tank.js','ink-tiles.js','ink-tiles-plan.js','glsl/ink-tiles.js','glsl/unmix.js','staunton.js','board3d.js','board-piece-state.js','glsl/ink-material.js','glsl/ink-knight.js','glsl/ink-current.js','glsl/ink-tendrils.js','glsl/ink-material-head.js','glsl/ink-material-mask.js','glsl/ink-material-head-light.js','glsl/ink-mushroom.js','glsl/ink-pigment-resolve.js','glsl/mountain-print.js','glsl/ink-material-light.js','glsl/ink-material-optics.js','glsl/ink-material-sheet-light.js','glsl/ink-material-volume-sampling.js','glsl/ink-material-water-light.js','glsl/board3d.js']
 .filter(file=>fs.existsSync(path.join(o['source-root'],'static/site/scene',file)))
 .map(file=>[file,createHash('sha256').update(fs.readFileSync(path.join(o['source-root'],'static/site/scene',file))).digest('hex')]));
const sourceBefore=sources();
const installTimers=()=>{
 const probe={enabled:false,available:null,disjoint:0,frames:[],pending:[],active:null,gl:null,ext:null,frame:0,serial:0,callback:0,contextSerial:0,contexts:new WeakMap()};
 window.__inkGPUTimer=probe;
 const api=WebGL2RenderingContext.prototype,raf=window.requestAnimationFrame;
 function start(gl){
  if(!probe.enabled||probe.active||!probe.frame)return;
  if(probe.gl!==gl){probe.gl=gl;probe.ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');probe.available=!!probe.ext;}
  const ext=probe.ext;if(!ext||gl.isContextLost()||gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY))return;
  const query=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,query);if(!probe.contexts.has(gl))probe.contexts.set(gl,++probe.contextSerial);probe.active={query,gl,ext,context:probe.contexts.get(gl),frame:probe.frame,callback:probe.callback,cpuStart:performance.now(),calls:0,drawCalls:0,uploads:0};
 }
 function finish(){if(probe.active){probe.active.gl.endQuery(probe.active.ext.TIME_ELAPSED_EXT);probe.active.cpuEnd=performance.now();probe.pending.push(probe.active);probe.active=null;}}
 probe.poll=()=>{
  const remain=[],disjointByContext=new Map();
  for(const q of probe.pending){
   const {gl,ext}=q;if(gl.isContextLost()){gl.deleteQuery(q.query);continue;}
   if(!disjointByContext.has(gl)){const disjoint=gl.getParameter(ext.GPU_DISJOINT_EXT);disjointByContext.set(gl,disjoint);if(disjoint)probe.disjoint++;}
   if(disjointByContext.get(gl)){gl.deleteQuery(q.query);continue;}
   if(gl.getQueryParameter(q.query,gl.QUERY_RESULT_AVAILABLE)){
    const ms=gl.getQueryParameter(q.query,gl.QUERY_RESULT)/1e6;
    probe.frames.push({frame:q.frame,ms,context:q.context,callback:q.callback,cpuStart:q.cpuStart,cpuEnd:q.cpuEnd,calls:q.calls,drawCalls:q.drawCalls,uploads:q.uploads});gl.deleteQuery(q.query);
   }else remain.push(q);
  }
  probe.pending=remain;
 };
 for(const name of ['clear','clearBufferfv','clearBufferiv','clearBufferuiv','drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced','texSubImage2D','texSubImage3D','blitFramebuffer']){
  const draw=api[name];api[name]=function(...args){start(this);if(probe.active&&probe.active.gl===this){probe.active.calls++;if(name.startsWith('draw'))probe.active.drawCalls++;if(name.startsWith('texSub'))probe.active.uploads++;}return draw.apply(this,args);};
 }
 window.requestAnimationFrame=function(callback){return raf.call(window,t=>{
  probe.frame=t;probe.callback=++probe.serial;
  try{return callback(t);}finally{finish();probe.frame=0;if(probe.serial%12===0)probe.poll();}
 });};
};
const browser=await launch({preset:'gpu'});
try{
 const page=await browser.newPage({...parseSize(o.size),init:[`(${installTimers.toString()})();`]});
 await page.goto(o.base+'/',{waitUntil:'load',timeout:30000});
 await page.waitFor(()=>document.documentElement.classList.contains('visuals-ready'),{timeout:125000});
 await page.waitFor(async()=>(await import('/static/site/scene/scene.js')).getScene()?.inkReady?.(),{timeout:60000});
 const result=await page.eval(async seconds=>{
  const L=await import('/static/site/lerp.js'),el=document.querySelector('.seam-hold[data-to="ink"]');
  if(!el)throw Error('No animated ink hold; GPU transition profile unavailable');
  const wrap=el.closest('.seam-wrap'),pin=matchMedia('(pointer:coarse)').matches||innerWidth<700?L.HOLD.pinTouch:L.HOLD.pin;
  const hold=L.holdFor('ink',pin),shift=parseFloat(wrap.querySelector('.band').style.getPropertyValue('--held-shift'))||0;
  const start=wrap.getBoundingClientRect().top+scrollY-hold.leadIn*innerHeight,travel=el.offsetHeight+shift+(hold.leadIn+hold.leadOut)*innerHeight;
  scrollTo({top:start+L.inkRaw(0,pin)*travel,behavior:'instant'});
  await new Promise(r=>setTimeout(r,500));
  const timer=window.__inkGPUTimer;timer.enabled=true;timer.frames=[];
  const cadence=[],positions=[];let t0,last;
  await new Promise(done=>{const frame=t=>{
   t0??=t;last??=t;const u=Math.min(1,(t-t0)/(seconds*1000)),P=1.196*u;
   scrollTo({top:start+L.inkRaw(P,pin)*travel,behavior:'instant'});
   if(t>last)cadence.push({frame:t,ms:t-last});last=t;positions.push({frame:t,P});
   if(u===1)done();else requestAnimationFrame(frame);
  };requestAnimationFrame(frame);});
  timer.enabled=false;await new Promise(r=>setTimeout(r,700));timer.poll();
  const grouped=new Map();for(const sample of timer.frames){if(!grouped.has(sample.frame))grouped.set(sample.frame,[]);grouped.get(sample.frame).push(sample);}
  const stages=[{name:'opening',start:0,end:.56},{name:'plume',start:.56,end:.72},{name:'formation',start:.72,end:1.04},{name:'settlement',start:1.04,end:1.2}];
  const stat=arr=>{const s=arr.sort((a,b)=>a-b);return {samples:s.length,p50:s.length?s[Math.floor(s.length*.5)]:null,p90:s.length?s[Math.min(s.length-1,Math.floor(s.length*.9))]:null,worst:s.at(-1)??null};};
  const locate=t=>{let a=0,b=positions.length-1;while(b-a>1){const m=(a+b)>>1;if(positions[m].frame<=t)a=m;else b=m;}return positions[a].P;};
  const gpu=Array.from(grouped,([frame,queries])=>({frame,P:locate(frame),ms:queries.reduce((sum,q)=>sum+q.ms,0),queryCount:queries.length,queryMs:queries.map(q=>q.ms),minimumQueryMs:Math.min(...queries.map(q=>q.ms)),maximumQueryMs:Math.max(...queries.map(q=>q.ms)),contexts:[...new Set(queries.map(q=>q.context))],callbacks:queries.map(q=>q.callback),cpuRange:[Math.min(...queries.map(q=>q.cpuStart)),Math.max(...queries.map(q=>q.cpuEnd))]}));
  return {available:timer.available,disjoint:timer.disjoint,pending:timer.pending.length,gpu:stat(gpu.map(s=>s.ms)),cadence:stat(cadence.map(s=>s.ms)),
   stages:stages.map(stage=>({...stage,gpu:stat(gpu.filter(s=>s.P>=stage.start&&s.P<stage.end).map(s=>s.ms)),cadence:stat(cadence.filter(s=>{const P=locate(s.frame);return P>=stage.start&&P<stage.end;}).map(s=>s.ms))})),
   queryMultiplicity:{frames:gpu.length,totalQueries:timer.frames.length,multipleQueryFrames:gpu.filter(q=>q.queryCount>1).length,maximumQueriesPerFrame:Math.max(0,...gpu.map(q=>q.queryCount)),contexts:timer.contextSerial},rawQueries:timer.frames.map(q=>({...q,P:locate(q.frame)})),gpuSamples:gpu,state:(await import('/static/site/scene/scene.js')).getScene()?.inkState?.(),glError:document.querySelector('canvas.scene').getContext('webgl2').getError()};
 },Number(o.secs));
 const sourceAfter=sources(),sourceChanged=JSON.stringify(sourceBefore)!==JSON.stringify(sourceAfter);
 const problems=page.problems(),report={size:o.size,seconds:Number(o.secs),base:o.base,sourceRoot:path.resolve(o['source-root']),sourceBefore,sourceAfter,sourceChanged,...result,problems};
 fs.mkdirSync(path.dirname(o.out),{recursive:true});fs.writeFileSync(o.out,JSON.stringify(report,null,2));
 console.log(JSON.stringify({...report,rawQueries:`${result.rawQueries.length} raw queries saved to ${o.out}`,gpuSamples:`${result.gpuSamples.length} samples saved to ${o.out}`},null,2));
 if(sourceChanged||result.glError||problems.consoleErrors.length||problems.exceptions.length)process.exitCode=1;
}finally{await browser.close();}
process.exit(process.exitCode??0);
