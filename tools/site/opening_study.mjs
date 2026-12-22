#!/usr/bin/env node
// Isolated art study. For end-to-end checks and recordings use opening_check.mjs.
// node tools/site/opening_study.mjs --size 1280x800@1 --at .1,.28,.46,.66,.76,.82,.9 --out /tmp/study
// --range .4,.76,19 takes 19 equally spaced samples, including both endpoints.
// --verify-only --range 0,1,1001 checks each .001 step in both directions
// without saving a thousand full-resolution stills.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { launch, parseSize, REPO_ROOT } from './cdp.mjs';

const { values: o } = parseArgs({ options: {
  base: { type: 'string', default: 'http://127.0.0.1:8100' },
  size: { type: 'string', default: '1280x800@1' },
  out: { type: 'string', default: '/tmp/study' },
  at: { type: 'string', default: '0,.1,.28,.46,.66,.76,.82,.9,.95,1' },
  theme: { type: 'string', default: 'light' }, 'verify-only': { type: 'boolean' },
  range: { type: 'string' }, time: { type: 'string', default: '7' }, roundtrip: { type: 'boolean' },
} });
if(!['light','dark'].includes(o.theme))throw Error('Use --theme light or --theme dark');
let points = o.at.split(',').map(Number);
if (o.range) {
  const [from, to, n] = o.range.split(',').map(Number);
  if (!Number.isInteger(n) || n < 2) throw Error('Use --range START,END,SAMPLES');
  points = Array.from({ length: n }, (_, i) => +(from + (to - from) * i / (n - 1)).toFixed(6));
}
if (points.some(p => !(p >= 0 && p <= 1)) || !Number.isFinite(+o.time)) throw Error('Expected progress in [0,1] and a numeric --time');
fs.mkdirSync(o.out, { recursive: true });

// Use the exact SVG, CSS, font metrics and measured cover of this build.
// Only construct the first transition. Read GL pixels before compositing so
// the independent focus, nav and hover clocks never enter the comparison.
const index=fs.readFileSync(path.join(REPO_ROOT,'index.html'),'utf8');
const intro=index.match(/<section class="hero"[\s\S]*?<section class="band band--about[\s\S]*?<\/section>/)?.[0];
if (!intro) throw Error('Missing cover or About band');
const html=`<!doctype html><html class="js gl" data-theme="${o.theme}"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">
${index.match(/<link rel="stylesheet"[^>]+>/g).join('')}
<style>
  html.js { overflow:hidden; scrollbar-gutter:auto }
  .hero *, .band *, .scene { transition:none !important; animation:none !important }
</style>
<body data-page="home" data-style="house"><canvas class="scene"></canvas>
<main data-page="home" data-style="house">${intro}</div></main></body></html>`;

async function mount(baseTime) {
  const [{createOpening, OPENING_JOBS}, {openingScreens}, {createCover}, {scope}] = await Promise.all([
    import('/static/site/scene/opening.js'), import('/static/site/scene/opening-plan.js'),
    import('/static/site/cover.js'), import('/static/site/lib/util.js'),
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
  const hero=document.querySelector('[data-home-hero]'), band=document.querySelector('#band-about');
  const touch=matchMedia('(pointer:coarse)').matches || w<700;
  const cover=createCover(hero,band,null,scope());
  hero.querySelector('[data-autoscroll]').hidden=false;
  band.classList.add('is-in');
  cover.enable(true);
  cover.size(h,touch);
  await document.fonts.ready;
  const box=hero.getBoundingClientRect(), top=band.getBoundingClientRect().top;
  const start=Math.max(0,box.height-h), travel=top-start;
  if(Math.abs(travel-h*openingScreens(touch))>1) throw Error('Unexpected travel '+travel);
  cover.measure({top},box,h,0);
  const night=Number(document.documentElement.dataset.theme==='dark');
  window.seekOpening = p => {
    const y=start+p*travel;
    scrollTo({top:y,behavior:'instant'});
    // Feed the exact fractional position used by the player, independently
    // of the scroll offset the browser rounded for DOM presentation.
    const opening=cover.frame(y,h);
    const f={now:performance.now(), vpW:w, vpH:h, ptr:{x:.62*w,y:.4*h,on:0},
      time:baseTime+p*travel/(.6*h), scale:1, night};
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.disable(gl.SCISSOR_TEST);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if(opening && !renderer.draw({region:[0,0,w,h],opening,hover:-1,e:0}, f)) throw Error('Opening draw failed at '+p);
    if(!opening && p>0 && p<1) throw Error('No opening pose at '+p);
    const error=gl.getError();
    if(error || gl.isContextLost()) throw Error('Opening draw failed at '+p+' ('+error+')');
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
  return { w,h,start,travel,night,rail:cover.sketch };
}

const browser = await launch({ preset: 'gpu' });
try {
  const page = await browser.newPage({...parseSize(o.size),colorScheme:o.theme});
  const url = new URL('/opening-study', o.base).href;
  await page.intercept(url, () => ({ contentType: 'text/html', body: html }));
  await page.goto(url);
  console.log(await page.eval(mount, +o.time));
  if (o.roundtrip || o['verify-only']) {
    const forward = new Map();
    for (const p of points) forward.set(p, await page.eval(p => window.hashOpening(p),p));
    if([.28,.46,.66,.82].every(p=>forward.has(p)) && new Set([.28,.46,.66,.82].map(p=>forward.get(p))).size!==4)
      throw Error('Repeated pixels between distinct plot, cloth, fingerprint and city poses');
    for (const [i,p] of points.slice().reverse().entries()) {
      const back = await page.eval((p,evict) => window.hashOpening(p,evict),p,i===0);
      if (back !== forward.get(p)) throw Error('Different pixels on the way back at '+p);
    }
    console.log('Matched pixels on reversal after texture eviction at',points.length,'positions');
  }
  if(!o['verify-only']) for (const p of points) {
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
  const {exceptions,consoleErrors,httpErrors}=page.problems();
  if(exceptions.length || consoleErrors.length || httpErrors.length) throw Error(JSON.stringify({exceptions,consoleErrors,httpErrors}));
} finally { await browser.close(); }
process.exit(0);
