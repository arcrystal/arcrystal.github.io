#!/usr/bin/env node
// Photometry on the live GL canvases. Render with and without selected
// banks, holding all lighting, occluders, LOD and photographic reflections
// fixed. Readback stalls the GPU. Run order_check separately for timing.
//
// node tools/site/order_optics.mjs --suite entry --hz 12
// node tools/site/order_optics.mjs --layout portrait --theme dark
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { parseSize, withBrowser } from './cdp.mjs';
import { preparePassage } from './lens-common.mjs';
import { createServer, REPO_ROOT } from './serve.mjs';
import { orderEase, orderRaw, ORDER_SECONDS, transitP } from '../../static/site/lerp.js';
import { CROSSING, DURATION, IMPACT, leads, pose, view } from '../../static/site/scene/order/passage.js';
import { TALL } from '../../static/site/scene/staunton.js';
import { localPoint } from '../../static/site/scene/order/currents.js';
import { sceneAt, transferred } from '../../static/site/scene/order/pigment.js';
import { banks, closestApproach, collectionTime, flight, receiver } from './order-world.mjs';

const { values: options } = parseArgs({
  options: {
    layout: { type: 'string', default: 'both' },
    suite: { type: 'string', default: 'all' },
    theme: { type: 'string', default: 'light' },
    footprints: { type: 'boolean', default: false },
    hz: { type: 'string', default: '12' },
    out: { type: 'string', default: 'scene-shots/ink-channel/measurements' },
  },
});
const { out, layout, suite, theme } = options;
const hz = Number(options.hz);
assert.ok(hz >= 2 && hz <= 60);
assert.ok(['entry', 'pass', 'transport', 'density', 'depletion', 'channel', 'seek', 'exposure', 'all'].includes(suite));
assert.ok(['portrait', 'desktop', 'both'].includes(layout));
assert.ok(['light', 'dark'].includes(theme));
const enabled = name => name === suite || suite === 'all';
const seconds = t => ORDER_SECONDS * orderRaw(transitP(t / DURATION));
const round = x => +x.toFixed(6);
const entries = leads.map((_, i) => banks.find(b => b.cap === i));
const flown = ['#e5', ...flight.flatMap(shot => shot.pieces)];
const sum = (items, get) => items.reduce((n, item) => n + get(item), 0);
const fraction = (items, t, denominator) => {
  let travelling = 0,
    caught = 0,
    free = 0;
  for (const f of items) {
    const part = transferred(f, t);
    travelling += part.travelling;
    caught += part.caught;
    free += part.free;
  }
  return {
    free: free / denominator,
    travelling: travelling / denominator,
    caught: caught / denominator,
    drawn: (travelling + caught) / denominator,
  };
};

// Only the measurement tab exposes references to the live renderers. No
// change to the shaders, capture budget, board rect, plate or camera.
async function open(page, url) {
  const file = 'static/site/scene/order/mount.js';
  const source = readFileSync(path.join(REPO_ROOT, file), 'utf8');
  const body = source.replace(
    'if (s < 1) shot.render(',
    'if(packed) window.__water = {shot, prints, sea, w, h, box, night}; if (s < 1) shot.render(',
  );
  assert.notEqual(body, source);
  await page.intercept(url + file + '*', () => ({ body, contentType: 'text/javascript' }));
  await page.goto(url);
  await page.waitFor(() => document.querySelector('.gl.app-ready .seam-hold[data-to=ink]'), { timeout: 45000 });
  await page.eval(theme => {
    if (document.documentElement.dataset.theme !== theme) document.querySelector('[data-theme-toggle]').click();
    document.documentElement.style.scrollbarGutter = 'auto';
    document.documentElement.style.scrollbarWidth = 'none';
    document.querySelector('main').dataset.playingPage = '';
    return document.fonts.ready.then(() => true);
  }, theme);
  await preparePassage(page);
  await page.eval(() => {
    const top = document.querySelector('.seam-hold[data-to=ink]').parentElement.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top - 0.37 * innerHeight, behavior: 'instant' });
  });
  await page.waitFor(() => !!window.__water, { timeout: 45000 });
  return page.eval(instrument, CROSSING);
}

