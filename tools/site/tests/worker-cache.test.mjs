import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DEW_DEPENDENCIES,CACHE_LIMITS,refreshDewDependencies,ORDER_DEPENDENCIES,refreshOrderDependencies} from '../../../static/site/scene/worker-cache.js';

const origin='https://test.example',planner=origin+'/static/site/scene/dew-plan.js?v=new-plan';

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
  const result=await refreshDewDependencies(planner,{origin,fetch:request});
  assert.equal(result.files,DEW_DEPENDENCIES.length-1);
  assert.ok(!seen.includes(planner.split('?')[0]),'skip the duplicate unversioned planner');
  assert.equal(result.bytes,result.files*7);
  assert.deepEqual([...consumed].sort(),[...seen].sort());
  assert.equal(active,0);assert.ok(peak<=CACHE_LIMITS.concurrency);assert.ok(peak>1);
});

test('without a versioned planner, refresh the entire import closure including its entry',async()=>{
  const seen=[],entry=planner.split('?')[0];
  await refreshDewDependencies(entry,{origin,fetch:async url=>{
    seen.push(url);
    return {ok:true,headers:new Headers(),arrayBuffer:async()=>new ArrayBuffer(0)};
  }});
  assert.deepEqual(seen.sort(),DEW_DEPENDENCIES.map(relative=>new URL(relative,entry).href).sort());
});

test('refuses external or unexpected planner URLs before requesting anything',async()=>{
  let calls=0;const options={origin,fetch:()=>{calls++;throw Error('should not fetch');}};
  await assert.rejects(refreshDewDependencies('https://other.example/dew-plan.js',options),/origin/);
  await assert.rejects(refreshDewDependencies(origin+'/wrong.js',options),/Unexpected/);
  await assert.rejects(refreshDewDependencies('file:///dew-plan.js',options),/origin/);
  assert.equal(calls,0);
});

test('failed responses abort sibling refreshes rather than importing a mixed cache',async()=>{
  const signals=[];
  await assert.rejects(refreshDewDependencies(planner,{origin,fetch:async(url,options)=>{
    signals.push(options.signal);return {ok:false,status:404};
  }}),/refresh failed/);
  assert.ok(signals.every(signal=>signal.aborted));
  assert.ok(signals.length<=CACHE_LIMITS.concurrency);
});

test('refresh budget and timeout failures reject preparation',async()=>{
  await assert.rejects(refreshDewDependencies(planner,{origin,fetch:async()=>({
    ok:true,headers:new Headers({'content-length':String(CACHE_LIMITS.moduleBytes+1)}),
    arrayBuffer(){throw Error('oversized body should not be consumed');},
  })}),/budget/);
  await assert.rejects(refreshDewDependencies(planner,{origin,timeoutMs:5,fetch:(url,{signal})=>new Promise((resolve,reject)=>{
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

test('the ink worker refreshes the exact set of relative dependencies within the existing byte limits', async () => {
  const entry = new URL('order/prepare.js', scene);
  const imports = staticImports(entry);
  assert.deepEqual([...imports].sort(), ORDER_DEPENDENCIES.map(path => new URL(path, entry).href).sort());
  const url = origin + '/static/site/scene/order/prepare.js?v=release';
  const seen = [];
  const options = { origin, fetch: async href => {
    seen.push(href);
    const local = new URL('../../..' + new URL(href).pathname, import.meta.url);
    return new Response(fs.readFileSync(local));
  } };
  const result = await refreshOrderDependencies(url, options);
  assert.ok(result.bytes > 0 && result.bytes < CACHE_LIMITS.totalBytes);
  assert.deepEqual(seen.sort(), ORDER_DEPENDENCIES.filter(p => p !== './prepare.js').map(p => new URL(p, url).href).sort());
  await assert.rejects(refreshOrderDependencies(planner, options), /Unexpected/);
});
