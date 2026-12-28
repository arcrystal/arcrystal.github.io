#!/usr/bin/env node
// Immediate access, progressive playback readiness, ambient circulation and the resting artwork.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { launch } from './cdp.mjs';
import { decode, frameStats } from './lens-common.mjs';
const {values:o}=parseArgs({options:{webgpu:{type:'boolean'},base:{type:'string',default:'http://localhost:8100'},size:{type:'string',default:'1440x900'},out:{type:'string',default:'/tmp/scene-opening'},mode:{type:'string',default:'normal'}}});
const [width,height]=o.size.split('x').map(Number),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const workerModes=['direct-ink','progress-ink-worker','blocked-ink-worker','stalled-ink-worker'];
const passageModes=[...workerModes,'slow-ink','late-ink','stalled-ink','ink-context','ink-resize','failed-ink','lost-ink-context'];
assert.ok(['normal','skip','low-refresh','no-gl','paused','reduced','failed-worker','failed-shell',...passageModes].includes(o.mode), 'Unknown loading check '+o.mode);
fs.mkdirSync(o.out,{recursive:true});
const browser=await launch({preset:o.mode==='no-gl'?'nowebgl':'gpu'});
try {
 const page=await browser.newPage({width,height,deviceScaleFactor:1,mobile:width<600});
 // Exercise WebKit's code path with the CDP browser's real GPU device.
 // WebKit timing still needs to be measured in the native engine.
 if (o.webgpu) await page.send('Page.addScriptToEvaluateOnNewDocument', {
   source: "Object.defineProperty(navigator, 'vendor', {value:'Apple Computer, Inc.'})",
 });
 // Hold back the renderer independently of the worker for a later chapter.
 // A cold visitor can explore while either request is still pending.
 let allowScene, allowRacing;
 if(o.mode==='normal'||o.mode==='skip'){
   const scene=new Promise(resolve=>{allowScene=resolve;});
   const racing=new Promise(resolve=>{allowRacing=resolve;});
   await page.intercept('*/site/scene/transit.js*',async()=>{await scene;return 'continue';});
   await page.intercept('*/site/scene/dew-worker.js*',async()=>{await racing;return 'continue';});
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
 // Verify that the real geometry job delivers, and that refusing a worker
 // or losing its reply still produces an interactive water layer.
 if(workerModes.includes(o.mode)){
   await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`
     const mode=${JSON.stringify(o.mode)};
     const jobs=window.__inkJobs={started:0,delivered:0,closed:0};
     window.Worker=class extends Worker{
       constructor(url,options){
         const ink=String(url).includes('/order/fields-worker.js');
         if(ink){
           jobs.started++;
           if(mode==='blocked-ink-worker')throw Error('Test worker denial');
         }
         super(url,options);
         if(ink){
           this.addEventListener('message',e=>{
             const {all,banks}=e.data||{};
             if(all?.length===96 && banks?.length===217 &&
                new Set(banks.map(b=>b.leg).filter(Boolean)).size===9)jobs.delivered++;
           });
           const stop=this.terminate.bind(this);
           this.terminate=()=>{jobs.closed++;stop();};
           if(mode==='stalled-ink-worker')this.postMessage=()=>{};
           if(mode==='progress-ink-worker'){
             // Simulate completed stages on a slow device. The real
             // worker can deliver only after the original 4.2 s limit.
             this.postMessage=payload=>{
               const progress=()=>this.dispatchEvent(new MessageEvent('message',{data:'progress'}));
               setTimeout(progress,1800);
               setTimeout(progress,3600);
               setTimeout(()=>super.postMessage(payload),4700);
             };
           }
         }
       }
     };
   `});
 }
 let releaseWash,requested=false;
 if(o.mode==='failed-ink')await page.intercept('*/site/scene/order/wash.webp*',()=>({
   body:'invalid image',headers:{'Content-Type':'image/webp'}
 }));
 if(['slow-ink','late-ink','stalled-ink'].includes(o.mode)){
   const gate=new Promise(resolve=>{releaseWash=resolve;});
   await page.intercept('*/site/scene/order/wash.webp*',async()=>{requested=true;await gate;return 'continue';});
 }
 const start=Date.now();await page.goto(new URL('/',o.base).href,{waitUntil:allowScene?'domcontentloaded':'load'});
 if(allowScene)await page.waitFor(()=>!!document.querySelector('canvas.is-opening') &&
   !!document.querySelector('[data-opening]') && !document.querySelector('[data-autoscroll]').disabled);
 await sleep(700);await page.screenshot(path.join(o.out,'loading.png'));
 const initial=await page.eval(()=>({
   blocked:!!document.querySelector('#site-loading,main[inert],.site-header[inert]'),
   plots:[...document.querySelectorAll('.ph[data-world]')].filter(link=>{
     const plot=link.querySelector('svg.plot[data-plot]'), label=link.querySelector('.plot-label');
     if(!plot || !label || plot.dataset.plot!==link.dataset.world || plot.querySelectorAll('.plot-handle').length!==4) return false;
     for (const el of [plot,label]) {
       if(!el.getBoundingClientRect().width) return false;
       for(let p=el; p; p=p.parentElement) {
         const style=getComputedStyle(p);
         if(style.visibility!=='visible' || style.opacity!=='1') return false;
       }
     }
     return true;
   }).map(el=>el.dataset.world),
   links:document.querySelectorAll('.ph[href]').length,
   playDisabled:document.querySelector('[data-autoscroll]').disabled,
   ready:document.documentElement.classList.contains('visuals-ready'),
 }));
 assert.equal(initial.blocked,false);
 assert.equal(initial.links,6);
 assert.deepEqual(initial.plots,['about','science','racing','outdoors','photography','chess'],
   'All six plots and captions must be complete before the renderer is ready');
 if(allowScene){
   assert.equal(initial.ready,false);
   assert.equal(initial.playDisabled,false);
   assert.equal(await page.eval(()=>document.documentElement.classList.contains('gl') || !!document.querySelector('.seam-hold')),false,
     'The opening must work before the shared scene or chapter spacers are ready');
   await page.eval(()=>document.querySelector('[data-autoscroll]').click());
   await page.waitFor(()=>scrollY>0,{timeout:2500});
   const early=await page.eval(()=>{
     const y=scrollY;
     document.querySelector('[data-chapter="racing"]').click();
     return y;
   });
   assert.ok(await page.eval(y=>scrollY===y && !!document.querySelector('[data-player][data-waiting]'),early),
     'A chapter selection must wait for the full scroll layout');
   await page.wheel(600,{x:width/2,y:height/2});
   await page.waitFor(y=>scrollY>y && !document.querySelector('[data-player][data-waiting]'),{args:[early],timeout:2500});
   await page.eval(()=>document.querySelector('[data-close-player]').click());
   if(o.webgpu && o.mode==='normal'){
     // Reproduce sunrise before the rest of the chapter spacers exist.
     // Stay past the font observer's grace period, then reverse to the wave.
     await page.eval(()=>{
       const end=document.querySelector('#band-about').getBoundingClientRect().top+scrollY;
       scrollTo({top:.91*end,behavior:'instant'});
     });
     await sleep(1300);
     assert.ok(await page.eval(()=>document.querySelector('#band-about.faces.from-cover') &&
       !document.querySelector('#band-science.faces,#band-racing.faces,#band-outdoors.faces')),
       'A later chapter changed fonts during the opening');
   }
   // Stop at the crest with transit.js still blocked. Sample the compositor
   // away from the header so a blank canvas cannot pass on metadata alone.
   const wave=await page.eval(async()=>{
     const {cuePhase}=await import('/static/site/scene/opening-plan.js');
     const start=Math.max(0,document.querySelector('[data-home-hero]').offsetHeight-innerHeight);
     const end=document.querySelector('#band-about').getBoundingClientRect().top+scrollY;
     const p=cuePhase(7.5), y=Math.round(start+(end-start)*p);
     scrollTo({top:y,behavior:'instant'});
     return {p,y};
   });
   await page.waitFor(async p=>{
     const scene=(await import('/static/site/scene/scene.js')).getScene();
     return scene.openingReady() && !scene.ready && Math.abs(scene.openingState()?.p-p)<.001;
   },{args:[wave.p]});
   if (o.webgpu) assert.ok(await page.eval(()=>!!document.querySelector('.opening-surface.is-opening')),
     'Expected the live WebGPU opening');
   const clip={x:width*.15,y:wave.y+height*.25,width:width*.7,height:height*.55,scale:.5};
   const capture=async name=>decode((await page.screenshot(path.join(o.out,name+'.png'),{clip})).buffer);
   const before=await capture('wave-before'), stats=frameStats(before);
   assert.ok(stats.p995-stats.mean>35,'No wave visible before scene startup');
   if(o.mode==='skip'){
     await page.click('[data-motion-toggle]');
     allowScene();
     await page.waitFor(()=>document.documentElement.classList.contains('gl'));
     assert.equal(await page.eval(()=>!!document.querySelector('[data-opening],.seam-hold,canvas.is-opening')),false,
       'The delayed scene restarted motion after it was switched off');
   }else{
     const handoff=page.eval(async ({y})=>{
       const scene=(await import('/static/site/scene/scene.js')).getScene();
       const p=scene.openingState().p;
       let frames=0;
       while(frames<3){
         await new Promise(requestAnimationFrame);
         const shot=scene.openingState();
         if(scrollY!==y || !shot?.active || shot.p!==p || !document.querySelector('canvas.is-opening'))
           throw Error('Opening moved during startup at y='+scrollY+' phase='+shot?.p);
         if(document.documentElement.classList.contains('gl'))frames++;
       }
     },wave);
     allowScene();
     await handoff;
     assert.ok(before.rgb.equals((await capture('wave-after')).rgb),'The wave changed when the scene took over');
     assert.equal(await page.eval(()=>document.documentElement.classList.contains('visuals-ready')),false,
       'Play should not wait for Racing');
     assert.equal(await page.eval(()=>document.querySelector('[data-autoscroll]').disabled),false);
     await page.eval(()=>{
       const hold=document.querySelector('.seam-hold[data-to="glass"]');
       scrollTo({top:scrollY+hold.parentElement.getBoundingClientRect().top+hold.offsetHeight,behavior:'instant'});
     });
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
  return {status:s?.loadingStatus(),ice:s?.iceReady(),inkHold:!!document.querySelector('.seam-hold[data-to="ink"]'),staticInk:document.documentElement.classList.contains('ink-static'),
    inert:document.querySelector('main').inert,paused:document.documentElement.classList.contains('motion-paused')};
 });
 assert.equal(loaded.inert,false);if(o.mode==='normal'){
   assert.equal(loaded.status.ready,true);assert.equal(loaded.ice,true);assert.equal(loaded.inkHold,true);assert.equal(loaded.staticInk,false);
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
 let preparation;
 if(passageModes.includes(o.mode)){
   // Keep the atlas pending past the ordinary chapter timeout. A visitor
   // can still take over, and a fresh approach must see the first frame.
   if(o.mode==='stalled-ink'){
     // A connection can remain open without delivering a single byte.
     // Time away from the tab must not exhaust the player's wait.
     const start=Date.now();
     try{
       await page.eval(()=>{
         document.querySelector('[data-autoscroll]').click();
         document.querySelector('[data-chapter=chess]').click();
       });
       await page.waitFor(()=>document.querySelector('[data-player][data-waiting]'));
       await sleep(550);
       await page.hide();
       assert.ok(await page.eval(()=>document.hidden));
       await sleep(2700);
       await page.show();
       await page.waitFor(()=>document.documentElement.classList.contains('ink-static') &&
         !document.querySelector('[data-waiting],.seam-hold[data-to=ink]'),{timeout:36000});
       preparation={elapsed:Date.now()-start};
       assert.ok(requested && preparation.elapsed>=32600,'hidden time excluded from wait');
     }finally{releaseWash();}
     // The still landing has no held spacer. A late response must not
     // create an orphan canvas or resume the discarded shot on top.
     await page.waitFor(()=>performance.getEntriesByType('resource').some(e=>e.name.includes('/order/wash.webp')));
     await page.waitFor(()=>{
       const box=document.querySelector('#band-chess .pv-board-wrap').getBoundingClientRect();
       return box.top<innerHeight && box.bottom>0 && !document.querySelector('main').inert;
     },{timeout:6500});
     await sleep(850);
     assert.ok(await page.eval(()=>!document.querySelector('.ink-passage,[data-waiting]')));
     await page.eval(()=>{const b=document.querySelector('[data-autoscroll]');if(b.getAttribute('aria-pressed')==='true')b.click();});
   }else if(o.mode==='late-ink'){
     const held=()=>document.querySelector('[data-player][data-waiting]') &&
       !!document.querySelector('[data-chapter=chess][aria-current=step]');
     try{
       const start=await page.eval(()=>{
         document.querySelector('[data-autoscroll]').click();
         document.querySelector('[data-chapter=chess]').click();
         return document.querySelector('.seam-hold[data-to=ink]').parentElement.getBoundingClientRect().top+scrollY-innerHeight;
       });
       await page.waitFor(held);
       await sleep(8250);
       assert.ok(requested && await page.eval(held),'a slow atlas holds only playback at the gallery');
       assert.ok(Math.abs(await page.eval(()=>scrollY)-start)<=1);
       await page.wheel(-160,{x:width/2,y:height/2});
       await page.waitFor(y=>scrollY<y-5 && !document.querySelector('[data-player][data-waiting]') &&
         document.querySelector('[data-autoscroll]').getAttribute('aria-pressed')==='false',{args:[start],timeout:2500});
       await page.eval(()=>document.querySelector('[data-chapter=photography]').click());
       await page.waitFor(held,{timeout:33000});
       await sleep(400);
       assert.ok(await page.eval(held));
       const offset=await page.eval(y=>{
         const hold=document.querySelector('.seam-hold[data-to=ink]');
         const measure=()=>{
           if(document.querySelector('.ink-passage:not([hidden])'))window.__firstInk=(scrollY-y)/(hold.offsetHeight+innerHeight);
           else requestAnimationFrame(measure);
         };
         measure();
         return scrollY-y;
       },start);
       assert.ok(Math.abs(offset)<=1,'arrival from Photography holds the last gallery frame');
     }finally{releaseWash();}
   }else await page.eval(()=>{
     // Jump directly into the lazy chapter without warming it through Photography.
     const hold=document.querySelector('.seam-hold[data-to="ink"]');
     const start=hold.parentElement.getBoundingClientRect().top+scrollY-innerHeight;
     scrollTo({top:start+(innerHeight+hold.offsetHeight)*.5,behavior:'instant'});
   });
   if(o.mode==='slow-ink'){
     try{
       for(let i=0;i<100;i++){
         if(requested)break;
         await sleep(100);
       }
       assert.ok(requested,'the passage requested its atlas');
       assert.ok(await page.eval(()=>!document.querySelector('main').inert&&!document.querySelector('.ink-passage:not([hidden])')));
     }finally{releaseWash();}
   }
   if(o.mode!=='failed-ink'&&o.mode!=='stalled-ink'){
     const active=()=>page.waitFor(()=>{
       const cv=document.querySelector('.ink-passage:not([hidden]) canvas');
       if(!cv)return false;
       const gl=cv.getContext('webgl2');
       // The fixed canvases share the page's content box. A stable
       // scrollbar gutter can reserve part of the window on desktop.
       return cv.clientWidth===document.querySelector('main').clientWidth&&cv.clientHeight===innerHeight&&gl&&!gl.isContextLost();
     },{timeout:30000});
     await active();
     preparation=await page.eval(()=>window.__inkJobs);
     if(o.mode==='late-ink'){
       await page.waitFor(()=>window.__firstInk!=null && !document.querySelector('[data-player][data-waiting]'));
       preparation=await page.eval(()=>({firstFrame:window.__firstInk}));
       assert.ok(preparation.firstFrame>=0 && preparation.firstFrame<.006,'the melt starts at its first frame');
     }
     if(workerModes.includes(o.mode)){
       const live=o.mode==='direct-ink'||o.mode==='progress-ink-worker',blocked=o.mode==='blocked-ink-worker';
       assert.deepEqual(preparation,{started:1,delivered:live?1:0,closed:blocked?0:1});
     }
     if(o.mode==='ink-resize'){
       for(const w of [width+112,width]){
         await page.setViewport({width:w,height,mobile:width<600});
         await page.waitFor(()=> {
           const cv=document.querySelector('.ink-passage:not([hidden]) canvas');
           return cv&&Math.abs(cv.width/cv.height-document.querySelector('main').clientWidth/innerHeight)<.01;
         });
         await active();
       }
     }
     assert.equal(await page.eval(()=>document.querySelector('.ink-passage canvas').getContext('webgl2').getError()),0);
     if(o.mode==='lost-ink-context')await page.eval(()=>
       document.querySelector('.ink-passage canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
   }
   if(['failed-ink','stalled-ink','lost-ink-context'].includes(o.mode)){
     await page.waitFor(()=>document.documentElement.classList.contains('ink-static')&&
       !document.querySelector('.seam-hold[data-to="ink"],.ink-passage:not([hidden])'));
     assert.ok(await page.eval(()=>document.querySelector('#band-chess .pv-board-wrap')?.getBoundingClientRect().width>0));
     await page.eval(()=>document.querySelector('#band-chess').scrollIntoView({behavior:'instant'}));
     // Losing the context rebuilds the holds. An early frame can still
     // have the right colour from the preceding flight. Check again
     // across the layout and paint following the static landing.
     await page.waitFor(async()=>{
       const header=document.querySelector('#site-header'),band=document.querySelector('#band-chess');
       await document.fonts.ready;
       for(let frame=0;frame<8;frame++){
         await new Promise(requestAnimationFrame);
         if(getComputedStyle(header).color!==getComputedStyle(band).color &&
           !header.hasAttribute('data-wet-filter'))return false;
       }
       return true;
     });
   }
   await page.screenshot(path.join(o.out,'passage.png'));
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
 const result={size:o.size,mode:o.mode,elapsedMs,initial,loaded,card,preparation,problems:page.problems()};
 fs.writeFileSync(path.join(o.out,'report.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
 if(o.mode!=='failed-shell'){assert.equal(result.problems.consoleErrors.length,0);assert.equal(result.problems.exceptions.length,0);}
}finally{await browser.close();}
process.exit(process.exitCode??0);
