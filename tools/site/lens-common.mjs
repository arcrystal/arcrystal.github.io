// Shared by lens_check.mjs and lens_film.mjs: open the home page, wait for the scene, and
// install window.__seekTop(P) / window.__seek(P) for any held seam (the style it goes to), as
// seam_shots.mjs seeks: P is lerp.js transitP of the eased hold, found by bisection, so the
// tools follow whatever pacing table the seam has (pin-aware where the table is).
import { inflateSync } from 'node:zlib';

export const sleep = ms => new Promise(r => setTimeout(r, ms));

// A virtual clock for rAF and performance.now. __clock.freeze() slows both to 1e-9 of real
// time, so the scene's T (scene.js accumulates rAF dt) holds still while frames keep drawing:
// over a whole run it moves less than one float32 step of the uTime it uploads, so the frame-
// varying terms (MAIN's dither, the darkroom's grain: hash(px + fract(T)·k)) repeat exactly and two
// frames of one world at rest compare bit for bit. (Not 0: dt stays positive, so nothing that
// skips or divides on a zero step is touched.) advance(ms) moves the frozen clock by one film tick,
// and run() resumes real time. Installed before page scripts.
export const CLOCK = `(() => {
  const raf = window.requestAnimationFrame.bind(window), pnow = performance.now.bind(performance);
  let rate = 1, base = pnow(), vbase = base;
  const v = real => vbase + (real - base) * rate;
  const set = r => { const real = pnow(); vbase = v(real); base = real; rate = r; };
  window.__clock = { freeze() { set(1e-9); }, advance(ms) { vbase += ms; }, run() { set(1); }, get frozen() { return rate < 1; } };
  performance.now = () => v(pnow());
  window.requestAnimationFrame = cb => raf(t => cb(v(t)));
})();`;

// The unit-7 probe. Records the R16F texture uploaded while TEXTURE7 is active (Outdoors'
// plate, terrain-resources.js) and checks, at every draw by a program that has a terrain uPlate
// sampler, that unit 7 still holds it and the sampler still reads unit 7. The first foreign
// bind onto unit 7 after the plate arrived keeps its stack, to name the culprit.
export const UNIT7 = `(() => {
  const P = WebGL2RenderingContext.prototype;
  const st = window.__u7 = { plate: false, draws: 0, bad: 0, wrongSampler: 0, culprit: null, foreign: 0 };
  let plate = null;
  const tex = P.texImage2D;
  P.texImage2D = function (...a) {
    try { if (a[2] === this.R16F && this.getParameter(this.ACTIVE_TEXTURE) === this.TEXTURE7) { plate = this.getParameter(this.TEXTURE_BINDING_2D); st.plate = true; } } catch (e) {}
    return tex.apply(this, a);
  };
  const bind = P.bindTexture;
  P.bindTexture = function (target, t) {
    try {
      if (plate && target === this.TEXTURE_2D && t !== plate && this.getParameter(this.ACTIVE_TEXTURE) === this.TEXTURE7) {
        st.foreign++;
        if (!st.culprit) st.culprit = (new Error().stack || '').split('\\n').slice(2, 9).map(s => s.trim()).join(' | ');
      }
    } catch (e) {}
    return bind.call(this, target, t);
  };
  const locs = new WeakMap();
  // Before the plate arrives unit 7 must hold nothing (bindPlate binds null); after, the plate.
  const check = gl => {
    const prog = gl.getParameter(gl.CURRENT_PROGRAM);
    if (!prog) return;
    let loc = locs.get(prog);
    if (loc === undefined) {
      // Opening silk also has a uPlate, a separate colour texture on unit 5.
      const terrain = gl.getUniformLocation(prog, 'uPlateOn');
      loc = terrain ? gl.getUniformLocation(prog, 'uPlate') : null;
      locs.set(prog, loc);
    }
    if (!loc) return;
    st.draws++;
    if (gl.getUniform(prog, loc) !== 7) st.wrongSampler++;
    const act = gl.getParameter(gl.ACTIVE_TEXTURE);
    if (act !== gl.TEXTURE7) gl.activeTexture(gl.TEXTURE7);
    const b = gl.getParameter(gl.TEXTURE_BINDING_2D);
    if (act !== gl.TEXTURE7) gl.activeTexture(act);
    if (b !== plate) st.bad++;
  };
  for (const name of ['drawArrays', 'drawArraysInstanced', 'drawElements', 'drawElementsInstanced']) {
    const f = P[name];
    P[name] = function (...a) { try { check(this); } catch (e) {} return f.apply(this, a); };
  }
})();`;