// Runs in the browser. Optical depth is after depth testing, before
// pixel filtering and the transfer curve. Visibility is a separate,
// post-transfer test on the final RGB differences (including the plate).
function instrument(crossing) {
  const { shot, prints, sea, w, h, box, night } = window.__water;
  const gl = sea.getContext('webgl2'),
    W = sea.width,
    H = sea.height,
    n = W * H;
  const rgb = () => new Uint8Array(4 * n);
  const full = rgb(),
    less = rgb(),
    coverage = rgb(),
    thickness = new Float32Array(4 * n);
  const inFlight = new Float32Array(4 * n);
  const plate = document.createElement('canvas');
  plate.width = W;
  plate.height = H;
  const ctx = plate.getContext('2d', { willReadFrequently: true });
  const err = () => {
    const code = gl.getError();
    if (code) throw Error('GL readback ' + code);
  };
  const render = (t, study = {}, result) => {
    shot.render(t, w, h, box, t, night, study);
    if (result) gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, result);
    err();
  };
  // Count near-neutral highlights separately from single-channel
  // clipping. A violet shaft may still have detail in red and green.
  // Ignore transparent pixels so the page behind cannot bias the toe.
  window.measureExposure = t => {
    render(t, {}, full);
    let pixels = 0,
      white = 0,
      black = 0,
      high = 0,
      low = 0,
      top = 0,
      bottom = 0;
    const histogram = new Uint32Array(256);
    for (let i = 0; i < full.length; i += 4) {
      if (full[i + 3] < 254) continue;
      const r = full[i],
        g = full[i + 1],
        b = full[i + 2];
      pixels++;
      const min = Math.min(r, g, b),
        max = Math.max(r, g, b);
      if (min >= 254) white++;
      if (max <= 1) black++;
      if (min >= 246) high++;
      if (max <= 12) low++;
      if (max === 255) top++;
      if (min === 0) bottom++;
      histogram[(54 * r + 183 * g + 19 * b + 128) >> 8]++;
    }
    if (!pixels) throw Error('No opaque water sample at ' + t);
    const level = fraction => {
      let remainder = pixels * fraction;
      for (let i = 0; i < 256; i++) if ((remainder -= histogram[i]) <= 0) return i;
    };
    return { pixels, white, black, high, low, top, bottom, luma: [0.001, 0.01, 0.5, 0.99, 0.999].map(level) };
  };
  const check = (t, other) => {
    render(t, {}, full);
    render(other);
    render(t, {}, less);
    let changed = 0,
      peak = 0;
    for (let i = 0; i < full.length; i++) {
      const d = Math.abs(full[i] - less[i]);
      if (d) changed++;
      peak = Math.max(peak, d);
    }
    return { t, other, changed, peak };
  };
  window.measureSeek = () =>
    [
      [1.88, 4.35],
      [1.91, 1.32],
      [2.08, 3.3],
      [3.76, 10.8],
      [5.22, 7.33],
      [6.38, 8.56],
      [8.85, 2],
      [9.65, 11.8],
      [11.54, 15.65],
      [12.54, 2],
      [13.8, 4.1],
      [14.1, 6.7],
      [15.1, 2.7],
      [15.85, 10],
      [16.3, 3.2],
    ].map(pair => check(...pair));
  window.measureScreen = (t, groups, upstream = false) => {
    let reflection;
    if (t < crossing) {
      prints.draw(t, w, h, night);
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(sea.nextElementSibling, 0, 0, W, H);
      reflection = ctx.getImageData(0, 0, W, H).data;
    }
    render(t, {}, full);
    return groups.map(group => {
      const transfer = group.destination !== undefined;
      if (transfer) {
        const { destination } = group;
        // Change only the labels that are off their source and have
        // not entered this receiver yet. Shared donors, other
        // destinations, light and all opaque depth samples stay put.
        render(t, { destination, omitTravel: true }, less);
        render(t, { destination, travelling: true, thickness });
      } else {
        const keep = b => group.includes(b.id);
        render(t, { accept: b => !keep(b) }, less);
        render(t, { accept: keep, thickness, upstream });
        render(t, { accept: keep, thickness: inFlight, travelling: true });
      }
      let visible = 0,
        distinct = 0,
        change = 0,
        tau = 0,
        supported = 0,
        weight = 0,
        sx = 0,
        sy = 0,
        sxx = 0,
        syy = 0;
      let carried = 0,
        detached = 0;
      for (let j = 0, k = 0; j < H; j++)
        for (let i = 0; i < W; i++, k += 4) {
          const through = reflection ? 1 - reflection[4 * ((H - 1 - j) * W + i) + 3] / 255 : 1;
          const d =
            through *
            Math.max(
              Math.abs(full[k] - less[k]),
              Math.abs(full[k + 1] - less[k + 1]),
              Math.abs(full[k + 2] - less[k + 2]),
            );
          const z = thickness[k + 3];
          if (!Number.isFinite(z)) throw Error('Non-finite optical thickness');
          tau += z;
          // For the inlets ask a stricter question. Of the pixels that
          // actually change, how many also lie on a ray carrying at
          // least 0.1 pre-arrival thickness from this very inlet?
          if (d >= 12 && z >= 0.1) supported++;
          // Intersect the same high-contrast rays with the travelling
          // labels alone, excluding the plume and everything delivered.
          // This is overlap with a bank's RGB contribution, not a claim
          // that the travelling subset accounts for the whole difference.
          const u = transfer ? z : inFlight[k + 3];
          if (!Number.isFinite(u)) throw Error('Non-finite travelling thickness');
          if (d >= 12 && u >= 0.1) carried++;
          detached += u;
          if (d >= 12) visible++;
          if (d >= 32) distinct++;
          change += d;
          if (d >= 12) {
            weight += d;
            sx += d * i;
            sy += d * j;
            sxx += d * i * i;
            syy += d * j * j;
          }
        }
      const m = weight || 1;
      return {
        tau: tau / n,
        change: change / n,
        visible: visible / n,
        distinct: distinct / n,
        supported: supported / n,
        carried: carried / n,
        travellingTau: detached / n,
        center: weight ? [(sx / m + 0.5) / W, 1 - (sy / m + 0.5) / H] : null,
        spread: weight
          ? [Math.sqrt(Math.max(0, sxx / m - (sx / m) ** 2)) / W, Math.sqrt(Math.max(0, syy / m - (sy / m) ** 2)) / H]
          : null,
      };
    });
  };
  const absorb = z => -Math.expm1(-(0.81 + 0.048 * z) * Math.log1p(z / (0.81 + 0.048 * z)));
  // Only loose ink and travelling sheets, even through an opaque piece.
  // Integrate all the way to the far field. Excluding the outgoing
  // inlet columns keeps this comparable throughout the submerged shot.
  window.channel = (t, camera, ids) => {
    const accept = ids ? b => ids.includes(b.id) : undefined;
    render(t, { camera, accept, thickness, upstream: true, core: true, dry: true });
    const left = Math.floor(W / 5), x = Math.floor(W / 4), y = Math.floor(H / 5);
    let total = 0, center = 0, west = 0, east = 0, occupied = 0;
    for (let j = 0, k = 3; j < H; j++) {
      for (let i = 0; i < W; i++, k += 4) {
        const z = thickness[k];
        if (!z) continue;
        const v = absorb(z);
        total += v;
        if (z > 0.24) occupied++;
        if (i < left) west += v;
        if (i >= W - left) east += v;
        if (i >= x && i < W - x && j >= y && j < H - y) center += v;
      }
    }
    return {
      mean: total / n, occupied: occupied / n,
      center: center / ((W - 2 * x) * (H - 2 * y)),
      left: west / (left * H), right: east / (left * H),
    };
  };
  // Keep the same rays before and after the draw. Use a bank-dominated
  // footprint at the first instant only. Do not discard pixels occupied
  // later by an unrelated current, the solid or the collected material.
  // Optional annotation for the review page. Write every ray in the
  // denominator, with a bright edge on the inside. The readback is
  // bottom-up. This PNG is never sent back to the renderer.
  function footprint(region) {
    const map = ctx.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!region[i]) continue;
        const edge =
          (x > 1 && !region[i - 2]) ||
          (x < W - 2 && !region[i + 2]) ||
          (y > 1 && !region[i - 2 * W]) ||
          (y < H - 2 && !region[i + 2 * W]) ||
          (x && !region[i - 1]) ||
          (x + 1 < W && !region[i + 1]) ||
          (y && !region[i - W]) ||
          (y + 1 < H && !region[i + W]);
        const p = 4 * ((H - 1 - y) * W + x);
        map.data[p] = 255;
        map.data[p + 1] = edge ? 223 : 161;
        map.data[p + 2] = edge ? 115 : 45;
        map.data[p + 3] = edge ? 248 : 61;
      }
    }
    ctx.putImageData(map, 0, 0);
    return plate.toDataURL('image/png').split(',')[1];
  }
  window.measureDepletion = (before, after, camera, ids, mark) => {
    const accept = b => ids.includes(b.id);
    function read(t, selected, upstream = false, core = false) {
      render(t, { thickness, camera, upstream, core, accept: selected ? accept : undefined });
      const values = new Float32Array(n);
      for (let i = 0; i < n; i++) values[i] = thickness[i * 4 + 3];
      return values;
    }
    const initial = read(before, true, true),
      all = read(before, false);
    const final = read(after, true, true),
      other = read(after, false);
    const destination = read(after, true);
    // Also measure all free/transported dye on those same rays with
    // the carving removed. A moving knight can sweep across its
    // vacated supply, increasing total extinction even in clear water.
    // Repeat the supplying banks alone too. A solid crossing the
    // original footprint can hide a current without collecting it.
    const banks0 = read(before, true, true, true),
      banks1 = read(after, true, true, true),
      water0 = read(before, false, true, true),
      water1 = read(after, false, true, true);
    let feed0 = 0,
      feed1 = 0,
      open0 = 0,
      open1 = 0;
    render(after, { coverage, attenuation: 0, surface: true, camera });
    const region = mark ? new Uint8Array(n) : null;
    let roi = 0,
      blocked = 0,
      beforeOnly = 0,
      afterOnly = 0,
      beforeAll = 0,
      afterAll = 0,
      tau0 = 0,
      tau1 = 0,
      occupied = 0,
      departed = 0,
      inside = 0,
      clear = 0,
      clearUpstream = 0;
    for (let i = 0; i < n; i++) {
      if (initial[i] < 0.24 || initial[i] < 0.5 * all[i]) continue;
      if (region) region[i] = 1;
      roi++;
      const mesh = coverage[4 * i + 3] / 255;
      blocked += mesh;
      if (other[i] < 0.24 && mesh < 0.1) clear++;
      if (final[i] < 0.24 && mesh < 0.1) clearUpstream++;
      const a = absorb(initial[i]);
      const b = absorb(final[i]);
      beforeOnly += a;
      afterOnly += b;
      inside += absorb(destination[i]);
      beforeAll += absorb(all[i]);
      afterAll += absorb(other[i]);
      feed0 += absorb(banks0[i]);
      feed1 += absorb(banks1[i]);
      open0 += absorb(water0[i]);
      open1 += absorb(water1[i]);
      tau0 += initial[i];
      tau1 += final[i];
      occupied += a * (1 - mesh);
      departed += b * (1 - mesh);
    }
    if (!roi) return { support: 0 };
    return {
      guide: region ? footprint(region) : undefined,
      support: roi / n,
      covered: blocked / roi,
      clear: clear / roi,
      clearUpstream: clearUpstream / roi,
      beforeOnly: beforeOnly / roi,
      afterOnly: afterOnly / roi,
      beforeAll: beforeAll / roi,
      afterAll: afterAll / roi,
      tau0: tau0 / roi,
      tau1: tau1 / roi,
      reduction: 1 - afterOnly / beforeOnly,
      unblocked: occupied ? 1 - departed / occupied : null,
      supply: 1 - feed1 / feed0,
      supplyBefore: feed0 / roi,
      supplyAfter: feed1 / roi,
      water: 1 - open1 / open0,
      waterBefore: open0 / roi,
      waterAfter: open1 / roi,
      scene: 1 - afterAll / beforeAll,
      includingInterior: inside / roi,
    };
  };
  window.measureDensity = (t, index, camera, expose) => {
    const common = { index, camera, received: true, attenuation: 0 };
    render(t, { ...common, coverage, thickness }, full);
    let mesh = 0;
    for (let k = 3; k < 4 * n; k += 4) mesh += coverage[k] / 255;
    if (!expose) return { mesh: mesh / n };
    const response = () => {
      let tau = 0,
        extinction = 0,
        high = 0,
        low = 0,
        pixels = 0;
      for (let k = 3; k < 4 * n; k += 4) {
        const z = thickness[k];
        if (!Number.isFinite(z)) throw Error('Invalid thickness');
        tau += z;
        extinction += absorb(z);
        if (z > 0.04) {
          high += full[k - 3] >= 247 ? 1 : 0;
          low += full[k - 3] < 18 ? 1 : 0;
          pixels++;
        }
      }
      return { tau: tau / n, extinction: extinction / n, low: low / (pixels || 1), high: high / (pixels || 1) };
    };
    const composite = response();
    render(t, { ...common, thickness, core: true }, less);
    let changed = 0,
      delta = 0;
    for (let k = 0; k < 4 * n; k += 4) {
      const d = Math.max(
        Math.abs(full[k] - less[k]),
        Math.abs(full[k + 1] - less[k + 1]),
        Math.abs(full[k + 2] - less[k + 2]),
      );
      if (d >= 12) changed++;
      delta += d;
    }
    full.set(less);
    const core = response();
    render(t, { ...common, thickness, core: true, concentration: 0.25 }, full);
    return { mesh: mesh / n, changed: changed / n, delta: delta / n, composite, core, quarter: response() };
  };
  return { w, h, W, H, box, night, renderer: gl.getParameter(gl.RENDERER) };
}

