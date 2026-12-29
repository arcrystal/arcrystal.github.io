#!/usr/bin/env node
// node tools/site/peaks_check.mjs [--only desktop|touch|missing|paused|reduced|nowebgl]
// node tools/site/peaks_check.mjs --out /tmp/easel --size 390x844@2 [--base URL] [--at=-.2,-.1,0,.1,.4]
// Exercise the homepage's live Outdoors renderer and its fallbacks in disposable browser contexts.
import assert from 'node:assert/strict';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { parseSize, withBrowser } from './cdp.mjs';
import { checkHeaderContrast } from './lens-common.mjs';
import { createServer } from './serve.mjs';

const { values: { only, out, size, at: positions, base } } = parseArgs({ options: {
  only: { type: 'string' }, out: { type: 'string' }, size: { type: 'string' },
  at: { type: 'string' }, base: { type: 'string' },
} });
const cases = ['desktop', 'touch', 'missing', 'paused', 'reduced', 'nowebgl'];
if (only && !cases.includes(only)) throw Error('Choose --only ' + cases.join(', '));
const viewport = size && parseSize(size);
const focused = out || positions || size || base;
const selected = only || (focused && (viewport?.mobile ? 'touch' : 'desktop'));
const frames = positions ? positions.split(',').map(Number) : [
  -.2, -.18, -.16, -.14, -.12, -.10, -.075, -.04, 0, .04, .07, .115, .18, .30, .40, .46, .55,
];
if (frames.some(p => !(p >= -.2 && p <= 1.2))) throw Error('Use numeric Outdoors progress from -.2 through 1.2');
if (base && only === 'missing') throw Error('Omit --base to simulate missing terrain with the built-in test server');
if ((out || positions) && ['paused', 'reduced', 'nowebgl'].includes(only)) throw Error('Captures need an animated Outdoors transition');
const dataFile = /\/static\/site\/scene\/data\/whites-v1-(1024|1536)\.bin(?:\?|$)/;

// The grid size delivered by the worker distinguishes a decoded DEM from the illustrated fallback.
function observeTerrain() {
  window.terrainSizes = [];
  window.Worker = class extends Worker {
    constructor(url, options) {
      super(url, options);
      if (new URL(url, location.href).pathname.endsWith('/terrain-worker.js')) {
        this.addEventListener('message', ({ data }) => { if (data.N) window.terrainSizes.push(data.N); });
      }
    }
  };
}

