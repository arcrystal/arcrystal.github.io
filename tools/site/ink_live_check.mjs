#!/usr/bin/env node
// First-seed framebuffer safety, real motion at fixed scroll, and seek/arrival
// continuity in the actual scene. Numerical transport lives in ink_fluid_check.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {parseArgs} from 'node:util';
import {launch,parseSize} from './cdp.mjs';
const {values:o}=parseArgs({options:{size:{type:'string',default:'1280x800@1'},out:{type:'string',default:'/tmp/ink-live-check'}}});
fs.mkdirSync(o.out,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),browser=await launch({preset:'gpu'});
try{
 const page=await browser.newPage(parseSize(o.size));
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`
   window.__inkLive={steps:0,mix:0,layers:0,occupancyDraws:0};
   const proto=WebGL2RenderingContext.prototype,names=new WeakMap();
   const locate=proto.getUniformLocation,set=proto.uniform1f,setInt=proto.uniform1i;
   proto.getUniformLocation=function(p,name){const l=locate.call(this,p,name);if(l)names.set(l,name);return l;};
   proto.uniform1f=function(l,value){
     const n=l&&names.get(l);
     if(n==='uConfinement')window.__inkLive.steps++;
     if(n==='uMix')window.__inkLive.mix=value;
     return set.call(this,l,value);
   };
   proto.uniform1i=function(l,value){
     const n=l&&names.get(l);
     if(n==='uLayerCount')window.__inkLive.layers=value;
     if(n==='uOccEnabled'&&value)window.__inkLive.occupancyDraws++;
     return setInt.call(this,l,value);
   };
 `});
 await page.goto('http://127.0.0.1:8100/',{waitUntil:'load'});
 await page.waitFor(()=>!document.documentElement.classList.contains('site-loading'),{timeout:125000});
 await page.waitFor(async()=>(await import('/static/site/scene/scene.js')).getScene()?.inkReady(),{timeout:60000});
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
 const state=()=>page.eval(async()=>({
   ...window.__inkLive,scrollY,error:document.querySelector('canvas.scene').getContext('webgl2').getError(),
   ready:(await import('/static/site/scene/scene.js')).getScene().inkReady()
 }));
 const initial=await state();assert.equal(initial.error,0,'loading must leave no WebGL error');
 const phases=[];
 for(const P of [.18,.49,.59,.66,.755]){
   await page.eval(P=>window.__seek(P),P);await sleep(600);
   const s=await state();assert.equal(s.error,0,`first entry P${P}`);assert.equal(s.ready,true);phases.push({P,...s});
 }
 const before=await state(),a=await page.screenshot(path.join(o.out,'held-before.png'));
 await sleep(2200);
 const b=await page.screenshot(path.join(o.out,'held-after.png')),after=await state();
 assert.equal(after.scrollY,before.scrollY,'scroll must stay fixed');
 // At rest the film plays on in slow motion (scene/ink-clock.js): the water steps at the rest rate.
 const {INK_CLOCK}=await import('../../static/site/scene/ink-clock.js');
 const expected=INK_CLOCK.water*INK_CLOCK.rest*2.2*60,steps=after.steps-before.steps;
 assert.ok(steps>=.5*expected,`the live solver advances while scroll is fixed (${steps} steps, ${expected.toFixed(1)} expected)`);
 assert.ok(steps<=2*expected+3,`at rest the water runs in slow motion (${steps} steps, ${expected.toFixed(1)} expected)`);
 assert.equal(after.layers,parseSize(o.size).width<700?4:8,'the same depth-layered carrier renders all material phases');
 assert.equal(after.error,0);
 const difference=await page.eval(async(a,b)=>{
   const pixels=async src=>{
     const image=new Image();image.src='data:image/png;base64,'+src;await image.decode();
     const c=new OffscreenCanvas(160,100),x=c.getContext('2d');x.drawImage(image,0,0,160,100);return x.getImageData(0,0,160,100).data;
   };
   const x=await pixels(a),y=await pixels(b);let sum=0,changed=0;
   for(let i=0;i<x.length;i+=4){const d=(Math.abs(x[i]-y[i])+Math.abs(x[i+1]-y[i+1])+Math.abs(x[i+2]-y[i+2]))/3;sum+=d;if(d>3)changed++;}
   return {mean:sum/(x.length/4),changed:changed/(x.length/4)};
 },a.buffer.toString('base64'),b.buffer.toString('base64'));
 console.log('held difference',JSON.stringify(difference));
 assert.ok(difference.mean>.1&&difference.changed>.005,'ink visibly moves in slow motion, beyond subpixel grain');
 for(const P of [.78,.84,.91,.98,1.08,1.14,1.198,.92,.755]){
   await page.eval(P=>window.__seek(P),P);await sleep(450);
   const s=await state();assert.equal(s.error,0,`seek P${P}`);assert.equal(s.ready,true);phases.push({P,...s});
 }
 assert.ok(phases.some(s=>s.P>=.84&&s.occupancyDraws>before.occupancyDraws),'collection uses actual occupancy fields');
 const problems=page.problems();assert.equal(problems.consoleErrors.length,0);assert.equal(problems.exceptions.length,0);
 const report={size:o.size,initial,fixedScroll:{seconds:2.2,steps:after.steps-before.steps,difference},phases,problems};
 fs.writeFileSync(path.join(o.out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{await browser.close();}
process.exit(process.exitCode??0);
