#!/usr/bin/env node
// Missing float attachments select finished static Chess once, remove its
// long hold, and leave other scenes ready. No old fluid movie is substituted.
import assert from 'node:assert/strict';
import {parseArgs} from 'node:util';
import {launch} from './cdp.mjs';
const {values:o}=parseArgs({options:{base:{type:'string',default:'http://127.0.0.1:8100'}}});
const browser=await launch({preset:'gpu'});
try{
 const page=await browser.newPage({width:1000,height:760});
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`
  const api=WebGL2RenderingContext.prototype,extension=api.getExtension;
  api.getExtension=function(name){return name==='EXT_color_buffer_float'?null:extension.call(this,name);};
 `});
 await page.goto(o.base+'/',{waitUntil:'load'});
 await page.waitFor(()=>!document.documentElement.classList.contains('site-loading'),{timeout:125000});
 await page.waitFor(()=>document.documentElement.classList.contains('ink-static'),{timeout:10000});
 const stages=[];
 for(const where of ['top','chess','top','chess']){
  const stage=await page.eval(async where=>{
   const {getScene}=await import('/static/site/scene/scene.js');
   const band=document.querySelector('.band[data-style="ink"]');
   if(where==='top')scrollTo({top:0,behavior:'instant'});else band.scrollIntoView({behavior:'instant',block:'center'});
   await new Promise(r=>setTimeout(r,650));const scene=getScene(),rect=band.getBoundingClientRect();
   return {where,static:document.documentElement.classList.contains('ink-static'),inkHolds:document.querySelectorAll('.seam-hold[data-to="ink"]').length,
    otherHolds:Array.from(document.querySelectorAll('.seam-hold')).map(e=>e.dataset.to),visible:rect.bottom>0&&rect.top<innerHeight,
    ready:scene.inkReady(),status:scene.loadingStatus(),glError:document.querySelector('canvas.scene').getContext('webgl2').getError()};
  },where);stages.push(stage);
 }
 const problems=page.problems();console.log(JSON.stringify({floatRendering:false,stages,problems},null,2));
 for(const stage of stages){
  assert.equal(stage.static,true);assert.equal(stage.inkHolds,0);assert.ok(stage.otherHolds.includes('glass'),'Racing retains its transition');
  assert.equal(stage.ready,true);assert.equal(stage.status.ready,true);assert.equal(stage.glError,0);if(stage.where==='chess')assert.equal(stage.visible,true);
 }
 assert.equal(problems.consoleErrors.length,0);assert.equal(problems.exceptions.length,0);
 // Leave the real reel and the Scotch Game accessible in both the
 // CSS-only scene and the reduced-motion version of the homepage.
 for(const mode of ['no-webgl','reduce']){
  const view=await browser.newPage({width:390,height:844,mobile:true,deviceScaleFactor:2});
  if(mode==='no-webgl'){
   await view.send('Page.addScriptToEvaluateOnNewDocument',{source:`
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(name,...args){
     return name.includes('webgl')?null:original.call(this,name,...args);
    };`});
  }else{
   await view.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  }
  await view.goto(o.base+'/',{waitUntil:'load'});
  await view.waitFor(()=>!document.documentElement.classList.contains('site-loading'),{timeout:125000});
  const result=await view.eval(async()=>{
   const count=document.querySelectorAll('.seam-hold[data-to="ink"]').length;
   const reel=document.querySelector('[data-reel]');
   const board=document.querySelector('.band--chess .pv-board-wrap');
   board.scrollIntoView({behavior:'instant',block:'center'});
   await new Promise(resolve=>setTimeout(resolve,400));
   const box=board.getBoundingClientRect();
   return {count,photos:reel.querySelectorAll('img').length,opacity:getComputedStyle(reel).opacity,
    visible:box.height>0&&box.bottom>0&&box.top<innerHeight,
    link:!!document.querySelector('.band--chess a[href*="chess"]')};
  });
  console.log(mode,result);
  assert.deepEqual(result,{count:0,photos:12,opacity:'1',visible:true,link:true});
  assert.deepEqual(view.problems().exceptions,[]);
 }
}finally{await browser.close();}
process.exit(process.exitCode??0);