async function playback() {
  const { HOLD, holdFor, folioRaw, darkroomRaw, transitP } = await import('/static/site/lerp.js');
  const { spanOf } = await import('/static/site/scene/lead-plan.js');
  const { TERRAIN } = await import('/static/site/scene/terrain-plan.js');
  const { SUMMIT_CELLS, summitFrame } = await import('/static/site/scene/glsl/folio.js');
  const canvas = document.querySelector('canvas.scene'), gl = canvas.getContext('webgl2');
  const frame = () => new Promise(requestAnimationFrame);
  // The flight restores the page program after its draw. Observe the
  // actual canvas draw, excluding offscreen warmup and snapshot passes.
  const draw = gl.drawArrays.bind(gl);
  let range = null;
  gl.drawArrays = (...args) => {
    const p = gl.getParameter(gl.CURRENT_PROGRAM);
    if (p && !gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) && gl.getUniformLocation(p, 'uClouds')) range = p;
    draw(...args);
  };
  function seek(P, style = 'folio') {
    const el = document.querySelector(`.seam-hold[data-to="${style}"]`);
    const wrap = el.closest('.seam-wrap');
    const pin = matchMedia('(pointer: coarse)').matches || document.querySelector('main').clientWidth < 700
      ? HOLD.pinTouch : HOLD.pin;
    const { leadIn, leadOut } = holdFor(style, pin);
    const start = (wrap || el).getBoundingClientRect().top + scrollY - leadIn * innerHeight;
    const span = el.offsetHeight + (leadIn + leadOut - (wrap ? 0 : 1)) * innerHeight;
    const raw = style === 'folio' ? folioRaw(P, pin) : darkroomRaw(P, pin);
    const top = start + raw * span;
    scrollTo({ top: P === 1.2 ? Math.ceil(top) + 1 : top, behavior: 'instant' });
  }

  // Read the uniforms from a rendered frame. Sample only the scene canvas, excluding page text.
  // The glass is visible across y=.84–.92 both at the end of Outdoors and just before ignition.
  const tile = document.createElement('canvas');
  tile.width = 64; tile.height = 40;
  const ctx = tile.getContext('2d', { willReadFrequently: true });
  ctx.globalCompositeOperation = 'copy';
  ctx.imageSmoothingQuality = 'high';
  async function sample(P, style = 'folio') {
    const glass = P >= 1.19 || style === 'darkroom';
    let state;
    const deadline = performance.now() + 15000;
    do {
      range = null;
      await frame();
      const program = range || gl.getParameter(gl.CURRENT_PROGRAM);
      const get = name => gl.getUniform(program, gl.getUniformLocation(program, name));
      // Before Photography opens, transit.js draws the settled glass directly
      // (mode 0, h = 1 - p). Only the incoming flight binds the terrain.
      const flight = style === 'folio';
      // The dedicated program receives P directly. Keep the shared
      // program check for comparisons with older builds via --base.
      state = range ? {
        P: get('uH'), ready: get('uRelief'), plate: get('uPlateOn'), speed: get('uVel'),
        terrain: get('uTerrain'), paint: get('uReach'), detail: get('uTerrainDetail'), clouds: get('uClouds'),
      } : {
        mode: get('uMode'), from: get('uA'), to: get('uB'), P: transitP(flight ? get('uH') : 1 - get('uH')),
        ready: get('uIceReady'), plate: get('uPlateOn'), speed: get('uVel'),
      };
      const mountains = range
        ? state.terrain === 4 && state.paint === 5 && state.detail === 6 && state.clouds === 8
        : state.mode === 8 && state.from === 2 && state.to === 4;
      const route = flight ? mountains && state.ready : state.mode === 0 && state.from === 4 && state.to === 5;
      if (!route || !state.plate || Math.abs(state.P - P) > .001 ||
          (glass && Math.abs(state.speed) > .005) ||
          (P === -.2 && Math.abs(state.speed) > .1)) continue;
      const w = canvas.width, h = canvas.height;
      ctx.drawImage(canvas, 0, glass ? h * .84 : 0, w, glass ? h * .08 : h, 0, 0, tile.width, tile.height);
      const bytes = ctx.getImageData(0, 0, tile.width, tile.height).data;
      const error = gl.getError();
      if (error) throw Error('WebGL error ' + error + ' at ' + P);
      if (bytes.some((b, i) => i % 4 === 3 && b !== 255)) throw Error('Transparent frame at ' + P);
      return { bytes: Array.from(bytes), y: scrollY, P: state.P };
    } while (performance.now() < deadline);
    throw Error(`Missing ${style} frame at P=${P}, last draw ${JSON.stringify(state)}`);
  }

  window.peaks = {
    // Read the geographic cells directly from the live canvas. The
    // chronological skyline is drawn separately on top of this glass.
    async panes() {
      await frame(); await frame();
      const w = canvas.clientWidth, h = canvas.clientHeight, k = h / spanOf(w, h);
      const [, , dx, dz] = summitFrame(document.querySelector('[data-skyline-band] select').value, w, h);
      const image = document.createElement('canvas');
      image.width = w; image.height = h;
      const ctx = image.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(canvas, 0, 0, w, h);
      const cells = {}, r = Math.max(2, Math.round(.23 * k));
      for (const [name, [x, z]] of SUMMIT_CELLS) {
        const u = Math.round(w / 2 + (x - dx - TERRAIN.size / 2) * k);
        const v = Math.round(h / 2 - (z - dz - TERRAIN.size / 2) * k);
        if (u < r || v < r || u + r > image.width || v + r > image.height) continue;
        cells[name] = { bytes: Array.from(ctx.getImageData(u - r, v - r, 2 * r, 2 * r).data) };
      }
      const fig = document.querySelector('[data-skyline-band]');
      return { cells, name: fig.querySelector('select').value, lit: fig.querySelector('.sk-peak.is-now').dataset.name };
    },
    async at(P, style) { seek(P, style); return sample(P, style); },
    async glide(a, b) {
      for (let i = 1; i <= 18; i++) { seek(a + (b - a) * i / 18); await frame(); }
      return sample(b);
    },
    async hold(P) { for (let i = 0; i < 12; i++) await frame(); return sample(P); },
  };
}