// The passage loads its own WebGL context and wash when Photography approaches.
export async function preparePassage(page) {
  const animated = await page.eval(() => {
    const hold = document.querySelector('.seam-hold[data-to="ink"]');
    if (!hold) return false;
    scrollBy({ top: hold.parentElement.getBoundingClientRect().top - innerHeight, behavior: 'instant' });
    return true;
  });
  if (!animated) return;
  await page.waitFor(() => document.documentElement.classList.contains('ink-static') ||
    (document.querySelector('.ink-passage canvas + canvas') && [...document.querySelectorAll('.dr-print img')].every(im => im.complete)),
    { timeout: 60000 });
  if (await page.eval(() => document.documentElement.classList.contains('ink-static'))) {
    throw Error('The Photography to Chess passage fell back to the still board');
  }
}

export async function openHome(page, base, { ink = false } = {}) {
  await page.goto(`${base.replace(/\/$/, '')}/`, { waitUntil: 'load', timeout: 30000 });
  await page.waitFor(() => /\bgl\b/.test(document.documentElement.className), { timeout: 20000 });
  await page.waitFor(() => document.documentElement.classList.contains('visuals-ready'), { timeout: 125000 });
  if (ink) await preparePassage(page);
  await sleep(3000);
  await page.eval(async () => {
    const L = await import('/static/site/lerp.js');
    const geo = style => {
      const el = document.querySelector(`.seam-hold[data-to="${style}"]`);
      if (!el) throw Error(`No animated ${style} hold (${document.documentElement.className})`);
      const wrap = el.parentElement.classList.contains('seam-wrap') ? el.parentElement : null;
      const band = wrap?.querySelector('.band'), shift = band ? parseFloat(band.style.getPropertyValue('--held-shift')) || 0 : 0, vh = innerHeight;
      const pin = matchMedia('(pointer: coarse)').matches || innerWidth < 700 ? L.HOLD.pinTouch : L.HOLD.pin;
      const hold = L.holdFor(style, pin), ease = L.easeFor(style, pin);
      const T = (wrap || el).getBoundingClientRect().top + scrollY, R = wrap ? el.offsetHeight + shift : Math.max(1, el.offsetHeight - vh);
      return { el, vh, ease, T, R, a: hold.leadIn * vh, b: hold.leadOut * vh };
    };
    // Without a hold (reduced motion: Racing, Photography and Chess have none), the plain seam straddles
    // the band's top edge, and P carries that edge evenly from the foot of the screen (-0.2) to its top (1.2).
    const plain = style => {
      if (document.querySelector(`.seam-hold[data-to="${style}"]`)) return null;
      const band = document.querySelector(`.band[data-style="${style}"]`);
      return band ? band.getBoundingClientRect().top + scrollY : null;
    };
    // The scroll position at which the seam to `style` reads P (P > 1.2: that many screens past release).
    window.__seekTop = (P, style) => {
      const edge = plain(style);
      if (edge != null) return edge - innerHeight * (1 - (P + 0.2) / 1.4);
      const g = geo(style);
      if (P > 1.2) return g.T + g.R + g.b + (P - 1.2) * g.vh;
      let lo = 0, hi = 1;
      for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (L.transitP(g.ease(m)) < P) lo = m; else hi = m; }
      return g.T - g.a + lo * (g.R + g.a + g.b);
    };
    window.__seek = (P, style) => scrollTo({ top: window.__seekTop(P, style), behavior: 'instant' });
  });
}

