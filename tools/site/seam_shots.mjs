#!/usr/bin/env node
// Screenshots of one seam's transition at chosen moments of its clock P (−0.2 … 1.2, as lerp.js transitP),
// scrolled to exactly, in order; and past its release (P > 1.2: that much past it, in screens).
//   node tools/site/seam_shots.mjs --seam ink --size 1440x900@2 --at=-0.1,0,0.15,0.3 --out DIR [--base URL]
// --seam: the style the seam goes to (cosmos, glass, folio, darkroom, ink). Sizes as cdp.mjs parseSize has
// them (narrow sides are phones). Prints the held band position at each moment. Needs the site served.
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { launch, parseSize } from './cdp.mjs';
import { openHome, sleep } from './lens-common.mjs';

const { values: o } = parseArgs({ options: {
  seam: { type: 'string', default: 'ink' },
  size: { type: 'string', default: '1440x900@2' },
  at: { type: 'string', default: '-0.1,0,0.15,0.3,0.45,0.55,0.65,0.75,0.85,0.9,0.95,1.0,1.1,1.19' },
  out: { type: 'string', default: '/tmp/seam-shots' },
  base: { type: 'string', default: 'http://127.0.0.1:8100' },
  wait: { type: 'string', default: '450' },
} });
fs.mkdirSync(o.out, { recursive: true });
const browser = await launch({ preset: 'gpu' });
try {
  const page = await browser.newPage(parseSize(o.size));
  await openHome(page, o.base, { ink: o.seam === 'ink' });
  for (const s of o.at.split(',')) {
    const P = Number(s);
    await page.eval((P, style) => window.__seek(P, style), P, o.seam);
    await sleep(Number(o.wait));
    const info = await page.eval(style => { const b = document.querySelector(`.band[data-style="${style}"]`); return b ? { held: b.classList.contains('is-held'), surface: b.style.getPropertyValue('--surface') } : null; }, o.seam);
    await page.screenshot(`${o.out}/P${s}.png`);
    console.log(`P ${s}`, JSON.stringify(info));
  }
  const pr = page.problems();
  if (pr.exceptions.length || pr.consoleErrors.length) { console.log('problems', JSON.stringify(pr).slice(0, 1500)); process.exitCode = 1; }
} finally { await browser.close(); }
process.exit(process.exitCode ?? 0);