function compare(a, b) {
  let total = 0;
  for (let i = 0; i < a.bytes.length; i++) total += Math.abs(a.bytes[i] - b.bytes[i]);
  return total / (a.bytes.length * .75);
}

async function checkSummitLight(page) {
  await page.eval(() => document.querySelector('[data-skyline-band] [data-sk-step="-1"]').focus({ preventScroll: true }));
  const read = async name => {
    const frame = await page.eval(() => peaks.panes());
    assert.equal(frame.name, name);
    assert.equal(frame.lit, name);
    assert.ok(frame.cells.Jackson && frame.cells.Pierce, 'both summits in the window');
    return frame.cells;
  };
  const initial = await read('Jackson');
  await page.press('ArrowLeft');
  const previous = await read('Pierce');
  await page.press('ArrowRight');
  const back = await read('Jackson');
  // Allow slight drift in the light outside the glass while the two
  // panes exchange the highlight. A global relight should fail.
  for (const name of Object.keys(initial)) {
    const change = compare(initial[name], previous[name]);
    const target = name === 'Jackson' || name === 'Pierce';
    assert.ok(target ? change > 6 : change < 5, `${name} pane changed by ${change.toFixed(2)} RGB on ArrowLeft`);
    assert.ok(compare(initial[name], back[name]) < 5, `${name} pane did not return on ArrowRight`);
  }
}

// Camera movement alone can change the entire frame. Sample well clear of the
// skyline so both the wide and portrait flights catch the same seasonal cues.
function share(bytes, start, end, match) {
  let hits = 0;
  for (let i = start; i < end; i += 4) {
    if (match(bytes[i], bytes[i + 1], bytes[i + 2])) hits++;
  }
  return hits * 4 / (end - start);
}
const landShare = ({ bytes }, match) => share(bytes, bytes.length / 2, bytes.length, match);
const skyShare = ({ bytes }, match) => share(bytes, 0, bytes.length / 4, match);

// Compare the actual canvas, excluding the page text and scroll indicators.
// Ice caustics and the track lights keep moving when scrolling stops.
async function easel(page, points) {
  const seen = new Map();
  let maxDiff = 0;
  const errors = [];
  for (const reverse of [false, true]) {
    for (const P of reverse ? [...points].reverse() : points) {
      const shot = await page.eval(p => peaks.at(p), P);
      if (out) {
        const file = (reverse ? 'reverse' : 'p') + P + '.png';
        await page.screenshot(path.join(out, file));
        console.log(' ', file, 'rendered', shot.P.toFixed(5), 'at', shot.y);
      }
      if (!reverse) { seen.set(P, shot); continue; }
      const prior = seen.get(P);
      assert.equal(shot.y, prior.y, 'scroll position shifted on reversal at P=' + P);
      const diff = compare(shot, prior);
      maxDiff = Math.max(maxDiff, diff);
      // Allow the moving light on the glacier, but flag a displaced
      // silhouette even if the rest of the picture scarcely changes.
      let moved = 0;
      const delta = i => Math.abs(shot.bytes[i] - prior.bytes[i]);
      for (let i = 0; i < shot.bytes.length; i += 4)
        if (delta(i) + delta(i + 1) + delta(i + 2) > 3 * 58) moved++;
      const fraction = moved * 4 / shot.bytes.length;
      if (diff > (P < 0 ? 15 : 8) || fraction > .05) {
        errors.push('P=' + P + ' changed by ' + diff.toFixed(2) + ' RGB, ' + (100 * fraction).toFixed(1) + '% displaced');
      }
    }
  }
  console.log('  maximum reverse RGB difference', maxDiff.toFixed(3));
  assert.deepEqual(errors, [], 'Reversal drift: ' + errors.join(', '));
}

