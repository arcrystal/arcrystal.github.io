// Module workers have no document import map. Before loading the versioned
// planner in a fresh worker, refresh its relative imports in the HTTP cache.
// This helper itself is imported using the page's versioned URL.
export const DEW_DEPENDENCIES = Object.freeze([
  '../lerp.js', './accretion-optics.js', './accretion-plan.js', './dew-config.js',
  './dew-plan.js', './giants.js', './palette.js', './track-plan.js', './worlds-plan.js',
]);
export const CACHE_LIMITS=Object.freeze({concurrency:3,moduleBytes:256*1024,totalBytes:512*1024,timeoutMs:20000});

export function refreshDewDependencies(url, options) {
  return refreshDependencies(url, 'dew-plan.js', DEW_DEPENDENCIES, options);
}

// Relative modules of the Photography to Chess geometry job. The
// entry itself takes its version from the page's import map.
export const ORDER_DEPENDENCIES = Object.freeze([
  '../../lerp.js', '../../mountain-print.js', '../staunton.js', './anatomy.js', './circulation.js',
  './condensation.js', './currents.js', './deposition.js', './filaments.js', './forms.js', './illumination.js',
  './knight.js', './passage.js', './pigment.js', './prepare.js', './prints.js', './sculpt.js', './volume.js',
]);
export function refreshOrderDependencies(url, options) {
  return refreshDependencies(url, 'prepare.js', ORDER_DEPENDENCIES, options);
}

async function refreshDependencies(plannerURL, entry, modules, {
  origin=globalThis.location?.origin,
  fetch:request=globalThis.fetch,
  timeoutMs=CACHE_LIMITS.timeoutMs,
}={}){
  const planner=new URL(plannerURL);
  if(!/^https?:$/.test(planner.protocol)||planner.origin!==origin)throw Error('Worker planner must use the worker origin');
  if(!planner.pathname.endsWith('/'+entry))throw Error('Unexpected worker planner module');
  // The worker imports the hashed entry itself. Refreshing an unversioned
  // copy would fetch the entire solver a second time. Without an import
  // map, keep refreshing the plain entry alongside its relative imports.
  const dependencies=planner.searchParams.get('v')
    ? modules.filter(relative=>relative!=='./'+entry)
    : modules;
  const urls=dependencies.map(relative=>{
    const url=new URL(relative,planner);url.search='';url.hash='';
    if(url.origin!==origin)throw Error('Worker dependency must use the worker origin');
    return url.href;
  });
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(Error('Worker module refresh timed out')),timeoutMs);
  let cursor=0,bytes=0;
  async function next(){
    while(cursor<urls.length){
      const url=urls[cursor++];
      const response=await request(url,{cache:'reload',credentials:'same-origin',mode:'same-origin',redirect:'error',signal:controller.signal});
      if(!response.ok)throw Error(`Worker module refresh failed: ${new URL(url).pathname} (${response.status})`);
      const advertised=Number(response.headers.get('content-length'));
      if(advertised>CACHE_LIMITS.moduleBytes)throw Error('Worker module exceeds the refresh budget');
      // Finishing the body commits the refreshed HTTP cache entry before
      // import() can consult it. No response bytes survive this iteration.
      const body=await response.arrayBuffer();bytes+=body.byteLength;
      if(body.byteLength>CACHE_LIMITS.moduleBytes||bytes>CACHE_LIMITS.totalBytes)throw Error('Worker modules exceed the refresh budget');
    }
  }
  try{
    await Promise.all(Array.from({length:CACHE_LIMITS.concurrency},()=>next()));
    return {files:urls.length,bytes};
  }catch(error){controller.abort(error);throw error;}
  finally{clearTimeout(timer);}
}

// Worker-only, optional. Keep one complete result per simulation, replacing
// the previous size atomically. A denied, full or stalled database is a miss.
// Only generated, revisioned worker URLs can reuse a result across visits.
export function planCache(kind, workerURL) {
  const revision = new URL(workerURL).searchParams.get('plan');
  let available = !!revision;
  function access(key, value) {
    if (!available) return Promise.resolve();
    return new Promise(resolve => {
      let db, finished = false;
      const finish = result => {
        finished = true;
        clearTimeout(timer);
        db?.close();
        resolve(result);
      };
      const skip = () => { available = false; finish(); };
      const timer = setTimeout(skip, value ? 500 : 150);
      try {
        const request = indexedDB.open('ac-scene-plans', 2);
        request.onupgradeneeded = () => {
          const db = request.result;
          // Drop only the retired simulation cache, preserving Racing's plan.
          if (db.objectStoreNames.contains('ink')) db.deleteObjectStore('ink');
          if (!db.objectStoreNames.contains('dew')) db.createObjectStore('dew');
        };
        request.onerror = request.onblocked = skip;
        request.onsuccess = () => {
          db = request.result;
          if (finished) { db.close(); return; }
          try {
            const tx = db.transaction(kind, value ? 'readwrite' : 'readonly');
            const store = tx.objectStore(kind);
            const id = [revision, key];
            tx.onabort = skip;
            if (value) {
              store.clear();
              store.put(value, id);
              tx.oncomplete = () => finish();
            } else {
              const read = store.get(id);
              tx.oncomplete = () => finish(read.result);
            }
          } catch { skip(); }
        };
      } catch { skip(); }
    });
  }
  return { load: key => access(key), save: access, get available() { return available; } };
}
