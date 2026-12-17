#!/usr/bin/env node
// Measurements for the Outdoors → Photography seam (and any held seam): frame statistics at chosen
// moments of its clock P, with the DOM hidden (the canvas alone) and the scene's time frozen, so
// numbers compare across shots and builds. Needs the site served (tools/site/serve.mjs).
//   node tools/site/lens_check.mjs [--seam darkroom] [--size 1440x900@2] [--at -0.2,0.2,0.7,0.96]
//     [--dim] [--left] [--edge] [--landing] [--probe] [--roundtrip] [--shots DIR] [--json FILE]
// Per shot: luma8 mean / p95 / p99.5, black share (luma8 ≤ 16), the strongest row-to-row jumps (a tear
// is one row far above the median), and, with --probe, the unit-7 probe's counts (lens-common.mjs).
// --dim      every 0.01 of P over −0.13 … 1.0; the longest stretch, in screens, with p95 < 110.
// --left     p95 relative luminance at 1.08 … 1.22 under the band's ▸05 and its CTA (their glyph boxes:
//            text ranges, plus the ▸ drawn before the number), and over the whole text column (▸05's top
//            to the CTA's bottom, the column's left to the CTA's right).
// --edge     at −0.17, −0.15, −0.136: the row jump across the seam's top edge (the top of its wrap when
//            the band is held, else of its hold) against the median.
// --landing  mean |Δ| (8-bit) over the rows both bands cover. Photography includes the live print
//            images and compares their WebGL handoff with the settled gallery before Chess starts.
//            Other seams compare 1.08, 1.12, 1.17 against 1.22 with 1.3 as a control.
//            Gated (< 1) on 8×8 block means: the grain and dither re-roll every frame, so per pixel
//            (raw) they differ by ≈ 1.3 between any two frames.
// --roundtrip  first scroll through Chess (its seam to P 0.6 and past release) and back, then shoot.
// --rest S  the scene alive (its time running) for S seconds at each --at moment (default 1.22), a frame
//            every --every ms (on a fixed schedule from the first, at render scale 1): luma per frame, and
//            the text's and column's p95 relative luminance, worst frame and mean, and their brightest
//            pixel. Alone: not with --dim, --left, --edge or --landing.
// --limit-text L, --limit-column L  fail when the worst frame's p95 under the text (or over the column)
//            is above L.
// --page gallery  Photography's own page instead (its hero at the top; implies --rest): the text is the
//            hero's kicker (05 of 06), title, lede and index, the column their union.
// --discs   with each --at shot, a second without the instanced draws (the discs): the discs' coverage,
//            the share of the frame they lift by more than 4 (8-bit luma), and the frame without them.
// --no-freeze  leave the scene's time running; --show-text  keep the DOM.
// Before the clock freezes: every band the run shows has arrived (its sheen swept), the scroll velocity
// home.js smooths has snapped to 0 and the render scale is 1; each shot records the render scale.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { launch, parseSize } from './cdp.mjs';
import { CLOCK, UNIT7, HIDE_TEXT, openHome, sleep, decode, crop, frameStats, rectLuminance, frameDiff, luma8 } from './lens-common.mjs';

const { values: o } = parseArgs({ options: {
  seam: { type: 'string', default: 'darkroom' },
  size: { type: 'string', default: '1440x900@2' },
  at: { type: 'string', default: '' },
  base: { type: 'string', default: 'http://127.0.0.1:8101' },
  wait: { type: 'string', default: '500' },
  shots: { type: 'string' },
  json: { type: 'string' },
  dim: { type: 'boolean', default: false },
  left: { type: 'boolean', default: false },
  edge: { type: 'boolean', default: false },
  landing: { type: 'boolean', default: false },
  probe: { type: 'boolean', default: false },
  discs: { type: 'boolean', default: false },
  roundtrip: { type: 'boolean', default: false },
  'no-freeze': { type: 'boolean', default: false },
  'show-text': { type: 'boolean', default: false },
  pointer: { type: 'string' },
  rest: { type: 'string' },
  every: { type: 'string', default: '500' },
  page: { type: 'string', default: 'home' },
  'limit-text': { type: 'string' },
  'limit-column': { type: 'string' },
} });
const gallery = o.page === 'gallery';
if (gallery && !o.rest) o.rest = '10';
if (o.rest && (o.dim || o.left || o.edge || o.landing)) { console.error('--rest runs alone: leave out --dim, --left, --edge and --landing'); process.exit(2); }
const size = parseSize(o.size), style = o.seam;
// --discs: instanced draws skipped while window.__noDiscs is set (in this seam, only the discs are).
const NODISCS = `(() => { const P = WebGL2RenderingContext.prototype, d = P.drawArraysInstanced;
  P.drawArraysInstanced = function (...a) { if (window.__noDiscs) return; return d.apply(this, a); }; })();`;
