#!/usr/bin/env node
// node tools/site/cosmos_check.mjs --size 1280x800@1 --out /tmp/cosmos [--film] [--at .14,.35,.62,.86,1]
// Points are the eased Science clock p (0–1), before transitP. The film scrolls at the
// homepage's normal rate. Seek, reversal and handoff checks run outside the recording.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import { launch, parseSize } from './cdp.mjs';
import { transitP, vortexPlan } from '../../static/site/lerp.js';
import { GIANTS, giantCount } from '../../static/site/scene/giants.js';
import { stormTurns } from '../../static/site/scene/vortex-plan.js';

const { values: o } = parseArgs({ options: {
  base: { type: 'string', default: 'http://127.0.0.1:8100' },
  size: { type: 'string', default: '1280x800@1' },
  out: { type: 'string', default: '/tmp/cosmos' },
  film: { type: 'boolean' },
  at: { type: 'string', default: '0,.08,.14,.21,.28,.321,.35,.42,.51,.57,.62,.69,.75,.81,.86,.91,.955,.985,.999,1' },
  wait: { type: 'string', default: '180' },
} });
const size = parseSize(o.size), points = o.at.split(',').map(Number);
if (points.some(p => !(p >= 0 && p <= 1)) || !(Number(o.wait) >= 0)) throw Error('Use --at 0,.5,1 and a non-negative --wait in ms');
fs.mkdirSync(o.out, { recursive: true });
const output = name => path.join(o.out, name);

async function prepare() {
  const { HOLD, holdFor, easeFor, cosmosRaw, transitP } = await import('/static/site/lerp.js');
  const { getScene } = await import('/static/site/scene/scene.js');
  const hold = document.querySelector('.seam-hold[data-to="cosmos"]');
  if (!hold || hold.closest('.seam-wrap')) throw Error('Expected the free-scrolling Science section after the cube storm');
  const band = document.querySelector('.band--science'), figure = band.querySelector('.sx-band-sim');
  const touch = matchMedia('(pointer:coarse)').matches || innerWidth < 700;
  const pin = touch ? HOLD.pinTouch : HOLD.pin;
  const { leadIn, leadOut } = holdFor('cosmos', pin), ease = easeFor('cosmos', pin);
  const travel = hold.offsetHeight + (leadIn + leadOut - 1) * innerHeight;
  const start = hold.getBoundingClientRect().top + scrollY - leadIn * innerHeight;
  const glide = raw => {
    const y = start + raw * travel;
    scrollTo({ top: raw >= 1 ? Math.ceil(y) : y, behavior: 'instant' });
  };
  const seek = p => glide(cosmosRaw(transitP(p), pin));
  const box = el => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return [r.x, r.y, r.width, r.height];
  };
  const gl = document.querySelector('canvas.scene')?.getContext('webgl2');
  const titleLink = band.querySelector('.band-title a');
  const bridge = document.querySelector('.ab-plate');
  const sunrise = bridge.querySelector('.ab-sunrise');
  const engraving = bridge.querySelector('.ab-sketch .ab-bridge');
  const read = () => ({
    time: performance.now(), scrollY, p: ease((scrollY - start) / travel),
    classes: document.documentElement.className, glError: gl?.getError(), lost: gl?.isContextLost(),
    band: box(band), title: box(band.querySelector('.band-title')), figure: box(figure),
    stage: box(figure.querySelector('.sx-pulsar-stage')),
    canvas: box(figure.querySelector('canvas')), live: figure.classList.contains('is-live'),
    phase: figure.pulsar?.phase, flow: figure.pulsar?.flow, angle: figure.pulsar?.angle, pulse: figure.received ?? 0, flying: figure.inFlight,
    shine: titleLink.style.getPropertyValue('--shine'),
    windows: Number(bridge.style.getPropertyValue('--window-light')),
    sunrise: sunrise?.width > 0 && Number(getComputedStyle(sunrise).opacity) === 1,
    engraving: Number(getComputedStyle(engraving).opacity) > 0,
    projected: getScene()?.cosmosState?.(),
  });
  window.scienceCheck = { glide, seek, read };
  glide(0);
  return { start, travel, screens: travel / innerHeight, seconds: travel / (.6 * innerHeight),
    touch, canvasWidth: gl.canvas.clientWidth, width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth };
}

