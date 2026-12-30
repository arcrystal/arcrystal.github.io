#!/usr/bin/env node
// Capture through Chrome's real WebGL driver. The diagnostic camera and the
// time stepper live here, outside the website. --film needs ffmpeg on PATH.
//
// node tools/site/order_study.mjs --view flight --film --player --native --size 1280x720@2
// node tools/site/order_study.mjs --view flight --film --clip 0.75,2.25
// node tools/site/order_study.mjs --view pull --film --ledger --size 2560x1440
// node tools/site/order_study.mjs --view fixed --square g1 --center 5.16,2.76,12.02 --distance 6.45 --width 10.3 --yaw 203 --pitch 6 --at 3,4,5,6,7
// node tools/site/order_study.mjs --view fixed --freeze 9.86 --at 8.99,11.57 --core --upstream --leg 8
// node tools/site/order_study.mjs --view close --states 10,35,60,85 --received --yaw 0
// node tools/site/order_study.mjs --view close --film --received --range 10.89135,10.89135,9 --orbit 360
// node tools/site/order_study.mjs --view close --pulse 21 --film --range 10.4,12.45,6
// node tools/site/order_study.mjs --view close --received --pulse 21 --regions 463,620,40/806,635,40 --range 10.4,12.45,6
// node tools/site/order_study.mjs --view ride --square e2 --at 2.6,3.2,4.1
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
import { ORDER_SECONDS, ORDER_SCENE, orderEase, orderRaw, transitP } from '../../static/site/lerp.js';

const { values: options } = parseArgs({
  options: {
    view: { type: 'string', default: 'flight' },
    size: { type: 'string' },
    theme: { type: 'string', default: 'light' },
    square: { type: 'string', default: 'b8' },
    yaw: { type: 'string', default: '0' },
    pitch: { type: 'string' },
    center: { type: 'string' }, // x,y,z in world units (local units for close)
    distance: { type: 'string' },
    width: { type: 'string' }, // world units at the centre, or piece heights in close
    freeze: { type: 'string' }, // fix the lens to a scene time on the flight path
    at: { type: 'string' },
    states: { type: 'string' }, // percentage received
    core: { type: 'boolean' }, // omit just the solid depth pass, retaining settled grains
    liquid: { type: 'boolean' }, // omit the solid and its bound pigment
    surface: { type: 'boolean' }, // no liquid
    received: { type: 'boolean' }, // only parcels through the intake
    upstream: { type: 'boolean' }, // free and travelling, no interior
    travelling: { type: 'boolean' }, // detached and still outside the intake
    pulse: { type: 'string' }, // one train, including all its branches
    regions: { type: 'string' }, // optical depth in x,y,r circles in output pixels, from top left
    banks: { type: 'string' },
    leg: { type: 'string' }, // sources for one encounter along the flight
    dry: { type: 'boolean' }, // exclude falling columns and the low wash
    attenuation: { type: 'string' }, // water haze for fixed-distance studies
    orbit: { type: 'string' }, // final yaw of an orbit around the receiver
    range: { type: 'string' }, // start and end scene seconds, playback seconds
    clip: { type: 'string' }, // excerpt in seconds of real playback
    fps: { type: 'string', default: '60' },
    tail: { type: 'string', default: '0' },
    film: { type: 'boolean' },
    player: { type: 'boolean' }, // drive the page's actual fractional scroll clock
    ledger: { type: 'boolean' },
    native: { type: 'boolean' },
    out: { type: 'string', default: 'scene-shots/wisteria-passage' },
    name: { type: 'string' },
  },
});
const { view, square, theme, film, out } = options;
const flight = view === 'flight',
  close = view === 'close';
