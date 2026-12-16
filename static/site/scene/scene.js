// The scene: one WebGL2 canvas fixed behind every page, drawing the styles' worlds, the seams where
// two meet and the expand effects from a single fragment shader (glsl/). It outlives router swaps.
//
// Pages register hosts. Every frame the scene calls each host's update(dt), which does the host's
// own DOM work and returns what to draw (or null): a viewport region and the uniforms. Before the
// shader is ready, or without WebGL2, update() still runs and the CSS art stays in place; html.gl
// marks the moment the canvas takes over. Effects draw in front of the page (.scene.is-front) for
// their cover and behind it for their reveal.
import { onTick, motion } from '../lib/util.js';
import { inkLens } from './ink-assembly.js';
import { swimCamera } from './ink-swim.js';
import { CAMERA as INK_CAMERA } from './ink-tank.js';
import { smoothstep, transitP } from '../lerp.js';
import { RUBBER } from './track-plan.js';
import { EASEL, EASEL_WORDS, easelPose } from './easel-plan.js';
import { startSlots } from './staunton.js';
import { inkFineDisplay, INK_UHD_PIXELS } from './ink-material-layout.js';
import { CLOUD_GATHER_END } from './ink-material-config.js';

export const STYLE_ID = { house: 0, ink: 1, glass: 2, cosmos: 3, folio: 4, darkroom: 5 };
const UNIFORMS = ['uRes', 'uDpr', 'uTime', 'uOrbitSeconds', 'uStorm', 'uFormation', 'uMode', 'uA', 'uB', 'uH', 'uVel', 'uPointer', 'uPtrOn', 'uCard', 'uCardR', 'uKeep',
  'uCardMix', 'uRegion', 'uCrystal', 'uHover', 'uE', 'uPoint', 'uOrigin', 'uView', 'uTexA', 'uTexB', 'uSim', 'uSimOn', 'uGrid',
  'uReach', 'uBaked', 'uIceAtlas', 'uIceSpectrum', 'uIceReady', 'uIceDetail', 'uNoDrops', 'uSkyP', 'uGas', 'uTerrain', 'uTerrainDetail', 'uPlate', 'uPlateOn', 'uFlow', 'uB3', 'uB3Mask', 'uB3Box', 'uB3On', 'uInkAir', 'uPrintAir', 'uPrecipitationP', 'uInkPigmentOnly', 'uInkDetail', 'uInkWaterCache', 'uInkLens', 'uSwim', 'uBathRoom', 'uB3Geo', 'uB3Eye',
  'uLensField', 'uLensAcc', 'uLensTier', 'uLensPool', 'uEasel'];
// The reach takes its time: it grows out to every edge before the new world fills in behind it.
const COVER_MS = 1300, REVEAL_MS = 1200, CLOSE_MS = 260, FOG_MS = 900;
const EFFECT_PX = 6e6;
const OPENING_PX = 3e6;
// Science → Racing's pane is wet glass and frost, soft by nature: on big screens it draws at no more
// than about 2.2 megapixels while its seam is in play.
const DEW_PX = 2.2e6, DEW_PX_BIG = 1.85e6;
const root = document.documentElement;

let instance;
// The scene, or null where WebGL2 is unavailable.
export function getScene() {
  if (instance === undefined) instance = createScene();
  return instance;
}

