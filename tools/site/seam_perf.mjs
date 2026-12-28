#!/usr/bin/env node
// Frame times through one seam's hold, by how far its transition has come: scrolls from where the
// strip first shows to just past its release at an even pace, on the GPU, and reports rAF intervals
// in seven stretches of the scene clock P (−0.2 … 1.2).
//   node tools/site/seam_perf.mjs --seam ink [--size 1440x900] [--dpr 2] [--secs 24] [--passes 2] [--base URL] [--strict]
//   node tools/site/seam_perf.mjs --seam all --theme light --passes 4 --json /tmp/frames.json
// --seam all uses the six measured scroll spans at player speed, including the opening.
// --seam: the style the seam goes to (cosmos, glass, folio, darkroom, ink). --strict exits 1 when any
// stretch has a frame over 20 ms or a 90th percentile over 17.5 ms. --passes runs it again from the
// top (a first pass pays for what is made once; later ones show what every pass pays). The frames over
// 20 ms are listed with the P they ended at and the long tasks seen near them. Needs the site served.
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { launch } from './cdp.mjs';
import { openHome } from './lens-common.mjs';
import { ORDER_SECONDS } from '../../static/site/lerp.js';

const { values: o } = parseArgs({ options: {
  seam: { type: 'string', default: 'ink' },
  size: { type: 'string', default: '1440x900' },
  dpr: { type: 'string', default: '2' },
  secs: { type: 'string' },
  base: { type: 'string', default: 'http://127.0.0.1:8100' },
  strict: { type: 'boolean', default: false },
  passes: { type: 'string', default: '1' },
  theme: { type: 'string' },
  json: { type: 'string' },
  cpu: { type: 'string', default: '1' },
} });
const [width, height] = o.size.split('x').map(Number);
const journey = o.seam === 'all';
const scenes = journey ? ['opening','cosmos','glass','folio','darkroom','ink'] : [o.seam];
const seconds = o.secs ? Number(o.secs) : journey || o.seam === 'opening' ? null : o.seam === 'ink' ? ORDER_SECONDS : 24;
if (o.theme && !['light','dark'].includes(o.theme)) throw Error('--theme light or dark');
const results = [];

