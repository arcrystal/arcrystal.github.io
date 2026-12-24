#!/usr/bin/env node
// node tools/site/opening_check.mjs --size 1440x900@2 --out /tmp/opening [--theme light|dark] [--lighting] [--resize] [--at 0,.13,.5,.85,1] [--film] [--perf --cpu 4]
// Points are fractions of actual scroll travel. The timer run is independent
// of screencasting, screenshots and the checks for rapid seeks and reversal.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import { launch, parseSize } from './cdp.mjs';
import { checkHeaderContrast, decode } from './lens-common.mjs';
import { crossing, cueEnd, cuePhase, openingScreens, release } from '../../static/site/scene/opening-plan.js';

// Sample the same material cues at their new positions in the scroll.
// Playback itself follows the measured travel of the current layout.
const phase = cue => +cuePhase(cue).toFixed(6);
const dock = phase(crossing), write = phase(16.1), controls = phase(17.5);
const shots = [0,.35,.91,1.4,2.1,2.66,3.5,4.27,5.35,6.23,7.07,7.49,7.91,8.12,8.4,8.82,9,9.07,9.27,9.9,10.8,
  11.4,12.06,12.67,13.54,13.86,14.35,14.83,15.3,crossing,16.1,16.7,17.5,18.2,18.72,19.1,cueEnd];

const { values: o } = parseArgs({ options: {
  base: { type: 'string', default: 'http://127.0.0.1:8100' },
  size: { type: 'string', default: '1280x800@1' },
  out: { type: 'string', default: '/tmp/opening' },
  film: { type: 'boolean' }, perf: { type: 'boolean' }, cpu: { type: 'string', default: '1' },
  theme: { type: 'string' }, lighting: { type: 'boolean' }, resize: { type: 'boolean' }, wheel: { type: 'boolean' },
  at: { type: 'string', default: shots.map(phase).join(',') },
  wait: { type: 'string', default: '150' },
} });
const size = parseSize(o.size), points = o.at.split(',').map(Number);
if (!Number.isFinite(+o.cpu) || +o.cpu < 1) throw Error('Use a --cpu slowdown factor of at least 1');
if (o.theme && !['light','dark'].includes(o.theme)) throw Error('Use --theme light or --theme dark');
if (points.some(p => !(p >= 0 && p <= 1)) || !(Number(o.wait) >= 0)) throw Error('Use --at 0,.5,1 and a non-negative --wait in ms');
fs.mkdirSync(o.out, { recursive: true });
const output = name => path.join(o.out, name);
const save = (name, data) => fs.writeFileSync(output(name), JSON.stringify(data, null, 2));

// Start a timer query on the first GL command
// in each animation callback. Only the page's shared scene canvas counts.
function installTimers() {
  const timer = window.openingTimer = { enabled: false, pending: [], samples: [], disjoint: 0 };
  const api = WebGL2RenderingContext.prototype, raf = window.requestAnimationFrame;
  let frame, query;
  for (const name of ['clear', 'clearBufferfv', 'clearBufferiv', 'clearBufferuiv', 'drawArrays', 'drawElements',
    'drawArraysInstanced', 'drawElementsInstanced', 'texSubImage2D', 'texSubImage3D', 'blitFramebuffer']) {
    const draw = api[name];
    api[name] = function (...args) {
      if (timer.enabled && frame && !query && timer.gl === this && !this.isContextLost()) {
        const target = timer.ext.TIME_ELAPSED_EXT;
        if (!this.getQuery(target, this.CURRENT_QUERY)) {
          query = this.createQuery();
          this.beginQuery(target, query);
        }
      }
      return draw.apply(this, args);
    };
  }
  window.requestAnimationFrame = callback => raf.call(window, t => {
    frame = t;
    try { return callback(t); }
    finally {
      if (query) {
        timer.gl.endQuery(timer.ext.TIME_ELAPSED_EXT);
        timer.pending.push({ query, frame, y: scrollY });
        query = null;
      }
      frame = 0;
    }
  });
  timer.poll = () => {
    const { gl, ext } = timer;
    if (!ext || !timer.pending.length) return;
    const invalid = gl.getParameter(ext.GPU_DISJOINT_EXT);
    if (invalid) timer.disjoint++;
    timer.pending = timer.pending.filter(({ query, frame, y }) => {
      if (!invalid) {
        if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return true;
        timer.samples.push({ frame, y, ms: gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6 });
      }
      gl.deleteQuery(query);
      return false;
    });
  };
}

