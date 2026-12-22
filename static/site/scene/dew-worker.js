// Cancellation-aware worker preparation. Card changes reuse exactly the same physics.
// A worker has no page import map. Revalidate the solver graph on a miss,
// so a cached older dependency cannot populate the new revision's store.
const revision = new URL(import.meta.url).searchParams.get('plan');
const helper = import('./worker-cache.js' + (revision ? '?v=' + revision : '')).catch(() => null);
let plans, modules, current;

async function loadModules(cache) {
  const planner = new URL('./dew-plan.js', import.meta.url);
  if (cache && revision) {
    planner.searchParams.set('v', revision);
    try { await cache.refreshDewDependencies(planner); }
    catch { plans = null; } // A failed refresh can still use HTTP cache, never persist it.
  }
  return Promise.all([import(planner.href), import('./accretion-plan.js')]);
}

self.onmessage = async ({ data: { key, token, W, H, phone, card, clickOnly } }) => {
  const size = `${W}x${H}x${phone}`;
  const budget = (phone ? 16 : 32) * 1024 * 1024;
  try {
    if (current?.size !== size) current = { size, percent: -1 };
    const task = current;
    task.key = key;
    task.token = token;
    const cache = await helper;
    if (plans === undefined && cache) plans = cache.planCache('dew', import.meta.url);
    const id = `${key}|${phone}`;
    if (!clickOnly && !task.promise) {
      const cached = await plans?.load(id);
      if (task !== current) return;
      if (cached?.data instanceof Float32Array && cached.data.length === cached.width * cached.height * 4 &&
          cached.stats?.bytes === cached.data.byteLength && cached.stats.bytes <= budget) {
        self.postMessage({ key, token, ...cached }, [cached.data.buffer]);
        return;
      }
    }
    modules ??= loadModules(cache);
    const [{ makeDewPlan, makeSystem, packDew, forDewCard }, { prepareAccretion }] = await modules;
    if (task !== current) return;
    if (!task.promise || task.fast) {
      task.plan ??= makeDewPlan(W, H, { phone, samplePaths: false });
      task.fast ??= packDew(task.plan);
      const fast = { ...task.fast, data: task.fast.data.slice() };
      self.postMessage({ key, token, stage: 'click', ...fast }, [fast.data.buffer]);
      // A direct visit needs only the fractures. A router return can resume here.
      if (clickOnly) return;
    }
    // The scroll's own: the solar system and the debris its disc is made of. Nothing a click reads changes.
    if (!task.promise) makeSystem(task.plan);
    task.promise ??= prepareAccretion(task.plan, {
      retainHistory: false,
      cancelled: () => task !== current,
      onProgress(fraction) {
        const percent = Math.floor(100 * fraction);
        if (percent <= task.percent || task !== current) return;
        task.percent = percent;
        self.postMessage({ key: task.key, token: task.token, stage: 'progress', percent });
      },
    }).then(() => {
      // Keep just the packed default-card texture for the active viewport.
      // Drop all fit segments and the click snapshot once the orbit is ready.
      const packed = packDew(task.plan);
      task.plan = task.fast = null;
      if (packed.data.byteLength > budget) throw Error(`Accretion texture cache exceeds ${budget} bytes`);
      return packed;
    });
    if (task.percent >= 0) self.postMessage({ key, token, stage: 'progress', percent: task.percent });
    const template = await task.promise;
    if (task !== current) return;
    const packed = forDewCard(template, card);
    if (token === task.token) await plans?.save(id, packed);
    if (task === current) self.postMessage({ key, token, ...packed }, [packed.data.buffer]);
  } catch (error) {
    if (!String(error).includes('cancelled')) self.postMessage({ key, token, error: String(error.stack || error) });
  }
};
