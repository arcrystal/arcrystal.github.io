#!/usr/bin/env node
// Run against tools/site/serve.mjs. Use isolated storage for each test run.
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { launch } from './cdp.mjs';

function observe() {
  const probe = window.probe = { hashes: {}, draws: 0, ready: 0, baked: new Set() };
  document.addEventListener('visuals:ready', () => { probe.ready = performance.now(); });
  const api = WebGL2RenderingContext.prototype;
  for (const name of ['drawArrays', 'drawArraysInstanced', 'drawElements', 'drawElementsInstanced']) {
    const original = api[name];
    api[name] = function (...args) {
      if (this.canvas.classList?.contains('scene')) probe.draws++;
      return original.apply(this, args);
    };
  }
  window.Worker = class extends Worker {
    constructor(url, options) {
      super(url, options);
      const name = new URL(url).pathname.split('/').pop();
      if (!['ink-material-worker.js', 'dew-worker.js'].includes(name)) return;
      this.addEventListener('message', ({ data }) => {
        if (data.stage === 'progress' || data.preparing != null) probe.baked.add(name);
        if (data.stage) return;
        for (const [key, bytes] of Object.entries(data)) {
          if (ArrayBuffer.isView(bytes)) {
            probe.hashes[name + '/' + key + '/' + (data.key ?? '')] =
              crypto.subtle.digest('SHA-256', bytes).then(hash => Array.from(new Uint8Array(hash)));
          }
        }
      });
    }
  };
}

const browser = await launch({ preset: 'gpu' });
try {
  const page = await browser.newPage({ width: 1440, height: 900, isolate: true, init: ['(' + observe + ')()'] });
  await page.goto('http://localhost:8100/');
  let reference;
  for (const phase of ['first visit', 'reload', 'storage disabled']) {
    if (phase === 'storage disabled') {
      // Simulate blocked storage inside the workers, independently of window.localStorage.
      const { readFileSync } = await import('node:fs');
      const source = readFileSync(new URL('../../static/site/scene/worker-cache.js', import.meta.url), 'utf8');
      await page.send('Network.setCacheDisabled', { cacheDisabled: true });
      await page.intercept('*worker-cache.js*', () => ({
        body: "Object.defineProperty(self, 'indexedDB', {get(){throw Error('Storage disabled')}});\n" + source,
        headers: { 'Content-Type': 'text/javascript' },
      }));
    }
    if (reference) await page.reload();
    await page.waitFor(() => window.probe?.ready > 0, { timeout: 125000 });
    const sample = await page.eval(async () => {
      const hashes = {};
      for (const [key, promise] of Object.entries(probe.hashes)) hashes[key] = await promise;
      return { ready: Math.round(probe.ready), baked: [...probe.baked].sort(), hashes, draws: probe.draws };
    });
    assert.equal(Object.keys(sample.hashes).filter(k => k.includes('/records/')).length, 96);
    assert.ok(Object.keys(sample.hashes).some(k => k.startsWith('dew-worker.js/data/')));
    assert.deepEqual(sample.baked, phase === 'reload' ? [] : ['dew-worker.js', 'ink-material-worker.js']);
    if (reference) assert.deepEqual(sample.hashes, reference);
    reference = sample.hashes;
    await wait(500);
    const atRest = await page.eval(() => probe.draws);
    await wait(1000);
    assert.equal(await page.eval(() => probe.draws), atRest, 'stationary cover should reuse the last frame');
    await page.eval(() => scrollTo({ top: 650, behavior: 'instant' }));
    await page.waitFor(draws => probe.draws > draws, { args: [atRest] });
    await page.eval(() => scrollTo({ top: 0, behavior: 'instant' }));
    await wait(150);
    console.log(phase, sample.ready + ' ms', Object.keys(sample.hashes).length, 'verified buffers');
  }
  assert.deepEqual(page.problems().exceptions, []);
  assert.deepEqual(page.problems().consoleErrors, []);
} finally { await browser.close(); }