async function prepare() {
  const { getScene } = await import('/static/site/scene/scene.js');
  const hero = document.querySelector('[data-home-hero]'), about = document.querySelector('#band-about');
  const head = about.querySelector('.band-head');
  const title = head.querySelector('.band-title a'), role = head.querySelector('.ab-band-role');
  const copy = [title, role, head.querySelector('.ab-band-interest'), head.querySelector('.band-cta a')];
  const rail = about.querySelector('svg.ab-sketch'), caption = about.querySelector('a.ab-caption');
  const control = about.querySelector('.ab-trip input');
  if (copy.some(el => !el)) throw Error('Missing About Me text or link');
  if (!control) throw Error('Missing About Me train control');
  if (!rail || !caption || caption.pathname !== '/about/' || caption.hash !== '#hills')
    throw Error('Missing About Me rail sketch or link to the transit idea');
  if (hero.querySelector('.crystal-still,.spring-frame') || hero.querySelectorAll('.ph > svg.plot').length!==6)
    throw Error('Expected six static plots');
  const drag = rail.querySelector('.trip-rail rect');
  if (!drag || !rail.querySelector('.ab-cars') || rail.getAttribute('viewBox')!=='0 0 1000 600')
    throw Error('The live bridge lost the Science coordinate system');
  if (!hero.nextElementSibling?.matches('[data-opening]')) throw Error('No opening after the cover');
  const start = Math.max(0, hero.offsetHeight - innerHeight);
  const travel = about.getBoundingClientRect().top + scrollY - start;
  const touch = matchMedia('(pointer:coarse)').matches || innerWidth < 700;
  const gl = document.querySelector('canvas.scene')?.getContext('webgl2');
  const timer = window.openingTimer;
  if (timer) {
    timer.gl = gl;
    timer.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  }
  const box = el => {
    const r = el.getBoundingClientRect();
    return [r.x, r.y, r.width, r.height];
  };
  const field = box(hero.querySelector('.plot-field'));
  // On a mid-shot resize the printed sheet is still translated underneath
  // the canvas. Compare the camera origin with its unshifted position.
  const plate = hero.querySelector('.fit-cover');
  const drift = parseFloat(getComputedStyle(plate).translate.split(' ')[1]) || 0;
  field[1] += scrollY - start - drift;
  // The headings, drawing and caption can fade on different ancestors.
  function opacity(el) {
    let alpha = 1;
    for (; el && el !== about.parentElement; el = el.parentElement) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility !== 'visible') return 0;
      alpha *= Number(style.opacity);
    }
    return alpha;
  }
  // Test a real line of text even when the link wraps on a phone.
  const hit = el => [...el.getClientRects()].some(r =>
    el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)));
  // Read the shared reveal edge in the browser's resolved CSS. A fade on
  // each line would give the same endpoint but never expose a partial column.
  function written() {
    if (!opacity(head)) return 0;
    const path = getComputedStyle(head).clipPath;
    if (path === 'none') return 1;
    if (!path.startsWith('inset(')) throw Error('Unexpected text mask '+path);
    const [top, right = top] = path.slice(6,-1).match(/calc\([^)]+\)|\S+/g);
    const width = head.getBoundingClientRect().width;
    const terms = CSSNumericValue.parse(right).toSum().values;
    const hidden = [...terms].reduce((sum, v) => sum + v.value / (v.unit === 'percent' ? 100 : width), 0);
    return Math.max(0, Math.min(1, 1 - hidden));
  }
  // Verify there is a sunlit picture in the resting canvas. A canvas with
  // the correct geometry can still be empty after a seek or resize.
  function landed() {
    const city = about.querySelector('canvas.ab-sunrise');
    if (!city || !city.width || !city.height || opacity(city) < .99) return null;
    const probe = document.createElement('canvas');
    probe.width = 32; probe.height = 20;
    const ctx = probe.getContext('2d');
    ctx.drawImage(city, 0, 0, probe.width, probe.height);
    const {data} = ctx.getImageData(0, 0, probe.width, probe.height);
    let sunshine = 0, shadow = 0;
    for (let i=0; i<data.length; i+=4) {
      if (data[i+3] < 245) continue;
      if (data[i] > 175 && data[i+1] > 105 && data[i] - data[i+2] > 35) sunshine++;
      if (data[i] < 105 && data[i+1] < 100) shadow++;
    }
    return { box: box(city), sunshine, shadow };
  }
  const read = () => {
    const p = (scrollY - start) / travel;
    return {
      scrollY, p, rendered: getScene()?.openingState?.(), theme: document.documentElement.dataset.theme,
      hero: box(hero), about: box(about), title: box(title), role: box(role), rail: box(rail), caption: box(caption),
      written: written(), copyAlpha: Math.min(...copy.map(opacity)),
      city: p >= .989 && p < 1.002 ? landed() : null, dragHit: hit(drag),
      drawingTransform: getComputedStyle(rail).transform,
      buffer: [gl?.drawingBufferWidth, gl?.drawingBufferHeight],
      titleAlpha: opacity(title), roleAlpha: opacity(role), railAlpha: opacity(rail), captionAlpha: opacity(caption),
      controlAlpha: opacity(control), pinned: getComputedStyle(about.querySelector('.band-inner')).position === 'fixed',
      titleHit: hit(title), titlePath: title.pathname, captionHit: hit(caption),
      oldMarks: !!about.querySelector('.signed-hello, .thread-wave'),
      glError: gl?.getError(), lost: gl?.isContextLost(), scrollWidth: document.documentElement.scrollWidth,
    };
  };
  const seek = p => {
    const y = start + p * travel;
    scrollTo({ top: p === 1 ? Math.ceil(y) : y, behavior: 'instant' });
  };
  window.openingCheck = { seek, read };
  return { start, travel, scrollY, touch, field, width: innerWidth, height: innerHeight,
    screens: travel / innerHeight, seconds: travel / (.6 * innerHeight),
    holds: [...document.querySelectorAll('.seam-hold')].map(el => el.dataset.to) };
}