async function exercise(page, mode) {
  await page.eval(playback);
  if (out || positions) return easel(page, frames);
  await easel(page, [-.2, -.14, -.075, .04, .115, .3]);
  const at = (P, style) => page.eval((p, s) => peaks.at(p, s), P, style || 'folio');
  const autumn = await at(.46);
  await checkHeaderContrast(page, .46);
  const winter = await page.eval(() => peaks.glide(.46, .55));
  const held = await page.eval(() => peaks.hold(.55));
  assert.equal(held.y, winter.y);
  assert.equal(held.P, winter.P);
  assert.ok(compare(autumn, winter) > 10, 'autumn and winter should look distinct');
  assert.ok(compare(winter, held) < 5, 'the view should hold on the same ridge');
  if (mode === 'missing') return;
  const thaw = await at(.63), spring = await at(.645), summer = await at(.73);
  assert.ok(compare(spring, summer) > 10, 'spring and summer should look distinct');
  const green = (r, g, b) => g > r + 8 && g > b + 10;
  const pale = (r, g, b) => green(r, g, b) && r > 95;
  const blossom = (r, g, b) => r > g + 12 && r > b + 5 && b > g - 20;
  const blue = (r, g, b) => b > r + 54 && b > g + 18;
  assert.ok(landShare(autumn, (r, g, b) => r > g + 10 && g > b + 8) > .4, 'warm autumn hardwoods');
  assert.ok(landShare(winter, (r, g, b) => b > r + 20 && b > g + 10) > .4, 'blue winter shadows');
  assert.ok(landShare(thaw, (r, g, b) => Math.min(r, g, b) > 162 && b > g - 12) > .06 &&
    landShare(thaw, green) > .15, 'snow still on the ridge as the valleys turn green');
  assert.ok(landShare(summer, green) > .55 && landShare(spring, pale) > landShare(summer, pale) + .12,
    'pale new leaves deepen to summer green');
  assert.ok(landShare(spring, blossom) > .04 && landShare(summer, blossom) < .01,
    'flowering stands are visible across the spring slopes and gone by summer');
  assert.ok(skyShare(summer, blue) > skyShare(spring, blue) + .25, 'summer clears to a blue sky');
  assert.ok(compare(spring, await page.eval(() => peaks.glide(.73, .645))) < 5,
    'blossoms return to the same groves when scrolling back');
  const reverse = await page.eval(() => peaks.glide(.645, .55));
  const retraced = compare(winter, reverse);
  assert.equal(reverse.P, winter.P);
  assert.ok(retraced < 5, `reversing to winter changed the view by ${retraced}`);
  const mapFlight = await at(.88);
  await checkHeaderContrast(page, .88);
  const map = compare(await at(.999), await at(1.001));
  assert.ok(map < 5, `overhead projection shifted at the map boundary by ${map}`);
  const lit = await at(1.195), end = await at(1.2), start = await at(-.185, 'darkroom');
  const release = compare(lit, end), handoff = compare(end, start);
  assert.ok(release < 8 && handoff < 8, `glass changed by ${release} at release, ${handoff} at handoff`);
  await checkSummitLight(page);

  // Relight the same flight in place. In particular the sky, the snow
  // and the canopy should change before any glass enters the frame.
  const toggle = () => page.eval(() => document.querySelector('[data-theme-toggle]').click());
  await toggle();
  for (const [p, day] of [[.46, autumn], [.55, winter], [.73, summer], [.88, mapFlight]]) {
    const night = await at(p);
    assert.ok(compare(day, night) > 10, 'missing blue-hour light at P=' + p);
    await checkHeaderContrast(page, p);
  }
  const nightMap = compare(await at(.999), await at(1.001));
  const last = await at(1.195), settled = await at(1.2), first = await at(-.185, 'darkroom');
  assert.ok(nightMap < 5 && compare(last, settled) < 8 && compare(settled, first) < 8,
    'map or stained glass changed at the blue-hour handoff');
  await checkSummitLight(page);
  await toggle();

  await at(.64);
  const size = parseSize(mode === 'touch' ? '844x390@2' : '990x720');
  await page.setViewport(size);
  await page.waitFor(async () => {
    const { HOLD, holdFor } = await import('/static/site/lerp.js');
    const pin = matchMedia('(pointer: coarse)').matches ? HOLD.pinTouch : HOLD.pin;
    return document.querySelector('.seam-hold[data-to="folio"]').offsetHeight ===
      Math.round(innerHeight * (1 + pin * holdFor('folio', pin).pin));
  });
  await at(.64);
  console.log('  mean RGB differences', { retraced, map, release, handoff });
}

