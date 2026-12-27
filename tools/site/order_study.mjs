#!/usr/bin/env node
// Capture through Chrome's real WebGL driver. The diagnostic camera and the
// time stepper live here, outside the website. --film needs ffmpeg on PATH.
//
// node tools/site/order_study.mjs --view flight --film --native --size 1280x720@2
// node tools/site/order_study.mjs --view pull --film --ledger --size 2560x1440
// node tools/site/order_study.mjs --view fixed --square g1 --center 4.65,1.59,8.32 --distance 6.45 --width 10.3 --yaw 203 --pitch 6 --at 3,4,5,6,7
// node tools/site/order_study.mjs --view close --at 8.51,9.43,10.31,11.83 --yaw 0
// node tools/site/order_study.mjs --view remaining --at 6.6,9.73,11.98
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { parseSize, withBrowser } from './cdp.mjs';
import { CLOCK, preparePassage } from './lens-common.mjs';
import { createServer, REPO_ROOT } from './serve.mjs';
import { ORDER_SECONDS, ORDER_SCENE } from '../../static/site/lerp.js';

const { values: options } = parseArgs({
  options: {
    view: { type: 'string', default: 'flight' },
    size: { type: 'string' },
    theme: { type: 'string', default: 'light' },
    square: { type: 'string', default: 'b8' },
    yaw: { type: 'string', default: '0' },
    pitch: { type: 'string' },
    center: { type: 'string' }, // fixed studies only, x,y,z in world units
    distance: { type: 'string' },
    width: { type: 'string' }, // field width at the centre, in world units
    at: { type: 'string' },
    range: { type: 'string' }, // start and end scene seconds, playback seconds
    fps: { type: 'string', default: '60' },
    tail: { type: 'string', default: '0' },
    film: { type: 'boolean' },
    ledger: { type: 'boolean' },
    native: { type: 'boolean' },
    out: { type: 'string', default: 'scene-shots/wisteria-passage' },
    name: { type: 'string' },
  },
});
const { view, square, theme, film, out } = options;
const flight = view === 'flight',
  close = view === 'close';
assert.ok(['flight', 'close', 'pull', 'pools', 'remaining', 'fixed'].includes(view));
assert.ok(['light', 'dark'].includes(theme));
assert.ok(!options.ledger || !flight, 'Use --ledger with a single piece');
assert.ok(!options.at || !film, 'Use --at for stills or --film for a continuous shot');
const size = parseSize(options.size || (close ? '1086x1448' : '1920x1080'));
const name = options.name || (flight ? 'flight' : view + '-' + square);
const fps = Number(options.fps),
  yaw = Number(options.yaw),
  tail = Number(options.tail);
const framing = {
  pitch: options.pitch === undefined ? null : Number(options.pitch),
  center: options.center ? options.center.split(',').map(Number) : null,
  distance: options.distance ? Number(options.distance) : null,
  width: options.width ? Number(options.width) : null,
};
if (Object.values(framing).some(v => v !== null)) {
  assert.ok(!flight && !close, 'Set framing on a stationary camera');
  assert.ok(framing.pitch === null || Number.isFinite(framing.pitch));
  assert.ok(!framing.center || (framing.center.length === 3 && framing.center.every(Number.isFinite)));
  for (const n of [framing.width, framing.distance]) assert.ok(n === null || (Number.isFinite(n) && n > 0));
}
const { duration } = ORDER_SCENE;
const [from, to, seconds] = options.range
  ? options.range.split(',').map(Number)
  : flight
    ? [0, duration, ORDER_SECONDS]
    : [6.52, 13.62, 16];
assert.ok([fps, yaw, tail, from, to, seconds].every(Number.isFinite));
assert.ok(Math.min(from, to) >= 0 && Math.max(from, to) <= duration && seconds > 0);
assert.ok(Number.isInteger(fps) && fps > 0 && fps <= 120 && tail >= 0);
const count = Math.round(seconds * fps);
assert.ok(count > 0 && size.width > 0 && size.height > 0 && size.deviceScaleFactor > 0);
const defaults = flight
  ? [
      0, 1.69, 2.08, 2.61, 3.58, 4.52, 5.81, 6.52, 7.92, 8.52, 9.93, 10.89, 11.22, 11.66, 12.95, 14.35, 15.62, 15.89,
      16.49, 17.32,
    ]
  : close
    ? [8.51, 9.43, 10.31, 11.83]
    : [6.6, 7.57, 8.3, 8.51, 9.43, 10.31, 11.1, 11.83, 12.5, 13.6];
const times = film
  ? Array.from({ length: count + Math.round(tail * fps) }, (_, i) => from + (to - from) * Math.min(1, i / count))
  : options.at
    ? options.at.split(',').map(Number)
    : defaults;
assert.ok(times.length && times.every(t => t >= 0 && t <= duration));
mkdirSync(out, { recursive: true });