const sameBox = (actual, target) => actual.every((v, i) => Math.abs(v - target?.[i]) <= .6);

// Exercise real wheel steps and the stationary frames between them. A
// steady rAF playback can look perfect while each wheel notch skips a shot.
async function wheelCheck(page,hold) {
  await page.eval(async () => {
    const scene = (await import('/static/site/scene/scene.js')).getScene();
    window.openingCheck.seek(.62);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const samples = [];
    function tick(t) {
      samples.push({t, y:scrollY, p:scene.openingState()?.p});
      id = requestAnimationFrame(tick);
    }
    let id = requestAnimationFrame(tick);
    window.openingCheck.endSteps = () => { cancelAnimationFrame(id); return samples; };
  });
  const step = Math.min(110,Math.round(hold.height*.18));
  await sleep(100);
  for (const sign of [1,-1]) {
    for (let i=0; i<5; i++) {
      await page.wheel(sign*step,{x:hold.width/2,y:hold.height/2});
      await sleep(65);
    }
    await sleep(300);
  }
  const samples = await page.eval(() => window.openingCheck.endSteps());
  let moving=0, steps=0, largest=0;
  for (const [i,s] of samples.entries()) {
    if (!Number.isFinite(s.p)) throw Error('Missing opening during wheel input');
    if (!i) continue;
    const prev=samples[i-1], distance=Math.abs(s.p-prev.p)*hold.travel;
    if (s.y!==prev.y) steps++;
    if (distance>.1) moving++;
    largest=Math.max(largest,distance);
  }
  const first=samples[0], last=samples.at(-1);
  if (!steps || moving<=steps || Math.abs(last.y-first.y)>1 ||
      Math.abs(last.p*hold.travel+hold.start-last.y)>.1)
    throw Error('Wheel movement skipped intermediate frames or failed to settle on reversal');
  return {samples,steps,moving,largest};
}

async function play({ start, travel, seconds }, measure) {
  const timer = measure && window.openingTimer, cadence = [];
  if (timer) timer.enabled = !!timer.ext;
  await new Promise(done => {
    let first, last;
    function tick(t) {
      first ??= t;
      if (last != null) cadence.push({ frame: t, p: (scrollY - start) / travel, ms: t - last });
      last = t;
      const p = Math.min(1, (t - first) / (seconds * 1000));
      window.openingCheck.seek(p);
      if (timer && cadence.length % 8 === 0) timer.poll();
      if (p < 1) requestAnimationFrame(tick); else done();
    }
    requestAnimationFrame(tick);
  });
  if (!timer) return;
  timer.enabled = false;
  for (let i = 0; timer.pending.length && i < 50; i++) {
    await new Promise(resolve => setTimeout(resolve, 20));
    timer.poll();
  }
  // More than one callback can draw on a single compositor frame.
  const byTime = new Map();
  for (const { frame, ms, y } of timer.samples) {
    if (!byTime.has(frame)) byTime.set(frame, { frame, ms: 0, p: (y - start) / travel });
    byTime.get(frame).ms += ms;
  }
  return { available: !!timer.ext, disjoint: timer.disjoint, pending: timer.pending.length,
    glError: timer.gl.getError(), frames: [...byTime.values()], intervals: cadence };
}

