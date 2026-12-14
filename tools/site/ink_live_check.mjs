#!/usr/bin/env node
// Prepared material lifecycle: submerged descent, collection at rest, reverse seeks,
// completion and resources. Frame pacing is measured separately by seam_perf.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {parseArgs} from 'node:util';
import {launch,parseSize} from './cdp.mjs';
import {TILE_SCHEDULES} from '../../static/site/scene/ink-tiles-plan.js';
const {values:o}=parseArgs({options:{size:{type:'string',default:'1280x800@1'},out:{type:'string',default:'/tmp/ink-live-check'},base:{type:'string',default:'http://127.0.0.1:8100'},lifecycle:{type:'boolean',default:false}}});
fs.mkdirSync(o.out,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),browser=await launch({preset:'gpu'});
try{
 const page=await browser.newPage(parseSize(o.size));
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`
   window.__inkLive={materialDraws:0,legacySteps:0};
   const proto=WebGL2RenderingContext.prototype,names=new WeakMap();
   const locate=proto.getUniformLocation,set=proto.uniform1f,vector=proto.uniform1fv;
   proto.getUniformLocation=function(p,name){const l=locate.call(this,p,name);if(l)names.set(l,name);return l;};
   proto.uniform1fv=function(l,value){if(l&&/^uBodyTimes/.test(names.get(l)||''))window.__inkLive.materialDraws++;return vector.call(this,l,value);};
   proto.uniform1f=function(l,value){
     const n=l&&names.get(l);
     if(n==='uConfinement')window.__inkLive.legacySteps++;
     if(n==='uMaterialP')window.__inkLive.materialDraws++;
     return set.call(this,l,value);
   };
 `});
 await page.goto(o.base+'/',{waitUntil:'load'});
 await page.waitFor(()=>!document.documentElement.classList.contains('site-loading'),{timeout:125000});
 await page.waitFor(async()=>(await import('/static/site/scene/scene.js')).getScene()?.inkReady(),{timeout:60000});
 assert.equal(await page.eval(()=>document.documentElement.classList.contains('ink-static')),false,'live checks require the animated ink renderer');
 await page.eval(async()=>{
   const L=await import('/static/site/lerp.js');
   window.__seek=P=>{
     const el=document.querySelector('.seam-hold[data-to="ink"]'),wrap=el.closest('.seam-wrap');
     const pin=matchMedia('(pointer:coarse)').matches||innerWidth<700?L.HOLD.pinTouch:L.HOLD.pin;
     const hold=L.holdFor('ink',pin),shift=parseFloat(wrap.querySelector('.band').style.getPropertyValue('--held-shift'))||0;
     const start=wrap.getBoundingClientRect().top+scrollY-hold.leadIn*innerHeight;
     scrollTo({top:start+L.inkRaw(P,pin)*(el.offsetHeight+shift+(hold.leadIn+hold.leadOut)*innerHeight),behavior:'instant'});
   };
 });
 const state=()=>page.eval(async()=>{
   const scene=(await import('/static/site/scene/scene.js')).getScene(),s=scene.inkState();
   return {...window.__inkLive,scrollY,error:document.querySelector('canvas.scene').getContext('webgl2').getError(),ready:scene.inkReady(),
     clock:s.clock?{...s.clock,bodyTimes:Array.from(s.clock.bodyTimes)}:null,
     static:s.static,tiles:s.tiles,fractions:Array.from(s.collectedFractions??[]),completed:s.completed,gpuBytes:s.gpuBytes,displayBytes:s.allocation?.displayBytes??0,cpuBytes:s.cpuBytes,nodes:s.nodes,keys:s.keys};
 });
 const initial=await state();assert.equal(initial.error,0,'loading must leave no WebGL error');
 const phases=[];
 for(const P of [.18,.49,.568,.66,.755,.84]){
   await page.eval(P=>window.__seek(P),P);await sleep(650);
   const s=await state();assert.equal(s.error,0,`first entry P${P}`);assert.equal(s.ready,true);phases.push({P,...s});
   if(P===.568){
     await sleep(4000);
     const diving=await state();
     assert.equal(diving.scrollY,s.scrollY,'the camera stays parked during the plunge');
     assert.ok(diving.clock.material>s.clock.material+.02,'wet ink advances while scroll is held underwater');
     assert.equal(diving.completed,0,'the underwater hold cannot advance the chess-piece handoff');
     phases.push({P,...diving});
   }
 }
 await sleep(1200);
 const before=await state();assert.ok(before.clock&&before.fractions.length===32,'clock and all32 material fractions are observable');
 const a=await page.screenshot(path.join(o.out,'held-before.png'));
 const held=await page.eval(async()=>{
   const scene=(await import('/static/site/scene/scene.js')).getScene(),out=[],start=performance.now();
   await new Promise(done=>{const tick=t=>{const s=scene.inkState();out.push({at:t-start,scrollY,
     material:s.clock.material,anchor:s.clock.anchor,phase:s.clock.phase,envelope:s.clock.envelope,fractions:Array.from(s.collectedFractions)});
     if(t-start>=9400)done();else requestAnimationFrame(tick);};requestAnimationFrame(tick);});return out;
 });
 fs.writeFileSync(path.join(o.out,'held-states.json'),JSON.stringify(held,null,2));
 const b=await page.screenshot(path.join(o.out,'held-after.png')),after=await state();
 fs.writeFileSync(path.join(o.out,'held-endpoints.json'),JSON.stringify({before,after},null,2));
 assert.equal(after.scrollY,before.scrollY,'scroll stays fixed');
 assert.equal(after.legacySteps,before.legacySteps,'old live accumulation no longer runs');
 assert.ok(after.materialDraws-before.materialDraws>100,'prepared material continues drawing');
 assert.equal(after.error,0);
 for(const s of held)assert.ok(Math.abs(s.material-s.anchor)<=.00801,'bounded material clock');
 const maxExcursion=Math.max(...Array.from({length:32},(_,i)=>Math.max(...held.map(s=>s.fractions[i]))-Math.min(...held.map(s=>s.fractions[i]))));
 assert.ok(maxExcursion<=.0601,`mass excursion ${maxExcursion}`);
 const range=Math.max(...held.map(s=>s.material))-Math.min(...held.map(s=>s.material));assert.ok(range>.0001,'held material breathes');
 const first=held[0],phaseDistance=s=>Math.abs(Math.atan2(Math.sin(s.phase-first.phase),Math.cos(s.phase-first.phase)));
 const wrapped=held.filter(s=>s.at>=first.at+8850).reduce((a,b)=>phaseDistance(a)<phaseDistance(b)?a:b);
 const closure=Math.abs(wrapped.material-first.material);assert.ok(closure<.0002,'a full breath returns to the same material state');
 const difference=await page.eval(async(a,b)=>{
   const pixels=async src=>{const image=new Image();image.src='data:image/png;base64,'+src;await image.decode();
     const c=new OffscreenCanvas(160,100),x=c.getContext('2d');x.drawImage(image,0,0,160,100);return x.getImageData(0,0,160,100).data;};
   const x=await pixels(a),y=await pixels(b);let sum=0,changed=0;
   for(let i=0;i<x.length;i+=4){const d=(Math.abs(x[i]-y[i])+Math.abs(x[i+1]-y[i+1])+Math.abs(x[i+2]-y[i+2]))/3;sum+=d;if(d>3)changed++;}
   return {mean:sum/(x.length/4),changed:changed/(x.length/4)};
 },a.buffer.toString('base64'),b.buffer.toString('base64'));
 // Pixel comparison is diagnostic: after ~one full breath the scene SHOULD
 // nearly match, unlike the old permanently evolving fluid check.
 for(const P of [.91,.98,1.04,1.12,1.198,.92,.755]){
   await page.eval(P=>window.__seek(P),P);await sleep(600);
   const s=await state();assert.equal(s.error,0,`seek P${P}`);assert.equal(s.ready,true);phases.push({P,...s});
   assert.equal(s.static,false);
   assert.equal(s.tiles.docked,TILE_SCHEDULES.filter(tile=>tile.dock<=s.clock.anchor).length,'board ownership follows each square through the descent to the seabed');
   assert.equal(s.tiles.wet,TILE_SCHEDULES.filter(tile=>tile.outline<=s.clock.anchor&&s.clock.anchor<tile.dock).length,'aligned squares keep their wet material during absorption');
   assert.equal(s.tiles.spreading,TILE_SCHEDULES.filter(tile=>tile.contact<=s.clock.anchor&&s.clock.anchor<tile.outline).length,'contact precedes the spreading footprint');
   if(P>=1.04){assert.equal(s.completed,32,'all32 pieces finish before arrival');assert.ok(s.fractions.every(x=>x>.995));}
 }
 const phone=parseSize(o.size).width<700;
 for(const s of phases){
   assert.ok(s.gpuBytes-s.displayBytes<=(phone?16:32)*1048576,'material and water GPU budget');
   assert.ok(s.displayBytes<=(phone?0:8*3840*2160),'two display-resolution smoke layers');
   assert.ok(s.cpuBytes<=(phone?32:64)*1048576,'CPU plan budget');
 }
 const lifecycle=[];
 if(o.lifecycle){
   async function resumeAt(P){
     await page.waitFor(async()=>(await import('/static/site/scene/scene.js')).getScene()?.inkReady(),{timeout:120000});
     await page.eval(P=>window.__seek(P),P);
     await page.waitFor(async P=>{
       const s=(await import('/static/site/scene/scene.js')).getScene()?.inkState();
       return s?.static===false && Math.abs((s.clock?.anchor??-1)-P)<.002;
     },{timeout:20000,args:[P]});
     const snapshot=await state();assert.equal(snapshot.error,0);assert.equal(snapshot.ready,true);
     return snapshot;
   }
   // Consecutive sizes deliberately interrupt obsolete preparations.
   for(const [width,height] of [[900,650],[390,844],[1000,700],[parseSize(o.size).width,parseSize(o.size).height]]){
     await page.setViewport({width,height,deviceScaleFactor:parseSize(o.size).deviceScaleFactor,mobile:parseSize(o.size).mobile});await sleep(40);
   }
   lifecycle.push({kind:'interrupted-resize',...await resumeAt(.84)});
   await page.eval(()=>document.querySelector('[data-motion-toggle]').click());
   await page.waitFor(()=>document.documentElement.classList.contains('motion-paused'));
   assert.equal(await page.eval(()=>document.querySelectorAll('.seam-hold[data-to="ink"]').length),0,'motion off removes ink hold');
   await page.screenshot(path.join(o.out,'motion-off.png'));lifecycle.push({kind:'motion-off',holds:0});
   await page.eval(()=>document.querySelector('[data-motion-toggle]').click());
   await page.waitFor(()=>!!document.querySelector('.seam-hold[data-to="ink"]'));
   lifecycle.push({kind:'motion-on',...await resumeAt(.84)});
   const loseAvailable=await page.eval(()=>{const gl=document.querySelector('canvas.scene').getContext('webgl2');window.__inkLost=gl.getExtension('WEBGL_lose_context');if(!window.__inkLost)return false;window.__inkLost.loseContext();return true;});
   if(loseAvailable){
     await sleep(500);await page.screenshot(path.join(o.out,'context-lost.png'));
     await page.eval(()=>window.__inkLost.restoreContext());
     lifecycle.push({kind:'context-restored',...await resumeAt(.84)});
   }else lifecycle.push({kind:'context-loss-extension-unavailable'});
 }
 const problems=page.problems();assert.equal(problems.consoleErrors.length,0);assert.equal(problems.exceptions.length,0);
 const report={size:o.size,initial,fixedScroll:{seconds:9.4,range,maxExcursion,closure,difference,before,after},phases,lifecycle,problems};
 fs.writeFileSync(path.join(o.out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{await browser.close();}
process.exit(process.exitCode??0);