async function prepareFlight(page, url) {
  if (options.native) {
    // Lift just the live pixel budget for a master at device resolution.
    // The page, positions, shader sources, materials and timing are unchanged.
    const file = 'static/site/scene/order/mount.js';
    const source = readFileSync(path.join(REPO_ROOT, file), 'utf8');
    const body = source.replace(/const scale = Math.min\(devicePixelRatio,.*?;/, 'const scale = devicePixelRatio;');
    assert.notEqual(body, source);
    await page.intercept(url + file + '*', () => ({ body, contentType: 'text/javascript' }));
  }
  await page.goto(url);
  await page.waitFor(() => document.querySelector('.gl.app-ready .seam-hold[data-to=ink]'), { timeout: 45000 });
  await page.eval(async theme => {
    if (document.documentElement.dataset.theme !== theme) document.querySelector('[data-theme-toggle]').click();
    // Headless Chrome can reserve an empty desktop scrollbar track
    // even with --hide-scrollbars. Fill the requested frame on both
    // overlay and conventional scrollbar systems.
    document.documentElement.style.scrollbarGutter = 'auto';
    document.documentElement.style.scrollbarWidth = 'none';
    await document.fonts.ready;
  }, theme);
  await preparePassage(page);
  await page.eval(() => {
    const hold = document.querySelector('.seam-hold[data-to=ink]');
    // Match the page player (including suppression of the manual wheel
    // smoother), leaving the controls out of the recorded frame.
    document.querySelector('main').dataset.playingPage = '';
    scrollTo({
      top: hold.parentElement.getBoundingClientRect().top + scrollY - 0.9 * innerHeight,
      behavior: 'instant',
    });
  });
  await page.waitFor(() => document.querySelector('.ink-passage:not([hidden]) canvas + canvas'), { timeout: 30000 });
  return page.eval(
    async (duration, fps) => {
      const hold = document.querySelector('.seam-hold[data-to=ink]');
      const band = document.querySelector('#band-chess');
      const start = hold.parentElement.getBoundingClientRect().top + scrollY - innerHeight;
      const span = innerHeight + hold.offsetHeight + parseFloat(band.style.getPropertyValue('--held-shift'));
      const frame = () => new Promise(requestAnimationFrame);
      const sea = document.querySelector('.ink-passage canvas');
      const gl = sea.getContext('webgl2');
      window.__finish = () => gl.getError();
      scrollTo({ top: start, behavior: 'instant' });
      for (let i = 0; i < 15; i++) await frame();
      window.__clock.freeze();
      window.__step = async t => {
        const top = start + (span * t) / duration;
        scrollTo({ top, behavior: 'instant' });
        window.__clock.advance(1000 / fps);
        await frame();
        await frame();
        if (Math.abs(top - scrollY) > 1) throw Error('Missed scroll position');
        if (t > 0.01 && t < duration - 0.01 && sea.parentElement.hidden) throw Error('Inactive passage');
      };
      return { start, span, pixels: [sea.width, sea.height] };
    },
    duration,
    fps,
  );
}

// This tab uses the same renderer, materials, camera-independent supply,
// arrival field and carving as the page. The pull fixes a single lens;
// close-ups follow the volume's motion and can turn around its local axis.
async function prepareStudy(page, url) {
  await page.intercept(url, () => ({
    contentType: 'text/html',
    body: '<!doctype html><meta name="viewport" content="width=device-width"><link rel="icon" href="data:,"><style>*{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>',
  }));
  await page.goto(url);
  return page.eval(
    async (view, square, yaw, night, framing) => {
      const [{ ocean, loadWash }, { cast, pose }, { localPoint }, { TALL }] = await Promise.all([
        import('/static/site/scene/order/ocean.js'),
        import('/static/site/scene/order/passage.js'),
        import('/static/site/scene/order/currents.js'),
        import('/static/site/scene/staunton.js'),
      ]);
      const canvas = document.querySelector('canvas');
      const w = innerWidth,
        h = innerHeight;
      const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, preserveDrawingBuffer: true });
      if (!gl) throw Error('This study needs WebGL2');
      const shot = await ocean(gl, await loadWash(), () => false);
      canvas.width = Math.round(w * devicePixelRatio);
      canvas.height = Math.round(h * devicePixelRatio);
      const o = cast().find(s => !s.tile && s.id === square);
      if (!o) throw Error('No initial piece on ' + square);
      const close = view === 'close';
      const height = TALL[o.kind],
        dist = close ? 2.94 : 10.5;
      const span = close ? (1.168 * w) / h : (framing.width ?? 10 * height * o.size);
      function camera(t) {
        const p = pose(o, t);
        const center = close
          ? localPoint([-0.009, 0.511 * height, 0], p)
          : (framing.center ?? (square === 'b8' ? [-4, 1.62, -3.9] : [o.x0, o.y0 + 0.5 * height * o.size, o.z0]));
        const distance = framing.distance ?? dist * height * (close ? p.size : o.size);
        const f = (2 * (close ? dist : distance)) / span;
        const a = (yaw * Math.PI) / 180 + (close || framing.center ? 0 : 0.05),
          b = close ? 0.015 : framing.pitch === null ? 0.09 : (framing.pitch * Math.PI) / 180;
        const ca = Math.cos(a),
          sa = Math.sin(a),
          cb = Math.cos(b),
          sb = Math.sin(b);
        const axis = v => (close ? localPoint(v, { pos: [0, 0, 0], size: 1, rot: p.rot }) : v);
        const fwd = axis([-sa * cb, -sb, -ca * cb]);
        const eye = center.map((v, i) => v - distance * fwd[i]);
        return {
          eye,
          fwd,
          right: axis([ca, 0, -sa]),
          up: axis([-sa * sb, cb, -ca * sb]),
          window: [f, (f * w) / h, 0, 0],
        };
      }
      const study = {
        index: view === 'fixed' ? undefined : o.index,
        camera: camera(0),
        attenuation: view === 'fixed' ? 1 : close ? 0.24 : 0.095,
        ambient: view === 'pools' || view === 'remaining',
        reserveOnly: view === 'remaining',
      };
      const box = [0.49 * w, 0.11 * h, 0.625 * h, 0.521 * h];
      window.__step = t => {
        if (close) study.camera = camera(t);
        shot.render(t, w, h, box, t, night, study);
      };
      window.__finish = () => {
        shot.dispose();
        return gl.getError();
      };
      return { pixels: [canvas.width, canvas.height], square, view, yaw, span };
    },
    view,
    square,
    yaw,
    theme === 'dark',
    framing,
  );
}