function createScene() {
  if (typeof WebGL2RenderingContext === 'undefined' || root.classList.contains('no-gl')) { root.classList.add('no-gl'); return null; }
  const canvas = document.createElement('canvas');
  canvas.className = 'scene';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', {
    alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
    preserveDrawingBuffer: false, powerPreference: 'high-performance',
  });
  if (!gl) { root.classList.add('no-gl'); return null; }
  // A software renderer has no GPU behind it: the CSS art is the better experience there.
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer)) { root.classList.add('no-gl'); return null; }
  document.body.prepend(canvas);

  // Leave the shader sources and simulation planners off the CSS path.
  // Fetch in parallel with mounting the page, including on a cold visit.
  const modules = Promise.all([
    import('./glsl/index.js'), import('./transit.js'), import('./board3d.js'),
  ]).catch(error => {
    console.warn('Scene modules unavailable, keeping the CSS art.', error);
    root.classList.add('no-gl');
    canvas.remove();
    return null;
  });

  const coarse = matchMedia('(pointer: coarse)').matches;
  const textureLimit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const quality = coarse || innerWidth < 900 ? 4 : 5;
  const hosts = new Set();
  let program = null, U = {}, ready = false, drewLast = false, transit = null, board3d = null, inkBoardBox = null;
  let effect = null, stopTick = null;
  let cssW = 0, cssH = 0, dpr = 1, scale = 1, slow = 0, fast = 0, iceDetail = 1, slowShare = 0;
  // The tile is measured in CSS pixels. Follow the canvas's painted box too:
  // a scrollbar can change its width without a window resize at handoff.
  let vpW = canvas.clientWidth, vpH = canvas.clientHeight;
  function measureViewport() { vpW = canvas.clientWidth; vpH = canvas.clientHeight; }
  const surfaceSize = new ResizeObserver(([entry]) => {
    vpW = Math.round(entry.contentRect.width);
    vpH = Math.round(entry.contentRect.height);
  });
  surfaceSize.observe(canvas);
  addEventListener('resize', measureViewport, { passive: true });
  document.addEventListener('visuals:ready', measureViewport);
  let orbitSeconds = 0;
  let time = 7, ptrX = innerWidth * 0.62, ptrY = innerHeight * 0.4, tx = ptrX, ty = ptrY, ptrOn = 0, ptrTarget = 0;

  // ---- program ------------------------------------------------------------------------------
  async function compile(restored = false) {
    const sources = await modules;
    if (!sources || gl.isContextLost()) return false;
    const [{ VERTEX, fragment }, { createTransit }, { createBoard3D }] = sources;
    return new Promise(resolve => {
      const ext = gl.getExtension('KHR_parallel_shader_compile');
      const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      const vs = make(gl.VERTEX_SHADER, VERTEX);
      const fs = make(gl.FRAGMENT_SHADER, fragment(quality));
      const p = gl.createProgram();
      gl.attachShader(p, vs);
      gl.attachShader(p, fs);
      gl.linkProgram(p);
      const check = () => {
        if (gl.isContextLost()) return resolve(false);
        if (ext && !gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR)) { setTimeout(check, 16); return; }
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
          console.warn('The scene shader did not build; the pages keep their CSS art.', gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(p));
          root.classList.add('no-gl');
          canvas.remove();
          return resolve(false);
        }
        program = p;
        U = Object.fromEntries(UNIFORMS.map(n => [n, gl.getUniformLocation(p, n)]));
        gl.useProgram(p);
        gl.uniform1i(U.uTexA, 0);
        gl.uniform1i(U.uTexB, 1);
        gl.uniform1i(U.uSim, 2);
        gl.uniform1i(U.uReach, 5);
        gl.uniform1i(U.uIceAtlas, 6);
        gl.uniform1i(U.uIceSpectrum, 7);
        gl.uniform1i(U.uGas, 3);
        gl.uniform1i(U.uTerrain, 4);
        gl.uniform1i(U.uTerrainDetail, 6);
        gl.uniform1i(U.uPlate, 7);
        gl.uniform1i(U.uFlow, 8);
        gl.uniform1i(U.uB3, 11);
        gl.uniform1i(U.uB3Mask, 12);
        gl.uniform1i(U.uB3Geo, 13);
        // (Outdoors → Photography: the window's field and the lens's discs, bound by transit.js while it draws.)
        gl.uniform1i(U.uLensField, 14);
        gl.uniform1i(U.uLensAcc, 15);
        gl.uniform1i(U.uInkAir, 9);
        gl.uniform1i(U.uBathRoom, 10);
        // Draw once, off screen, so the driver finishes the work before the first visible frame.
        gl.viewport(0, 0, 1, 1);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        ready = true;
        transit = createTransit(gl, { renderWorld, renderPane, coarse, board3d: () => board3d, restored });
        // Chess's board, in three dimensions (board3d.js): the tile's, and its transition's.
        board3d = createBoard3D(gl, { coarse });
        requestAnimationFrame(() => { if (ready && !gl.isContextLost()) root.classList.add('gl'); });
        resolve(true);
      };
      check();
    });
  }

  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; effect?.abort?.(); transit?.dispose(); transit = null; board3d?.dispose(); board3d = null; root.classList.remove('gl'); });
  canvas.addEventListener('webglcontextrestored', () => { compile(true); });

  // ---- input ---------------------------------------------------------------------------------
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    tx = e.clientX; ty = e.clientY; ptrTarget = 1;
  }, { passive: true });
  document.addEventListener('pointerleave', () => { ptrTarget = 0; });
  addEventListener('blur', () => { ptrTarget = 0; });

  // ---- drawing --------------------------------------------------------------------------------
  let dewSeam = false,inkSeam=false,focusInk=false,largeInk=false,inkScale=1;
  function resize(opening) {
    const w = vpW, h = vpH;
    const fineInk = inkSeam && inkFineDisplay(coarse || w < 700, textureLimit, navigator.deviceMemory);
    const detail = fineInk && (focusInk || w*h*(devicePixelRatio || 1)**2 >= 2560*1440);
    if (largeInk !== detail) { slow = fast = slowShare = 0; largeInk = detail; }
    let d = Math.min(devicePixelRatio || 1, w < 900 ? 1.25 : 1.5) * scale;
    // Limit the silk close-up on large displays. Keep the still reel,
    // live previews and the final subpixel marks at the normal resolution.
    if (opening?.phase > .048 && opening.phase < .715)
      d = Math.min(d,scale*Math.sqrt(OPENING_PX/Math.max(1,w*h)));
    // A click's transition is all motion: on big screens it draws at no more than about 6 megapixels.
    if (effect) d = Math.min(d, Math.sqrt(EFFECT_PX / Math.max(1, w * h)));
    // Very large screens (over 2.5 M CSS px) a little lower still: the dew is right at a frame there.
    if (dewSeam) d = Math.min(d, Math.sqrt((w * h > 2.5e6 ? DEW_PX_BIG : DEW_PX) / Math.max(1, w * h)));
    if (inkSeam) {
      // Resolve the thin folds at display pitch. The reflecting plane
      // outside the dive is bandwidth limited on high-DPI displays.
      // Keep that pass close to the resolution of the live Chess canvas.
      const pixels=focusInk?INK_UHD_PIXELS:2250000;
      d = fineInk ? (largeInk ? inkScale : scale) * Math.min(devicePixelRatio || 1, focusInk?Infinity:1.5,
        textureLimit / Math.max(1,w,h),Math.sqrt(pixels / Math.max(1,w*h))) : Math.min(d, Math.sqrt(2e6 / Math.max(1,w*h)));
    }
    if (w === cssW && h === cssH && d === dpr) return;
    still = null;
    cssW = w; cssH = h; dpr = d;
    canvas.width = Math.max(1, Math.round(w * d));
    canvas.height = Math.max(1, Math.round(h * d));
  }

  const easel = new Float32Array(EASEL_WORDS * 4);
  // s.clip, where given, is the part of the region to show (a held seam scrolling in or out).
  function draw(s) {
    const [x, y, w, h] = s.region;
    const [cx, cy, cw, ch] = s.clip || s.region;
    const X0 = Math.max(0, Math.floor(cx * dpr)), Y1 = Math.min(canvas.height, Math.ceil((cy + ch) * dpr));
    const X1 = Math.min(canvas.width, Math.ceil((cx + cw) * dpr)), Y0 = Math.max(0, Math.floor(cy * dpr));
    if (X1 <= X0 || Y1 <= Y0) return false;
    gl.scissor(X0, canvas.height - Y1, X1 - X0, Y1 - Y0);
    if(s.inkFinish){
      const {p,U:finish}=s.inkFinish;
      gl.useProgram(p);
      transit?.bindPlate();
      gl.uniform1i(finish.uInkAir,9);gl.uniform1i(finish.uTerrain,4);gl.uniform1i(finish.uPlate,7);
      gl.uniform4f(finish.uPixels,x*dpr,canvas.height-(y+h)*dpr,w*dpr,h*dpr);
      gl.uniform2fv(finish.uBathPixels,s.bathPixels);
      gl.uniform3fv(finish.uInkLens,inkLens(transitP(s.h)));
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.useProgram(program);
      return true;
    }
    const paused = motion.paused;
    gl.uniform1i(U.uMode, s.mode);
    gl.uniform1i(U.uInkWaterCache,s.inkWaterCache??0);
    gl.uniform4f(U.uRegion, x, y, w, h);
    gl.uniform1i(U.uA, s.a ?? 0);
    gl.uniform1i(U.uB, s.b ?? 0);
    gl.uniform1f(U.uH, s.h ?? 0);
    gl.uniform1f(U.uVel, paused ? 0 : (s.vel ?? 0));
    if (s.baked) { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, s.baked); gl.activeTexture(gl.TEXTURE0); }
    gl.uniform1f(U.uBaked, s.baked ? 1 : 0);
    const iceEffect = (s.mode === 2 || s.mode === 3) && s.a === 2 && !s.h;
    const iceReady = iceEffect ? transit?.bindIce(cssW,cssH) : s.iceReady;
    gl.uniform1f(U.uIceReady, iceReady ? 1 : 0);
    gl.uniform1f(U.uPlateOn, transit?.bindPlate() ? 1 : 0);
    gl.uniform1f(U.uIceDetail, iceDetail);
    gl.uniform1f(U.uLensTier, s.lensTier ?? 0);
    const lp = s.lensPool;
    gl.uniform4f(U.uLensPool, lp ? lp[0] : 0, lp ? lp[1] : 0, lp ? lp[2] : 0, lp ? lp[3] : 0);
    const c = s.card;
    if (s.mode === 8 && s.a === STYLE_ID.glass && s.b === STYLE_ID.folio && c) {
      const P = transitP(s.h);
      if (P <= EASEL.close + .001) gl.uniform4fv(U.uEasel, easelPose(w,h,c,P,easel));
    }
    gl.uniform4f(U.uCard, c ? c[0] : 0, c ? c[1] : 0, c ? c[2] : 0, c ? c[3] : 0);
    gl.uniform1f(U.uCardR, s.cardR ?? 24);
    // (The text over a darkroom, which its motes leave clear: glsl/darkroom.js drKeep.)
    const k = s.keep;
    gl.uniform4f(U.uKeep, k ? k[0] : 0, k ? k[1] : 0, k ? k[2] : 0, k ? k[3] : 0);
    // (Photography → Chess's board, curing out of its ink: glsl/unmix.js.)
    const bb = s.b3box;
    gl.uniform4f(U.uB3Box, bb ? bb[0] : 0, bb ? bb[1] : 0, bb ? bb[2] : 1, bb ? bb[3] : 1);
    gl.uniform1f(U.uB3On, s.b3on ? 1 : 0);
    if (s.precipitationP !== undefined) {
      gl.uniform3fv(U.uInkLens,inkLens(transitP(s.h)));
      gl.uniformMatrix4fv(U.uSwim,false,swimCamera(transitP(s.h),w/h));
      gl.uniform1i(U.uPrintAir, s.printAir ? 1 : 0);
      gl.uniform1f(U.uPrecipitationP, s.precipitationP);
      gl.uniform1i(U.uInkPigmentOnly, s.pigmentOnly);
      gl.uniform1i(U.uInkDetail,s.inkDetail);
    }
    gl.uniform3fv(U.uB3Eye, s.b3eye ?? [0, 16, 13]);
    // (A click into Chess binds the board's picture and its ink itself; a seam's transit has bound them.)
    if (s.b3on && (s.mode === 2 || s.mode === 3)) {
      const ink = transit?.inkClick(cssW, cssH);
      gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, board3d?.texture ?? null);
      gl.activeTexture(gl.TEXTURE12); gl.bindTexture(gl.TEXTURE_2D, ink?.mask ?? null);
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.uniform1f(U.uCardMix, s.cardMix ?? 1);
    const cr = s.crystal;
    gl.uniform3f(U.uCrystal, cr ? cr[0] : 0, cr ? cr[1] : 0, cr ? cr[2] : 0);
    gl.uniform1f(U.uHover, s.hover ?? -1);
    gl.uniform1f(U.uE, s.e ?? 0);
    gl.uniform2f(U.uPoint, s.point ? s.point[0] : cssW / 2, s.point ? s.point[1] : cssH / 2);
    const g = s.grid;
    gl.uniform4f(U.uGrid, g ? g[0] : 1, g ? g[1] : 1, g ? g[2] : 1, g ? g[3] : 1);
    gl.uniform1f(U.uSimOn, s.simOn ? 1 : 0);
    if (s.storm) {
      gl.uniform4fv(U.uStorm, s.storm.wave);
      gl.uniform4fv(U.uFormation, s.storm.formation);
    }
    if (iceEffect) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (iceEffect) gl.disable(gl.BLEND);
    return true;
  }

  // A world over a region, into a snapshot (a transit's texture): the same shader, offset so its
  // pixels land where the region is on screen.
  // noDrops: Science → Racing's progress P, for Science without its chrome drops (it draws them live
  // over the snapshot) and without the stars that have condensed by P (they are its drops).
  function renderWorld(style, fb, tw, th, region, vel, noDrops = false) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(0, 0, tw, th);
    gl.disable(gl.SCISSOR_TEST);
    gl.useProgram(program);
    gl.uniform2f(U.uRes, tw, th);
    gl.uniform1f(U.uDpr, tw / Math.max(1, region[2]));
    gl.uniform2f(U.uOrigin, region[0], region[1]);
    gl.uniform4f(U.uRegion, region[0], region[1], region[2], region[3]);
    gl.uniform1i(U.uMode, 0);
    gl.uniform1i(U.uA, style);
    gl.uniform1f(U.uVel, motion.paused ? 0 : (vel ?? 0));
    gl.uniform4f(U.uCard, 0, 0, 0, 0);
    gl.uniform4f(U.uKeep, 0, 0, 0, 0);
    gl.uniform1f(U.uCardMix, 0);
    gl.uniform1f(U.uPlateOn, transit?.bindPlate() ? 1 : 0);
    const sky = typeof noDrops === 'number';
    if (sky) { gl.uniform1f(U.uNoDrops, 1); gl.uniform1f(U.uSkyP, noDrops + 10); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (sky) { gl.uniform1f(U.uNoDrops, 0); gl.uniform1f(U.uSkyP, 0); }
  }

  // The ground over a seam's region into a texture (a transit's still: Racing's frozen pane).
  function renderPane(s, fb, tw, th) {
    const [x, y, w] = s.region;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(0, 0, tw, th);
    gl.disable(gl.SCISSOR_TEST);
    gl.useProgram(program);
    gl.uniform2f(U.uRes, tw, th);
    gl.uniform1f(U.uDpr, tw / Math.max(1, w));
    gl.uniform2f(U.uOrigin, x, y);
    draw(s);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uDpr, dpr);
    gl.uniform2f(U.uOrigin, 0, 0);
    gl.enable(gl.SCISSOR_TEST);
  }

  let openingState = null, still = null;
  function tick(dt) {
    const paused = motion.paused;
    if (!paused) time += dt;
    const k = 1 - Math.exp(-dt / 0.12);
    ptrX += (tx - ptrX) * k; ptrY += (ty - ptrY) * k;
    ptrOn += ((paused ? 0 : ptrTarget) - ptrOn) * (1 - Math.exp(-dt / 0.3));
    const states = [];
    for (const host of hosts) {
      let s = null;
      try { s = host.update(dt); } catch (err) { console.error(err); }
      if (s && s.region) states.push(s);
    }
    if (effect) effect.step(dt);
    if (!ready || gl.isContextLost()) return;
    // Racing's dew is held to its pixel budget whether scrolled through or clicked into.
    // (So does the White Mountains' seam, Racing → Outdoors: a raymarch at every point.)
    dewSeam = effect ? !!effect.racing : states.some(s => s.mode === 6 && s.p > 0 && s.p < 1 && ((s.a === STYLE_ID.cosmos && s.b === STYLE_ID.glass) || (s.a === STYLE_ID.glass && s.b === STYLE_ID.folio)));
    inkSeam=!effect&&states.some(s=>s.mode===6&&s.a===STYLE_ID.darkroom&&s.b===STYLE_ID.ink);
    focusInk=inkSeam&&states.some(s=>s.mode===6&&s.b===STYLE_ID.ink&&transitP(s.p)>INK_CAMERA.end&&transitP(s.p)<CLOUD_GATHER_END);
    resize(!effect && states[0]?.opening);
    const front = effect?.front ? effect.state() : null;
    const behind = !front && effect?.behind ? effect.state() : null;
    // (A reveal under the page it uncovers keeps clear the text that page's host keeps: the host draws
    // the same room once the reveal ends, so it lands on that room mote for mote. glsl/darkroom.js drKeep.)
    if (behind && !behind.keep) behind.keep = keepOf(states, behind.a);
    const list = front ? [front] : behind ? [behind] : states;
    // The bare reel and fallback paper have no time input. The cover reuses
    // their poses until a scroll or measurement. Keep running the hosts,
    // touch tour and cleanup while retaining the last presented frame.
    const hero = !effect && list.length === 1 && list[0].mode === 7 ? list[0] : null;
    const reel = hero?.opening;
    const reusable = hero && (!reel || (!paused && (reel.phase >= .095 || hero.hover < 0))) &&
      transit.canHoldFrame();
    if (reusable && still === hero) {
      transit.sweep(performance.now(), !!reel);
      adapt(dt, false);
      return;
    }
    still = null;
    if (!list.length) {
      if (drewLast) { gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); drewLast = false; }
      return;
    }
    gl.useProgram(program);
    // Time spent reading other sections must not wind up the disc at first entry.
    // Turn off the *rate* of the idle drift as the grains start to grip.
    // Scaling elapsed time here would unwind their orbits after a long hold.
    const orbit = list.find(s => s.mode === 6 && s.a === STYLE_ID.cosmos && s.b === STYLE_ID.glass);
    const orbitP = orbit ? transitP(orbit.p) : 0;
    if (orbitP <= .72) orbitSeconds = 0;
    else if (!paused) orbitSeconds += dt * (1 - smoothstep((orbitP - .86) / (RUBBER.brake - .86)));
    gl.uniform1f(U.uOrbitSeconds, orbitSeconds);
    gl.uniform1f(U.uTime, time);
    gl.uniform2f(U.uPointer, ptrX, ptrY);
    gl.uniform1f(U.uPtrOn, ptrOn);
    gl.uniform2f(U.uView, cssW, cssH);
    // Transits first refresh their snapshots off screen. With reduced motion the
    // seams stay the plain, still ones.
    const now = performance.now();
    const info = transit && !paused ? { scale, now, time, orbitSeconds, vpW: cssW, vpH: cssH, ptr: { x: ptrX, y: ptrY, on: ptrOn } } : null;
    if (info) {
      // Resizing may retire the previous ink textures. Do that before a seam
      // selects its textures, so a frame cannot sample a retired allocation.
      transit.inkBoard(inkBoardBox, cssW, cssH);
      transit.bake(cssW, cssH);
      if(list.some(s=>s.a===STYLE_ID.folio||s.b===STYLE_ID.folio))transit.preparePhotography(now);
      for (const u of [0, 1, 2, 5, 14, 15]) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, null); }
      gl.activeTexture(gl.TEXTURE0);
      for (const s of list) {
        s.transit = s.mode === 6 && s.p !== undefined && transit.prepare(s, dt, info);
        // What a click's cover reads (opens.js): from the card's centre while covering, the click while revealing.
        if ((s.mode === 2 || s.mode === 3) && !s.h) {
          const c = s.card, O = s.mode === 2 ? (c ? [c[0] + c[2] / 2, c[1] + c[3] / 2] : [cssW / 2, cssH / 2]) : (s.point || [cssW / 2, cssH / 2]);
          const far = Math.hypot(Math.max(O[0], cssW - O[0]), Math.max(O[1], cssH - O[1])) * 1.02;
          s.baked = transit.bakeEffect(s.a, O, far, cssW, cssH);
          // Science's cover is built by cubes, drawn over it (transit.js drawEffect); Racing's has its
          // drops and shards, about the click.
          if (s.mode === 2 && s.a === STYLE_ID.cosmos) { s.origin = O; s.units = transit.prepareEffect(s, info); }
          if (s.mode === 2 && s.a === STYLE_ID.glass) { s.origin = s.point || O; s.units = transit.prepareEffect(s, info); }
        }
      }
      transit.sweep(now);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(program);
    }
    // The seam and the playing tile share a target. While pieces are aloft
    // only the seam has the right set of occupied squares. Updating that
    // target twice would also discard its accumulated antialiasing each frame.
    const inkBoard = list.find(s => s.transit && s.mode === 6 && s.b === STYLE_ID.ink && s.board);
    if (board3d) {
      for (const s of list) {
        if (s.board && (!inkBoard || s === inkBoard)) s.boardOk = board3d.render(s.board.rect, s.board.pos);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(program);
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uDpr, dpr);
    gl.uniform2f(U.uOrigin, 0, 0);
    drewLast = false;
    const boards = [];
    openingState = null;
    for (const s of list) {
      if (s.opening && info) {
        const drawn = transit.opening.draw(s, info);
        restoreMain();
        if (drawn) {
          if (reusable) still = hero;
          openingState = { active:true, p:s.opening.p, signature:s.opening.signature };
          drewLast = true;
          continue;
        }
      }
      const drew = s.transit ? transit.draw(s, info, drawGround, restoreMain) : draw(s);
      if (reusable && !reel && drew) still = hero;
      if (drew && s.units) { transit.drawEffect(s, info); restoreMain(); }
      if (drew && s.boardOk && (s.board.alpha ?? 1) > 0) boards.push(s);
      drewLast = drew || drewLast;
    }
    // Chess's board is the band's content, as its card was: over every world, a seam's strip too (with motion
    // paused, the seam into Chess straddles the band's top, where the board is), and not cut to the band's
    // world (that strip's half is not the band's region, though the board's box is in the band).
    if (boards.length && !inkBoard) {
      gl.disable(gl.SCISSOR_TEST);
      for (const s of boards) { board3d.blit(s.board.rect, dpr, canvas.height, s.board.alpha ?? 1); restoreMain(); }
      gl.enable(gl.SCISSOR_TEST);
    }
    adapt(dt, list.some(s => (s.a === 2 && (s.mode === 2 || s.mode === 3)) || (s.b === 2 && s.mode === 6)));
  }

  const drawGround = s => { gl.useProgram(program); return draw(s); };
  const restoreMain = () => gl.useProgram(program);

  // Dynamic resolution: drop the buffer scale when frames run long, recover when they are quick.
  function adapt(dt, racing) {
    // In the knight close-up the overlapping ink volumes run at their
    // own capped resolution. A missed refresh can cost less than resizing
    // the display buffers mid-shot. Keep the detail through those frames,
    // but still step down if playback repeatedly falls below 30 fps.
    const late = largeInk && focusInk ? .034 : .0205, quick = .0178;
    if (dt > late) { slow++; fast = 0; } else if (dt < quick) { fast++; slow = Math.max(0, slow - 1); }
    // Frames just over budget miss every other vsync: no run of slow frames, but half of them late.
    // Their share over the last fifty or so counts too.
    slowShare += ((dt > late ? 1 : 0) - slowShare) * 0.02;
    const behind = slow > 24 || slowShare > 0.15;
    const nativePixels=cssW*cssH*(devicePixelRatio||1)**2;
    const minInkScale=focusInk&&nativePixels>=2560*1440?.35:focusInk?.55:.5;
    // Drop only fine fractures and secondary glints before reducing principal ice quality.
    if (behind && racing && iceDetail > 0) { iceDetail = 0; slow = 0; slowShare = 0; }
    else if (behind && (largeInk ? inkScale : scale) > (largeInk ? minInkScale : .5)) {
      if(largeInk) inkScale = Math.max(minInkScale,inkScale-.15);
      else scale = Math.max(.5,scale-.15);
      slow = 0; slowShare = 0;
    }
    // A 30 Hz display or browser power policy also produces long frames. Keep the
    // prepared scene alive at the minimum scale until the browser schedules it faster.
    // Quick again for a while: the resolution back first, then the fine detail.
    if (fast > 300 && (largeInk ? inkScale : scale) < 1) {
      if(largeInk) inkScale = Math.min(1,inkScale+.1);
      else scale = Math.min(1,scale+.1);
      fast = 0;
    }
    else if (fast > 300 && iceDetail < 1) { iceDetail = 1; fast = 0; }
  }

  // The text box kept clear by the host of this style that shows most of the screen (hero.js).
  function keepOf(states, a) {
    let best = null, most = 0;
    for (const s of states) {
      if (s.mode !== 0 || s.a !== a || !s.keep) continue;
      const shown = Math.min(vpH, s.region[1] + s.region[3]) - Math.max(0, s.region[1]);
      if (shown > most) { most = shown; best = s.keep; }
    }
    return best;
  }
  function wake() { if (!stopTick) stopTick = onTick(tick); }
  function sleepIfIdle() { if (!hosts.size && !effect && stopTick) { stopTick(); stopTick = null; } }

  // ---- effects ----------------------------------------------------------------------------
  // A two-act run in the shape effects.js uses: covered resolves once the cover fills the screen;
  // reveal() uncovers the new page. cancel/fail let go, skip finishes, slow shows a waiting line.
  // kind: a style (its reach), 'close' (back into the homepage's band) or 'fog' (a history step,
  // in the colours of to).
  function open(kind, { rect, point, from, to: dest, cardR = 24 }) {
    const close = kind === 'close', fog = kind === 'fog';
    const style = STYLE_ID[close ? from : fog ? dest : kind] ?? 0;
    const vw = innerWidth, vh = innerHeight;
    const card = rect ? [rect.left, rect.top, rect.width, rect.height] : null;
    const at = point ? [point.x, point.y] : [vw / 2, vh / 2];
    const racing = style === STYLE_ID.glass && !close && !fog;
    let revealing = false, heroStarted = false, revealMain = null, revealRect = null, headingRect = null;
    const heroReveal = () => { if (!heroStarted) { heroStarted=true; document.dispatchEvent(new CustomEvent('xp:reveal')); } };
    let e = 0, goal = 1, ms = close ? CLOSE_MS : fog ? FOG_MS : COVER_MS, done = null, dead = false, wait = null;
    const run = {
      front: true, behind: false, racing,
      state() {
        const region = [0, 0, vpW, vpH];
        const h = fog ? 1 : 0;
        // (Into Chess: the board it builds, where it stands, and its ink: glsl/unmix.js umClickCover.)
        const ink = style === STYLE_ID.ink && !close && !fog && board3d?.ready() ? transit?.inkClick(vpW, vpH) : null;
        const b3 = ink ? { board: { rect: ink.box, pos: { slots: startSlots(), marks: null }, alpha: 0 }, b3box: ink.box, b3on: true } : null;
        if (run.front) return { region, mode: revealing ? 3 : close ? 4 : 2, a: style, e, h, card, cardR, point: at, ...b3 };
        return { region, mode: 3, a: style, e, h, point: at, ...b3 };
      },
      step(dt) {
        if (dead || e === goal) return;
        e = goal > e ? Math.min(goal, e + (dt * 1000) / ms) : Math.max(goal, e - (dt * 1000) / ms);
        if (racing && revealing) {
          const far=Math.hypot(Math.max(at[0],vw-at[0]),Math.max(at[1],vh-at[1]));
          // Conservative boundary: the complete circular DOM aperture is already fully clear,
          // including the shader's bounded spatial variation. No layout reads during playback.
          const radius=Math.max(0,(.36*e-.086)/.18)*far;
          revealMain?.style.setProperty('--ice-radius', `${radius}px`);
          if (!heroStarted) {
            const r=headingRect;
            const radial=r ? Math.max(...[[r.left,r.top],[r.right,r.top],[r.left,r.bottom],[r.right,r.bottom]].map(p=>Math.hypot(p[0]-at[0],p[1]-at[1])/far)) : 1;
            if (.36*e >= .18*radial+.086) heroReveal();
          }
        }
        if (e === goal) { const d = done; done = null; d?.(); }
      },
    };
    const to = (g, dur) => new Promise(r => { goal = g; ms = dur; if (e === g) r(); else done = r; });
    const end = () => {
      if (dead) return;
      dead = true;
      const pending = done; done = null; pending?.();
      wait?.remove();
      for (const p of ['--ice-radius','--ice-x','--ice-y']) revealMain?.style.removeProperty(p);
      if (effect === run) { effect = null; canvas.classList.remove('is-front'); delete root.dataset.xpReveal; }
      sleepIfIdle();
    };
    const letGo = async () => {
      if (dead) return;
      if (racing) { const pending=done; done=null; pending?.(); }
      run.front = true;
      await to(0, 200);
      end();
    };
    run.abort = end;
    if (effect) effect.abort?.();
    effect = run;
    canvas.classList.add('is-front');
    wake();
    const covered = (ready ? to(1, ms) : Promise.resolve()).then(() => !dead);
    return {
      covered,
      async reveal(info = {}) {
        if (dead) { if (racing) heroReveal(); return; }
        await covered;
        if (dead) return;
        wait?.remove();
        if (!racing) { canvas.classList.remove('is-front'); heroReveal(); }
        if (close) {
          run.front = false;
          end();
          await flipIn(info.card?.());
          return;
        }
        root.dataset.xpReveal = racing ? 'ice' : '';
        if (racing) {
          revealMain=document.querySelector('main');revealRect=revealMain?.getBoundingClientRect();
          headingRect=document.querySelector('[data-hero] h1')?.getBoundingClientRect();
          revealMain?.style.setProperty('--ice-x',`${at[0]-(revealRect?.left||0)}px`);
          revealMain?.style.setProperty('--ice-y',`${at[1]-(revealRect?.top||0)}px`);
          revealMain?.style.setProperty('--ice-radius','0px');
        }
        revealing = true;
        run.front = racing; run.behind = !racing;
        e = 0;
        await to(1, fog ? FOG_MS : REVEAL_MS);
        heroReveal();
        end();
      },
      skip() { if (!dead) { if (revealing) heroReveal(); e = goal; done?.(); done = null; } },
      cancel() { letGo(); },
      fail() { letGo(); },
      slow() {
        if (dead || wait) return;
        wait = document.createElement('div');
        wait.className = 'xp-wait xp-wait--scene';
        document.body.append(wait);
      },
      cancelNow: end,
    };
  }

  // Back on the homepage the band's piece grows back down from the full screen into its place.
  function flipIn(el) {
    if (!el) return Promise.resolve();
    const r = el.getBoundingClientRect();
    if (r.width < 2) return Promise.resolve();
    const sx = innerWidth / r.width, sy = innerHeight / r.height;
    const dx = innerWidth / 2 - (r.left + r.width / 2), dy = innerHeight / 2 - (r.top + r.height / 2);
    const a = el.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0.2 },
      { transform: 'none', opacity: 1 },
    ], { duration: 620, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', composite: 'replace' });
    return a.finished.catch(() => {});
  }

  const api = {
    get ready() { return ready; },
    compiled: null,
    // Background readiness is independent of opening playback and navigation.
    loadingStatus: () => ready && transit && !gl.isContextLost()
      ? transit.loadingStatus(vpW, vpH, document.body.dataset.page === 'home')
      : { stage: 'light', ready: false, failed: root.classList.contains('no-gl') },
    add(host) { hosts.add(host); wake(); return () => { hosts.delete(host); sleepIfIdle(); }; },
    open,
    openingReady: () => !!transit?.opening.ready(),
    openingFailed: () => root.classList.contains('no-gl') || !!transit?.opening.unavailable(),
    chapterReady: style => root.classList.contains('no-gl') || !!transit?.chapterReady(style, vpW, vpH),
    openingState: () => openingState,
    cosmosState: () => transit?.cosmosState(),
    iceReady: () => !!transit?.iceReady(vpW,vpH),
    iceClickReady: () => !!transit?.iceClickReady(vpW,vpH),
    iceStats: () => ({ ...transit?.iceStats(vpW,vpH), renderScale: scale, detail: iceDetail, fallback: !ready }),
    get pointer() { return { x: ptrX, y: ptrY, on: ptrOn }; },
    // Whether Chess's board is drawn by the scene (its tile then gives way to it).
    boardDrawn: () => !!board3d?.drawn,
    // Where Chess's board waits during its transition (CSS px [x, y, w, h] on the screen): its fluid is baked for
    // it; and the scroll at which that transition begins (document px), so the bake is in by then.
    setInkBoard(box) {
      inkBoardBox = box;
      transit?.inkBoard(box, vpW, vpH);
      still = null;
    },
    // Whether that fluid is baked (for the tools).
    inkReady: () => !!transit?.inkReady(),
    printReady: () => !!transit?.printReady(),
    inkState: detailed => transit?.inkState(detailed),
  };
  // Compile once the page has painted.
  api.compiled = new Promise(r => requestAnimationFrame(() => setTimeout(() => compile().then(r), 0)));
  return api;
}