const browser = await launch({ preset: 'gpu' });
let over = 0;
try {
  // Narrow sides (≤ 500 px) are phones: touch and a mobile viewport, as cdp.mjs parseSize has them.
  const init = o.theme ? [`localStorage.setItem('ac-theme','${o.theme}')`] : [];
  const page = await browser.newPage({ init, width, height, deviceScaleFactor: Number(o.dpr), mobile: Math.min(width, height) <= 500 });
  if(Number(o.cpu)>1)await page.send('Emulation.setCPUThrottlingRate',{rate:Number(o.cpu)});
  await openHome(page, o.base, { ink: o.seam === 'ink' });
  for (let pass = 1; pass <= Number(o.passes); pass++) for (const seam of scenes) {
  const res = await page.eval(async (style, secs, journey) => {
    const L = await import('/static/site/lerp.js');
    const pin = matchMedia('(pointer: coarse)').matches || innerWidth < 700 ? L.HOLD.pinTouch : L.HOLD.pin;
    const opening = style === 'opening';
    const ease = opening ? p => p : L.easeFor(style, pin);
    let y0, y1;
    if (opening) {
      y0 = Math.max(0, document.querySelector('[data-home-hero]').offsetHeight - innerHeight);
      y1 = document.querySelector('#band-about').getBoundingClientRect().top + scrollY;
    } else {
      if (!document.querySelector(`.seam-hold[data-to="${style}"]`)) return { error: `no hold for ${style} (is motion on?)` };
      y0 = window.__seekTop(-.2, style);
      y1 = window.__seekTop(1.2, style);
    }
    const span = y1 - y0;
    // The page player sets a duration for the dive independently of
    // the scroll distance, including any extra lift on a short screen.
    secs ??= style === 'ink' ? L.ORDER_SECONDS : span / (innerHeight * L.SCREENS_PER_SECOND);
    if (!journey && !opening) y1 += 60;
    scrollTo({ top: y0, behavior: 'instant' });
    await new Promise(r => setTimeout(r, 900));
    const edges = [-0.2, 0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2], out = edges.slice(0, -1).map(() => []), slow = [], tasks = [];
    const po = typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('long-animation-frame')
      ? new PerformanceObserver(l => { for (const e of l.getEntries()) tasks.push({ at: e.startTime, ms: e.duration, render: e.renderStart ? +(e.startTime + e.duration - e.renderStart).toFixed(1) : null, scripts: (e.scripts || []).map(x => `${(x.sourceURL || '').split('/').pop()}:${x.sourceFunctionName || x.invoker || ''} ${x.duration.toFixed(0)}`).slice(0, 3) }); }) : null;
    po?.observe({ type: 'long-animation-frame', buffered: false });
    let t0, last;
    await new Promise(done => {
      const step = now => {
        t0 ??= now;
        last ??= now;
        const k = (now - t0) / (secs * 1000);
        if (k >= 1) return done();
        const y = y0 + (y1 - y0) * k;
        scrollTo({ top: y, behavior: 'instant' });
        const P = L.transitP(ease(Math.max(0, Math.min(1, (y - y0) / span))));
        const bucket = P >= edges.at(-1) ? out.length - 1 : Math.max(0, edges.findIndex(e => e > P) - 1);
        if (now > last) out[bucket].push(now - last);
        if (now - last > 20) slow.push({ P: +P.toFixed(3), ms: +(now - last).toFixed(1), at: now });
        last = now;
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    po?.disconnect();
    for (const sl of slow) sl.near = tasks.filter(t => t.at < sl.at && t.at + t.ms > sl.at - sl.ms - 5).map(({ ms, render, scripts }) => ({ ms: +ms.toFixed(1), render, scripts }));
    const stat = v => { const s = [...v].sort((x, y) => x - y); return s.length ? { frames: s.length, p50: +s[s.length >> 1].toFixed(1), p90: +s[Math.floor(s.length * 0.9)].toFixed(1), worst: +s[s.length - 1].toFixed(1), over20: s.filter(x => x > 20).length } : null; };
    const cv = document.querySelector(style === 'ink' ? '.ink-passage canvas' : 'canvas.scene');
    if (!cv) return { error: 'No animated canvas for ' + style };
    return { seconds: secs, theme: document.documentElement.dataset.theme, canvas: [cv.width, cv.height], overall: stat(out.flat()), slow, stretches: out.map((v, i) => ({ P: `${edges[i]} … ${edges[i + 1]}`, ...stat(v) })) };
  }, seam, seconds, journey);
  results.push({ pass, seam, ...res });
  if (o.json) writeFileSync(o.json, JSON.stringify(results, null, 2));
  if (res.error) { console.error(res.error); process.exitCode = 1; }
  else {
    console.log(`${seam} (${res.theme}) at ${o.size} ×${o.dpr}, canvas ${res.canvas?.join('×')}${Number(o.passes) > 1 ? `, pass ${pass}` : ''}`);
    for (const s of res.stretches) {
      if (!s.frames) continue;
      const bad = s.over20 > 0 || s.p90 > 17.5;
      if (bad) over++;
      console.log(`  P ${s.P.padEnd(12)} ${String(s.frames).padStart(4)} frames  p50 ${s.p50}  p90 ${s.p90}  worst ${s.worst}  over 20 ms: ${s.over20}${bad ? '  ←' : ''}`);
    }
    for (const sl of res.slow) console.log(`    ${sl.ms} ms ending at P ${sl.P}${sl.near.length ? `: ${sl.near.map(t => `long frame ${t.ms} ms (render ${t.render}) ${t.scripts.join(', ')}`).join('; ')}` : ''}`);
  }
  }
} finally { await browser.close(); }
if (o.strict && over) process.exitCode = 1;
process.exit(process.exitCode??0);