async function saveLedger() {
  const { ledger } = await import('./order-world.mjs');
  const { sample, mass, ids } = ledger(square);
  const header = [
    'frame',
    'output_s',
    'scene_s',
    'total',
    'pending',
    'jet',
    'free',
    'travelling',
    'liquid',
    'solid',
    ...ids.map(id => 'free_bank_' + id),
  ];
  const rows = times.map((t, i) => {
    const { pending, jet, free, travelling, liquid, solid, sources } = sample(t);
    const parts = [pending, jet, free, travelling, liquid, solid];
    const sum = values => values.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum(parts) - mass) < 1e-8 && Math.abs(sum(sources) - free) < 1e-8);
    return [
      i,
      film ? (i / fps).toFixed(6) : '',
      t.toFixed(6),
      ...[mass, ...parts, ...sources].map(v => Math.max(0, v).toFixed(9)),
    ];
  });
  writeFileSync(path.join(out, name + '.csv'), [header, ...rows].map(row => row.join(',')).join('\n') + '\n');
}

async function encoder() {
  const file = path.join(out, name + '.mp4');
  const partial = file + '.' + process.pid + '.partial.mp4';
  const run = spawn(
    'ffmpeg',
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-framerate',
      String(fps),
      '-f',
      'image2pipe',
      '-vcodec',
      'png',
      '-i',
      'pipe:0',
      '-an',
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2:out_color_matrix=bt709:out_range=tv:flags=lanczos+accurate_rnd',
      '-c:v',
      'libx264',
      '-crf',
      '14',
      '-preset',
      'slow',
      '-pix_fmt',
      'yuv420p',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-movflags',
      '+faststart',
      partial,
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  );
  await once(run, 'spawn');
  const done = once(run, 'close');
  let error;
  run.stdin.on('error', e => {
    error = e;
  });
  return {
    async frame(data) {
      if (error) throw error;
      if (!run.stdin.write(data)) await once(run.stdin, 'drain');
    },
    async end(complete) {
      run.stdin.end();
      const [code] = await done;
      if (complete && code === 0 && !error) renameSync(partial, file);
      else rmSync(partial, { force: true });
      if (error) throw error;
      if (complete) assert.equal(code, 0, 'ffmpeg encoding failed');
    },
  };
}

const server = await createServer({ port: 0 });
try {
  await withBrowser({ preset: 'gpu' }, async browser => {
    const page = await browser.newPage({ ...size, init: flight ? [CLOCK] : [] });
    const info = await (flight ? prepareFlight : prepareStudy)(page, server.url);
    console.log(name, info, times.length, 'frames');
    if (flight && options.native) {
      const target = await page.eval(() =>
        [document.querySelector('main').clientWidth, innerHeight].map(q => Math.round(q * devicePixelRatio)),
      );
      assert.deepEqual(info.pixels, target, 'native capture resolution');
    }
    const expected = [size.width, size.height].map(q => Math.round(q * size.deviceScaleFactor));
    const movie = film ? await encoder() : null;
    let complete = false;
    try {
      for (const [i, t] of times.entries()) {
        await page.eval(t => window.__step(t), t);
        const { data } = await page.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
        const bytes = Buffer.from(data, 'base64');
        assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], expected, 'PNG dimensions');
        if (movie) await movie.frame(bytes);
        else writeFileSync(path.join(out, name + '-' + t.toFixed(3).padStart(6, '0') + '.png'), bytes);
        if (!movie || !(i % fps)) console.log(i, t.toFixed(4));
      }
      assert.equal(await page.eval(() => window.__finish()), 0, 'WebGL error');
      const { exceptions, consoleErrors, logErrors, httpErrors, failedRequests } = page.problems();
      assert.deepEqual([...exceptions, ...consoleErrors, ...logErrors, ...httpErrors, ...failedRequests], []);
      complete = true;
    } finally {
      await movie?.end(complete);
    }
  });
} finally {
  await server.close();
}

if (options.ledger) await saveLedger();