// Rec. 709 luma of 8-bit sRGB (as the plan's luma8 targets) and relative luminance (linear).
const LIN = Float64Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
// A screenshot (PNG: 8-bit grey, RGB, grey+alpha or RGBA, not interlaced, as Chrome writes them) to
// { w, h, rgb } (rgb24). In process: no child, so no pipe to stall.
export function decode(buffer) {
  if (buffer.readUInt32BE(0) !== 0x89504e47) throw Error('decode: not a PNG');
  let w = 0, h = 0, depth = 0, type = 0, interlace = 0;
  const idat = [];
  for (let o = 8; o < buffer.length;) {
    const len = buffer.readUInt32BE(o), kind = buffer.toString('latin1', o + 4, o + 8), d = buffer.subarray(o + 8, o + 8 + len);
    if (kind === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9]; interlace = d[12]; }
    else if (kind === 'IDAT') idat.push(d);
    else if (kind === 'IEND') break;
    o += 12 + len;
  }
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[type];
  if (depth !== 8 || !ch || interlace) throw Error(`decode: PNG type ${type}, depth ${depth}, interlace ${interlace} not handled`);
  const raw = inflateSync(Buffer.concat(idat)), stride = w * ch, rgb = Buffer.alloc(w * h * 3);
  let prev = Buffer.alloc(stride), cur = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? cur[x - ch] : 0, b = prev[x], c = x >= ch ? prev[x - ch] : 0;
      let v = line[x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[x] = v & 255;
    }
    for (let x = 0, k = y * w * 3; x < w; x++, k += 3) {
      const q = x * ch;
      if (ch < 3) rgb[k] = rgb[k + 1] = rgb[k + 2] = cur[q];
      else { rgb[k] = cur[q]; rgb[k + 1] = cur[q + 1]; rgb[k + 2] = cur[q + 2]; }
    }
    [prev, cur] = [cur, prev];
  }
  return { w, h, rgb };
}
// The image cut to the page's client width (headless Chrome draws a classic scrollbar on the right,
// which is no part of the scene), with its scale in image px per CSS px.
export function crop(img, cssW, clientW) {
  const scale = img.w / cssW, w = Math.min(img.w, Math.round(clientW * scale));
  if (w === img.w) return { ...img, scale };
  const rgb = Buffer.alloc(w * img.h * 3);
  for (let y = 0; y < img.h; y++) img.rgb.copy(rgb, y * w * 3, y * img.w * 3, (y * img.w + w) * 3);
  return { w, h: img.h, rgb, scale };
}
export const luma8 = (rgb, i) => 0.2126 * rgb[i] + 0.7152 * rgb[i + 1] + 0.0722 * rgb[i + 2];
export const relLum = (rgb, i) => 0.2126 * LIN[rgb[i]] + 0.7152 * LIN[rgb[i + 1]] + 0.0722 * LIN[rgb[i + 2]];

export function quantile(sorted, q) { return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : NaN; }

// Frame statistics over luma8: mean, p95, p99.5, the share at or below `black` (8-bit), and the
// three strongest horizontal discontinuities (a tear shows as one row whose jump dwarfs the median).
export function frameStats({ w, h, rgb }, { black = 16 } = {}) {
  const hist = new Uint32Array(256), rows = new Float64Array(h);
  let sum = 0, dark = 0;
  for (let y = 0; y < h; y++) {
    let rs = 0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3, L = luma8(rgb, i);
      hist[Math.min(255, Math.round(L))]++; sum += L; rs += L;
      if (L <= black) dark++;
    }
    rows[y] = rs / w;
  }
  const n = w * h, pct = q => { let c = 0; const k = q * n; for (let i = 0; i < 256; i++) { c += hist[i]; if (c >= k) return i; } return 255; };
  // Row-to-row jumps, in luma8 per pixel: mean |L(x, y+1) − L(x, y)|.
  const jumps = [];
  for (let y = 0; y + 1 < h; y++) {
    let s = 0;
    for (let x = 0; x < w; x += 2) { const i = (y * w + x) * 3; s += Math.abs(luma8(rgb, i + w * 3) - luma8(rgb, i)); }
    jumps.push({ y, j: s / Math.ceil(w / 2) });
  }
  const sorted = jumps.map(r => r.j).sort((a, b) => a - b), med = Math.max(1e-3, quantile(sorted, 0.5));
  const top = [...jumps].sort((a, b) => b.j - a.j).slice(0, 3).map(r => ({ y: r.y, yFrac: +(r.y / h).toFixed(4), jump: +r.j.toFixed(2), x: +(r.j / med).toFixed(1) }));
  return { mean: +(sum / n).toFixed(2), p95: pct(0.95), p995: pct(0.995), black: +(dark / n).toFixed(4), rowJumpMedian: +med.toFixed(3), rowJumps: top };
}

// p95 of relative luminance inside CSS-pixel rectangles (scaled to the image).
export function rectLuminance({ w, h, rgb, scale }, rects, cssW) {
  const s = scale ?? w / cssW, vals = [];
  for (const r of rects) {
    const x0 = Math.max(0, Math.floor(r.x * s)), x1 = Math.min(w, Math.ceil((r.x + r.w) * s));
    const y0 = Math.max(0, Math.floor(r.y * s)), y1 = Math.min(h, Math.ceil((r.y + r.h) * s));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) vals.push(relLum(rgb, (y * w + x) * 3));
  }
  vals.sort((a, b) => a - b);
  return { n: vals.length, p95: +quantile(vals, 0.95).toFixed(5), max: +(vals.at(-1) ?? NaN).toFixed(5) };
}

