#!/usr/bin/env node
// Immediate access, progressive playback readiness, ambient circulation and the resting artwork.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { launch } from './cdp.mjs';
const {values:o}=parseArgs({options:{size:{type:'string',default:'1440x900'},out:{type:'string',default:'/tmp/scene-opening'},mode:{type:'string',default:'normal'}}});
const [width,height]=o.size.split('x').map(Number),sleep=ms=>new Promise(r=>setTimeout(r,ms));
fs.mkdirSync(o.out,{recursive:true});
const browser=await launch({preset:o.mode==='no-gl'?'nowebgl':'gpu'});
try {
 const page=await browser.newPage({width,height,deviceScaleFactor:1,mobile:width<600});
 // Hold back the renderer independently of the worker for a later chapter.
 // A cold visitor can explore while either request is still pending.
 let allowScene, allowRacing;
 if(o.mode==='normal'||o.mode==='skip'){
   const scene=new Promise(resolve=>{allowScene=resolve;});
   const racing=new Promise(resolve=>{allowRacing=resolve;});
   await page.intercept('*/site/scene/transit.js*',async()=>{await scene;return 'continue';});
   await page.intercept('*/site/scene/dew-worker.js*',async()=>{await racing;return 'continue';});
 }
 if(['ink-resize','slow-ink','failed-ink','failed-ink-late','failed-ink-budget'].includes(o.mode)){
   await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`
     window.__ink = {jobs:0, cancelled:0, packets:0, metadata:0, draws:0};
     const OriginalWorker = Worker;
     window.Worker = class extends OriginalWorker {
       constructor(url,options){
         const ink = String(url).includes('ink-material-worker');
         if(ink && ${o.mode==='failed-ink'}) throw Error('Test interrupted ink worker');
         super(url,options);
         if(!ink)return;
         window.__ink.jobs++;
         let finished=false;
         this.addEventListener('message',({data})=>{
           if(data.meta)window.__ink.metadata++;
           if(data.meta && ${o.mode==='failed-ink-late'} && !window.__ink.lateFailureSent){
             window.__ink.lateFailureSent=true;
             setTimeout(()=>this.dispatchEvent(new MessageEvent('message',{data:{failed:true,error:'Test interrupted prepared ink'}})),80);
           }
           if(data.records)window.__ink.packets++;
           if(data.done)finished=true;
         });
         const terminate=this.terminate.bind(this);
         this.terminate=()=>{
           if(!finished)window.__ink.cancelled++;
           const staleError=!finished && ${o.mode==='ink-resize'} ? this.onerror : null;
           terminate();
           if(staleError)setTimeout(()=>{
             window.__ink.staleErrors=(window.__ink.staleErrors||0)+1;
             staleError({message:'Test late obsolete preparation error'});
           },300);
         };
       }
     };
     const gl=WebGL2RenderingContext.prototype, loc=gl.getUniformLocation, set=gl.uniform1fv, ink=new WeakSet();
     gl.getUniformLocation=function(p,name){
       const hit=loc.call(this,p,name);
       if(name.startsWith('uBodyTimes') && hit)ink.add(hit);
       return hit;
     };
     gl.uniform1fv=function(location,value){
       if(location && ink.has(location))window.__ink.draws++;
       return set.call(this,location,value);
     };
     const raf=requestAnimationFrame.bind(window);
     window.requestAnimationFrame=callback=>raf(t=>window.__ink.slow?raf(callback):callback(t));
   `});
 }
 if(o.mode==='low-refresh') await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`
   // Deliver every other frame after loading, as on a 30 Hz display.
   const frame = requestAnimationFrame.bind(window);
   window.requestAnimationFrame = fn => frame(t => window.__slowFrames ? frame(fn) : fn(t));
   window.__transitionDraws = 0;
   const draw = WebGL2RenderingContext.prototype.drawArraysInstanced;
   WebGL2RenderingContext.prototype.drawArraysInstanced = function(...args) {
     if (args[3] > 100) window.__transitionDraws++;
     return draw.apply(this,args);
   };
 `});
 if(o.mode==='reduced')await page.setMedia({reducedMotion:true});
 if(o.mode==='paused')await page.send('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('ac-motion','paused')"});
 if(o.mode==='failed-worker')await page.send('Page.addScriptToEvaluateOnNewDocument',{source:"const W=Worker;window.Worker=class extends W{constructor(url,opts){if(String(url).includes('dew-worker'))throw new Error('Test blocked worker');super(url,opts)}}"});
 if(o.mode==='failed-shell')await page.send('Network.setBlockedURLs',{urls:['*shell.js*']});
 if(o.mode==='failed-ink-reflection')await page.send('Network.setBlockedURLs',{urls:['*darkroom-reflection.webp*']});
 if(o.mode==='missing-smoke-studies')await page.send('Network.setBlockedURLs',{urls:['*ink-folds.webp*']});
 if(o.mode==='ink-cold-context')await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`
   const api=WebGL2RenderingContext.prototype,source=api.shaderSource,attach=api.attachShader,link=api.linkProgram;
   const headShaders=new WeakSet(),heads=new WeakSet();window.__coldInkLosses=0;
   api.shaderSource=function(shader,code){if(code.includes('CapLight marchCap('))headShaders.add(shader);return source.call(this,shader,code);};
   api.attachShader=function(program,shader){if(headShaders.has(shader))heads.add(program);return attach.call(this,program,shader);};
   api.linkProgram=function(program){
     const result=link.call(this,program);
     if(!window.__coldInkLosses&&heads.has(program)){
       window.__coldInkLosses++;
       const extension=this.getExtension('WEBGL_lose_context');
       this.canvas.addEventListener('webglcontextlost',()=>setTimeout(()=>{
         window.__coldKeptLoading=!document.documentElement.classList.contains('visuals-ready');
         extension.restoreContext();
       },450),{once:true});
       extension.loseContext();
     }
     return result;
   };
 `});
 if(o.mode==='failed-ink-water-shader')await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`
   const gl=WebGL2RenderingContext.prototype,source=gl.shaderSource,attach=gl.attachShader,parameter=gl.getProgramParameter;
   const shaders=new WeakSet(),programs=new WeakSet();
   gl.shaderSource=function(shader,code){if(code.includes('const vec3 blackPaint='))shaders.add(shader);return source.call(this,shader,code);};
   gl.attachShader=function(program,shader){if(shaders.has(shader))programs.add(program);return attach.call(this,program,shader);};
   gl.getProgramParameter=function(program,key){if(key===this.LINK_STATUS && programs.has(program))return false;return parameter.call(this,program,key);};
 `});
 if(o.mode==='failed-ink-budget'){
   const source=fs.readFileSync(new URL('../../static/site/scene/ink-material-layout.js',import.meta.url),'utf8');
   const forced=source.replace(/const screenBytes=[^;]+;/,
     'const screenBytes=-1;globalThis.__inkBudgetFailure=(globalThis.__inkBudgetFailure||0)+1;');
   assert.notEqual(forced,source,'budget fixture must replace the actual allocation limit');
   await page.intercept('*ink-material-layout.js*',()=>({body:forced,headers:{'Content-Type':'text/javascript'}}));
 }
 const start=Date.now();await page.goto('http://localhost:8100/',{waitUntil:allowScene?'domcontentloaded':'load'});
 if(o.mode==='ink-resize'){
   await page.waitFor(()=>window.__ink.metadata>0);
   await page.setViewport({width:width+112,height,mobile:width<600});
   await page.waitFor(()=>window.__ink.jobs>=2);
   await page.setViewport({width,height,mobile:width<600});
 }
 await sleep(700);await page.screenshot(path.join(o.out,'loading.png'));
 const initial=await page.eval(()=>({
   blocked:!!document.querySelector('#site-loading,main[inert],.site-header[inert]'),
   reel:getComputedStyle(document.querySelector('.crystal-still')).opacity,
   links:document.querySelectorAll('.ph[href]').length,
   playDisabled:document.querySelector('[data-autoscroll]').disabled,
   ready:document.documentElement.classList.contains('visuals-ready'),
 }));
 assert.equal(initial.blocked,false);
 if(allowScene){
   assert.equal(initial.reel,'1');
   assert.equal(initial.links,6);
   assert.equal(initial.ready,false);
   assert.equal(initial.playDisabled,true);
   await page.wheel(600,{x:width/2,y:height/2});
   await page.waitFor(()=>scrollY>0,{timeout:2500});
   if(o.mode==='skip')await page.click('[data-motion-toggle]');
   else await page.eval(()=>document.querySelector('#band-racing').scrollIntoView({behavior:'instant'}));
   allowScene();
   if(o.mode==='normal'){
     await page.waitFor(()=>!!document.querySelector('[data-opening]') && !document.querySelector('[data-autoscroll]').disabled);
     assert.equal(await page.eval(()=>document.documentElement.classList.contains('visuals-ready')),false,
       'Play should not wait for Racing');
     await page.waitFor(()=>{
       const link=document.querySelector('#band-racing .band-title a'),r=link.getBoundingClientRect();
       return link.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
     },{timeout:3500});
   }
   allowRacing();
 }
 if(o.mode==='failed-shell')await page.waitFor(()=>!document.documentElement.classList.contains('js'));
 else await page.waitFor(()=>document.documentElement.classList.contains('visuals-ready'),{timeout:125000});
 const elapsedMs=Date.now()-start;
 const loaded=await page.eval(async()=>{
  const {getScene}=await import('/static/site/scene/scene.js');const s=getScene();
  return {status:s?.loadingStatus(),ice:s?.iceReady(),ink:s?.inkReady(),staticInk:document.documentElement.classList.contains('ink-static'),
    inert:document.querySelector('main').inert,paused:document.documentElement.classList.contains('motion-paused')};
 });
 assert.equal(loaded.inert,false);if(o.mode==='normal'){
   assert.equal(loaded.status.ready,true);assert.equal(loaded.ice,true);assert.equal(loaded.ink,true);assert.equal(loaded.staticInk,false);
 }
 if(['no-gl','paused','reduced'].includes(o.mode)){
   assert.equal(await page.eval(()=>!!document.querySelector('.seam-hold[data-to="ink"]')),false);
   assert.ok(await page.eval(()=>document.querySelector('.band--chess .pv-board-wrap')?.getBoundingClientRect().width>0));
 }
 if(o.mode==='skip')assert.equal(loaded.paused,true);
 await page.screenshot(path.join(o.out,'entered.png'));
 if(o.mode==='low-refresh'){
   assert.equal(loaded.status.ready,true);
   await page.eval(()=>{
     const spacer=document.querySelector('.seam-hold[data-to="cosmos"]');
     scrollBy(0,spacer.getBoundingClientRect().top+spacer.offsetHeight*.43);
     window.__slowFrames=true;
   });
   await sleep(6500);
   const draws=await page.eval(()=>window.__transitionDraws);
   await sleep(500);
   assert.ok(await page.eval(()=>document.querySelectorAll('.seam-hold').length===5 && scrollY>0));
   assert.ok(await page.eval(()=>window.__transitionDraws)>draws,'the transition keeps drawing after 90 slow frames');
 }
 let inkProbe;
 if(o.mode==='ink-context'){
   await page.eval(()=>{
     window.__restoreInk=document.querySelector('canvas.scene').getContext('webgl2').getExtension('WEBGL_lose_context');
     window.__restoreInk.loseContext();
   });
   await page.waitFor(()=>!document.documentElement.classList.contains('gl'));
   await page.eval(()=>window.__restoreInk.restoreContext());
   await page.waitFor(async()=>{
     const {getScene}=await import('/static/site/scene/scene.js');
     return document.documentElement.classList.contains('gl') && getScene()?.loadingStatus().ready;
   },{timeout:125000});
 }
 if(['failed-ink','failed-ink-late','failed-ink-reflection','failed-ink-water-shader','failed-ink-budget'].includes(o.mode)){
   assert.equal(loaded.ink,true,'static Chess is a usable fallback');
   assert.equal(loaded.status.ready,true);
   assert.equal(await page.eval(()=>document.documentElement.classList.contains('ink-static')),true);
   assert.equal(await page.eval(()=>!!document.querySelector('.seam-hold[data-to="ink"]')),false);
   assert.equal(loaded.inert,false);
   const retained=await page.eval(async()=>(await import('/static/site/scene/scene.js')).getScene().inkState());
   assert.ok(retained.gpuBytes<100000,'static fallback releases failed ink textures');
   assert.ok(retained.cpuBytes<100000,'static fallback releases failed trajectory records');
   if(o.mode==='failed-ink-budget'){
     assert.ok(await page.eval(()=>window.__inkBudgetFailure>0),'the actual allocation guard was exercised');
     assert.equal(retained.simulationBytes,0,'budget fallback retains no material GPU cache');
     assert.equal(retained.allocation,null);assert.ok(retained.waterBytes<10000,'only tiny static drip geometry remains');
     assert.equal(retained.cpuBytes,0,'budget fallback retains no prepared history');
   }
   if(o.mode==='failed-ink-late'||o.mode==='failed-ink-budget'){
     const jobs=await page.eval(()=>window.__ink.jobs);
     const available=await page.eval(()=>{
       window.__restoreInk=document.querySelector('canvas.scene').getContext('webgl2').getExtension('WEBGL_lose_context');
       if(!window.__restoreInk)return false;
       window.__restoreInk.loseContext();return true;
     });
     assert.equal(available,true,'context-loss extension is required for this regression check');
     await page.waitFor(()=>!document.documentElement.classList.contains('gl'));
     await page.eval(()=>window.__restoreInk.restoreContext());
     await page.waitFor(async()=>{
       const {getScene}=await import('/static/site/scene/scene.js');
       return document.documentElement.classList.contains('gl') && getScene()?.loadingStatus().ready;
     },{timeout:125000});
     const restored=await page.eval(async()=>{
       const scene=(await import('/static/site/scene/scene.js')).getScene(),state=scene.inkState();
       return {static:state.static,ready:scene.inkReady(),status:scene.loadingStatus(),
         inkHolds:document.querySelectorAll('.seam-hold[data-to="ink"]').length,
         gpuBytes:state.gpuBytes,simulationBytes:state.simulationBytes,waterBytes:state.waterBytes,allocation:state.allocation,cpuBytes:state.cpuBytes,jobs:window.__ink.jobs,
         glError:document.querySelector('canvas.scene').getContext('webgl2').getError()};
     });
     assert.equal(restored.static,true,'restoration preserves the selected static fallback');
     assert.equal(restored.ready,true);assert.equal(restored.status.ready,true);
     assert.equal(restored.inkHolds,0,'restoration must not recreate the ink hold');
     assert.equal(restored.jobs,jobs,'restoration must not prepare another live ink cache');
     assert.ok(restored.gpuBytes<100000,'restored fallback retains no large ink textures');
     assert.ok(restored.cpuBytes<100000,'restored fallback retains no trajectory records');
     assert.equal(restored.glError,0);
     if(o.mode==='failed-ink-budget'){
       assert.equal(restored.simulationBytes,0);assert.equal(restored.allocation,null);
       assert.ok(restored.waterBytes<10000);assert.equal(restored.cpuBytes,0);
     }
     inkProbe={...await page.eval(()=>window.__ink),restored};
     await page.screenshot(path.join(o.out,'fallback-restored.png'));
   }
 }
 if(['direct-ink','ink-resize','slow-ink','ink-context','ink-cold-context','missing-smoke-studies'].includes(o.mode)){
   assert.equal(loaded.ink,true);
   assert.equal(loaded.staticInk,false);
   if(o.mode==='ink-cold-context'){
     assert.equal(await page.eval(()=>window.__coldInkLosses),1);
     assert.equal(await page.eval(()=>window.__coldKeptLoading),true);
   }
   assert.equal(loaded.status.ready,true,'background preparation must finish at the final viewport size');
   if(o.mode==='slow-ink')await page.eval(()=>{window.__ink.slow=true;});
   const result=await page.eval(async()=>{
     const { getScene }=await import('/static/site/scene/scene.js');
     const spacer=document.querySelector('.seam-hold[data-to="ink"]');
     const band=spacer.parentElement.querySelector('.band--chess');
     const board=band.querySelector('.pv-board-wrap');
     const offset=()=>board.getBoundingClientRect().top-band.getBoundingClientRect().top;
     const before=offset(), top=spacer.parentElement.getBoundingClientRect().top+scrollY;
     scrollTo({top:top+.48*spacer.offsetHeight,behavior:'instant'});
     let invalid=0;
     for(let i=0;i<100;i++){
       await new Promise(requestAnimationFrame);
       if(!getScene().inkReady()) invalid++;
     }
     return {before,after:offset(),invalid};
   });
   assert.ok(Math.abs(result.after-result.before)<1,'entering the band must preserve the baked board position '+JSON.stringify(result));
   assert.equal(result.invalid,0,'the prepared ink remains usable on first entry');
   if(o.mode==='slow-ink' || o.mode==='ink-resize'){
     const draws=await page.eval(()=>window.__ink.draws);
     await sleep(500);
     inkProbe=await page.eval(()=>window.__ink);
     assert.ok(inkProbe.draws>draws,'the volume keeps drawing while held still');
     if(o.mode==='ink-resize'){
       assert.ok(inkProbe.jobs>=3 && inkProbe.cancelled>=1,'obsolete worker cancelled during preparation');
       assert.ok(inkProbe.staleErrors>=1,'queued errors from obsolete workers were delivered');
       assert.equal(await page.eval(()=>document.documentElement.classList.contains('ink-static')),false,'obsolete errors must not force static fallback');
     }
   }
 }
 let card=null;
 if(o.mode==='normal'){
  const seek=async P=>page.eval(async P=>{
   const {glassRaw,holdFor,HOLD}=await import('/static/site/lerp.js');
   const band=document.querySelector('[data-band="racing"]'),wrap=band.closest('.seam-wrap'),h=wrap.querySelector('[data-to="glass"]');
   const top=wrap.getBoundingClientRect().top+scrollY,lead=holdFor('glass').leadIn*innerHeight;
   scrollTo({top:top-lead+glassRaw(P,innerWidth<700||matchMedia('(pointer:coarse)').matches?HOLD.pinTouch:HOLD.pin)*(h.offsetHeight+lead),behavior:'instant'});
  },P);
  await seek(-.2);await sleep(600);
  for(const P of [.84,.89,.97,1.02,1.08,1.14,1.19]){
   await seek(P);await sleep(450);await page.screenshot(path.join(o.out,`p${P}-a.png`));
   if(P===.89||P===.97||P===1.19){await sleep(1800);await page.screenshot(path.join(o.out,`p${P}-b.png`));}
  }
  card=await page.eval(()=>{const r=document.querySelector('.r-band-race').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,viewport:[innerWidth,innerHeight]};});
  assert.equal(card.viewport[0],width,'the enlarged track must not widen the mobile viewport');
 }
 const result={size:o.size,mode:o.mode,elapsedMs,initial,loaded,inkProbe,card,problems:page.problems()};
 if(o.mode==='missing-smoke-studies'){
   assert.ok(result.problems.blockedByTest>=2);
   assert.equal(await page.eval(()=>document.querySelector('canvas.scene').getContext('webgl2').getError()),0);
 }
 fs.writeFileSync(path.join(o.out,'report.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
 if(o.mode!=='failed-shell'){assert.equal(result.problems.consoleErrors.length,0);assert.equal(result.problems.exceptions.length,0);}
}finally{await browser.close();}
process.exit(process.exitCode??0);
