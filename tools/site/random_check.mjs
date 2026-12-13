#!/usr/bin/env node
// Exercise the actual scroller and router. Run with tools/site/serve.mjs on port 8100.
import assert from 'node:assert/strict';
import {parseArgs} from 'node:util';
import {setTimeout as wait} from 'node:timers/promises';
import {launch,parseSize} from './cdp.mjs';

const {values:{base,size,mode,out}} = parseArgs({options:{
  base:{type:'string',default:'http://127.0.0.1:8100'},
  size:{type:'string',default:'1280x800@1'},
  mode:{type:'string',default:'motion'}, out:{type:'string'},
}});
assert.ok(['motion','reduced','paused','no-gl'].includes(mode));
const browser=await launch({preset:'gpu'});
try {
  const init=[];
  if(mode==='paused') init.push("localStorage.setItem('ac-motion','paused')");
  if(mode==='no-gl') init.push(`{
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(kind,...args) {
      return kind.includes('webgl') ? null : original.call(this,kind,...args);
    };
  }`);
  const page=await browser.newPage({...parseSize(size),isolate:true,reducedMotion:mode==='reduced',init});
  await page.goto(base+'/');
  await page.waitFor(()=>!document.documentElement.classList.contains('site-loading'),{timeout:125000});
  const held=await page.eval(async()=>{
    await document.fonts.ready;
    const band=document.querySelector('#band-random');
    const wrap=band.closest('.seam-wrap');
    const el=wrap?.querySelector('.seam-hold');
    const start=(wrap||band).getBoundingClientRect().top+scrollY;
    const {HOLD}=await import('/static/site/lerp.js');
    const lead=HOLD.by.random.leadIn*innerHeight;
    window.seekRandom=t=>scrollTo({top:el ? start-lead+t*(lead+el.offsetHeight) : start,behavior:'instant'});
    window.digest=canvas=>{
      const {width:w,height:h}=canvas;
      const data=canvas.getContext('2d').getImageData(0,0,w,h).data;
      let hash=0;
      for(let i=0;i<data.length;i+=44) hash=Math.imul(31,hash)+data[i]+data[i+1]*256+data[i+2]*65536|0;
      return hash;
    };
    return !!el;
  });
  assert.equal(held,mode==='motion');
  async function sample(t) {
    await page.eval(t=>window.seekRandom(t),t);
    await wait(150);
    return page.eval(()=>window.digest(document.querySelector('#band-random canvas')));
  }
  if (held) {
    const checkpoints=[.17,.26,.38,.56,.672,.746,.807,.915,1];
    const frames=[];
    for(const t of checkpoints) frames.push(await sample(t));
    assert.equal(new Set(frames).size,frames.length);
    for(const t of [...checkpoints].reverse()) assert.equal(await sample(t),frames.pop(),'rewind at '+t);
  }
  await sample(1);
  await wait(950);
  const hit=await page.eval(()=>{
    const link=document.querySelector('#band-random .band-cta a');
    const r=link.getBoundingClientRect();
    return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('a')===link;
  });
  if(out) await page.screenshot(out+'-band.png');
  assert.ok(hit,'Open Random must be in the viewport and clickable at release');
  await page.eval(()=>document.querySelector('#band-random .band-title a').click());
  await page.waitFor(()=>document.querySelector('main[data-page="random"]')&&!document.documentElement.dataset.xp);
  await wait(950);
  if(out) await page.screenshot(out+'-page.png');
  assert.ok(await page.eval(()=>document.querySelector('.d-next-card').pathname==='/science/' &&
    document.documentElement.scrollWidth<=innerWidth && document.querySelectorAll('.bos-picture canvas').length===2));
  for (const kind of ['cave','city']) {
    const button='[data-action="'+kind+'"]';
    if(mode==='paused'||mode==='reduced') {
      assert.ok(await page.eval(sel=>document.querySelector(sel).hidden,button));
      continue;
    }
    const picture='[data-print="'+kind+'"] canvas';
    const read=()=>page.eval(sel=>window.digest(document.querySelector(sel)),picture);
    const before=await read();
    await page.click(button);
    await wait(1070);
    assert.notEqual(await read(),before,kind+' action');
    await page.waitFor(()=>!document.querySelector('.bos-print button[aria-disabled]'));
    assert.equal(await read(),before,kind+' returns to rest');
  }
  await page.eval(()=>history.back());
  await page.waitFor(()=>document.querySelector('main[data-page="home"] #band-random canvas')&&!document.documentElement.dataset.xp);
  await wait(600);
  assert.ok(await page.eval(()=>{
    const link=document.querySelector('#band-random .band-title a');
    const r=link.getBoundingClientRect();
    return r.top>=0 && r.bottom<=innerHeight && getComputedStyle(link).visibility==='visible';
  }),'Back lands at the finished print');
  const {exceptions,consoleErrors}=page.problems();
  assert.deepEqual(exceptions,[]);
  assert.deepEqual(consoleErrors,[]);
  console.log('Random passed',mode,size);
} finally {await browser.close();}