async function entry(page, info) {
  const rows = [];
  const camera = t => view(t, info.w, info.h, info.box);
  const { currents } = await import('../../static/site/scene/order/currents.js');
  const { bankPosition } = await import('../../static/site/scene/order/pigment.js');
  const cap = currents();
  const exits = entries.map(() => null);
  const onScreen = (cam, p) => {
    const dot = v => sum([0, 1, 2], i => v[i] * (p[i] - cam.eye[i]));
    const d = dot(cam.fwd);
    return (
      d > 0 &&
      Math.abs((dot(cam.right) * cam.window[0]) / d + cam.window[2]) <= 1 &&
      Math.abs((dot(cam.up) * cam.window[1]) / d + cam.window[3]) <= 1
    );
  };
  const inside = [];
  for (let j = 0; j < 6 * 240; j++) {
    const t = j / 240,
      c = camera(t);
    cap.prepare(t, c, info.w, info.h);
    entries.forEach((b, i) => {
      if (t <= leads[i][1]) return;
      const seen = onScreen(c, bankPosition(b, t, cap.caps));
      if (!seen && inside[i]) exits[i] ??= { t, elapsed: seconds(t), ...fraction(b.folds, t, b.take) };
      inside[i] = seen;
    });
  }
  for (let tick = Math.floor(seconds(1.22) * hz); tick <= Math.ceil(seconds(5.25) * hz); tick++) {
    const elapsed = tick / hz;
    const t = DURATION * orderEase(elapsed / ORDER_SECONDS);
    const ids = entries.map(b => [b.id]);
    const result = await page.eval((t, ids) => window.measureScreen(t, ids, true), t, ids);
    rows.push({
      t,
      elapsed,
      columns: result.map((v, i) => ({ ...v, ...fraction(entries[i].folds, t, entries[i].take) })),
    });
  }
  const columns = entries.map((b, i) => {
    const peak = rows.reduce((a, x) => (x.columns[i].visible > a.columns[i].visible ? x : a));
    const track = rows.filter(r => r.columns[i].visible >= 0.0025);
    const early = rows.filter(r => r.columns[i].supported >= 0.0025);
    const runs = [];
    for (const row of early) {
      const prev = runs.at(-1);
      if (!prev || row.elapsed - prev.last > 1.1 / hz) runs.push({ first: row.elapsed, last: row.elapsed, count: 1 });
      else {
        prev.last = row.elapsed;
        prev.count++;
      }
    }
    const record = {
      id: b.id,
      exit: exits[i],
      peak: peak.columns[i].visible,
      at: peak.elapsed,
      runs,
      upstream: early.length / hz,
      continuous: Math.max(0, ...runs.map(r => r.count / hz)),
      duration: track.length / hz,
      first: track.at(0)?.elapsed,
      last: track.at(-1)?.elapsed,
    };
    // Both primary and flanking inlets must actually contribute a visible
    // upstream image for a sustained time. Keep the independently sampled
    // centre crossing as a second, more precise test of the choreography.
    assert.ok(record.exit?.drawn > 0.75, 'inlet ' + i + ' left too early');
    if (hz >= 10) {
      assert.ok(record.peak > 0.02, 'inlet ' + i + ' is hard to distinguish');
      assert.ok(record.continuous >= (i < 2 ? 2.5 : 1.8), 'inlet ' + i + ' is too brief');
    }
    console.log('inlet', i, b.id, JSON.stringify(record, roundNumbers));
    return record;
  });
  return { hz, columns, rows };
}

