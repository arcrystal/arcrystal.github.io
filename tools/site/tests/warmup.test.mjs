import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {shaders, sourceHash} from '../../../static/site/scene/opening-wgsl.js';
import {collectPrimeJobs} from '../../../static/site/scene/prime-jobs.js';
import {createOpening, prepareOpening, OPENING_JOBS} from '../../../static/site/scene/opening.js';
import {createTransit} from '../../../static/site/scene/transit.js';
import {compilePrograms} from '../../../static/site/scene/programs.js';
import {createAfterimage, AFTERIMAGE_JOBS} from '../../../static/site/scene/afterimage.js';

test('WebGPU and WebGL use the same opening shader revision',()=>{
  assert.equal(sourceHash,createHash('sha256').update(JSON.stringify(OPENING_JOBS)).digest('hex'),
    'Regenerate the companion shaders with tools/site/build_opening_wgsl.mjs');
  assert.deepEqual(shaders.map(j=>j.name),OPENING_JOBS.map(j=>j.name));
  const later=collectPrimeJobs();
  assert.equal(new Set(later.map(j=>j.name)).size,later.length);
  assert.ok(later.every(j=>j.vs && j.fs && !OPENING_JOBS.some(first=>first.name===j.name)));
});

// With preserveDrawingBuffer:false a single draw to the canvas after
// presentation can replace the whole frame. Track the actual draw target,
// including partial clears and blits, independently of the viewport.
function renderer() {
  const writes=[], live=new Set(), enabled=new Set();
  let buffer=null, viewport;
  const write=()=>writes.push(buffer);
  const gl=new Proxy({
    drawingBufferWidth:640, drawingBufferHeight:480, canvas:{clientWidth:640,clientHeight:480},
    getExtension:()=>({COMPLETION_STATUS_KHR:1}),
    getProgramParameter:(_,key)=>key==='ACTIVE_UNIFORMS'?0:true,
    getParameter:()=>4096, isContextLost:()=>false,
    checkFramebufferStatus:()=>'FRAMEBUFFER_COMPLETE',
    bindFramebuffer(_,destination){buffer=destination;},
    viewport(...rect){viewport=rect;},
    enable(key){enabled.add(key);}, disable(key){enabled.delete(key);},
    drawArrays:write, drawArraysInstanced:write, clear:write, blitFramebuffer:write,
  },{
    get(target,key) {
      if(key in target)return target[key];
      if(/^[A-Z]/.test(key))return key;
      if(key==='createProgram'||key==='createShader')return ()=>({});
      if(key.startsWith('create'))return ()=>{const handle={};live.add(handle);return handle;};
      if(key.startsWith('delete'))return handle=>live.delete(handle);
      return ()=>{};
    }
  });
  function restored(){
    assert.equal(buffer,null);
    assert.deepEqual(viewport,[0,0,640,480]);
    assert.deepEqual(enabled,new Set([gl.SCISSOR_TEST]));
  }
  return {gl,writes,live,restored};
}

test('chapter links yield to the live opening, including after cancellation',t=>{
  const {gl}=renderer(), frames=[], ready=[];
  const original=globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame=fn=>frames.push(fn);
  t.after(()=>{
    if(original)globalThis.requestAnimationFrame=original;
    else delete globalThis.requestAnimationFrame;
  });
  let links=0;
  gl.linkProgram=()=>links++;
  const start=()=>compilePrograms(gl,OPENING_JOBS,name=>ready.push(name),{stagger:true});
  const cancel=start();
  assert.equal(links,0);
  frames.shift()();
  assert.ok(links>0 && links<OPENING_JOBS.length);
  cancel();
  frames.shift()();
  assert.equal(ready.length,0);
  start();
  while(frames.length) frames.shift()();
  assert.deepEqual(ready,OPENING_JOBS.map(job=>job.name));
});

test('a late warmup keeps the visible opening and its full-size attachments',()=>{
  const {gl,writes,live,restored}=renderer();
  const programs=Object.fromEntries(OPENING_JOBS.map(({name})=>[name,{p:name,U:{}}]));
  const opening=createOpening(gl,programs);
  const draw=()=>opening.draw({opening:{phase:.4,frame:[0,0,180,120]}},{vpW:640,vpH:480,now:100});
  assert.ok(draw());
  assert.ok(writes.includes(null),'A real frame must reach the canvas');
  const before=[...live];
  writes.length=0;
  opening.warm();
  assert.deepEqual(writes,[]);
  restored();
  assert.ok(draw());
  assert.ok(before.every(handle=>live.has(handle)));
  opening.dispose();
  assert.equal(live.size,0);
});

test('preparing Photography during the opening does not upload full-size photos',async t=>{
  const {gl,writes,live,restored}=renderer();
  const uploads=[];
  gl.texImage2D=(...args)=>uploads.push(args.at(-1));
  const document={body:{dataset:{page:'home'}},querySelector:()=>null,
    createElement:()=>({getContext:()=>null})};
  for(const [key,value] of Object.entries({document,Image:class {async decode(){}},createImageBitmap:undefined})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
    globalThis[key]=value;
  }
  const jobs=Object.fromEntries(AFTERIMAGE_JOBS.map(j=>[j.name,{p:j.name,U:{}}]));
  const reel=createAfterimage(gl,jobs,()=>{},true,{unbind(){}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(reel.ready());
  reel.warm();
  assert.ok(reel.ready() && writes.length && writes.every(Boolean));
  assert.equal(uploads.length,0);
  restored();
  reel.approach(100);
  assert.equal(uploads.length,1,'The approach to Photography still prepares the contact sheet');
  reel.dispose();
  assert.equal(live.size,0);
});

test('background warmups leave the last presented frame intact', async t=>{
  const {gl,writes,live,restored}=renderer();
  const idle=[];
  const document=Object.assign(new EventTarget(),{
    body:{dataset:{page:'home'}},querySelector:()=>null,
    documentElement:{classList:{contains:()=>false}},
  });
  // Leave image decoding pending to exercise the fallback lens as well.
  const pending=()=>new Promise(()=>{});
  const requestIdleCallback=fn=>idle.push(fn);
  for(const [key,value] of Object.entries({
    window:{requestIdleCallback},requestIdleCallback,document,fetch:pending,Image:class {decode=pending;},
  })){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    t.after(()=>previous?Object.defineProperty(globalThis,key,previous):delete globalThis[key]);
    globalThis[key]=value;
  }
  const render=(_,fb)=>{assert.ok(fb);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.drawArrays();};
  const opening=prepareOpening(gl);
  assert.ok(opening.ready(), 'The opening should run before the full scene exists');
  assert.ok(writes.length && writes.every(Boolean));
  const transit=createTransit(gl,{renderWorld:render,renderPane:render,coarse:false});
  await Promise.resolve();
  assert.ok(opening.ready());
  assert.ok(writes.length>OPENING_JOBS.length,'Opening and unit shaders both ran');
  restored();
  const initial=writes.length;
  for(const fn of idle.splice(0))fn();
  assert.equal(writes.length,initial+1,'Only the snapshot should run during the opening');
  transit.preparePhotography(100,false);
  for(const fn of idle.splice(0))fn();
  assert.ok(writes.length>initial+2,'The fallback lens must be ready on approach');
  const before=writes.length;
  transit.loadingStatus(640,480,true);
  assert.ok(writes.length>before,'Vortex warmup ran');
  assert.ok(writes.every(Boolean),'Warmup wrote to the visible canvas');
  restored();
  opening.dispose();
  transit.dispose();
  assert.equal(live.size,0);
});
