#!/usr/bin/env node
// Measure the two ink studies against the board's solid pieces.
// The tournament set itself is defined by staunton.js.
//   node tools/site/ink_profiles.mjs [--base URL]        (needs the site served: node tools/site/serve.mjs)
//   node tools/site/ink_profiles.mjs --gray DIR          (from figure.gray / knight.gray dumped earlier)
// Each study is optical depth τ = −ln T. Its dense body (τ > BODY) is opened to drop the wisps, the
// largest piece kept and its holes filled; then per row, from the measured axis, the run of ink either side
// (gaps of a few pixels bridged) gives the half-width, the two sides averaged. A median and a light blur
// along the height smooth the ink's tremor but keep every collar's step.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..', '..');
const BODY = 0.18, CELL = 512;
// Relative height of the knight's plinth below the photographed head.
const KNIGHT_PLINTH = .13 / 1.044488888888889;
// The figure atlas: three by two cells, top row K Q B, bottom R P P.
export const CELLS = { K: [0, 0], Q: [1, 0], B: [2, 0], R: [0, 1], P: [1, 1], P2: [2, 1] };

// ---- raster helpers --------------------------------------------------------------------------------
function opticalDepth(gray, W, x0, y0, w, h) {
  const t = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) t[y * w + x] = -Math.log(Math.max(0.01, gray[(y0 + y) * W + x0 + x] / 255));
  return t;
}
function morph(mask, w, h, r, grow) {
  // A disc: erode (grow false) or dilate (grow true), separably approximated by a square then a cross.
  const out = new Uint8Array(w * h), offs = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r + r) offs.push([dx, dy]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = grow ? 0 : 1;
    for (const [dx, dy] of offs) {
      const X = x + dx, Y = y + dy, m = X >= 0 && Y >= 0 && X < w && Y < h ? mask[Y * w + X] : 0;
      if (grow ? m : !m) { v = grow ? 1 : 0; break; }
    }
    out[y * w + x] = v;
  }
  return out;
}
function largest(mask, w, h) {
  const label = new Int32Array(w * h).fill(-1), sizes = [];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || label[s] >= 0) continue;
    const id = sizes.length, stack = [s];
    let n = 0;
    label[s] = id;
    while (stack.length) {
      const k = stack.pop(), x = k % w, y = (k - x) / w;
      n++;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const j = Y * w + X;
        if (mask[j] && label[j] < 0) { label[j] = id; stack.push(j); }
      }
    }
    sizes.push(n);
  }
  const best = sizes.indexOf(Math.max(...sizes)), out = new Uint8Array(w * h);
  for (let k = 0; k < w * h; k++) out[k] = label[k] === best ? 1 : 0;
  return out;
}
function fillHoles(mask, w, h) {
  const seen = new Uint8Array(w * h), stack = [];
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) if (!mask[y * w + x]) { seen[y * w + x] = 1; stack.push(y * w + x); }
  for (let y = 0; y < h; y++) for (const x of [0, w - 1]) if (!mask[y * w + x] && !seen[y * w + x]) { seen[y * w + x] = 1; stack.push(y * w + x); }
  while (stack.length) {
    const k = stack.pop(), x = k % w, y = (k - x) / w;
    for (const [X, Y] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const j = Y * w + X;
      if (!mask[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
    }
  }
  const out = new Uint8Array(w * h);
  for (let k = 0; k < w * h; k++) out[k] = mask[k] || !seen[k] ? 1 : 0;
  return out;
}
export function bodyMask(tau, w, h, open = 3) {
  let m = new Uint8Array(w * h);
  for (let k = 0; k < w * h; k++) m[k] = tau[k] > BODY ? 1 : 0;
  m = fillHoles(m, w, h);
  m = morph(morph(m, w, h, open, false), w, h, open, true);
  return fillHoles(largest(m, w, h), w, h);
}
// Per row, the run of ink through the axis (gaps up to `gap` px bridged): its left and right ends, or null.
function runThrough(mask, w, y, axis, gap = 4) {
  const a = Math.round(axis);
  let hit = -1;
  for (let d = 0; d <= 3 && hit < 0; d++) for (const x of [a - d, a + d]) if (x >= 0 && x < w && mask[y * w + x]) { hit = x; break; }
  if (hit < 0) return null;
  let l = hit, r = hit, miss = 0;
  for (let x = hit - 1; x >= 0; x--) { if (mask[y * w + x]) { l = x; miss = 0; } else if (++miss > gap) break; }
  miss = 0;
  for (let x = hit + 1; x < w; x++) { if (mask[y * w + x]) { r = x; miss = 0; } else if (++miss > gap) break; }
  return [l, r + 1];
}
function median(a) { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; }
// Smooth along the height, keeping steps (a jump of more than `step` px between neighbours is a ledge).
function smoothSteps(v, step = 3.5) {
  const n = v.length, med = v.map((_, i) => median(v.slice(Math.max(0, i - 2), Math.min(n, i + 3)))), out = med.slice();
  for (let i = 1; i < n - 1; i++) {
    if (Math.abs(med[i + 1] - med[i]) > step || Math.abs(med[i] - med[i - 1]) > step) continue;
    let s = 0, wsum = 0;
    for (let d = -3; d <= 3; d++) {
      const j = i + d;
      if (j < 0 || j >= n) continue;
      let blocked = false;
      for (let k = Math.min(i, j); k < Math.max(i, j); k++) if (Math.abs(med[k + 1] - med[k]) > step) blocked = true;
      if (blocked) continue;
      const wt = Math.exp(-d * d / (2 * 1.4 * 1.4));
      s += med[j] * wt; wsum += wt;
    }
    out[i] = s / wsum;
  }
  return out;
}

// ---- a turned piece -----------------------------------------------------------------------------------
// The body: its mask, top and foot rows, axis, and per row the half-width (px) of the run through the axis
// and the outer half-width of the row (both sides averaged), and how many runs the row has.
export function measureBody(tau, w, h, open = 3) {
  const mask = bodyMask(tau, w, h, open);
  let top = h, foot = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) { top = Math.min(top, y); foot = Math.max(foot, y); }
  const mids = [];
  for (let y = Math.round(top + .3 * (foot - top)); y < top + .7 * (foot - top); y++) {
    let l = -1, r = -1;
    for (let x = 0; x < w; x++) if (mask[y * w + x]) { if (l < 0) l = x; r = x; }
    if (l >= 0) mids.push((l + r + 1) / 2);
  }
  const axis = median(mids), run = [], outer = [], runs = [];
  for (let y = 0; y < h; y++) {
    const t = runThrough(mask, w, y, axis, 6);
    run.push(t ? ((axis - t[0]) + (t[1] - axis)) / 2 : 0);
    let l = -1, r = -1, n = 0, prev = 0;
    for (let x = 0; x < w; x++) { const v = mask[y * w + x]; if (v) { if (l < 0) l = x; r = x + 1; } if (v && !prev) n++; prev = v; }
    outer.push(l < 0 ? 0 : ((axis - l) + (r - axis)) / 2);
    runs.push(n);
  }
  return { mask, top, foot, axis, run, outer, runs, w, h };
}
// The widest row of the lowest fifth marks the rim. Allow for its round
// lip when registering the base and discard the splash underneath.
function regularFoot(half, top, foot) {
  const n = foot - top + 1, from = Math.round(top + .8 * n);
  let yMax = from;
  for (let y = from; y <= foot; y++) if (half[y] > half[yMax]) yMax = y;
  return yMax + Math.ceil(Math.max(4, .022 * n));
}
// Smooth a profile between rows a and b (inclusive), keeping its steps.
function smoothRange(half, a, b, step = 3.5) {
  const s = smoothSteps(half.slice(a, b + 1), step), out = half.slice();
  for (let y = a; y <= b; y++) out[y] = s[y - a];
  return out;
}
// The registration's chart for a study (ink-registration.js): its height knots (model height 0 … 1 →
// the study's v) and the wet outline's extents (u0, u1 in % of the study's width) every twentieth of v.
function chart(m, width, vFoot, vTop, below = null) {
  const height = below ? [[0, vFoot + .004], [below, vFoot], [1, vTop]] : [[0, vFoot], [1, vTop]];
  const edges = [];
  for (let k = 0; k <= 20; k++) {
    const y = Math.min(m.h - 1, Math.round(k / 20 * (m.h - 1)));
    let l = -1, r = -1;
    for (let x = 0; x < m.w; x++) if (m.mask[y * m.w + x]) { if (l < 0) l = x; r = x + 1; }
    if (l < 0 || r - l < 2) edges.push(48, 52);
    else edges.push(Math.round(100 * l / width), Math.round(100 * r / width));
  }
  return { height: height.map(([a, b]) => [+a.toFixed(4), +b.toFixed(4)]), edges };
}