const init = [CLOCK, ...(o.probe ? [UNIT7] : []), ...(o.discs ? [NODISCS] : [])];
const out = { seam: style, page: o.page, size: o.size, base: o.base, roundtrip: o.roundtrip, frozen: !o['no-freeze'] && !o.rest, shots: [] };
if (o.shots) fs.mkdirSync(o.shots, { recursive: true });

const browser = await launch({ preset: 'gpu' });
let failed = false;
try {
  const page = await browser.newPage({ ...size, timeout: 120000, init });
  if (gallery) {
    await page.goto(`${o.base}/image%20portfolio/gallery.html`, { waitUntil: 'load', timeout: 30000 });
    await page.waitFor(() => /\bgl\b/.test(document.documentElement.className), { timeout: 20000 });
    await page.waitFor(() => document.documentElement.classList.contains('visuals-ready'), { timeout: 125000 });
    await sleep(4000);
  } else await openHome(page, o.base, { ink: o.roundtrip || style === 'ink' });
  if (o.pointer) { const [fx, fy] = o.pointer.split(',').map(Number); await page.mouse(fx * size.width, fy * size.height); }
  if (o.roundtrip) {
    for (const [P, ms] of [[-0.1, 1500], [0.3, 1500], [0.6, 2500], [0.9, 1500], [1.3, 1500]]) { await page.eval((P, s) => window.__seek(P, s), P, 'ink'); await sleep(ms); }
    out.passage = await page.eval(() => ({
      ready: !!document.querySelector('.ink-passage canvas') && !document.documentElement.classList.contains('ink-static'),
      released: !!document.querySelector('.ink-passage[hidden]'),
    }));
  }
  if (!o['show-text']) await page.eval(css => { const s = document.createElement('style'); s.id = '__lens-hide'; s.textContent = css; document.head.append(s); }, HIDE_TEXT);
  // Arrive at the first moment with the clock running, then freeze it there.
  const probe = () => o.probe ? page.eval(() => ({ ...window.__u7 })) : null;
  const renderScale = () => page.eval(async () => (await import('/static/site/scene/scene.js')).getScene()?.iceStats?.().renderScale ?? null);
  // Arrivals happen once per band (home.js), so visit both ends of the seam with the clock running
  // first; then each shot's sheens are spent. 2.4 s: the sheen (1.6 s) and the velocity (τ 0.12 s from
  // a 30-screen jump: e^(−20) of it, under approach()'s 1e-4 snap).
  let frozen = false;
  const SETTLE = 2400;
  if (!o['no-freeze'] && !o.rest) for (const P of [-0.2, 1.3]) { await page.eval((P, s) => window.__seek(P, s), P, style); await sleep(SETTLE); }
  const shoot = async (P, tag = '') => {
    if (!gallery) await page.eval((P, s) => window.__seek(P, s), P, style);
    if (!frozen && !o['no-freeze'] && !o.rest) {
      await sleep(SETTLE);
      for (let k = 0; k < 40 && (await renderScale()) !== 1; k++) await sleep(250);
      await page.eval(() => window.__clock.freeze()); frozen = true;
    }
    const u0 = await probe();
    if (!o.rest) await sleep(Number(o.wait));
    const info = await page.eval((s, gallery) => {
      const band = document.querySelector(`.band[data-style="${s}"]`), r = band?.getBoundingClientRect();
      const holdEl = document.querySelector(`.seam-hold[data-to="${s}"]`), hold = holdEl?.getBoundingClientRect();
      // A held band sits first in its wrap, sticky; the seam starts at the wrap's top, not the hold's.
      const edgeEl = holdEl?.parentElement?.classList.contains('seam-wrap') ? holdEl.parentElement : holdEl;
      const box = b => ({ x: b.x, y: b.y, w: b.width, h: b.height });
      // An element's glyphs: its text ranges, widened left to the element's own left edge (a ▸ or other
      // marker drawn before the text belongs to it).
      const glyphs = el => {
        if (!el) return null;
        const rg = document.createRange(); rg.selectNodeContents(el);
        const rs = [...rg.getClientRects()].filter(b => b.width > 0 && b.height > 0);
        if (!rs.length) return null;
        const e = el.getBoundingClientRect();
        const x0 = Math.min(e.left, ...rs.map(b => b.left)), x1 = Math.max(...rs.map(b => b.right));
        const y0 = Math.min(...rs.map(b => b.top)), y1 = Math.max(...rs.map(b => b.bottom));
        return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      };
      const n = glyphs(band?.querySelector('.band-n')), cta = glyphs(band?.querySelector('.band-cta a') ?? band?.querySelector('.band-cta'));
      if (gallery) {
        const t = ['.d-hero .d-kicker', '.d-hero .d-title .tt', '.d-hero .d-lede', '.d-hero .d-index'].map(q => glyphs(document.querySelector(q))).filter(Boolean);
        const x0 = Math.min(...t.map(b => b.x)), y0 = Math.min(...t.map(b => b.y)), x1 = Math.max(...t.map(b => b.x + b.w)), y1 = Math.max(...t.map(b => b.y + b.h));
        return { scrollY, vh: innerHeight, cssW: innerWidth, clientW: document.documentElement.clientWidth, bandTop: null, edgeTop: null, held: null, surface: null, text: t, column: t.length ? [{ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }] : [] };
      }
      return { scrollY, vh: innerHeight, cssW: innerWidth, clientW: document.documentElement.clientWidth, bandTop: r?.top ?? null, bandH: r?.height ?? null, holdTop: hold?.top ?? null,
        edgeTop: edgeEl?.getBoundingClientRect().top ?? null, held: band?.classList.contains('is-held') ?? null,
        archive: band?.classList.contains('has-archive'), printed: band?.style.getPropertyValue('--printed'),
        surface: band?.style.getPropertyValue('--surface') || null,
        text: [n, cta].filter(Boolean),
        column: n && cta ? [{ x: Math.min(n.x, cta.x), y: n.y, w: Math.max(n.x + n.w, cta.x + cta.w) - Math.min(n.x, cta.x), h: cta.y + cta.h - n.y }] : [] };
    }, style, gallery);
    const u1 = await probe();
    const shot = await page.screenshot(o.shots ? path.join(o.shots, `${tag || 'P'}${P}.png`) : undefined);
    const img = crop(decode(shot.buffer), info.cssW, info.clientW);
    const rec = { P, ...frameStats(img), bandTop: info.bandTop, edgeTop: info.edgeTop, held: info.held, surface: info.surface, screens: +(info.scrollY / info.vh).toFixed(3), renderScale: await renderScale() };
    if (u1) rec.u7 = { plate: u1.plate, draws: u1.draws - u0.draws, bad: u1.bad - u0.bad, wrongSampler: u1.wrongSampler - u0.wrongSampler };
    return { rec, img, info };
  };

  if (o.rest) {
    out.rest = [];
    for (const P of (o.at || (gallery ? '0' : '1.22')).split(',').filter(Boolean).map(Number)) {
      if (!gallery) { await page.eval((P, s) => window.__seek(P, s), P, style); await sleep(2400); }
      // The scene drops its render scale while a jump settles; the frames are of the page at rest.
      for (let k = 0; k < 40 && (await renderScale()) !== 1; k++) await sleep(250);
      const frames = [], every = Number(o.every), t0 = Date.now();
      for (let k = 0; k * every < Number(o.rest) * 1000; k++) {
        await sleep(Math.max(0, t0 + k * every - Date.now()));
        const { rec, img, info } = await shoot(P, 'rest');
        const t = rectLuminance(img, info.text, info.cssW), c = rectLuminance(img, info.column, info.cssW);
        frames.push({ s: +((Date.now() - t0) / 1000).toFixed(2), scale: rec.renderScale, mean: rec.mean, p95: rec.p95, black: rec.black, text: t.p95, textMax: t.max, column: c.p95, columnMax: c.max });
      }
      const avg = k => +(frames.reduce((a, f) => a + f[k], 0) / frames.length).toFixed(4), worst = k => Math.max(...frames.map(f => f[k]));
      const r = { P, frames: frames.length, minScale: Math.min(...frames.map(f => f.scale ?? 1)), mean: avg('mean'), p95: avg('p95'), black: avg('black'), text: { worst: worst('text'), mean: avg('text'), max: worst('textMax') }, column: { worst: worst('column'), mean: avg('column'), max: worst('columnMax') }, perFrame: frames };
      out.rest.push(r);
      const { perFrame, ...head } = r; console.log('rest', JSON.stringify(head));
      for (const [k, lim] of [['text', o['limit-text']], ['column', o['limit-column']]]) {
        if (lim != null && r[k].worst > Number(lim)) { console.log(`rest: the ${k}'s worst p95 ${r[k].worst} is above ${lim} at P ${P}`); failed = true; }
      }
      if (r.minScale < 1) console.log(`rest: the render scale fell to ${r.minScale} during the run at P ${P}`);
    }
  }
  for (const s of o.at.split(',').filter(Boolean)) {
    if (o.rest) break;
    const { rec, img } = await shoot(Number(s));
    if (o.discs) {
      await page.eval(() => { window.__noDiscs = true; });
      const { rec: bare, img: b } = await shoot(Number(s), 'bare');
      await page.eval(() => { window.__noDiscs = false; });
      let lifted = 0;
      for (let i = 0; i < img.rgb.length; i += 3) if (luma8(img.rgb, i) - luma8(b.rgb, i) > 4) lifted++;
      rec.discs = { coverage: +(lifted / (img.w * img.h)).toFixed(4), bare: { mean: bare.mean, p95: bare.p95, black: bare.black } };
    }
    out.shots.push(rec);
    console.log(`P ${s}`, JSON.stringify(rec));
  }
  if (o.edge) {
    out.edge = [];
    // Leave at least two rows above the edge, including on the shorter touch hold.
    for (const P of [-0.17, -0.15, -0.136]) {
      const { img, info } = await shoot(P, 'edge');
      // The seam's top edge on screen, in image rows; the jump across it against the frame's median jump.
      const y = Math.round((info.edgeTop ?? -1) * img.scale), st = frameStats(img);
      if (!(y > 1 && y < img.h - 2)) { console.log(`edge: the seam's top (${info.edgeTop} CSS px) is off the frame at P ${P}`); failed = true; }
      let across = NaN;
      if (y > 1 && y < img.h - 2) {
        let s = 0; for (let x = 0; x < img.w; x += 2) { const i = (y * img.w + x) * 3, j = ((y - 1) * img.w + x) * 3; s += Math.abs(0.2126 * (img.rgb[i] - img.rgb[j]) + 0.7152 * (img.rgb[i + 1] - img.rgb[j + 1]) + 0.0722 * (img.rgb[i + 2] - img.rgb[j + 2])); }
        across = s / Math.ceil(img.w / 2);
      }
      const r = { P, edgeY: y, across: +across.toFixed(3), median: st.rowJumpMedian, ratio: +(across / st.rowJumpMedian).toFixed(2) };
      out.edge.push(r); console.log('edge', JSON.stringify(r));
    }
  }
  if (o.dim) {
    const rows = [];
    for (let k = 0; k <= 113; k++) { const P = +(-0.13 + k * 0.01).toFixed(3); const { rec } = await shoot(P, 'dim'); rows.push({ P, p95: rec.p95, mean: rec.mean, screens: rec.screens }); }
    let best = { len: 0 }, start = null;
    const runs = [];
    for (let i = 0; i < rows.length; i++) {
      const dim = rows[i].p95 < 110;
      if (dim && start === null) start = i;
      if ((!dim || i === rows.length - 1) && start !== null) {
        const end = dim ? i : i - 1, len = rows[end].screens - rows[start].screens;
        const run = { len: +len.toFixed(3), from: rows[start].P, to: rows[end].P, p95: Math.min(...rows.slice(start, end + 1).map(r => r.p95)) };
        runs.push(run);
        if (len > best.len) best = run;
        start = null;
      }
    }
    out.dim = { rows, runs, longest: best };
    console.log('dim: every stretch with p95 < 110', JSON.stringify(runs));
    console.log('dim: longest stretch with p95 < 110', JSON.stringify(best));
  }
  if (o.left) {
    out.left = [];
    for (const P of [1.08, 1.11, 1.14, 1.17, 1.2, 1.22]) {
      const { img, info } = await shoot(P, 'left');
      const t = rectLuminance(img, info.text, info.cssW), c = rectLuminance(img, info.column, info.cssW);
      const r = { P, text: { ...t, boxes: info.text.map(b => [b.x, b.y, b.w, b.h].map(v => Math.round(v))) }, column: { ...c, box: info.column.map(b => [b.x, b.y, b.w, b.h].map(v => Math.round(v)))[0] } };
      out.left.push(r); console.log('left', JSON.stringify(r));
    }
  }
  if (o.landing) {
    const photo = style === 'darkroom';
    if (photo && !o['show-text']) await page.eval(() => {
      document.querySelector('#__lens-hide').textContent += ' .dr-print img { visibility: visible !important }';
    });
    const against = photo ? 1.19 : 1.22;
    const ref = await shoot(against, 'land');
    out.landing = [];
    // The paper has stopped before the live images fade up. The final sample is the control.
    for (const P of photo ? [1.148, 1.157, 1.166, 1.17, 1.183] : [1.08, 1.12, 1.17, 1.3]) {
      const s = await shoot(P, 'land');
      // Screen-aligned (worlds are drawn in screen coordinates), over the rows both bands cover.
      const top = Math.max(0, s.info.bandTop ?? 0, ref.info.bandTop ?? 0);
      const bottom = Math.min(s.info.vh, (s.info.bandTop ?? 0) + s.info.bandH, (ref.info.bandTop ?? 0) + ref.info.bandH);
      // raw: per pixel, grain included; box: 8×8 block means (the content; the gate, < 1).
      const raw = frameDiff(s.img, ref.img, 0, s.info.cssW, [top, bottom]), box = frameDiff(s.img, ref.img, 0, s.info.cssW, [top, bottom], 8);
      const r = { P, against, rows: [Math.round(top), Math.round(bottom)], mean: box.mean, max: box.max, raw };
      if (photo) {
        // A failed shader can otherwise look stationary in both pictures
        // because the lightweight fallback already shows the links.
        r.printed = Number(s.info.printed);
        if (!s.info.archive || (P < 1.17 && !(r.printed < 1)) || (P > 1.17 && r.printed !== 1)) {
          console.log('landing: expected the Sidereal print handoff at', P);
          failed = true;
        }
      }
      if (P < 1.3 && box.mean >= 1) failed = true;
      out.landing.push(r); console.log('landing', JSON.stringify(r));
    }
  }
  if (o.probe) {
    out.u7 = await probe();
    console.log('unit 7', JSON.stringify(out.u7));
    if (out.u7.bad || out.u7.wrongSampler) failed = true;
  }
  out.problems = page.problems();
  if (out.problems.exceptions.length || out.problems.consoleErrors.length) { console.log('problems', JSON.stringify(out.problems).slice(0, 1500)); failed = true; }
} finally { await browser.close(); }
if (o.json) { fs.mkdirSync(path.dirname(o.json), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify(out, null, 2)); console.log('wrote', o.json); }
process.exit(failed ? 1 : 0);