function closest(r, info) {
  const { t, distance } = closestApproach(r, info);
  return { t, distance, elapsed: seconds(t), ...fraction(r.folds, t, r.mass) };
}

async function passage(page, info) {
  const shots = [];
  for (const id of flown) {
    const r = receiver(id),
      ids = r.pools.map(b => b.id);
    const closestView = closest(r, info);
    const samples = [];
    for (const portion of [0.1, 0.35, 0.5, 0.6, 0.85, 0.95, 1]) {
      const t = collectionTime(r, portion);
      const [image] = await page.eval((t, ids) => window.measureScreen(t, [ids]), t, ids);
      samples.push({ t, elapsed: seconds(t), ...fraction(r.folds, t, r.mass), ...image });
    }
    console.log(
      id,
      closestView.elapsed.toFixed(2),
      round(closestView.caught),
      ...samples.map(x => (100 * x.visible).toFixed(1)),
    );
    assert.ok(closestView.caught > 0.89, id + ' passed with too little delivered');
    assert.ok(
      samples.some(x => x.supported > 0.025),
      id + ' has too little visible supply',
    );
    shots.push({ id, ids, closest: closestView, samples });
  }
  return { shots };
}

// Sample at equal intervals on the *player* clock. A source can feed
// several pieces. Measure each receiver's moving labels once, regardless
// of the bank from which they set out or the branches they will take.
async function transport(page, info) {
  const subjects = flown.map(id => {
    const r = receiver(id);
    const from = seconds(sceneAt(r, Math.min(...r.folds.map(f => f.depart))));
    const to = seconds(sceneAt(r, r.last));
    return { id, r, from, to, samples: [] };
  });
  const first = Math.floor(Math.min(...subjects.map(r => r.from)) * hz);
  const last = Math.ceil(Math.max(...subjects.map(r => r.to)) * hz);
  for (let tick = first; tick <= last; tick++) {
    const elapsed = tick / hz;
    const active = subjects.filter(r => elapsed >= r.from && elapsed <= r.to);
    if (!active.length) continue;
    const t = DURATION * orderEase(elapsed / ORDER_SECONDS);
    const groups = active.map(({ r }) => ({ destination: r.o.index }));
    const results = await page.eval((t, g) => window.measureScreen(t, g), t, groups);
    active.forEach(({ r, samples }, i) => {
      const { tau, visible, distinct, change, supported, center, spread } = results[i];
      samples.push({
        t,
        elapsed,
        ...fraction(r.folds, t, r.mass),
        tau,
        visible,
        distinct,
        change,
        supported,
        center,
        spread,
      });
    });
  }
  const shots = subjects.map(({ id, r, from, to, samples }) => {
    const closestView = closest(r, info);
    const seen = samples.filter(x => x.supported >= 0.0025);
    const peak = samples.reduce((a, x) => (x.supported > a.supported ? x : a));
    const runs = [];
    for (const { elapsed } of seen) {
      const run = runs.at(-1);
      if (!run || elapsed - run.last > 1.1 / hz) runs.push({ first: elapsed, last: elapsed, count: 1 });
      else {
        run.last = elapsed;
        run.count++;
      }
    }
    const continuous = Math.max(0, ...runs.map(x => x.count / hz));
    const duration = seen.length / hz;
    const beforePass = seen.filter(x => x.elapsed <= closestView.elapsed).length / hz;
    if (hz >= 10) {
      // A sustained quarter percent and at least one broad sweep.
      // Allow a shorter turn for the peripheral men. The first complete
      // collection must be legible for substantially longer.
      assert.ok(peak.supported > 0.01, id + ' transportation has little optical support');
      assert.ok(continuous >= (id === 'e2' ? 2.4 : 1), id + ' loses its supply in flight');
      assert.ok(beforePass >= 1, id + ' is passed before the current reads');
    }
    console.log(id, round(peak.supported), round(duration), round(continuous), round(beforePass));
    return {
      id,
      from,
      to,
      closest: closestView,
      peak: peak.supported,
      at: peak.elapsed,
      duration,
      continuous,
      beforePass,
      runs,
      samples,
    };
  });
  if (hz >= 10) {
    // A mathematically staggered draw can still read as simultaneous
    // if the leading strands are hidden. Time the first sustained
    // screen contribution of each piece, excluding the opening square.
    const visible = shots.filter(s => s.id !== '#e5').map(shot => {
      const run = shot.runs.find(r => r.count / hz >= .25);
      return { id: shot.id, first: run.first };
    });
    for (let i = 1; i < visible.length; i++) {
      const gap = visible[i].first - visible[i - 1].first;
      const [low, high] = i % 3 === 0 ? [3, 4.1] : [2, 2.9];
      assert.ok(gap > low && gap < high, visible[i].id + ' visible after ' + gap + ' s');
    }
  }
  return { hz, shots };
}

