#!/usr/bin/env node
// Keep the prepared rendering path usable when float attachments are absent.
import assert from 'node:assert/strict';
import {launch} from './cdp.mjs';
const browser=await launch({preset:'gpu'});
try{
 const page=await browser.newPage({width:1000,height:760});
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`
  const api=WebGL2RenderingContext.prototype,extension=api.getExtension;
  api.getExtension=function(name){return name==='EXT_color_buffer_float'?null:extension.call(this,name);};
 `});
 await page.goto('http://127.0.0.1:8100/',{waitUntil:'load'});
 await page.waitFor(()=>!document.documentElement.classList.contains('site-loading'),{timeout:125000});
 const stages=[];
 for(const P of [null,.65,.90,1.16,.65]){
  const stage=await page.eval(async P=>{
   const {getScene}=await import('/static/site/scene/scene.js'),L=await import('/static/site/lerp.js');
   if(P!==null){
    const el=document.querySelector('.seam-hold[data-to="ink"]'),wrap=el.closest('.seam-wrap'),hold=L.holdFor('ink');
    const shift=parseFloat(wrap.querySelector('.band').style.getPropertyValue('--held-shift'))||0;
    const start=wrap.getBoundingClientRect().top+scrollY-hold.leadIn*innerHeight;
    scrollTo({top:start+L.inkRaw(P)*(el.offsetHeight+shift+(hold.leadIn+hold.leadOut)*innerHeight),behavior:'instant'});
    await new Promise(r=>setTimeout(r,600));
   }
   const scene=getScene();return {P,ready:scene.inkReady(),status:scene.loadingStatus(),glError:document.querySelector('canvas.scene').getContext('webgl2').getError()};
  },P);stages.push(stage);
 }
 const problems=page.problems();console.log(JSON.stringify({floatRendering:false,stages,problems},null,2));
 for(const stage of stages){assert.equal(stage.ready,true);assert.equal(stage.status.ready,true);assert.equal(stage.glError,0);}
 assert.equal(problems.consoleErrors.length,0);assert.equal(problems.exceptions.length,0);
}finally{await browser.close();}
process.exit(process.exitCode??0);
