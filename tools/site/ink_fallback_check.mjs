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
}finally{await browser.close();}
process.exit(process.exitCode??0);