async function channel(page, info) {
  const read = (t, camera, ids) => page.eval((...args) => window.channel(...args), t, camera, ids);
  const shots = [];
  for (const { leg, approach, pass, exit: end } of flight) {
    const ids = banks.filter(b => b.leg === leg).map(b => b.id);
    const camera = view(approach, info.w, info.h, info.box);
    const fixed = [];
    for (const t of [approach, ...pass, end]) {
      const local = await read(t, camera, ids);
      const all = await read(t, camera);
      fixed.push({ t, elapsed: seconds(t), local, all });
    }
    const exit = await read(end);
    const next = flight.find(shot => shot.leg === leg + 1);
    // Sample the shoulder during the turn. A narrower phone sees
    // clear water longer before the next plume crosses its edge.
    const t = next && end + 0.4 * (next.approach - end);
    const preview = next && { t, ...await read(t, undefined, banks.filter(b => b.leg === next.leg).map(b => b.id)) };
    const shot = { leg, ids, fixed, exit, preview };
    shots.push(shot);
    console.log('Stationary', leg, 'local', fixed.map(f => round(f.local.mean)), 'all', fixed.map(f => round(f.all.mean)));
    console.log('In flight', leg, 'exit', exit, 'next', preview);
    assert.ok(fixed[0].local.mean > 0.15 && fixed[0].local.center > 0.24);
    assert.equal(fixed.at(-1).local.mean, 0, 'residual local ink in bend ' + leg);
    assert.ok(exit.mean < 0.12 && exit.center < 0.08, 'obscured exit in bend ' + leg);
    if (preview) {
      const edge = leg === 1 ? 'left' : 'right';
      assert.ok(preview[edge] > preview.center + 0.025, 'next supply should enter from the ' + edge);

      // Follow the very same loose folds from the last framed piece
      // through the turn. Compare the final colour with and without
      // them, keeping all other ink, depth and lighting in place.
      const lips = banks.filter(b => b.leg === next.leg && b.reach).map(b => b.id);
      assert.ok(lips.length, 'no connecting ink before bend ' + next.leg);
      const start = seconds(pass.at(-1)), span = seconds(next.approach) - start;
      const steps = Math.ceil(span * hz);
      const samples = [];
      for (let i = 0; i <= steps; i++) {
        const elapsed = start + span * i / steps;
        const t = DURATION * orderEase(elapsed / ORDER_SECONDS);
        const [image] = await page.eval((t, ids) => window.measureScreen(t, [ids], true), t, lips);
        samples.push({ elapsed, t, ...image });
      }
      shot.turn = { ids: lips, samples };
      const least = Math.min(...samples.map(s => s.supported));
      console.log('Turn', leg, 'minimum visible support', round(least));
      assert.ok(least > 0.01, 'lost the connecting ink after bend ' + leg);
      assert.ok(samples.every(s => s.travellingTau === 0), 'early withdrawal in bend ' + next.leg);
    }
  }
  // Bound the clear intervals in player time. Sample the continuous
  // shot, including the reserves and any other supplies on the horizon.
  const rows = [];
  for (let i = Math.ceil(seconds(CROSSING) * hz); i <= (seconds(flight.at(-1).exit) + 1.5) * hz; i++) {
    const elapsed = i / hz;
    const t = DURATION * orderEase(elapsed / ORDER_SECONDS);
    rows.push({ t, elapsed, ...await read(t) });
  }
  for (const shot of shots) {
    const { approach, pass, exit } = flight[shot.leg - 1];
    const entering = rows.filter(row => row.t >= approach - 0.25 && row.t < pass[0]);
    const peak = entering.reduce((a, b) => a.mean > b.mean ? a : b);
    const clear = row => row.center < 0.10 && row.mean < 0.14;
    const frame = rows.findIndex(row => row.t >= exit);
    let lo = frame, hi = frame;
    while (lo > 0 && clear(rows[lo - 1])) lo--;
    while (hi < rows.length && clear(rows[hi])) hi++;
    const duration = (hi - lo) / hz;
    shot.peak = peak;
    shot.clear = { start: rows[lo].elapsed, duration };
    console.log('Bend', shot.leg, 'peak', round(peak.mean), 'clear', duration.toFixed(2), 'seconds');
    assert.ok(shot.exit.mean < peak.mean * 0.4, 'little density change at bend ' + shot.leg);
    if (hz >= 12) assert.ok(duration >= 0.33, 'brief clearing at bend ' + shot.leg);
  }
  return { hz, shots, rows };
}

