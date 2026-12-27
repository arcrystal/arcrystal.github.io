#!/usr/bin/env node
// Isolated art study. For end-to-end checks and recordings use opening_check.mjs.
// node tools/site/opening_study.mjs --size 1440x900@2 --out /tmp/study
// --range .4,.76,19 takes 19 equally spaced samples, including both endpoints.
// --verify-only --range 0,1,1001 checks each .001 step in both directions
// without saving a thousand full-resolution stills.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { launch, parseSize, REPO_ROOT } from './cdp.mjs';
import { crossing, cuePhase } from '../../static/site/scene/opening-plan.js';

const phase = cue => +cuePhase(cue).toFixed(8);
const review = [2.66,3.85,4.46,5.35,6.85,7.49,7.82,7.95,8.12,8.33,8.64,8.82,9,9.07,9.27,9.9,10.8,11.4,12.06,12.67,13.54,
  13.86,14.35,15.3,15.66,16.38,17.6,18.72].map(phase);

const { values: o } = parseArgs({ options: {
  base: { type: 'string', default: 'http://127.0.0.1:8100' },
  size: { type: 'string', default: '1280x800@1' },
  out: { type: 'string', default: '/tmp/study' },
  at: { type: 'string', default: [0,phase(.91),phase(1.51),...review,phase(14.83),phase(16.02),1].sort((a,b)=>a-b).join(',') },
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
  const [{createOpening, OPENING_JOBS}, {openingScreens, exposeCity, cueTime}, {createCover}, {scope}] = await Promise.all([
    import('/static/site/scene/opening.js'), import('/static/site/scene/opening-plan.js'),
    import('/static/site/cover.js'), import('/static/site/lib/util.js'),
  ]);
  const w = innerWidth, h = innerHeight, canvas = document.querySelector('canvas');
  const dpr = Math.min(devicePixelRatio, w < 900 ? 1.25 : 1.5, Math.sqrt(1.92e6/(w*h)));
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
  const hero=document.querySelector('[data-home-hero]'), band=document.querySelector('#band-about');
  const touch=matchMedia('(pointer:coarse)').matches || w<700;
  let life=scope(), cover=createCover(hero,band,null,life);
  hero.querySelector('[data-autoscroll]').hidden=false;
  band.classList.add('is-in');
  cover.enable(true);
  cover.size(h,touch);
  await document.fonts.ready;
  const box=hero.getBoundingClientRect(), top=band.getBoundingClientRect().top;
  const start=Math.max(0,box.height-h), travel=top-start;
  if(Math.abs(travel-h*openingScreens(touch))>1) throw Error('Unexpected travel '+travel);
  cover.measure({top},box,h,0);
  const bandHeight=band.getBoundingClientRect().height;
  const night=Number(document.documentElement.dataset.theme==='dark');
  // Remount after removing the actual nodes. Hidden artwork would still
  // expose its old bounds and a cached reference to the drawing.
  window.blankLanding = () => {
    scrollTo({top:0,behavior:'instant'});
    cover.enable(false);
    life.dispose();
    band.replaceChildren();
    band.style.height=band.style.minHeight=bandHeight+'px';
    life=scope();
    cover=createCover(hero,band,null,life);
    cover.enable(true);
    cover.size(h,touch);
    const empty=band.getBoundingClientRect();
    if(Math.abs(empty.top-top)>.01 || Math.abs(empty.height-bandHeight)>.01)
      throw Error('Empty destination changed the layout');
    cover.measure({top},hero.getBoundingClientRect(),h,0);
  };
  window.seekOpening = p => {
    const y=start+p*travel;
    scrollTo({top:y,behavior:'instant'});
    // Feed the exact fractional position used by the player, independently
    // of the scroll offset the browser rounded for DOM presentation.
    const opening=cover.frame(y,h);
    canvas.classList.toggle('is-opening',!!opening);
    const f={now:performance.now(), vpW:w, vpH:h, ptr:{x:.62*w,y:.4*h,on:0},
      time:baseTime+p*travel/(.6*h), scale:1, night};
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.disable(gl.SCISSOR_TEST);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if(opening)exposeCity(renderer,canvas,opening.print,f);
    if(opening && !renderer.draw({region:[0,0,w,h],opening,hover:-1,e:0}, f)) throw Error('Opening draw failed at '+p);
    if(!opening && p>0 && p<1) throw Error('No opening pose at '+p);
    const error=gl.getError();
    if(error || gl.isContextLost()) throw Error('Opening draw failed at '+p+' ('+error+')');
    return opening?.paper;
  };
  // Read synchronously after drawing, before the compositor discards the
  // back buffer. Exercise the same resource eviction as a long visit below.
  window.hashOpening = async (p, evict) => {
    if (evict) renderer.sweep(performance.now()+5000);
    window.seekOpening(p);
    const pixels = new Uint8Array(canvas.width*canvas.height*4);
    gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if (gl.getError()) throw Error('Opening readback failed');
    const W=canvas.width,H=canvas.height;
    // GL row zero is the bottom of the drawing buffer.
    function peakWhite(cx,cy,r){
      let peak=0;
      for(let y=Math.max(0,Math.floor(cy-r*H));y<Math.min(H,cy+r*H);y++)
        for(let x=Math.max(0,Math.floor(cx-r*W));x<Math.min(W,cx+r*W);x++){
          const i=4*(y*W+x);
          peak=Math.max(peak,Math.min(pixels[i],pixels[i+1],pixels[i+2]));
        }
      return peak;
    }
    const t=cueTime(p), at=cue=>Math.abs(t-cue)<.00001;
    if(at(2.66) && peakWhite(.5*W,.5*H,.34)<200)
      throw Error('Lost the highlight on the first bank at full bleed');
    if(at(7.49) && peakWhite(.5*W,.53*H,.18)<215)
      throw Error('Lost the glint at the high bank');
    // A blank canvas can pass a two-way hash check. Verify the actual
    // glint, blue steel, launch ramp, waterfront and golden hour.
    if((at(2.66) || t>=2.66) && p<1){
      let dark=0, bright=0, gold=0, cyan=0;
      for(let i=0;i<pixels.length;i+=4){
        const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
        if(pixels[i+3]!==255)throw Error('Transparent scene at '+p);
        if(r<40 && g<55 && b<90)dark++;
        if(g>130 && (r>95 || b>110))bright++;
        if(r>172 && g>114 && r-b>35)gold++;
        if(g>122 && b>117 && b-r>30)cyan++;
      }
      const n=W*H;
      if(bright<.00018*n)throw Error('Lost the grid or its light at '+p);
      // A valid projection can still leave the bead hidden behind a
      // nearer ridge. Before sunrise only the bead and its trace are gold.
      if(t>=2.66 && t<10.4 && gold<.00032*H*H)
        throw Error('Lost the gold bead behind the sheet at '+p);
      if(t>8.1 && t<9.72 && (dark>.965*n || cyan<.012*n))
        throw Error('Lost the surface on the descent at '+p);
      if(t>=16.2 && gold<.003*n)throw Error('Sunset disappeared during docking at '+p);
      if(at(11.4) && cyan<.012*n)throw Error('Lost the blue steel');
      if((at(12.67) || at(15.66)) && gold<.001*n)throw Error('Lost the warm highlights at '+p);
      if(at(15.66) && dark<.025*n)throw Error('Lost the foreground at sunrise');
    }
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pixels))).join(',');
  };
  window.checkPaper = () => {
    // The final background includes the same wash and grain as About.
    // Only the exposed paper follows a CSS stock change. The colours
    // inside the frozen Boston frame should be completely invariant.
    const read=()=>{
      const paper=window.seekOpening(.985);
      const pixels=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return {paper,pixels};
    };
    const first=read();
    band.style.setProperty('--c-bg','#723db4');
    document.dispatchEvent(new Event('themechange'));
    const {paper,pixels}=read();
    if(!paper || paper.some((v,i)=>Math.abs(v*255-[114,61,180][i])>1))
      throw Error('Destination colour did not follow CSS: '+paper);
    const delta=paper.map((v,i)=>255*(v-first.paper[i]));
    for(let i=0;i<pixels.length;i+=4){
      if(pixels[i+3]!==255)throw Error('Transparent landing at '+i/4);
      // With an empty landing, use the fallback box in cover.js.
      const x=(i/4%canvas.width+.5)/canvas.width, y=1-(Math.floor(i/4/canvas.width)+.5)/canvas.height;
      if(x>.47&&x<.96&&y>.19&&y<.21+.282*w/h){
        if(x>.49&&x<.94&&y>.21&&y<.19+.282*w/h)
          for(let j=0;j<3;j++)if(pixels[i+j]!==first.pixels[i+j])throw Error('CSS stock changed the city');
        continue;
      }
      for(let j=0;j<3;j++){
        const expected=Math.max(0,Math.min(255,first.pixels[i+j]+delta[j]));
        if(Math.abs(pixels[i+j]-expected)>3)throw Error('Landing differs from CSS at pixel '+i/4);
      }
    }
  };
  window.releaseOpening=()=>{cover.enable(false);life.dispose();renderer.dispose();};
  return { w,h,start,travel,night };
}