function summarize(data) {
  function stats(series) {
    const times = series.map(item => item.ms).sort((a, b) => a - b);
    const pct = p => times[Math.floor(times.length * p)] ?? null;
    return { samples: times.length, p50: pct(.5), p90: pct(.9), worst: times.at(-1) ?? null };
  }
  const beats = [...[0,.91,2.66,4.27,6.23,7.49,8.4,9.07,10.8,11.65,12.94,14.87].map(phase),dock,write,controls,release,1];
  const stages = beats.slice(0,-1).map((start,i) => {
    const end=beats[i+1];
    const inStage = ({p}) => p>=start && (end===1 || p<end);
    return { start, end, gpu: stats(data.frames.filter(inStage)),
      cadence: stats(data.intervals.filter(inStage)) };
  });
  const over20=data.intervals.filter(i=>i.ms>20).length;
  const missed60Hz=data.intervals.reduce((n,i)=>n+Math.max(0,Math.round(.06*i.ms)-1),0);
  return { ...data, stages, over20, missed60Hz, cpuThrottle:+o.cpu, gpu: stats(data.frames), cadence: stats(data.intervals) };
}

async function record(page, hold) {
  const dir = fs.mkdtempSync(output('frames-')), times = [];
  const off = page.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    fs.writeFileSync(path.join(dir, times.length + '.jpg'), Buffer.from(data, 'base64'));
    times.push(metadata.timestamp);
    page.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  try {
    const scale = size.mobile ? Math.min(2, size.deviceScaleFactor) : 1;
    await page.send('Page.startScreencast', { format: 'jpeg', quality: 91, everyNthFrame: 1,
      maxWidth: Math.round(size.width * scale), maxHeight: Math.round(size.height * scale) });
    await sleep(350);
    await page.eval(play, hold, false);
    await sleep(700);
    await page.send('Page.stopScreencast');
    off();
    if (times.length < 2) throw Error('No screencast delivered');
    // Use the compositor's actual timestamps so a slow frame stays visible.
    const entry = i => 'file ' + i + '.jpg\noption framerate 1000\n';
    const manifest = times.map((t, i) => entry(i) +
      'duration ' + Math.max(0, (times[i + 1] ?? t + 1 / 60) - t).toFixed(6) + '\n').join('');
    const list = path.join(dir, 'frames.txt');
    fs.writeFileSync(list, manifest + entry(times.length - 1));
    const movie = output('opening.mp4');
    const result = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list,
      '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2,fps=60', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart', movie], { encoding: 'utf8' });
    if (result.error) throw result.error;
    if (result.status) throw Error(result.stderr || 'Failed to encode recording');
    console.log(movie, times.length, 'frames over', (times.at(-1) - times[0]).toFixed(2), 's');
  } finally {
    off();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const states = [], errors = [], report = { size, states, errors };
const browser = await launch({ preset: 'gpu' });
try {
  const init = o.perf ? ['(' + installTimers + ')()'] : [];
  if (o.theme) init.push(`localStorage.setItem('ac-theme', '${o.theme}')`);
  const page = await browser.newPage({ ...size, init });
  try {
    // The six plots and material studies must remain independent of the
    // retired reel texture. Reject accidental reliance on its upload path.
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `
      const api = WebGL2RenderingContext.prototype, upload = api.texImage2D;
      api.texImage2D = function (...args) {
        const source = args.at(-1);
        if (source instanceof Image && source.src.includes('/reel.svg'))
          throw Error('The opening still uploaded the retired reel');
        return upload.apply(this, args);
      };
    ` });
    await page.goto(o.base + '/', { waitUntil: 'load' });
    await page.waitFor(() => document.documentElement.classList.contains('visuals-ready'), { timeout: 125000 });
    await page.eval(async () => { await document.fonts.ready; });
    await sleep(400);
    const hold = report.hold = await page.eval(prepare);
    report.theme = await page.eval(() => document.documentElement.dataset.theme);
    if (o.theme && report.theme !== o.theme) errors.push('Unexpected opening theme');
    console.log('Opening', o.size, hold.screens.toFixed(3), 'screens', hold.seconds.toFixed(2), 's');
    if (hold.scrollY > 1) errors.push('The opening skipped the front page');
    if (Math.abs(hold.screens - openingScreens(hold.touch)) > .005) errors.push('Unexpected travel');
    if (hold.holds.join() !== 'cosmos,glass,folio,darkroom,ink') errors.push('Unexpected later holds');
    const rewind = async () => {
      await page.eval(() => window.openingCheck.seek(0));
      await sleep(400);
    };
    if (o.perf) {
      await rewind();
      if (+o.cpu>1) await page.setCpuThrottle(+o.cpu);
      const perf = summarize(await page.eval(play, hold, true));
      if (+o.cpu>1) await page.setCpuThrottle(1);
      save('perf.json', perf);
      console.log('GPU', perf.available ? perf.gpu : 'timer unavailable', 'cadence', perf.cadence, 'over 20 ms', perf.over20, 'missed 60 Hz intervals', perf.missed60Hz);
      if (perf.glError || (perf.available && (perf.disjoint || perf.pending || !perf.gpu.samples))) errors.push('Invalid WebGL timing run');
    }
    if (o.film) { await rewind(); await record(page, hold); }
    if (o.wheel) {
      await rewind();
      const {samples,...wheel} = await wheelCheck(page, hold);
      save('wheel.json', {samples,...wheel});
      console.log('Wheel',wheel);
    }

    const landing = ['written','copyAlpha','captionAlpha','controlAlpha'];
    async function sample(label, p, capture = false) {
      if (p != null) await page.eval(p => window.openingCheck.seek(p), p);
      await sleep(+o.wait);
      const s = await page.eval(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return window.openingCheck.read();
      });
      states.push({ label, ...s });
      if (capture) await page.screenshot(output(label + '.png'));
      if (s.glError !== 0 || s.lost) errors.push(label + ' WebGL failure');
      if (s.scrollWidth > hold.width || hold.width !== size.width) errors.push(label + ' horizontal overflow');
      if (p != null && Math.abs(s.p - p) > .002) errors.push(label + ' seek mismatch');
      if (s.p > .002 && s.p < .998 && (!s.rendered?.active || !(Math.abs(s.rendered.p - s.p) < .002)))
        errors.push(label + ' missing or stale opening');
      if (s.oldMarks) errors.push(label + ' retired signature or wave still present in About Me');
      if (s.p > .002 && s.p < .998) {
        if (!sameBox(hold.field, s.rendered?.frame)) errors.push(label + ' source misses the printed frame');
        const [w,h] = s.buffer;
        if (!w || !h || (w-.5)*(h-.5)>1.92e6) errors.push(label + ' unexpected buffer size '+s.buffer);
        if (s.p < write-.001 && s.written > .001)
          errors.push(label + ' text appeared before the sun reached it');
        if (s.p < controls-.001 && (s.controlAlpha > .001 || s.captionAlpha > .001))
          errors.push(label + ' controls appeared before the text sweep');
        if (s.written > .05 && s.written < .95 && s.copyAlpha < .99)
          errors.push(label + ' text rows faded separately during the sweep');
        if (s.p > phase(14.31) && s.p < release-.001 && !s.pinned)
          errors.push(label + ' About Me grid unpinned during the reveal');
        if (s.drawingTransform !== 'none') errors.push(label + ' destination artwork transformed during the shot');
      }
      if (p >= .97 && !(s.written > .8 && s.copyAlpha > .99 &&
          s.title[1] < hold.height && s.role[1] < hold.height))
        errors.push(label + ' About Me text arrived late');
      if (p >= release+.001 && (s.pinned || landing.some(name => s[name] < .99)))
        errors.push(label + ' incomplete About Me release');
      if (p >= .99) {
        if (!s.city || !sameBox(s.city.box, s.rail) || s.city.sunshine < 8 || s.city.shadow < 8)
          errors.push(label + ' missing or misaligned Boston sunrise');
        if (s.rail[1] + s.rail[3] <= hold.height && !s.dragHit)
          errors.push(label + ' sunrise blocked the live train control');
      }
      if (p === .85 || p === .96) {
        // Scroll once before the canvas redraws. The entire grid must stay pinned.
        const next = await page.eval(dy => {
          const top = scrollY;
          scrollBy({top:dy, behavior:'instant'});
          const {title,role,rail,caption} = window.openingCheck.read();
          scrollTo({top, behavior:'instant'});
          return {title,role,rail,caption};
        }, label.startsWith('reverse') ? -9 : 9);
        if (Object.keys(next).some(name => !sameBox(next[name], s[name])))
          errors.push(label + ' About Me moved ahead of the canvas during scrolling');
      }
      if (p === 1) {
        // On short screens the drawing may continue below the fold.
        for (const name of ['role', 'rail', 'caption']) {
          const [x,y,w,h] = s[name];
          if (!(w > 0 && h > 0 && x >= 0 && x+w <= hold.width && y >= 0 && y+h <= s.about[1]+s.about[3]+1))
            errors.push(label + ' ' + name + ' lands outside About Me');
        }
        if (s.caption[1] + s.caption[3] <= hold.height && !s.captionHit)
          errors.push(label + ' rail caption link unavailable');
      }
      if (Math.abs(s.about[1] + s.scrollY - hold.start - hold.travel) > 1) errors.push(label + ' About moved in the document');
      if (p === 1 && (!s.titleHit || s.titlePath !== '/about/' || s.title[1] < 0 || s.title[1] + s.title[3] > hold.height))
        errors.push(label + ' About Me link unavailable');
      console.log(label, 'scroll', s.p.toFixed(4), 'rendered', s.rendered?.p?.toFixed(4));
      return s;
    }

    // Revisit the crest, the folding grid and the live drawing after Science has
    // reused the canvas. All samples are fractions of scroll travel.
    const key = [2.66,5.35,7.49,7.91,9.27,9.9,11.4,12.67,13.54,15.3,15.66,16.38,18.72].map(phase);
    const arrival = Array.from({length:20},(_,i)=>(80+i)/100);
    const checks = [...new Set([...shots.map(phase).filter(p=>p>0 && p<.99),
      phase(.19),phase(1.13),phase(2.02),phase(2.27),.995,.997,...arrival,...key])].sort((a,b) => a-b);
    const forward = new Map();
    for (const p of [...new Set([...points, ...checks, 0, 1])].sort((a, b) => a - b))
      forward.set(p, await sample('p' + p, p, points.includes(p)));
    // Follow the exposed width of the actual text block. Every visible
    // line should be readable up to the same moving edge.
    const reveal = arrival.map(p => forward.get(p));
    if (reveal.filter(s => s.written > .03 && s.written < .97).length < 3 ||
        reveal.some((s,i) => i && s.written < reveal[i-1].written))
      errors.push('The text did not sweep continuously from left to right');
    if (!reveal.some(s => s.controlAlpha > .01 && s.controlAlpha < .99 && s.written > s.controlAlpha))
      errors.push('Train controls did not arrive behind the text sweep');
    // Only compare the central field. The theme button and navigation
    // would change even if a cached frame stayed on screen.
    if (o.lighting) {
      report.lighting = [];
      for (const p of key) {
        const first = await sample('lighting' + p, p);
        const clip = { x: hold.width*.2, y: first.scrollY+hold.height*.2,
          width: hold.width*.6, height: hold.height*.6, scale: .25 };
        const capture = async () => decode((await page.screenshot(null, {clip})).buffer).rgb;
        const original = await capture();
        for (const back of [false, true]) {
          await page.eval(() => document.querySelector('[data-theme-toggle]').click());
          const current = await sample((back ? 'restored' : 'changed') + p);
          if ((current.theme === first.theme) !== back || current.scrollY !== first.scrollY ||
              !first.rendered || !sameBox(first.rendered.frame, current.rendered?.frame)) errors.push('Theme or pose mismatch at ' + p);
          const paper = current.rendered?.paper;
          if (!first.rendered?.paper || !paper || paper.length !== 3 || !paper.every(Number.isFinite) ||
            (paper.every((v,i)=>Math.abs(v-first.rendered.paper[i])<.002) !== back))
            errors.push('Destination did not follow the theme at ' + p);
          const contrast = await checkHeaderContrast(page,p);
          const rgb = await capture();
          let sum = 0;
          for (let i=0; i<original.length; i++) sum += Math.abs(original[i] - rgb[i]);
          const delta = sum/original.length;
          report.lighting.push({p, theme: current.theme, delta, contrast});
          // The skyline has its own light. Both the original glass and
          // the landing must still change with the page's colour scheme.
          const themed = p <= phase(7.91) || p >= phase(18.72);
          if (back ? delta >= 2 : themed && delta <= 5) errors.push('Unexpected lighting change at ' + p + ': ' + delta);
        }
      }
    }
    // Jump past the last frame directly into the vortex, then rewind.
    await page.eval(async () => {
      const { HOLD, holdFor } = await import('/static/site/lerp.js');
      const el = document.querySelector('.seam-hold[data-to="cosmos"]');
      const pin = matchMedia('(pointer:coarse)').matches || innerWidth < 700 ? HOLD.pinTouch : HOLD.pin;
      const { leadIn, leadOut } = holdFor('cosmos', pin);
      const y = scrollY + el.getBoundingClientRect().top - leadIn * innerHeight;
      scrollTo({ top: y + .5 * (el.offsetHeight + (leadIn + leadOut - 1) * innerHeight), behavior: 'instant' });
    });
    await sample('science');
    report.science = await page.eval(async () => (await import('/static/site/scene/scene.js')).getScene()?.cosmosState());
    if (!report.science?.active || !(report.science.P > .12 && report.science.P < .8)) errors.push('Science storm did not start');
    await page.eval(async positions => {
      for (const p of positions) {
        window.openingCheck.seek(p);
        await new Promise(requestAnimationFrame);
      }
    }, [.72,15.66,2.66,cueEnd,7.49,13.54,11.4,.36,cueEnd].map(phase));
    await sample('rapid', 1);
    for (const p of checks.reverse()) {
      const back = await sample('reverse' + p, p), first = forward.get(p);
      // A band's one-time entrance class may change while entirely offscreen.
      const changed = name => (name === 'about' || Math.min(first[name][1], back[name][1]) < hold.height) &&
        first[name].some((v, i) => Math.abs(v - back[name][i]) > 1);
      if (Math.abs(first.scrollY - back.scrollY) > 1 || ['about','title','role','rail','caption'].some(changed) ||
          !(Math.abs(first.rendered?.p - back.rendered?.p) < .002)) errors.push('Geometry changed on reversal at ' + p);
      for (const name of [...landing,'titleAlpha','roleAlpha','railAlpha']) {
        if (Math.abs(first[name] - back[name]) > .001) errors.push(name + ' changed on reversal at ' + p);
      }
    }
    await sample('return', 0);
    if (o.resize) {
      // Change aspect ratio while the rail is pinned. Leave the script
      // running in the same document with the same WebGL context.
      await sample('before-resize', .96);
      report.resize = [];
      const rotated = size.mobile ? { ...size, width:size.height, height:size.width } :
        { ...size, width:Math.round(size.width*.72), height:Math.round(size.height*.87) };
      for (const viewport of [rotated, size]) {
        await page.setViewport(viewport);
        await sleep(450);
        const next = await page.eval(prepare);
        if (next.width !== viewport.width || Math.abs(next.screens-openingScreens(next.touch))>.005)
          errors.push('Incorrect travel after resize at '+viewport.width);
        // Inspect the preserved position before any corrective seek.
        const read = await page.eval(() => window.openingCheck.read());
        report.resize.push({ viewport, ...read });
        if (read.glError || read.lost || !read.rendered?.active || !(Math.abs(read.rendered.p-.96)<.002) ||
          read.scrollWidth>next.width || !sameBox(next.field, read.rendered.frame) ||
          read.drawingTransform !== 'none' || read.written <= .1 || read.copyAlpha < .99 || !read.pinned)
          errors.push('Opening or landing slipped after resize at '+viewport.width);
      }
      await sample('after-resize', 1);
    }
  } finally {
    report.problems = page.problems();
    for (const kind of ['exceptions', 'consoleErrors', 'logErrors', 'failedRequests', 'httpErrors'])
      for (const entry of report.problems[kind]) errors.push(kind + ' ' + JSON.stringify(entry));
    save('states.json', report);
    if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
  }
} finally { await browser.close(); }
process.exit(process.exitCode ?? 0);