async function depletion(page, info, name) {
  const { w, h, box } = info;
  const shots = [];
  for (const id of flown) {
    const r = receiver(id),
      ids = r.pools.map(b => b.id);
    const after = closest(r, info).t;
    // A receiver on the far side of a bend can be off screen at 10%.
    // Keep every attempted measurement. Take the first view with at
    // least 1% support, falling back to the largest if all are small.
    const attempts = [];
    const guides = new Map();
    for (const caught of [0.1, 0.2, 0.3, 0.4, 0.5]) {
      const before = collectionTime(r, caught);
      const camera = view(before, w, h, box);
      const { guide, ...image } = await page.eval(
        (...args) => window.measureDepletion(...args),
        before,
        after,
        camera,
        ids,
        options.footprints,
      );
      if (guide) guides.set(caught, guide);
      attempts.push({ caught, before, ...image });
      if (image.support >= 0.01) break;
    }
    const image = attempts.reduce((a, b) => (a.support > b.support ? a : b));
    assert.ok(
      image.support > 0 && Number.isFinite(image.supply) && Number.isFinite(image.water),
      id + ' could not be measured through its supply',
    );
    const { before } = image;
    if (options.footprints) {
      const dir = path.join(out, 'footprints');
      mkdirSync(dir, { recursive: true });
      const key = [name, theme, id.replace('#', 'tile-')].join('-');
      writeFileSync(path.join(dir, key + '.png'), Buffer.from(guides.get(image.caught), 'base64'));
    }
    const stock = t => sum(r.pools, b => b.initial - fraction(b.folds, t, b.take).drawn * b.take);
    const scene = {
      id,
      after,
      ids,
      stockBefore: stock(before),
      stockAfter: stock(after),
      ...image,
      ...(attempts.length > 1 ? { attempts } : {}),
    };
    shots.push(scene);
    console.log(id, JSON.stringify(scene, roundNumbers));
  }
  return { shots };
}

