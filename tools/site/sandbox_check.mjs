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
    const band=document.querySelector('#band-sandbox');
    const order=[...document.querySelectorAll('[data-band]')].map(el=>el.dataset.band);
    if(order.at(-1)!=='sandbox'||order.at(-2)!=='chess') throw Error('Expected Sandbox to finish the tour after Chess');
    const wrap=band.closest('.seam-wrap');
    const el=wrap?.querySelector('.seam-hold');
    const start=(wrap||band).getBoundingClientRect().top+scrollY;
    const {HOLD}=await import('/static/site/lerp.js');
    const lead=HOLD.by.sandbox.leadIn*innerHeight;
    window.seekSandbox=t=>scrollTo({top:el ? start-lead+t*(lead+el.offsetHeight) : start,behavior:'instant'});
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
    await page.eval(t=>window.seekSandbox(t),t);
    await wait(150);
    return page.eval(()=>window.digest(document.querySelector('#band-sandbox canvas')));
  }
  if (held) {
    const checkpoints=[.012,.043,.08,.112,.17,.26,.38,.518,.56,.596,.672,.729,.785,.815,.865,.915,.95,1];
    const frames=[];
    for(const t of checkpoints) {
      frames.push(await sample(t));
      if(t===checkpoints[0]) {
        assert.ok(await page.eval(()=>{
          const top=document.querySelector('#band-sandbox .band-art').getBoundingClientRect().top;
          const ratings=document.querySelector('#band-chess [data-ratings]').getBoundingClientRect();
          const cta=document.querySelector('#band-chess .band-cta a');
          const box=cta.getBoundingClientRect(), y=box.top+box.height/2;
          const visible=y>document.querySelector('.site-header').offsetHeight && y<innerHeight;
          return top>=ratings.bottom && (!visible || document.elementFromPoint(box.left+box.width/2,y)?.closest('a')===cta);
        }),'the emerging city leaves Chess links and ratings clear');
      }
    }
    assert.equal(new Set(frames).size,frames.length);
    for(const t of [...checkpoints].reverse()) assert.equal(await sample(t),frames.pop(),'rewind at '+t);
  }
  await sample(1);
  await wait(950);
  const hit=await page.eval(()=>{
    const link=document.querySelector('#band-sandbox .band-cta a');
    const r=link.getBoundingClientRect();
    return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('a')===link;
  });
  if(out) await page.screenshot(out+'-band.png');
  assert.ok(hit,'Open Sandbox must be in the viewport and clickable at release');
  await page.eval(()=>document.querySelector('#band-sandbox .band-title a').click());
  await page.waitFor(()=>document.querySelector('main[data-page="sandbox"]')&&!document.documentElement.dataset.xp);
  await wait(950);
  if(out) await page.screenshot(out+'-page.png');
  assert.ok(await page.eval(()=>document.querySelector('.d-next-card').pathname==='/about/' &&
    document.documentElement.scrollWidth<=innerWidth));
  for (const [id,kind] of [['the-cave','cave'],['the-el','city'],['line-lab','line']]) {
    const tab='[role="tab"][data-tab="'+id+'"]';
    const panel='[data-tab-panel="'+id+'"]';
    await page.click(tab);
    await page.waitFor(sel=>document.querySelector(sel).getAttribute('aria-selected')==='true',{args:[tab]});
    const picture='[data-print="'+kind+'"] canvas';
    await page.waitFor(sel=>document.querySelector(sel)?.offsetWidth>0,{args:[picture]});
    await wait(180);
    if(out) await page.screenshot(out+'-'+kind+'.png');
    assert.ok(await page.eval(()=>document.documentElement.scrollWidth<=innerWidth),'no overflow in '+id);
    // The first CPU readback of a new plate can round a handful of
    // channels by one. Compare these proofs by mean absolute error.
    await page.eval(sel=>{
      const canvas=document.querySelector(sel);
      const read=()=>canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      const before=read();
      window.printError=()=>{
        const now=read();
        if(now.length!==before.length) throw Error('The paper changed size');
        let error=0;
        for(let i=0;i<now.length;++i) error+=Math.abs(now[i]-before[i]);
        return error/now.length;
      };
    },picture);
    const error=()=>page.eval(()=>window.printError());
    for(const control of ['palette','style','background']) {
      const choice=panel+' input[type="radio"][name="'+kind+'-'+control+'"]:not(:checked)';
      await page.eval(sel=>document.querySelector(sel).click(),choice);
      assert.ok(await error()>.1,kind+' responds to '+control);
      await page.click(panel+' [data-reset]');
      assert.ok(await error()<.01,kind+' resets '+control);
    }
    if(kind==='line') {
      await page.click(panel+' [data-add]');
      assert.ok(await error()>.1,'adding a stop extends the line');
      const left=()=>page.eval(()=>document.activeElement.style.left);
      const x=await left();
      await page.press('ArrowRight');
      assert.notEqual(await left(),x,'the keyboard moves the new stop');
      await page.press('Delete');
      assert.ok(await error()<.01,'removing the new stop restores the route');
    } else {
      await page.eval(sel=>{
        const slider=document.querySelector(sel);
        slider.value=32;
        slider.dispatchEvent(new Event('input'));
      },panel+' input[type="range"]');
      assert.ok(await error()>.1,kind+' scrubbing works even with motion off');
      await page.click(panel+' [data-reset]');
      assert.ok(await error()<.01,kind+' slider resets');
    }
    const button='[data-action="'+kind+'"]';
    if(mode==='paused'||mode==='reduced') {
      assert.ok(await page.eval(sel=>document.querySelector(sel).hidden,button));
      continue;
    }
    await page.click(button);
    await wait(1070);
    assert.ok(await error()>.1,kind+' action');
    await page.waitFor(()=>!document.querySelector('.bos-print button[aria-disabled]'));
    assert.ok(await error()<.01,kind+' returns to rest');
  }
  await page.eval(()=>history.back());
  await page.waitFor(()=>document.querySelector('main[data-page="home"] #band-sandbox canvas')&&!document.documentElement.dataset.xp);
  await wait(600);
  assert.ok(await page.eval(()=>{
    const link=document.querySelector('#band-sandbox .band-title a');
    const r=link.getBoundingClientRect();
    return r.top>=0 && r.bottom<=innerHeight && getComputedStyle(link).visibility==='visible';
  }),'Back lands at the finished print');
  const {exceptions,consoleErrors}=page.problems();
  assert.deepEqual(exceptions,[]);
  assert.deepEqual(consoleErrors,[]);
  console.log('Sandbox passed',mode,size);
} finally {await browser.close();}
