// Photography → Chess hands over to the tile's own board: the board the transition cures in place must be the
// board the band then draws. Seeks the seam to moments near its end, photographs each, and compares the
// board's box in each with the settled band's (P 1.2, the band let go): the mean difference (0 … 255) and the
// share of pixels off by more than 24. The moment the water has drained off the page (P 1.196, scene/ink-drain.js)
// must be close (at 1.2 the band's game has begun, so not 0).
//   node tools/site/handoff_check.mjs [--size 1440x900@2] [--base URL]
// The photographs go to scene-shots/handoff (served from the repo, for the comparison in the page). Exits 1
// when P 1.196 is off by a mean of more than 12. Needs the site served.
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { launch, parseSize } from './cdp.mjs';

const { values: o } = parseArgs({ options: {
  size: { type: 'string', default: '1440x900@2' },
  base: { type: 'string', default: 'http://127.0.0.1:8100' },
  out: { type: 'string', default: 'scene-shots/handoff' },
} });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const OUT = o.out, AT = [0.9, 1.0, 1.06, 1.12, 1.16, 1.18, 1.196, 1.2], LIMIT = 12, LAST = 1.196;
fs.mkdirSync(OUT, { recursive: true });
const browser = await launch({ preset: 'gpu' });
try {
  const size = parseSize(o.size), dpr = size.deviceScaleFactor;
  const page = await browser.newPage(size);
  await page.goto(`${o.base}/`, { waitUntil: 'load', timeout: 30000 });
  await page.waitFor(() => /\bgl\b/.test(document.documentElement.className), { timeout: 20000 });
  await page.waitFor(() => !document.documentElement.classList.contains('site-loading'), { timeout: 125000 });
  await page.waitFor(async () => (await import('/static/site/scene/scene.js')).getScene()?.inkReady?.(), { timeout: 60000 });
  await page.eval(async () => {
    const L = await import('/static/site/lerp.js');
    window.__seek = P => {
      const el = document.querySelector('.seam-hold[data-to="ink"]'), wrap = el.parentElement.classList.contains('seam-wrap') ? el.parentElement : null;
      const band = wrap?.querySelector('.band'), shift = band ? parseFloat(band.style.getPropertyValue('--held-shift')) || 0 : 0, vh = innerHeight;
      const pin=matchMedia('(pointer: coarse)').matches || innerWidth<700 ? L.HOLD.pinTouch : L.HOLD.pin;
      const hold=L.holdFor('ink',pin);
      const T = (wrap || el).getBoundingClientRect().top + scrollY, R = wrap ? el.offsetHeight + shift : Math.max(1, el.offsetHeight - vh);
      const a = hold.leadIn * vh, b = hold.leadOut * vh;
      scrollTo({ top: T - a + L.inkRaw(P,pin) * (R + a + b), behavior: 'instant' });
    };
  });
  const rects = {},states = {};
  for (const P of AT) {
    await page.eval(P => window.__seek(P), P);
    await sleep(2500);
    rects[P] = await page.eval(() => { const r = document.querySelector('.band[data-style="ink"] .pv-board-wrap').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); });
    await page.screenshot(`${OUT}/P${P}.png`);
    states[P]=await page.eval(async()=>(await import('/static/site/scene/scene.js')).getScene()?.inkState?.());
  }
  // The photographs are handed to the page as data (scene-shots is gitignored, so the server keeps it private).
  const shot = P => `data:image/png;base64,${fs.readFileSync(`${OUT}/P${P}.png`).toString('base64')}`;
  await page.eval(async (src, r, dpr) => {
    const i = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = src; });
    const c = new OffscreenCanvas(r[2] * dpr, r[3] * dpr), x = c.getContext('2d');
    x.drawImage(i, -r[0] * dpr, -r[1] * dpr);
    window.__handoffRef = x.getImageData(0, 0, c.width, c.height).data;
  }, shot(1.2), rects[1.2], dpr);
  const res = {};
  for (const P of Object.keys(rects)) res[P] = await page.eval(async (src, r, dpr) => {
    const i = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = src; });
    const c = new OffscreenCanvas(r[2] * dpr, r[3] * dpr), x = c.getContext('2d');
    x.drawImage(i, -r[0] * dpr, -r[1] * dpr);
    const d = x.getImageData(0, 0, c.width, c.height).data, ref = window.__handoffRef;
    let sum = 0, big = 0, n = 0;
    for (let k = 0; k < d.length; k += 4) { const e = (Math.abs(d[k] - ref[k]) + Math.abs(d[k + 1] - ref[k + 1]) + Math.abs(d[k + 2] - ref[k + 2])) / 3; sum += e; if (e > 24) big++; n++; }
    return { box: r.join(','), mean: +(sum / n).toFixed(2), off: +(100 * big / n).toFixed(1) };
  }, shot(P), rects[P], dpr);
  for (const P of AT) console.log(`P ${P.toFixed(3)}  box ${res[P].box}  mean ${res[P].mean}  off ${res[P].off}%`);
  const last=states[LAST],complete=last?.occupancy.completed.filter(Boolean).length??0,delayed=last?.delayed.filter(Boolean).length??0;
  console.log(`Arrival volumes: ${complete}/32; delayed flights: ${delayed}`);
  fs.writeFileSync(`${OUT}/states.json`,JSON.stringify(states,null,2));
  if(complete!==32||delayed)process.exitCode=1;
  if (res[LAST].mean > LIMIT) { console.log(`P ${LAST} is off by ${res[LAST].mean} (> ${LIMIT})`); process.exitCode = 1; }
  const pr = page.problems();
  if (pr.exceptions.length || pr.consoleErrors.length) { console.log('problems', JSON.stringify(pr).slice(0, 1500)); process.exitCode = 1; }
} finally { await browser.close(); }
process.exit(process.exitCode??0);
