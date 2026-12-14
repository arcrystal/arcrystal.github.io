#!/usr/bin/env node
// Isolated art study. For end-to-end checks and recordings use opening_check.mjs.
// node tools/site/opening_study.mjs --size 1280x800@1 --at .1,.23,.48,.6,.7,.82,.9 --out /tmp/study
// --range .4,.76,19 takes 19 equally spaced samples, including both endpoints.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { launch, parseSize, REPO_ROOT } from './cdp.mjs';

const { values: o } = parseArgs({ options: {
  base: { type: 'string', default: 'http://127.0.0.1:8100' },
  size: { type: 'string', default: '1280x800@1' },
  out: { type: 'string', default: '/tmp/study' },
  at: { type: 'string', default: '0,.1,.23,.48,.6,.7,.82,.9,.95,1' },
  range: { type: 'string' }, time: { type: 'string', default: '7' }, roundtrip: { type: 'boolean' },
} });
let points = o.at.split(',').map(Number);
if (o.range) {
  const [from, to, n] = o.range.split(',').map(Number);
  if (!Number.isInteger(n) || n < 2) throw Error('Use --range START,END,SAMPLES');
  points = Array.from({ length: n }, (_, i) => +(from + (to - from) * i / (n - 1)).toFixed(6));
}
if (points.some(p => !(p >= 0 && p <= 1)) || !Number.isFinite(+o.time)) throw Error('Expected progress in [0,1] and a numeric --time');
fs.mkdirSync(o.out, { recursive: true });

// Only the generated About markup and its style sheets. This preserves the
// actual wave coordinates and word wrapping without starting the site shell.
const reel = fs.readFileSync(path.join(REPO_ROOT, "index.html"), "utf8").match(/<svg class="crystal-still"[\s\S]*?<\/svg>/)[0];
const about = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8')
  .match(/<section class="band band--about[\s\S]*?<\/section>/)?.[0];
if (!about) throw Error('Missing About band');
const html = `<!doctype html><html class="js gl"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:,">
<link rel="stylesheet" href="/static/site/tokens.css">
<link rel="stylesheet" href="/static/site/site.css">
<link rel="stylesheet" href="/static/site/styles/house.css">
<style>html.js { overflow:hidden; scrollbar-gutter:auto } canvas { position:fixed; inset:0; width:100%; height:100% }</style>
<body data-style="house"><canvas></canvas><div hidden data-crystal>${reel}</div>${about}</body></html>`;

async function mount(baseTime) {
  const [{ createOpening, OPENING_JOBS }, { openingPose, openingScreens }] = await Promise.all([
    import('/static/site/scene/opening.js'), import('/static/site/scene/opening-plan.js'),
  ]);
  const w = innerWidth, h = innerHeight, canvas = document.querySelector('canvas');
  const dpr = Math.min(devicePixelRatio, w < 900 ? 1.25 : 1.5);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) throw Error('No WebGL2');
  const jobs = OPENING_JOBS.map(({ name, vs, fs }) => {
    const p = gl.createProgram();
    for (const [kind, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      gl.attachShader(p, shader);
    }
    gl.linkProgram(p);
    return { name, p };
  });
  const programs = {};
  for (const { name, p } of jobs) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw Error([name, gl.getProgramInfoLog(p), ...gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s))].join('\n'));
    }
    const U = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const key = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, '');
      U[key] = gl.getUniformLocation(p, key);
    }
    programs[name] = { p, U };
  }
  const renderer = createOpening(gl, programs);
  await renderer.prepare();
  const band = document.querySelector('#band-about'), map = band.querySelector('.thread-wave');
  band.classList.add('from-cover', 'is-in');
  await document.fonts.ready;
  const view = map.viewBox.baseVal, box = map.getBoundingClientRect();
  const marks = new Float32Array([...map.querySelectorAll('rect')].flatMap(rect => {
    const r = rect.getBBox();
    return [r.x / view.width, r.y / view.height, r.width / view.width, r.height / view.height];
  }));
  const touch = matchMedia('(pointer:coarse)').matches || w < 700;
  const travel = h * openingScreens(touch);
  const { measureOpeningType } = await import('/static/site/scene/opening-type.js');
  const type = measureOpeningType(band.querySelector('.band-title a'));
  if (type) type.box[1] -= box.y;
  const lead = Math.min(.067, (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) + 1) / travel);
  const dial = w < h && w < 900 ? [.5*w, .24*h, Math.min(.31*w, .165*h)] : [.75*w, .48*h, Math.min(.195*w, .33*h, 316)];
  window.seekOpening = p => {
    const y = (1-p)*travel, pose = openingPose(p, y, h, lead, touch);
    const strip = [box.x, box.y + y + pose.shift, box.width, box.height];
    band.style.setProperty('--paper-rise', y + pose.shift + 'px');
    band.style.setProperty('--heading', pose.title);
    band.style.setProperty('--details', pose.body);
    band.style.setProperty('--marks', pose.ink);
    band.classList.toggle('in-flight', pose.phase < .955);
    const f = { now: performance.now(), vpW: w, vpH: h, ptr: { x: .62*w, y: .4*h, on: 0 },
      time: baseTime + p * travel / (.6*h), scale: 1 };
    const drawn = renderer.draw({ opening: { p, phase: pose.phase, dial, marks, strip, type }, hover: -1, e: 0 }, f);
    const error = gl.getError();
    if (!drawn || error || gl.isContextLost()) throw Error('Opening draw failed at ' + p + ' (' + error + ')');
  };
  // Read synchronously after drawing, before the compositor discards the
  // back buffer. Exercise the same resource eviction as a long visit below.
  window.hashOpening = async (p, evict) => {
    if (evict) renderer.sweep(performance.now()+5000);
    window.seekOpening(p);
    const pixels = new Uint8Array(canvas.width*canvas.height*4);
    gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if (gl.getError()) throw Error('Opening readback failed');
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pixels))).join(',');
  };
  return { w, h, dial, strip: [box.x, box.y, box.width, box.height], marks: marks.length / 4 };
}

const browser = await launch({ preset: 'gpu' });
try {
  const page = await browser.newPage(parseSize(o.size));
  const url = new URL('/opening-study', o.base).href;
  await page.intercept(url, () => ({ contentType: 'text/html', body: html }));
  await page.goto(url);
  console.log(await page.eval(mount, +o.time));
  if (o.roundtrip) {
    const forward = new Map();
    for (const p of points) forward.set(p, await page.eval(p => window.hashOpening(p),p));
    for (const [i,p] of points.slice().reverse().entries()) {
      const back = await page.eval((p,evict) => window.hashOpening(p,evict),p,i===0);
      if (back !== forward.get(p)) throw Error('Different pixels on the way back at '+p);
    }
    console.log('Matched pixels on reversal after texture eviction at',points.length,'positions');
  }
  for (const p of points) {
    await page.eval(async p => {
      await new Promise(requestAnimationFrame);
      window.seekOpening(p);
      await new Promise(requestAnimationFrame);
    }, p);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
    const file = path.join(o.out, 'p' + p + '.png');
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    console.log(file);
  }
} finally { await browser.close(); }
process.exit(0);