const browser = await launch({ preset: 'gpu' });
try {
  const page = await browser.newPage({...parseSize(o.size),colorScheme:o.theme});
  const url = new URL('/opening-study', o.base).href;
  await page.intercept(url, () => ({ contentType: 'text/html', body: html }));
  await page.goto(url);
  console.log(await page.eval(mount, +o.time));
  const forward = new Map();
  if (o.roundtrip || o['verify-only']) {
    for (const p of points) forward.set(p, await page.eval(p => window.hashOpening(p),p));
    for (const [i,p] of points.slice().reverse().entries()) {
      const back = await page.eval((p,evict) => window.hashOpening(p,evict),p,i===0);
      if (back !== forward.get(p)) throw Error('Different pixels on the way back at '+p);
    }
    console.log('Matched pixels on reversal after resource eviction at',points.length,'positions');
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
  if (o.roundtrip || o['verify-only']) {
    for(const p of review) if(!forward.has(p))forward.set(p,await page.eval(p=>window.hashOpening(p),p));
    if(new Set(review.map(p=>forward.get(p))).size!==review.length)
      throw Error('Repeated pixels between distinct camera and light positions');
    await page.eval(()=>window.blankLanding());
    for(const p of review) {
      const hash=await page.eval(p=>window.hashOpening(p),p);
      // Only the retreat uses the live geometry of the destination.
      if(p<=cuePhase(crossing) && hash!==forward.get(p))throw Error('Early rendering depends on the destination artwork at '+p);
    }
    await page.eval(()=>window.checkPaper());
    console.log('Verified bank lighting, folded grid contrast, empty destination and CSS colour change');
  }
  await page.eval(()=>window.releaseOpening());
  const {exceptions,consoleErrors,httpErrors}=page.problems();
  if(exceptions.length || consoleErrors.length || httpErrors.length) throw Error(JSON.stringify({exceptions,consoleErrors,httpErrors}));
} finally { await browser.close(); }
process.exit(0);
