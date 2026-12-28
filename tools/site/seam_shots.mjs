#!/usr/bin/env node
// Screenshots of one seam's transition at chosen moments of its clock P (−0.2 … 1.2, as lerp.js transitP),
// scrolled to exactly, in order; and past its release (P > 1.2: that much past it, in screens).
//   node tools/site/seam_shots.mjs --seam ink --size 1440x900@2 --at=-0.1,0,0.15,0.3 --out DIR [--base URL]
//   node tools/site/seam_shots.mjs --seam ink --size 390x844@3 --seconds 1.12,1.31,1.95,2.11,2.34,2.62
//   node tools/site/seam_shots.mjs --seam ink --size 1440x900@2 --seconds 4.44,5.41,6.58,7.25,7.87,9.03,10.44,14.36
// --seconds uses chapter time from the served site, so the same tool can capture either revision.
// --seam: the style the seam goes to (cosmos, glass, folio, darkroom, ink). Sizes as cdp.mjs parseSize has
// them (narrow sides are phones). Prints the held band position at each moment. Needs the site served.
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { launch, parseSize } from './cdp.mjs';
import { openHome, sleep } from './lens-common.mjs';

const defaultSteps = '-0.1,0,0.15,0.3,0.45,0.55,0.65,0.75,0.85,0.9,0.95,1.0,1.1,1.19';
const { values: o } = parseArgs({ options: {
  seam: { type: 'string', default: 'ink' },
  size: { type: 'string', default: '1440x900@2' },
  at: { type: 'string' },
  seconds: { type: 'string' },
  out: { type: 'string', default: '/tmp/seam-shots' },
  base: { type: 'string', default: 'http://127.0.0.1:8100' },
  wait: { type: 'string', default: '450' },
} });
const timed = o.seconds !== undefined;
if (timed && (o.seam !== 'ink' || o.at !== undefined)) throw Error('Use --seconds with --seam ink in place of --at');
const steps = (o.seconds ?? o.at ?? defaultSteps).split(',').map(s => s.trim());
if (steps.some(s => !s || !Number.isFinite(Number(s)))) throw Error('Expected comma-separated numeric timestamps');
fs.mkdirSync(o.out, { recursive: true });
const browser = await launch({ preset: 'gpu' });
try {
  const page = await browser.newPage(parseSize(o.size));
  await openHome(page, o.base, { ink: o.seam === 'ink' });
  const duration = timed && await page.eval(async () => (await import('/static/site/lerp.js')).ORDER_SECONDS);
  if (timed && steps.some(s => +s < 0 || +s > duration)) throw Error(`Chapter seconds must be between 0 and ${duration}`);
  for (const s of steps) {
    const P = timed ? await page.eval(async raw => {
      const { transitP, easeFor } = await import('/static/site/lerp.js');
      return transitP(easeFor('ink')(raw));
    }, Number(s) / duration) : Number(s);
    await page.eval((P, style) => window.__seek(P, style), P, o.seam);
    await sleep(Number(o.wait));
    const info = await page.eval((style, duration) => {
      const b = document.querySelector(`.band[data-style="${style}"]`);
      if (!b) return null;
      const result = { held: b.classList.contains('is-held'), surface: b.style.getPropertyValue('--surface') };
      if (duration) {
        const start = window.__seekTop(-.2, style), end = window.__seekTop(1.2, style);
        result.seconds = +(duration * (scrollY - start) / (end - start)).toFixed(4);
      }
      return result;
    }, o.seam, duration);
    const key = timed ? 't' : 'P';
    await page.screenshot(`${o.out}/${key}${s}.png`);
    console.log(`${key} ${s}`, JSON.stringify(info));
  }
  const pr = page.problems();
  if (pr.exceptions.length || pr.consoleErrors.length) { console.log('problems', JSON.stringify(pr).slice(0, 1500)); process.exitCode = 1; }
} finally { await browser.close(); }
process.exit(process.exitCode ?? 0);