// Compare the renderer's carriers with the actual star field and independently
// look up the source cell in the original seeded flight plan. Index order in
// the renderer doesn't matter. Each destination gets exactly one cube.
function checkCarriers({ cols, rows, stars }, { width, height }) {
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols <= 0 || rows <= 0) throw Error('Missing cube grid');
  const plan = vortexPlan(cols, rows);
  if (stars?.length !== giantCount(width)) throw Error('Incorrect number of star carriers');
  const used = new Set();
  for (const { x, y } of GIANTS.slice(0, giantCount(width))) {
    const star = stars.find(s => Math.hypot(s.x - width * x, s.y - height * y) < .01);
    if (!star || used.has(star.source)) throw Error('Missing or duplicate carrier at ' + [x, y]);
    used.add(star.source);
    const dest = Math.floor(y * rows) * cols + Math.floor(x * cols);
    if (dest !== star.dest || plan.dest[star.source] !== dest ||
        !(Math.abs(plan.leave[star.source] - star.leave) < 1e-6 && Math.abs(plan.land[dest] - star.land) < 1e-6)) {
      throw Error('Incorrect cube or landing time at ' + [x, y]);
    }
  }
}

async function record(page, seconds) {
  const dir = fs.mkdtempSync(output('frames-')), frames = [];
  const off = page.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = frames.length + '.jpg';
    fs.writeFileSync(path.join(dir, file), Buffer.from(data, 'base64'));
    frames.push({ file, time: metadata.timestamp });
    page.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  try {
    const scale = size.mobile ? Math.min(2, size.deviceScaleFactor) : 1;
    await page.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: Math.round(size.width*scale), maxHeight: Math.round(size.height*scale), everyNthFrame: 1 });
    await sleep(350);
    await page.eval(seconds => new Promise(done => {
      let first;
      function tick(now) {
        first ??= now;
        const u = Math.min(1, (now - first) / (seconds * 1000));
        window.scienceCheck.glide(u);
        if (u < 1) requestAnimationFrame(tick); else done();
      }
      requestAnimationFrame(tick);
    }), seconds);
    await sleep(900);
    await page.send('Page.stopScreencast');
    off();
    if (frames.length < 2) throw Error('No screencast delivered');
    // Preserve compositor timing, including slow frames and any dropped by CDP.
    const entry = frame => 'file ' + frame.file + '\noption framerate 1000\n';
    const manifest = frames.map((frame, i) => {
      const end = frames[i + 1]?.time ?? frame.time + 1 / 60;
      return entry(frame) + 'duration ' + Math.max(0, end - frame.time).toFixed(6) + '\n';
    }).join('') + entry(frames.at(-1));
    const list = path.join(dir, 'frames.txt');
    fs.writeFileSync(list, manifest);
    const movie = output('cosmos.mp4');
    const result = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list,
      '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2,fps=60', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart', movie], { encoding: 'utf8' });
    if (result.error) throw result.error;
    if (result.status) throw Error(result.stderr || 'Failed to encode recording');
    console.log(movie, frames.length, 'frames over', (frames.at(-1).time - frames[0].time).toFixed(2), 's');
  } finally {
    off();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const states = [], errors = [];
const browser = await launch({ preset: 'gpu' });
try {
  const page = await browser.newPage(size);
  const report = { size, states, errors };
  try {
    await page.goto(o.base + '/', { waitUntil: 'load' });
    await page.waitFor(() => document.documentElement.classList.contains('visuals-ready'), { timeout: 125000 });
    await page.eval(async () => { await document.fonts.ready; });
    const hold = report.hold = await page.eval(prepare);
    console.log('Science', o.size, hold.screens.toFixed(3), 'screens', hold.seconds.toFixed(2), 's');
    if (Math.abs(hold.screens - (hold.touch ? 3.6 : 4.8)) > .005) errors.push('Unexpected hold length');
    if (hold.scrollWidth > hold.width || hold.width !== size.width) errors.push('Horizontal overflow');
    const grids = new Set();
    await sleep(700);
    if (o.film) await record(page, hold.seconds);

    async function sample(label, p, capture = true) {
      if (p != null) await page.eval(p => window.scienceCheck.seek(p), p);
      await sleep(+o.wait);
      const s = await page.eval(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return window.scienceCheck.read();
      });
      states.push({ label, ...s });
      if (capture) await page.screenshot(output(label + '.png'));
      if (s.glError !== 0 || s.lost) errors.push(label + ' WebGL failure');
      if (p != null && Math.abs(s.p - p) > .002) errors.push(label + ' seek mismatch');
      if (p != null && p <= .08 && (!s.sunrise || s.engraving))
        errors.push(label + ' Boston sunrise changed during the departure into Science');
      const storm = s.projected;
      if (p >= .12 && p <= .94) {
        if (!storm?.active || !(Math.abs(storm.P - transitP(s.p)) < .002)) errors.push(label + ' missing or stale storm');
        else {
          const grid = storm.cols + 'x' + storm.rows;
          if (!grids.has(grid)) {
            checkCarriers(storm, { width: hold.canvasWidth, height: hold.height });
            console.log(grid, 'grid, verified', storm.stars.length, 'star landings');
            grids.add(grid);
          }
          const expected = stormTurns(storm.P, hold.touch);
          if (!(Math.abs(storm.turns - expected) < .001)) errors.push(label + ' wind rotation mismatch');
        }
      }
      if (!(s.pulse >= 0 && s.pulse <= 1)) errors.push(label + ' missing signal clock');
      if ((s.p <= .79 || s.p >= .999) && s.shine) errors.push(label + ' lingering reflection');
      // The title scrolls into view during the clearing, immediately below the hold.
      if (p === 1 && !(s.title && s.title[1] > 0 && s.title[1] + s.title[3] < hold.height)) errors.push(label + ' missing Science heading');
      console.log(label, 'p', s.p.toFixed(4), 'turns', storm?.turns?.toFixed(3), 'phase', s.phase?.toFixed(4));
      return s;
    }

    const forward = new Map();
    const reversePoints = [.92, .85, .51, .35, .22, .08, .024, .008, 0];
    for (const p of [...new Set([...points, ...reversePoints, .999, 1])].sort((a, b) => a - b)) {
      forward.set(p, await sample('p' + p, p, points.includes(p)));
    }
    const [bottom, top, light] = forward.get(.22).projected?.formation ?? [];
    const glow = forward.get(.008).windows;
    if (!(forward.get(0).windows < .01 && glow > .1 && glow < .95 && forward.get(.08).windows === 1))
      errors.push('Train windows should light gradually as the river opens');
    const [lower, upper, , opening] = forward.get(.35).projected?.formation ?? [];
    if (!(bottom > .5 && top < .5 && light > .8 && lower === .5 && upper === .5 && opening > 0 && opening < 1))
      errors.push('Expected two visible spirals followed by a joined, opening throat');
    const landed = forward.get(1), before = forward.get(.999);
    const pageY = s => s.band[1] + s.scrollY;
    if (Math.abs(pageY(before) - pageY(landed)) > 1) errors.push('Science band jumped at release');
    // The heading still has a little way to travel when the star goes live.
    // Its last projected centre must coincide with the stage throughout.
    const [cx,cy] = before.projected?.pose?.centre ?? [];
    await page.eval(() => {
      const y = document.querySelector('.band--science').getBoundingClientRect().top;
      scrollBy({top:Math.max(0, y-document.getElementById('site-header').offsetHeight-12), behavior:'instant'});
    });
    const rested = await sample('reading', null, false);
    for (const {label,stage:[x,y,w,h]} of [landed,rested]) {
      if (!(Math.hypot(cx-x-w/2,cy-y-h/2) < 1)) errors.push('Pulsar shifted at ' + label);
    }
    // On very short screens the card can be below the fold after release.
    await page.eval(() => document.querySelector('.sx-band-sim').scrollIntoView({ block: 'nearest', behavior: 'instant' }));
    await page.waitFor(() => document.querySelector('.sx-band-sim.is-live canvas'), { timeout: 10000 });
    const live = await sample('live1');
    await sleep(250);
    const later = await sample('live2');
    if (!live.canvas || !live.live || later.angle !== 54 || later.phase === live.phase || later.flying)
      errors.push('The pulsar did not transfer to the live stage');
    const advance = delta => (delta + 2*Math.PI) % (2*Math.PI);
    const spin = advance(later.phase - live.phase), plasma = advance(later.flow - live.flow);
    if (!(plasma > 0 && Math.abs(advance(4*plasma) - spin) < .001))
      errors.push('The plasma should turn forward once per four sweeps of the pole');
    // Cross both ends rapidly, without waiting for each target to settle.
    await page.eval(async () => {
      for (const p of [.3, .94, .02, .66, 1, .46]) {
        window.scienceCheck.seek(p);
        await new Promise(requestAnimationFrame);
      }
    });
    await sample('rapid', .51, false);
    for (const p of reversePoints) {
      const back = await sample('reverse' + p, p), first = forward.get(p);
      if (first.windows !== back.windows || Math.abs(first.scrollY - back.scrollY) > 1)
        errors.push('Bridge lighting changed on reversal at ' + p);
      if (p < .12) continue;
      if (!(Math.abs(first.projected?.turns - back.projected?.turns) < .002) ||
          JSON.stringify(first.projected?.stars) !== JSON.stringify(back.projected?.stars) ||
          JSON.stringify(first.projected?.formation) !== JSON.stringify(back.projected?.formation) ||
          JSON.stringify(first.projected?.wave) !== JSON.stringify(back.projected?.wave) ||
          Math.abs(first.projected.pose.centre[0]-back.projected.pose.centre[0]) > .1 ||
          Math.abs(first.projected.pose.centre[1]-back.projected.pose.centre[1]) > .1 ||
          Math.abs(first.pulse - back.pulse) > .004 || first.shine !== back.shine) {
        errors.push('Storm or Science lighting changed on reversal at ' + p);
      }
    }
    await sample('return', 1);
    // A three-turn trace should retain two distinct, legible crests at
    // any rotation phase. Read the canvas above the baseline and ticks.
    const readSignal = () => page.eval(() => {
      const fig = document.querySelector('.sx-band-sim');
      const line = fig.querySelector('.sx-trace canvas');
      const {width, height} = line;
      const pixels = line.getContext('2d').getImageData(0, 0, width, Math.floor(height / 2)).data;
      let first = width, last = -1;
      for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] < 128) continue;
        const x = (i >> 2) % width;
        first = Math.min(first, x);
        last = Math.max(last, x);
      }
      return { span: Math.max(0, last - first + 1) / width, slider: fig.querySelector('[data-view]').clientWidth };
    });
    const onBeam = await readSignal();
    if (onBeam.span < .25) errors.push('Fewer than two clear peaks on the live signal');
    await page.eval(() => {
      const fig = document.querySelector('.sx-band-sim');
      fig.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      const angle=fig.querySelector('[data-view]');
      angle.value=15;
      angle.dispatchEvent(new Event('input'));
    });
    const away=await sample('away');
    await sleep(250);
    const missed=await sample('missed');
    if(missed.angle!==15||missed.phase===away.phase||
        !(await page.eval(()=>document.querySelector('.sx-band-sim [data-reading]').textContent.includes('No pulse'))))
      errors.push('Missing the beam must not stop rotation');
    const offBeam = await readSignal();
    if (offBeam.span) errors.push('The trace still peaks outside the beam');
    if (onBeam.slider !== offBeam.slider) errors.push('Viewing angle control resized during input');
  } finally {
    report.problems = page.problems();
    for (const kind of ['exceptions', 'consoleErrors', 'logErrors', 'failedRequests', 'httpErrors']) {
      for (const entry of report.problems[kind]) errors.push(kind + ' ' + JSON.stringify(entry));
    }
    fs.writeFileSync(output('states.json'), JSON.stringify(report, null, 2));
    if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
  }
} finally { await browser.close(); }
process.exit(process.exitCode ?? 0);
