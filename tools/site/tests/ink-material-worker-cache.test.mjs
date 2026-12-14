import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {INK_MATERIAL_DEPENDENCIES,DEW_DEPENDENCIES,CACHE_LIMITS,refreshInkMaterialDependencies,refreshDewDependencies} from '../../../static/site/scene/worker-cache.js';

const origin='https://ink.example',planner=origin+'/static/site/scene/ink-material-plan.js?v=new-plan';

const scene=new URL('../../../static/site/scene/',import.meta.url);
function staticImports(entry){
  const seen=new Set();
  function visit(url){
    if(seen.has(url.href))return;seen.add(url.href);
    const source=fs.readFileSync(url,'utf8');
    const imports=/^\s*(?:import|export)\s+(?:[^'";]+?\s+from\s*)?['"]([^'"]+)['"]/gm;
    for(const match of source.matchAll(imports)){
      assert.ok(match[1].startsWith('.'),`Dependency must remain local: ${match[1]}`);
      visit(new URL(match[1],url));
    }
  }
  visit(entry);
  return seen;
}

test('display and worker share the sampler without importing historical solvers',()=>{
  for(const file of ['ink-material.js','ink-tiles.js','ink-material-plan.js']){
    const modules=staticImports(new URL(file,scene));
    assert.ok(modules.has(new URL('ink-material-sampling.js',scene).href));
    assert.ok(!modules.has(new URL('living-ink-plan.js',scene).href));
    if(file!=='ink-material-plan.js'){
      assert.ok(!modules.has(new URL('ink-material-plan.js',scene).href));
      assert.ok(!modules.has(new URL('ink-material-anatomy.js',scene).href));
    }
  }
});

test('cache manifest covers the actual static planner import closure',()=>{
  const entry=new URL('ink-material-plan.js',scene),seen=staticImports(entry);
  const listed=INK_MATERIAL_DEPENDENCIES.map(relative=>new URL(relative,entry).href);
  assert.equal(new Set(listed).size,listed.length,'no duplicate refreshes');
  assert.deepEqual([...seen].sort(),listed.sort());
  const sizes=[...seen].map(url=>fs.statSync(fileURLToPath(url)).size);
  assert.ok(Math.max(...sizes)<=CACHE_LIMITS.moduleBytes);
  assert.ok(sizes.reduce((a,b)=>a+b,0)<=CACHE_LIMITS.totalBytes);
});

test('refreshes only unversioned same-origin modules with bounded concurrency and consumed bodies',async()=>{
  const seen=[],consumed=[];let active=0,peak=0;
  const request=async(url,options)=>{
    seen.push(url);active++;peak=Math.max(peak,active);
    assert.equal(new URL(url).origin,origin);
    assert.equal(new URL(url).search,'');assert.equal(new URL(url).hash,'');
    assert.equal(options.cache,'reload');assert.equal(options.redirect,'error');
    assert.equal(options.mode,'same-origin');assert.equal(options.credentials,'same-origin');
    return {ok:true,headers:new Headers(),async arrayBuffer(){
      await new Promise(resolve=>setTimeout(resolve,1));consumed.push(url);active--;return new ArrayBuffer(7);
    }};
  };
  const result=await refreshInkMaterialDependencies(planner,{origin,fetch:request});
  assert.equal(result.files,INK_MATERIAL_DEPENDENCIES.length-1);
  assert.ok(!seen.includes(planner.split('?')[0]),'skip the duplicate unversioned planner');
  assert.equal(result.bytes,result.files*7);
  assert.deepEqual([...consumed].sort(),[...seen].sort());
  assert.equal(active,0);assert.ok(peak<=CACHE_LIMITS.concurrency);assert.ok(peak>1);
});

test('without a versioned planner, refresh the entire import closure including its entry',async()=>{
  const seen=[],entry=planner.split('?')[0];
  await refreshInkMaterialDependencies(entry,{origin,fetch:async url=>{
    seen.push(url);
    return {ok:true,headers:new Headers(),arrayBuffer:async()=>new ArrayBuffer(0)};
  }});
  assert.deepEqual(seen.sort(),INK_MATERIAL_DEPENDENCIES.map(relative=>new URL(relative,entry).href).sort());
});

test('refuses external or unexpected planner URLs before requesting anything',async()=>{
  let calls=0;const options={origin,fetch:()=>{calls++;throw Error('should not fetch');}};
  await assert.rejects(refreshInkMaterialDependencies('https://other.example/ink-material-plan.js',options),/origin/);
  await assert.rejects(refreshInkMaterialDependencies(origin+'/wrong.js',options),/Unexpected/);
  await assert.rejects(refreshInkMaterialDependencies('file:///ink-material-plan.js',options),/origin/);
  assert.equal(calls,0);
});

test('failed responses abort sibling refreshes rather than importing a mixed cache',async()=>{
  const signals=[];
  await assert.rejects(refreshInkMaterialDependencies(planner,{origin,fetch:async(url,options)=>{
    signals.push(options.signal);return {ok:false,status:404};
  }}),/refresh failed/);
  assert.ok(signals.every(signal=>signal.aborted));
  assert.ok(signals.length<=CACHE_LIMITS.concurrency);
});

test('refresh budget and timeout failures reject preparation',async()=>{
  await assert.rejects(refreshInkMaterialDependencies(planner,{origin,fetch:async()=>({
    ok:true,headers:new Headers({'content-length':String(CACHE_LIMITS.moduleBytes+1)}),
    arrayBuffer(){throw Error('oversized body should not be consumed');},
  })}),/budget/);
  await assert.rejects(refreshInkMaterialDependencies(planner,{origin,timeoutMs:5,fetch:(url,{signal})=>new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
  })}),/timed out/);
});

test('Racing refreshes the full solver graph before saving an orbit across visits', async () => {
  const entry = new URL('dew-plan.js', scene);
  const imports = staticImports(entry);
  assert.deepEqual([...imports].sort(), DEW_DEPENDENCIES.map(path => new URL(path, scene).href).sort());
  const seen = [];
  const url = origin + '/static/site/scene/dew-plan.js?v=release';
  await refreshDewDependencies(url, { origin, fetch: async path => {
    seen.push(path);
    return new Response('ok');
  } });
  assert.deepEqual(seen.sort(), DEW_DEPENDENCIES.filter(p => p !== './dew-plan.js').map(p => new URL(p, url).href).sort());
});
