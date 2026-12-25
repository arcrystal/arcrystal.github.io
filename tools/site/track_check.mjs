#!/usr/bin/env node
// Focused Racing playback: exact progress seeks, screenshots and frame pacing.
// node tools/site/track_check.mjs [--size 1440x900] [--out /tmp/racing-track] [--preset gpu|nowebgl] [--reduced-motion] [--full]
import fs from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {launch} from './cdp.mjs';
import {NOVAE,STARDUST,ICE_SPRAY} from '../../static/site/scene/dew-config.js';
const {values:o}=parseArgs({options:{base:{type:'string',default:'http://localhost:8100/'},full:{type:'boolean',default:false},size:{type:'string',default:'1440x900'},out:{type:'string',default:'/tmp/racing-track'},preset:{type:'string',default:'gpu'},'reduced-motion':{type:'boolean',default:false},lifecycle:{type:'boolean',default:false},paused:{type:'boolean',default:false},'context-loss':{type:'boolean',default:false}}});
const [width,height]=o.size.split('x').map(Number),wait=ms=>new Promise(r=>setTimeout(r,ms));
fs.mkdirSync(o.out,{recursive:true});
const browser=await launch({preset:o.preset});
try{
 const page=await browser.newPage({width,height,deviceScaleFactor:width<600?2:1,mobile:width<600});
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`
   window.__trackWarnings=[];
   window.__trackDraws=[];
   window.__plumes=0;
   window.__lifted=0;
   if(typeof WebGL2RenderingContext!=='undefined'){
     const draw=WebGL2RenderingContext.prototype.drawArraysInstanced;
     WebGL2RenderingContext.prototype.drawArraysInstanced=function(...a){
       if(a[0]===this.TRIANGLE_STRIP && a[2]===4 && a[3]>1 && this.canvas.classList?.contains('scene')){
         // The ink and planet plumes overlap at .20–.254.
         if(a[3]>1000)window.__lifted=a[3];else window.__plumes=a[3];
       }
       if(a[2]===6 && a[3]>100){
         window.__trackDraws.push(a[3]);
         if(window.__trackDraws.length>100)window.__trackDraws.shift();
       }
       return draw.apply(this,a);
     };
   }
   const warn=console.warn;
   console.warn=(...a)=>{window.__trackWarnings.push(a.map(String).join(' '));warn.apply(console,a);};
 `});
 if(o.paused)await page.send('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('ac-motion','paused');"});
 if(o['reduced-motion'])await page.setMedia({reducedMotion:true});
 await page.goto(o.base,{waitUntil:'load'});
 await page.waitFor(()=>document.documentElement.classList.contains('app-ready'));
 if(!o.paused&&!o['reduced-motion']&&o.preset!=='nowebgl')await page.waitFor(async()=>{const {getScene}=await import('/static/site/scene/scene.js');return getScene()?.iceReady();},{timeout:120000});
 await page.waitFor(()=>document.documentElement.classList.contains('visuals-ready'),{timeout:125000});
 await wait(1000);
 const seek=async P=>page.eval(async P=>{
   const {glassRaw,holdFor,HOLD}=await import('/static/site/lerp.js');
   const band=document.querySelector('[data-band="racing"]'),wrap=band.closest('.seam-wrap');
   if(!wrap){scrollTo({top:band.getBoundingClientRect().top+scrollY-90,behavior:'instant'});return false;}
   const h=wrap.querySelector('[data-to="glass"]'),top=wrap.getBoundingClientRect().top+scrollY,lead=holdFor('glass').leadIn*innerHeight;
   scrollTo({top:top-lead+glassRaw(P,innerWidth<700||matchMedia('(pointer:coarse)').matches?HOLD.pinTouch:HOLD.pin)*(h.offsetHeight+lead),behavior:'instant'});return true;
 },P);
 const loose=width<700?STARDUST.orbit.tall:STARDUST.orbit.wide;
 const plumesReady=()=>page.eval(n=>window.__plumes===(innerWidth<700?9:12) &&
   window.__trackDraws.includes(n+(innerWidth<700?9120:20748)),loose);
 const science=()=>page.eval(()=>{
   const band=document.querySelector('.band--science'),figure=band.querySelector('.sx-band-sim');
   const stage=figure.querySelector('.sx-pulsar-stage').getBoundingClientRect();
   const link=band.querySelector('.band-cta a'),r=link.getBoundingClientRect();
   return {x:stage.left+stage.width/2,y:stage.top+stage.height/2,title:band.querySelector('.band-title').getBoundingClientRect().top,
     live:figure.classList.contains('is-live')&&!figure.inFlight,collapse:figure.collapse,
     link:link.contains(document.elementFromPoint(r.left+6,r.top+5)),particles:window.__lifted};
 });
 const active=await seek(-.2);await wait(1000);
 const landing=await science();
 const checkPinned=s=>{
   if(Math.hypot(s.x-landing.x,s.y-landing.y)>.6||Math.abs(s.title-landing.title)>.6)
     throw Error('Science moved before the breakup '+JSON.stringify({landing,s}));
 };
 if(active&&o.full&&(!landing.live||!landing.link))throw Error('Missing live Science landing');
 const early=o.full?[-.16,-.124,-.074,-.04,.05,.125,.185,.225,.26,.29,.31,.325,.358,.38,.435,.48]:[];
 let population;
 const collapse=o.full?[.504,.518,.526,.531,.536]:[];
 const impacts=o.full?[.55,.56,.564,.567,.575,.58,.585,.592,.595,.604,.615,.62,.63]:[.58];
 for(const P of [...early,.50,...collapse,.54,...impacts,.65,...(o.full?[.69,.735,.765]:[]),.78,...(o.full?[.805,.825,.833]:[]),.84,...(o.full?[.85,.859,.86,.861]:[]),.89,.93,.97,...(o.full?[.985,1.005]:[]),1.02,1.06,1.08,1.14,1.19]){
   const on=await seek(P);
   // The scroll follower draws intermediate frames for a small seek.
   // Count only settled frames, particularly across a draw cutoff.
   await wait(250);
   await page.eval(()=>{window.__trackDraws=[];window.__plumes=0;window.__lifted=0;});
   await wait(100);
   if(on && o.full && P<=.26){
     const s=await science();
     if(P<=-.124)checkPinned(s);
     if(P===-.16&&(!s.live||!s.link||s.collapse<.45||s.collapse>.7))throw Error('Missing live Science during contraction '+JSON.stringify(s));
     const burst=P>=(width<700?NOVAE.tall:NOVAE.wide)[0];
     if(burst&&(s.live||s.link))throw Error('Science still interactive after the explosion');
     if((s.particles>1000)!==(burst&&P<NOVAE.spent))throw Error('Missing or lingering Science grains at '+P);
   }
   if(on && o.full && (P===.31 || P===.38 || P===.435)){
     // All eight planets and their moons draw plumes and moving grains.
     if(!(await plumesReady()))throw Error('Missing cloud or grain stream at '+P);
   }
   if(on && P>=.48 && P<=.615){
     // The diffuse grains outlive the last planet and surround the
     // collapsing star. Only impact debris remains after the drain.
     const airborne=await page.eval(n=>window.__trackDraws.includes(n),loose);
     if(airborne!==(P<STARDUST.orbit.end))throw Error('Unexpected free dust population at '+P);
   }
   if(on && o.full && (P===.585 || P===.65 || P===.69)){
     // The fine spray must stay in flight through the return to the disc.
     const jets=await page.eval(()=>window.__trackDraws.includes(innerWidth<700?4310:8513));
     if(!jets)throw Error('Missing impact jet at '+P);
   }
   if(on && o.full && [.615,.63,.65,.69,.78,.89].includes(P)){
     // The ice joins the ring particles on impact. Follow both groups
     // through the bend and check the whole pass ends before the lanes.
     const ring=width<700?800:1900, ice=width<700?ICE_SPRAY.tall:ICE_SPRAY.wide;
     const draws=await page.eval(()=>window.__trackDraws);
     if(draws.includes(ring)!==(P<ICE_SPRAY.contact) ||
        draws.includes(ring+ice)!==(P>ICE_SPRAY.contact && P<.84))throw Error('Unexpected ice or ring debris at '+P);
   }
   if(on && P>=.89 && P<=1.08){
     // After the secondary arc disappears, every surviving fleck keeps
     // its own instance through the hot and cooled stages.
     const count=await page.eval(()=>window.__trackDraws.at(-1));
     if(!count)throw Error('Missing orbital grains at '+P);
     population??=count;
     if(count!==population)throw Error('Shard population changed during cooling at '+P);
   }
   await page.screenshot(path.join(o.out,`p${P}.png`));if(!on)break;
 }
 // Exercise moving playback in both directions rather than relying solely on exact seeks.
 const pacing=await page.eval(async full=>{
   const {glassRaw,holdFor,HOLD}=await import('/static/site/lerp.js');
   const band=document.querySelector('[data-band="racing"]'),wrap=band.closest('.seam-wrap');if(!wrap)return null;
   const h=wrap.querySelector('[data-to="glass"]'),top=wrap.getBoundingClientRect().top+scrollY,lead=holdFor('glass').leadIn*innerHeight,dt=[],raf=[];
   let last=performance.now(),lastStamp=null;
   const start=full?-.2:.52,span=1.17-start,len=full?440:220,turn=full?280:140;
   for(let i=0;i<len;i++){
     const stamp=await new Promise(requestAnimationFrame);if(lastStamp!==null)raf.push(stamp-lastStamp);lastStamp=stamp;const t=performance.now();dt.push(t-last);last=t;
     const P=start+span*(i<turn?i/turn:1-(i-turn)/(len-turn));
     scrollTo({top:top-lead+glassRaw(P,innerWidth<700||matchMedia('(pointer:coarse)').matches?HOLD.pinTouch:HOLD.pin)*(h.offsetHeight+lead),behavior:'instant'});
   }
   dt.sort((a,b)=>a-b);raf.sort((a,b)=>a-b);return {p50:dt[len/2],p90:dt[Math.floor(.9*len)],worst:dt.at(-1),rafP90:raf[Math.floor(raf.length*.9)],rafWorst:raf.at(-1),missedFrames:raf.filter(x=>x>25).length};
 },o.full);
 if(active&&o.full){
   await page.eval(()=>{window.__lifted=0;});
   await seek(-.124);await wait(350);
   const reverse=await science();
   checkPinned(reverse);
   if(reverse.live||reverse.particles<1000)throw Error('Missing reverse breakup');
   await seek(-.2);await wait(350);
   const back=await science();
   checkPinned(back);
   if(!back.live||!back.link||back.collapse>.01)throw Error('Science did not recover on rewind');
 }
 await seek(.9);await wait(300);await page.screenshot(path.join(o.out,'reverse-p0.9.png'));
 await seek(1.19);await wait(300);
 await page.eval(()=>scrollBy({top:200,behavior:'instant'}));await wait(350);
 await page.screenshot(path.join(o.out,'released.png'));
 if(o.lifecycle){
   await page.eval(()=>{window.__trackDraws=[];});
   for(const [w,h] of [[900,650],[390,844],[width,height]])await page.setViewport({width:w,height:h,deviceScaleFactor:w<600?2:1,mobile:w<600});
   await page.waitFor(async()=>{const {getScene}=await import('/static/site/scene/scene.js');return getScene()?.iceReady();},{timeout:120000});await seek(-.2);await wait(800);await seek(.9);await wait(400);
   await page.screenshot(path.join(o.out,'resized-p0.9.png'));
   if(!(await page.eval(()=>window.__trackDraws.length)))throw new Error('Resize did not recover the shard renderer.');
   if(await page.eval(()=>document.querySelector('[data-menu-toggle]')?.getBoundingClientRect().width>0)){
     await page.click('[data-menu-toggle]');
     await page.waitFor(()=>document.querySelector('[data-menu-toggle]').getAttribute('aria-expanded')==='true');
     await wait(320);
   }
   await page.click('.site-nav [data-nav="racing"]');
   await page.waitFor(()=>location.pathname.includes('/athletics/'),{timeout:12000});await wait(2000);
   await page.screenshot(path.join(o.out,'destination.png'));
 }
 if(o['context-loss']){
   if(!(await page.eval(()=>!!document.querySelector('[data-band="racing"]')))){await page.goto(o.base,{waitUntil:'load'});await page.waitFor(async()=>{const {getScene}=await import('/static/site/scene/scene.js');return getScene()?.iceReady();},{timeout:120000});}
   await page.waitFor(()=>document.documentElement.classList.contains('visuals-ready'),{timeout:125000});
   await page.eval(()=>{const c=document.querySelector('canvas.scene'),gl=c.getContext('webgl2');window.__lostGL=gl.getExtension('WEBGL_lose_context');window.__lostGL.loseContext();});
   await wait(300);await page.screenshot(path.join(o.out,'context-lost.png'));
   await page.eval(()=>window.__lostGL.restoreContext());
   await page.waitFor(async()=>{const {getScene}=await import('/static/site/scene/scene.js');return getScene()?.iceReady();},{timeout:120000});
   await seek(-.2);await wait(300);await page.eval(()=>{window.__trackDraws=[];window.__plumes=0;});
   await seek(.358);await wait(400);
   if(!(await plumesReady()))throw Error('Dust streams missing after context restoration.');
   await page.eval(()=>{window.__trackDraws=[];});
   await seek(.84);await wait(300);await page.screenshot(path.join(o.out,'context-restored.png'));
   if(!(await page.eval(()=>window.__trackDraws.length)))throw new Error('Orbit draws missing after context restoration.');
 }
 console.log(JSON.stringify({size:o.size,pacing,card:await page.eval(()=>{const r=document.querySelector('.r-band-race')?.getBoundingClientRect();if(!r)return null;return [r.x,r.y,r.width,r.height];}),warnings:await page.eval(()=>window.__trackWarnings),problems:page.problems()},null,2));
 const p=page.problems();if((await page.eval(()=>window.__trackWarnings)).length||p.consoleErrors.length||p.exceptions.length||p.httpErrors.length||p.failedRequests.length)process.exitCode=1;
}finally{await browser.close();}