const regions = options.regions?.split('/').map(s => s.split(',').map(Number));
if (regions) {
  assert.ok(
    close && options.range && !film && !options.at && !options.states && !options.ledger,
    'Use --regions with --view close --range instead of recording images',
  );
  for (const circle of regions) assert.ok(circle.length === 3 && circle.every(Number.isFinite) && circle[2] >= 1);
}
assert.ok(['flight', 'close', 'pull', 'pools', 'remaining', 'fixed', 'ride'].includes(view));
assert.ok(['light', 'dark'].includes(theme));
assert.ok(!options.ledger || !flight, 'Use --ledger with a single piece');
assert.ok([options.at, options.states, film].filter(Boolean).length <= 1, 'Choose --at, --states or --film');
assert.ok([options.liquid, options.surface, options.core].filter(Boolean).length <= 1);
assert.ok([options.received, options.upstream, options.travelling].filter(Boolean).length <= 1);
const filters = {
  liquid: options.liquid,
  surface: options.surface,
  core: options.core,
  received: options.received,
  upstream: options.upstream,
  travelling: options.travelling,
  banks: options.banks?.split(',').map(Number),
  dry: options.dry,
  attenuation: options.attenuation === undefined ? undefined : Number(options.attenuation),
  pulse: options.pulse === undefined ? undefined : Number(options.pulse),
};
assert.ok(!flight || Object.values(filters).every(v => v === undefined), 'Use --view ride to isolate in flight');
assert.ok(filters.attenuation === undefined ||
  (view === 'fixed' && filters.attenuation >= 0 && filters.attenuation <= 1), 'Expected fixed water attenuation from 0 to 1');
assert.ok(!options.orbit || (close && film && Number.isFinite(+options.orbit)));
if (filters.pulse !== undefined || filters.banks || options.leg !== undefined) {
  const { receiver, banks, flight: encounters } = await import('./order-world.mjs');
  if (options.leg !== undefined) {
    assert.ok(view === 'fixed' && !filters.banks && encounters.some(s => s.leg === +options.leg),
      'Choose --view fixed and --leg 1 through ' + encounters.length + ' instead of --banks');
    filters.banks = banks.filter(b => b.leg === +options.leg).map(b => b.id);
  }
  assert.ok(!filters.banks || filters.banks.every(i => banks[i]));
  assert.ok(
    filters.pulse === undefined ||
      (!filters.surface && view !== 'fixed' && receiver(square).folds.some(f => f.pulse === filters.pulse)),
  );
}
const size = parseSize(options.size || (close ? '1086x1448' : '1920x1080'));
const name = options.name || (flight ? 'flight' : view + '-' + square);
const fps = Number(options.fps),
  yaw = Number(options.yaw),
  tail = Number(options.tail);
if (options.player) {
  assert.ok(
    flight && film && fps >= 24 && !options.clip && !options.range && !tail,
    'Use --player with a full --view flight --film at 24 fps or more',
  );
}
const framing = {
  pitch: options.pitch === undefined ? null : Number(options.pitch),
  center: options.center ? options.center.split(',').map(Number) : null,
  distance: options.distance ? Number(options.distance) : null,
  width: options.width ? Number(options.width) : null,
};
if (Object.values(framing).some(v => v !== null)) {
  assert.ok(!flight && view !== 'ride', 'Set framing on a study camera');
  assert.ok(framing.pitch === null || Number.isFinite(framing.pitch));
  assert.ok(!framing.center || (framing.center.length === 3 && framing.center.every(Number.isFinite)));
  for (const n of [framing.width, framing.distance]) assert.ok(n === null || (Number.isFinite(n) && n > 0));
}
const { duration } = ORDER_SCENE;
if (options.freeze !== undefined) {
  assert.ok(
    view === 'fixed' && yaw === 0 && Object.values(framing).every(x => x === null),
    'Choose --view fixed and either explicit framing or --freeze',
  );
  framing.freeze = Number(options.freeze);
  assert.ok(framing.freeze >= 0 && framing.freeze <= duration);
}
const clip = options.clip?.split(',').map(Number);
if (clip) {
  assert.ok(film && !options.range && clip.length === 2, 'Use --clip start,end with --film');
  assert.ok(clip[0] >= 0 && clip[1] > clip[0] && clip[1] <= ORDER_SECONDS);
}
const atSecond = second => duration * orderEase(second / ORDER_SECONDS);
const [from, to, seconds] = clip
  ? [atSecond(clip[0]), atSecond(clip[1]), clip[1] - clip[0]]
  : options.range
    ? options.range.split(',').map(Number)
    : flight || view === 'ride'
      ? [0, duration, ORDER_SECONDS]
      : [6.52, 13.62, 16];