async function density(page, info) {
  const shots = [];
  for (const id of [...flown, 'c8']) {
    const r = receiver(id),
      o = r.o;
    function camera(t) {
      const p = pose(o, t);
      const height = TALL[o.kind] || 1;
      const point = [-0.009, o.tile ? 0 : 0.511 * height, 0];
      const axis = v => localPoint(v, { pos: [0, 0, 0], rot: p.rot, size: 1 });
      const pitch = o.tile ? 0.91 : 0.015,
        c = Math.cos(pitch),
        s = Math.sin(pitch);
      const center = localPoint(point, p),
        fwd = axis([0, -s, -c]);
      const eye = center.map((v, i) => v - 2.94 * height * p.size * fwd[i]);
      const fy = 5.88 / Math.max(o.tile ? 1.67 : 1.168, ((o.tile ? 1.67 : 1.05) * info.h) / info.w);
      return { eye, fwd, right: axis([1, 0, 0]), up: axis([0, c, -s]), window: [(fy * info.h) / info.w, fy, 0, 0] };
    }
    const stages = [0.1, 0.35, 0.6, 0.85, 0.95, 0.99, 1];
    const times = stages.map(share => collectionTime(r, share));
    for (let i = 1; i <= 4; i++) times.push(sceneAt(r, r.last + ((r.stop - r.last) * i) / 4));
    const samples = [];
    for (const [i, t] of times.entries()) {
      const image = await page.eval(
        (...args) => window.measureDensity(...args),
        t,
        o.index,
        camera(t),
        i < stages.length,
      );
      samples.push({ t, elapsed: seconds(t), caught: stages[i] ?? 1, ...image });
    }
    const settled = samples.at(-1).mesh;
    assert.ok(settled > 0.025, id + ' must fill part of the study frame');
    for (const row of samples) {
      row.occupation = row.mesh / settled;
      if (row.caught <= 0.6)
        assert.ok(row.mesh === 0 && row.changed === 0, id + ' has a visible surface at ' + row.caught);
      if (row.quarter?.tau > 1e-6) {
        row.massResponse = row.core.tau / row.quarter.tau;
        assert.ok(
          row.massResponse > 3.74 && row.massResponse <= 4.02,
          id + ' lost pigment response at ' + row.caught + ' (' + row.massResponse + ')',
        );
      }
    }
    console.log(id, ...samples.map(r => (100 * r.occupation).toFixed(2)));
    shots.push({ id, samples });
  }
  return { shots };
}