// The knight has a carved outline. Soften the mane more than the ears.
function blur(src, w, h, sigma) {
  const r = Math.ceil(3 * sigma), k = [];
  for (let i = -r; i <= r; i++) k.push(Math.exp(-i * i / (2 * sigma * sigma)));
  const sum = k.reduce((a, b) => a + b), tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) s += src[y * w + Math.min(w - 1, Math.max(0, x + i))] * k[i + r]; tmp[y * w + x] = s / sum; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) s += tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x] * k[i + r]; out[y * w + x] = s / sum; }
  return out;
}
function knightHead(tau) {
  const W = 800, face = measureBody(tau, W, W, 3);
  const mane = bodyMask(tau, W, W, 10);
  let mask = new Uint8Array(W * W);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const k = y * W + x, t = Math.min(1, Math.max(0, (x - 360) / 80)); mask[k] = t >= .5 ? face.mask[k] : mane[k]; }
  mask = fillHoles(largest(morph(morph(mask, W, W, 4, true), W, W, 4, false), W, W), W, W);
  // A carver's outline: the mane's edge blurred broadly, the face's finely (its ears stay sharp).
  {
    const soft = blur(Float32Array.from(mask), W, W, 6), fine = blur(Float32Array.from(mask), W, W, 1.8);
    const next = new Uint8Array(W * W);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const k = y * W + x, t = Math.min(1, Math.max(0, (x - 330) / 120)); next[k] = (soft[k] * (1 - t) + fine[k] * t) > .5 ? 1 : 0; }
    mask = fillHoles(largest(next, W, W), W, W);
  }
  const m = { ...face, mask };
  m.top = W; m.foot = -1;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) { m.top = Math.min(m.top, y); m.foot = Math.max(m.foot, y); }
  return chart(m, W, (m.foot + 1) / W, m.top / W, KNIGHT_PLINTH);
}

