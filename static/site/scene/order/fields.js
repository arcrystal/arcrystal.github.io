// Build the mesh, signed distances, transport atlas and local setting
// fields during the approach to Photography. Transfer them only once.
// All device-specific work (including GL uploads) stays on the page.
import { compilePassage } from './prepare.js';

async function inWorker(stopped, nextFrame) {
  let worker, plan;
  try {
    worker = new Worker(import.meta.resolve('./fields-worker.js'), { type: 'module' });
    // Rebuild on the page only after a *stall*. Throwing away several
    // seconds of healthy work here doubles the cost of a cold dive.
    const limit = 4200;
    let until = performance.now() + limit;
    worker.onmessage = event => {
      if (event.data === 'progress') until = performance.now() + limit;
      else plan = event.data ?? null;
    };
    worker.onmessageerror = () => {
      plan = null;
    };
    worker.onerror = e => {
      e.preventDefault();
      plan = null;
    };
    // Workers have their own module map. Give the entry and the cache
    // helper the same version parameters as the document.
    worker.postMessage({
      version: new URL(import.meta.resolve('./prepare.js')).search,
      cache: new URL(import.meta.resolve('../worker-cache.js')).search,
    });
    while (!stopped() && performance.now() < until) {
      if (plan !== undefined) break;
      await nextFrame();
    }
    return plan;
  } catch {
    return null;
  } finally {
    worker?.terminate();
  }
}

export async function prepareFields(stopped, nextFrame) {
  if (typeof Worker === 'function' && import.meta.resolve && /^https?:/.test(import.meta.url)) {
    const plan = await inWorker(stopped, nextFrame);
    if (plan) return plan;
  }
  // The offline study and browsers that deny workers run the same
  // generator locally, with opportunities to paint between stages.
  const tasks = compilePassage();
  let start = performance.now();
  while (!stopped()) {
    const step = tasks.next();
    if (step.done) return step.value;
    if (performance.now() - start > 5) {
      await nextFrame();
      start = performance.now();
    }
  }
}
