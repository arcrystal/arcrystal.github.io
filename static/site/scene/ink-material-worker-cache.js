// Module workers have no document import map. Before loading the versioned
// planner in a fresh worker, refresh its relative imports in the HTTP cache.
// This helper itself is imported using the page's versioned URL.
export const INK_MATERIAL_DEPENDENCIES=Object.freeze([
  '../lerp.js',
  './ink-assembly.js',
  './ink-cloud-contact.js',
  './ink-wake.js',
  './ink-material-anatomy.js',
  './ink-material-config.js',
  './ink-material-membrane.js',
  './ink-material-plan.js',
  './ink-material-support.js',
  './ink-roll-flow.js',
  './ink-plan.js',
  './ink-registration.js',
  './ink-swirl.js',
  './ink-tank.js',
  './ink-tiles-plan.js',
  './living-ink-plan.js',
  './staunton-ink.js',
  './staunton.js',
]);
export const INK_CACHE_LIMITS=Object.freeze({concurrency:3,moduleBytes:256*1024,totalBytes:512*1024,timeoutMs:20000});

export async function refreshInkMaterialDependencies(plannerURL,{
  origin=globalThis.location?.origin,
  fetch:request=globalThis.fetch,
  timeoutMs=INK_CACHE_LIMITS.timeoutMs,
}={}){
  const planner=new URL(plannerURL);
  if(!/^https?:$/.test(planner.protocol)||planner.origin!==origin)throw Error('Ink planner must use the worker origin');
  if(!planner.pathname.endsWith('/ink-material-plan.js'))throw Error('Unexpected ink planner module');
  const urls=INK_MATERIAL_DEPENDENCIES.map(relative=>{
    const url=new URL(relative,planner);url.search='';url.hash='';
    if(url.origin!==origin)throw Error('Ink dependency must use the worker origin');
    return url.href;
  });
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(Error('Ink module refresh timed out')),timeoutMs);
  let cursor=0,bytes=0;
  async function next(){
    while(cursor<urls.length){
      const url=urls[cursor++];
      const response=await request(url,{cache:'reload',credentials:'same-origin',mode:'same-origin',redirect:'error',signal:controller.signal});
      if(!response.ok)throw Error(`Ink module refresh failed: ${new URL(url).pathname} (${response.status})`);
      const advertised=Number(response.headers.get('content-length'));
      if(advertised>INK_CACHE_LIMITS.moduleBytes)throw Error('Ink module exceeds the refresh budget');
      // Finishing the body commits the refreshed HTTP cache entry before
      // import() can consult it. No response bytes survive this iteration.
      const body=await response.arrayBuffer();bytes+=body.byteLength;
      if(body.byteLength>INK_CACHE_LIMITS.moduleBytes||bytes>INK_CACHE_LIMITS.totalBytes)throw Error('Ink modules exceed the refresh budget');
    }
  }
  try{
    await Promise.all(Array.from({length:INK_CACHE_LIMITS.concurrency},()=>next()));
    return {files:urls.length,bytes};
  }catch(error){controller.abort(error);throw error;}
  finally{clearTimeout(timer);}
}