// Mean |Δ| in 8-bit over the overlap of two frames, the second offset by dy CSS px, over rows
// [y0, y1) CSS px of the first when given. (The scene draws every world in screen coordinates, so two
// frames of one world at rest compare at dy = 0, over the rows its band covers in both.)
export function frameDiff(A, B, dyCss = 0, cssW = A.w, [y0 = -Infinity, y1 = Infinity] = [], box = 1) {
  const s = A.scale ?? A.w / cssW, dy = Math.round(dyCss * s);
  const ya = Math.max(0, -dy, Math.ceil(y0 * s)), yb = Math.min(A.h, B.h - dy, Math.floor(y1 * s)), w = Math.min(A.w, B.w);
  let sum = 0, n = 0, max = 0;
  // box > 1: the difference of box×box block means (device px), which the frame's per-pixel grain and
  // dither (re-rolled every frame) leave out, so it measures the content alone.
  for (let y = ya; y + box <= yb; y += box) {
    for (let x = 0; x + box <= w; x += box) {
      for (let c = 0; c < 3; c++) {
        let d = 0;
        for (let v = 0; v < box; v++) for (let u = 0; u < box; u++) d += A.rgb[((y + v) * A.w + x + u) * 3 + c] - B.rgb[((y + v + dy) * B.w + x + u) * 3 + c];
        d = Math.abs(d) / (box * box); sum += d; if (d > max) max = d; n++;
      }
    }
  }
  return { mean: +(sum / Math.max(1, n)).toFixed(3), max: +max.toFixed(2) };
}

export const HIDE_TEXT = `body * { visibility: hidden !important }
  canvas.scene, .ink-passage canvas { visibility: visible !important }`;

// Keep the lighting and text shadows intact. Hide only the glyphs so
// each word is measured against what the moving scene puts behind it.
export async function checkHeaderContrast(page, P, threshold = 4.5) {
  const { width, regions } = await page.eval(async () => {
    const regions = [];
    const selectors = '#site-header .brand-name, #site-header .site-nav a, #site-header [data-motion-toggle], #site-header [data-menu-toggle]';
    for (const el of document.querySelectorAll(selectors)) {
      const { x, y, width: w, height: h } = el.getBoundingClientRect(), style = getComputedStyle(el);
      if (w < 5 || h < 5 || style.visibility !== 'visible') continue;
      const ink = style.color.match(/[0-9.]+/g).slice(0, 3).map(Number);
      regions.push({ x, y, w, h, ink, alpha: Number(style.opacity), name: el.innerText.trim() });
    }
    const hidden = document.createElement('style');
    hidden.id = 'exposure-probe';
    hidden.textContent = selectors + '{ -webkit-text-fill-color: transparent !important }';
    document.head.append(hidden);
    await new Promise(requestAnimationFrame);
    return { width: innerWidth, regions };
  });
  let image;
  try {
    image = decode((await page.screenshot()).buffer);
  } finally {
    await page.eval(() => document.getElementById('exposure-probe')?.remove());
  }
  const { w, rgb } = image, scale = w / width;
  const luminance = color => color.reduce((sum, c, i) => {
    const v = c / 255;
    return sum + [.2126, .7152, .0722][i] * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  }, 0);
  if (!regions.length) throw Error('No visible header text at P=' + P);
  let minimum = Infinity;
  for (const region of regions) {
    const samples = [];
    for (let j = 1; j < 10; j++) {
      const x = Math.round((region.x + j * .1 * region.w) * scale);
      const y = Math.round((region.y + region.h / 2) * scale);
      const pos = 3 * (y * w + x);
      const bg = [...rgb.subarray(pos, pos + 3)];
      const a = luminance(bg), b = luminance(bg.map((c, i) => c + (region.ink[i] - c) * region.alpha));
      samples.push((Math.max(a, b) + .05) / (Math.min(a, b) + .05));
    }
    const median = samples.sort((a, b) => a - b)[4];
    if (!(median >= threshold)) throw Error(`${region.name} at P=${P} has median contrast ${median.toFixed(2)}`);
    minimum = Math.min(minimum, median);
  }
  return minimum;
}