export function analyse(figure, knight) {
  const charts = {};
  for (const [name, [c, r]] of Object.entries(CELLS)) {
    const tau = opticalDepth(figure, 3 * CELL, c * CELL, r * CELL, CELL, CELL);
    const m = measureBody(tau, CELL, CELL);
    const half = m.run.slice();
    // The rook's merlons stand apart. Measure their band edge to edge.
    if (name === 'R') {
      let band = m.top;
      while ((band < m.top + 120 && m.runs[band] >= 2) || band < m.top + 4) band++;
      for (let y = m.top; y <= band; y++) half[y] = m.outer[y];
    }
    const foot = regularFoot(smoothRange(half, m.top, m.foot), m.top, m.foot);
    charts[name] = chart(m, CELL, (foot + 1) / CELL, m.top / CELL);
  }
  charts.N = knightHead(opticalDepth(knight, 800, 0, 0, 800, 800));
  return { charts: ['K', 'Q', 'B', 'N', 'R', 'P', 'P2'].map(name => charts[name]) };
}

export function moduleSource({ charts }) {
  return `// Ink study registration for the solid pieces, written by tools/site/ink_profiles.mjs.
// Source studies: data/ink-figure-density.webp and data/ink-knight-density.webp.
export const INK_CHARTS = Object.freeze(${JSON.stringify(charts)});
`;
}

async function readStudies(base) {
  const { launch } = await import('./cdp.mjs');
  const browser = await launch({ preset: 'gpu' });
  try {
    const page = await browser.newPage({ width: 400, height: 300 });
    await page.goto(`${base}/robots.txt`);
    const got = await page.eval(async () => {
      const read = async url => {
        const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
        const c = new OffscreenCanvas(img.naturalWidth, img.naturalHeight), x = c.getContext('2d');
        x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height).data, g = new Uint8Array(c.width * c.height);
        for (let i = 0; i < g.length; i++) g[i] = d[4 * i];
        let s = '';
        for (let i = 0; i < g.length; i += 8192) s += String.fromCharCode(...g.subarray(i, i + 8192));
        return btoa(s);
      };
      return [await read('/static/site/scene/data/ink-figure-density.webp'), await read('/static/site/scene/data/ink-knight-density.webp')];
    });
    return got.map(b => new Uint8Array(Buffer.from(b, 'base64')));
  } finally { await browser.close(); }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { values: o } = parseArgs({ options: { base: { type: 'string', default: 'http://127.0.0.1:8100' }, gray: { type: 'string' } } });
  const [figure, knight] = o.gray ? ['figure', 'knight'].map(n => new Uint8Array(fs.readFileSync(path.join(o.gray, `${n}.gray`)))) : await readStudies(o.base);
  const a = analyse(figure, knight);
  fs.writeFileSync(path.join(ROOT, 'static/site/scene/staunton-ink.js'), moduleSource(a));
  console.log('Measured', a.charts.length, 'ink studies');
}