async function exposure(page) {
  const rows = [];
  for (let i = Math.ceil(seconds(CROSSING) * hz); i <= Math.floor(seconds(IMPACT) * hz); i++) {
    const elapsed = i / hz;
    const t = DURATION * orderEase(elapsed / ORDER_SECONDS);
    rows.push({ elapsed, t, ...(await page.eval(t => window.measureExposure(t), t)) });
  }
  const peak = column => {
    const fraction = r => r[column] / r.pixels;
    const r = rows.reduce((a, b) => (fraction(a) > fraction(b) ? a : b));
    return { elapsed: r.elapsed, count: r[column], fraction: fraction(r) };
  };
  const peaks = Object.fromEntries(['white', 'black', 'high', 'low', 'top', 'bottom'].map(k => [k, peak(k)]));
  console.table(peaks);
  return { hz, peaks, rows };
}

const roundNumbers = (_, v) => (typeof v === 'number' ? round(v) : v);
mkdirSync(out, { recursive: true });
const server = await createServer({ port: 0 });
try {
  await withBrowser({ preset: 'gpu' }, async browser => {
    for (const [name, size] of Object.entries({ desktop: '1440x900@1.5', portrait: '390x844@2' })) {
      if (name !== layout && layout !== 'both') continue;
      const page = await browser.newPage(parseSize(size));
      const info = await open(page, server.url);
      console.log(name, info);
      assert.equal(info.night, theme === 'dark');
      const save = (tag, data) =>
        writeFileSync(
          path.join(out, [name, theme, tag].join('-') + '.json'),
          JSON.stringify({ info, ...data }, roundNumbers, 2) + '\n',
        );
      if (enabled('seek')) {
        const rows = await page.eval(() => window.measureSeek());
        console.table(rows);
        save('seek', { rows });
        for (const row of rows) assert.equal(row.changed, 0, 'render changed on repeat seek at ' + row.t);
      }
      if (enabled('entry')) save('entry', await entry(page, info));
      if (enabled('channel')) save('channel', await channel(page, info));
      if (enabled('pass')) save('pass', await passage(page, info));
      if (enabled('transport')) save('transport', await transport(page, info));
      if (enabled('depletion')) save('depletion', await depletion(page, info, name));
      if (enabled('density')) save('density', await density(page, info));
      if (enabled('exposure')) {
        const light = await exposure(page);
        save('exposure', light);
        // Allow isolated glints and occasional rounding on different
        // GPUs. A whole tile turning white would cover far more area.
        for (const key of ['white', 'black']) {
          const { fraction, elapsed } = light.peaks[key];
          assert.ok(fraction < 0.0005, key + ' clipping at ' + elapsed + ' s (' + fraction + ')');
        }
      }
      assert.deepEqual(page.problems().exceptions, []);
      await page.close();
    }
  });
} finally {
  await server.close();
}
