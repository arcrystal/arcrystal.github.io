import test from 'node:test';
import assert from 'node:assert/strict';
import {HOLD, PRINT_CLEAR, darkroomRaw, darkroomEase, transitP} from '../../../static/site/lerp.js';
import {siderealTime, printOpacity} from '../../../static/site/scene/afterimage-plan.js';
import {createAfterimage, AFTERIMAGE_JOBS} from '../../../static/site/scene/afterimage.js';

for (const pin of [HOLD.pin,HOLD.pinTouch]) {
 test('Sidereal at pin '+pin+' unwinds at scroll speed and lands before the links activate',()=>{
   const start=darkroomRaw(-.13,pin);
   const seek=f=>transitP(darkroomEase(start+f*(1-start),pin));
   for(let j=1000;j>=0;j--){
     const f=j/1000;
     assert.ok(Math.abs(siderealTime(seek(f),pin)-f)<1e-6);
   }
   assert.equal(siderealTime(-.2,pin),0);
   assert.equal(printOpacity(seek(.76)),0);
   assert.ok(siderealTime(PRINT_CLEAR[1],pin)>.95);
   assert.equal(printOpacity(PRINT_CLEAR[1]),1);
 });
}

test('on a long tour Sidereal decodes one plate at a time and releases stale bitmaps', async t=>{
  const uploads=[], pending=[], closed=[], assets=[];
  const noop=()=>{};
  const gl={
    createTexture:()=>({}),deleteTexture:noop,activeTexture:noop,bindTexture:noop,
    texImage2D:(...args)=>uploads.push(args.at(-1)),generateMipmap:noop,texParameteri:noop
  };
  const substitutes={
    Image:class {async decode(){}},
    document:{body:{dataset:{page:'home'}},querySelector:()=>null,
      createElement:()=>({getContext:()=>({fillRect:noop,fillText:noop})})},
    fetch:async url=>{assets.push(new URL(url).pathname.split('/').pop());return {ok:true,blob:async()=>new Blob([url])};},
    createImageBitmap:bytes=>new Promise(resolve=>{
      assert.ok(bytes instanceof Blob);
      pending.push(id=>resolve({id,close:()=>closed.push(id)}));
    })
  };
  for(const [key,value] of Object.entries(substitutes)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key];});
    globalThis[key]=value;
  }
  const jobs=Object.fromEntries(AFTERIMAGE_JOBS.map(j=>[j.name,true]));
  const reel=createAfterimage(gl,jobs,noop,true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(reel.ready());
  assert.deepEqual(assets,['atacama.jpg','reflex-small.webp','edge-small.webp']);
  reel.approach(1); // the sheet
  reel.approach(2);
  reel.approach(3);
  assert.equal(uploads.length,1);
  assert.equal(pending.length,1);
  reel.sweep(30000);
  pending.shift()('stale');
  await Promise.resolve();
  assert.deepEqual(closed,['stale']);
  reel.approach(30001);
  for(const name of ['sky','edge','body']){
    reel.approach(30002);
    assert.equal(pending.length,1);
    pending.shift()(name);
    await Promise.resolve();
    reel.approach(30003);
    assert.equal(uploads.at(-1).id,name);
    assert.equal(closed.at(-1),name);
  }
  reel.dispose();
  assert.deepEqual(closed,['stale','sky','edge','body']);
});