async function run(browser, mode) {
  const missing = mode === 'missing', moving = ['desktop', 'touch', 'missing'].includes(mode);
  const faults = missing ? [{ match: dataFile.source, status: 404 }] : [];
  const init = [`(${observeTerrain})()`];
  if (!out && !positions) init.push("localStorage.setItem('ac-theme','light')");
  if (mode === 'paused') init.push("localStorage.setItem('ac-motion', 'paused')");
  const page = await browser.newPage({ ...(viewport || parseSize(mode === 'touch' ? '390x844@2' : '1280x800')),
    isolate: true, reducedMotion: mode === 'reduced', init });
  const server = !base && await createServer({ port: 0, faults });
  const started = performance.now();
  try {
    console.log('Outdoors', mode);
    await page.goto(base || server.url, { waitUntil: 'load' });
    await page.waitFor(() => {
      const classes = document.documentElement.classList;
      return classes.contains('app-ready') && classes.contains('visuals-ready') &&
        (classes.contains('gl') || classes.contains('no-gl'));
    }, { timeout: 125000 });
    const loaded = await page.eval(async () => {
      const { getScene } = await import('/static/site/scene/scene.js');
      return {
        active: !document.querySelector('main').inert,
        hold: !!document.querySelector('.seam-hold[data-to="folio"]'),
        paused: document.documentElement.classList.contains('motion-paused'),
        noGL: document.documentElement.classList.contains('no-gl'),
        compact: matchMedia('(pointer:coarse)').matches || document.querySelector('canvas.scene')?.clientWidth < 700,
        grid: window.terrainSizes.at(-1), readiness: getScene()?.loadingStatus(),
      };
    });
    console.log('  loaded in', Math.round(performance.now() - started), 'ms', loaded);
    assert.ok(loaded.active);
    assert.equal(loaded.hold, moving);
    assert.equal(loaded.paused, mode === 'paused');
    assert.equal(loaded.noGL, mode === 'nowebgl');
    if (moving) {
      assert.ok(loaded.readiness.ready && !loaded.readiness.failed);
      assert.equal(loaded.grid, missing ? (loaded.compact ? 384 : 512) : (loaded.compact ? 1024 : 1536));
      if (missing) assert.equal(server.stats.faults, 1);
      await exercise(page, mode);
    } else {
      await page.eval(() => document.querySelector('#band-outdoors').scrollIntoView({ behavior: 'instant' }));
      await page.waitFor(() => {
        const link = document.querySelector('#band-outdoors .band-title a'), r = link.getBoundingClientRect();
        return link.pathname === '/outdoors/' && r.width > 0 && r.top >= 0 && r.top < innerHeight;
      });
      assert.equal(await page.eval(() => !!document.querySelector('.seam-hold[data-to="folio"]')), false);
    }
    const { consoleErrors, exceptions, logErrors, failedRequests, httpErrors } = page.problems();
    const expected = e => missing && dataFile.test(e.url) && (e.status === 404 || /404/.test(e.text));
    assert.deepEqual([...consoleErrors, ...exceptions, ...failedRequests, ...logErrors.filter(e => !expected(e)),
      ...httpErrors.filter(e => !expected(e))], []);
  } catch (error) {
    console.error(page.problems(), page.console.filter(c => c.type === 'warning').slice(-5));
    throw error;
  } finally {
    await page.close();
    if (server) await server.close();
  }
}

for (const preset of ['gpu', 'nowebgl']) {
  const modes = cases.filter(mode => (!selected || selected === mode) && (mode === 'nowebgl') === (preset === 'nowebgl'));
  if (modes.length) await withBrowser({ preset }, async browser => {
    for (const mode of modes) await run(browser, mode);
  });
}
console.log('Outdoors checks passed');
process.exit(process.exitCode ?? 0);