assert.ok([fps, yaw, tail, from, to, seconds].every(Number.isFinite));
assert.ok(Math.min(from, to) >= 0 && Math.max(from, to) <= duration && seconds > 0);
assert.ok(Number.isInteger(fps) && fps > 0 && fps <= 120 && tail >= 0);
const count = Math.round(seconds * fps);
framing.orbit = options.orbit === undefined ? yaw : Number(options.orbit);
assert.ok(count > 0 && size.width > 0 && size.height > 0 && size.deviceScaleFactor > 0);
const defaults =
  flight || view === 'ride'
    ? [
        0, .48, .85, 1.22, 1.36, 1.55, 1.69, 2.08, 2.27, 2.61, 4.17, 4.78, 5.47, 6.38, 6.92, 8.08, 8.87,
        9.65, 10.83, 11.29, 11.65, 12.95, 13.6, 14.03, 14.35, 14.84, 15.38, 15.62, 15.81, 16.08, 16.49, 17.32,
      ]
    : [6.6, 7.57, 8.3, 8.51, 9.43, 10.31, 11.1, 11.83, 12.5, 13.6];
async function stages(list) {
  const { receiver, collectionTime } = await import('./order-world.mjs');
  const r = receiver(square);
  return list.split(',').map(p => collectionTime(r, Number(p) / 100));
}
// A film of the complete passage follows the page player. An explicit
// range can run at any speed. Its endpoints and --at are scene seconds.
const rawAt = t => orderRaw(transitP(t / duration));
const sampleAt = i => {
  if (clip) return atSecond(Math.min(clip[1], clip[0] + i / fps));
  const progress = Math.min(1, i / count);
  if ((flight || view === 'ride') && !options.range) return duration * orderEase(progress);
  return from + (to - from) * progress;
};
const times =
  film || regions
    ? Array.from({ length: count + Math.round(tail * fps) }, (_, i) => sampleAt(i))
    : options.at
      ? options.at.split(',').map(Number)
      : options.states || close
        ? await stages(options.states || '10,35,60,85')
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
    async (fps, player) => {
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
      if (player) {
        // Give the ordinary page player one virtual refresh per output
        // frame. It carries the fractional remainder between scrolls.
        // Only the transport controls are outside the recording.
        document.querySelector('[data-player]').style.visibility = 'hidden';
        document.querySelector('[data-autoscroll]').click();
        document.querySelector('[data-chapter=chess]').click();
        for (let i = 0; i < 3; i++) await frame();
        if (document.querySelector('[data-waiting]') || !document.querySelector('[data-chapter=chess][aria-current]'))
          throw Error('Could not start Chess playback');
      }
      window.__step = async raw => {
        const top = start + span * raw;
        if (!player) scrollTo({ top, behavior: 'instant' });
        if (!player || raw > 0) window.__clock.advance(1000 / fps);
        await frame();
        await frame();
        if (Math.abs(top - scrollY) > (player ? 1.51 : 1))
          throw Error('Missed scroll position ' + top + ' at ' + scrollY);
        if (raw > 0.001 && raw < 0.999 && sea.parentElement.hidden) throw Error('Inactive passage');
      };
      return { start, span, pixels: [sea.width, sea.height], player };
    },
    fps,
    !!options.player,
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
    async (view, square, yaw, night, framing, filters, regions) => {
      const [{ ocean, loadWash }, { cast, authoredPose, view: flightLens }, { localPoint }, { TALL }] = await Promise.all([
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
      const o = cast().find(s => (s.tile ? '#' : '') + s.id === square);
      if (!o) throw Error('No initial piece on ' + square);
      const close = view === 'close';
      const height = TALL[o.kind] || 1,
        dist = close ? 2.94 : 10.5;
      const span = framing.width ?? (close ? (1.168 * w) / h : 10 * height * o.size);
      const box = [0.49 * w, 0.11 * h, 0.625 * h, 0.521 * h];
      function camera(t, turn = 0) {
        if (framing.freeze !== undefined) return flightLens(framing.freeze, w, h, box);
        const p = authoredPose(o, t);
        const center = close
          ? localPoint(framing.center ?? [-0.009, o.tile ? 0 : 0.511 * height, 0], p)
          : (framing.center ?? (square === 'b8' ? [-4, 1.62, -3.9] : [o.x0, o.y0 + 0.5 * height * o.size, o.z0]));
        const distance = close
          ? (framing.distance ?? dist) * height * p.size
          : (framing.distance ?? dist * height * o.size);
        const f = (2 * distance) / (close ? span * p.size * height : span);
        // The dolly can turn even when the fluid clock is stopped.
        const angle = yaw + (framing.orbit - yaw) * turn;
        const a = (angle * Math.PI) / 180 + (close || framing.center ? 0 : 0.05),
          b = framing.pitch === null ? (close ? 0.015 : 0.09) : (framing.pitch * Math.PI) / 180;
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
        ...filters,
        accept: filters.banks ? b => filters.banks.includes(b.id) : undefined,
        index: view === 'fixed' ? undefined : o.index,
        camera: view === 'ride' ? undefined : camera(0),
        attenuation: filters.attenuation ?? (view === 'fixed' || view === 'ride' ? 1 : close ? 0.24 : 0.095),
        ambient: view === 'pools' || view === 'remaining',
        reserveOnly: view === 'remaining',
      };
      // Integrate the same rays at every instant. The float target holds
      // the sum of optical depths before exposure or display filtering.
      const probes = regions?.map(([cx, cy, r]) => {
        const { width, height } = canvas;
        if (cx < r || cy < r || cx + r > width || cy + r > height) throw Error('Circle outside the frame');
        const pixels = [];
        for (let y = Math.floor(cy - r); y < cy + r; y++) {
          for (let x = Math.floor(cx - r); x < cx + r; x++) {
            if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r)
              pixels.push(4 * ((height - 1 - y) * width + x) + 3);
          }
        }
        return pixels;
      });
      if (probes) study.thickness = new Float32Array(4 * canvas.width * canvas.height).fill(NaN);
      window.__step = (t, turn) => {
        if (close) study.camera = camera(t, turn);
        shot.render(t, w, h, box, t, night, study);
        if (probes)
          return probes.map(pixels => {
            let depth = 0;
            for (const i of pixels) depth += study.thickness[i];
            if (!Number.isFinite(depth)) throw Error('Need floating-point optical integration');
            return depth / pixels.length;
          });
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
    filters,
    regions,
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
    const readings = [];
    let complete = false;
    try {
      for (const [i, t] of times.entries()) {
        const row = await page.eval(
          (t, turn) => window.__step(t, turn),
          flight ? rawAt(t) : t,
          Math.min(1, i / count),
        );
        if (regions) {
          readings.push(row);
          continue;
        }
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
      if (regions) {
        const result = { ...info, framing, filters, fps, from, to, regions, readings };
        writeFileSync(path.join(out, name + '.json'), JSON.stringify(result, null, 2) + '\n');
      }
      complete = true;
    } finally {
      await movie?.end(complete);
    }
  });
} finally {
  await server.close();
}

if (options.ledger) await saveLedger();
