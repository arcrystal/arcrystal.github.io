// The scene: one WebGL2 canvas fixed behind every page, drawing the styles' worlds, the seams where
// two meet and the expand effects (glsl/). It outlives router swaps.
//
// Pages register hosts. Every frame the scene calls each host's update(dt), which does the host's
// own DOM work and returns what to draw (or null): a viewport region and the uniforms. Before the
// shader is ready, or without WebGL2, update() still runs and the CSS art stays in place; html.gl
// marks the moment the canvas takes over. Effects draw in front of the page (.scene.is-front) for
// their cover and behind it for their reveal.
import { onTick, motion } from '../lib/util.js';
import { smoothstep, transitP } from '../lerp.js';
import { exposeCity } from './opening-plan.js';
import { orbitDrift } from './track-plan.js';
import { EASEL, EASEL_WORDS, easelPose } from './easel-plan.js';
import { startSlots } from './staunton.js';

export const STYLE_ID = { house: 0, ink: 1, glass: 2, cosmos: 3, folio: 4, darkroom: 5 };
const UNIFORMS = ['uRes', 'uDpr', 'uTime', 'uNight', 'uOrbitPhase', 'uStorm', 'uFormation', 'uMode', 'uA', 'uB', 'uH', 'uVel', 'uPointer', 'uPtrOn', 'uCard', 'uCardR', 'uKeep',
  'uCardMix', 'uRegion', 'uCrystal', 'uHover', 'uE', 'uPoint', 'uOrigin', 'uView', 'uTexA', 'uTexB', 'uSim', 'uSimOn', 'uGrid',
  'uReach', 'uBaked', 'uIceAtlas', 'uIceSpectrum', 'uIceReady', 'uIceDetail', 'uNoDrops', 'uSkyP', 'uGone', 'uGas', 'uTerrain', 'uPlate', 'uPlateOn', 'uB3', 'uB3Mask', 'uB3Box', 'uB3On',
  'uLensField', 'uLensAcc', 'uLensTier', 'uLensPool', 'uFieldView', 'uRiver', 'uSkyCopy', 'uSkyStar', 'uGlass', 'uRelief'];
// The reach takes its time: it grows out to every edge before the new world fills in behind it.
const COVER_MS = 1300, REVEAL_MS = 1200, CLOSE_MS = 260, FOG_MS = 900;
const EFFECT_PX = 6e6;
const OPENING_PX = 1.92e6;
// Science → Racing's pane is wet glass and frost, soft by nature: on big screens it draws at no more
// than about 2.2 megapixels while its seam is in play.
const DEW_PX = 2.2e6, DEW_PX_BIG = 1.85e6, SUPERNOVA_PX = 1.10e6;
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
  const apple = navigator.vendor === 'Apple Computer, Inc.';
  const home = document.body.dataset.page === 'home';
  const earlyCover = apple && home && !motion.paused && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canPrime = home && apple && typeof OffscreenCanvas !== 'undefined' && typeof Worker !== 'undefined';
  const gpuModule = earlyCover && navigator.gpu
    ? import('./opening-gpu.js').catch(() => null) : null;
  const openingModule = import('./opening.js').catch(() => null);
  const modules = Promise.all([
    import('./glsl/index.js'), import('./transit.js'), import('./board3d.js'),
  ]).catch(error => {
    console.warn('Scene modules unavailable, keeping the CSS art.', error);
    root.classList.add('no-gl');
    canvas.remove();
    return null;
  });

  const coarse = matchMedia('(pointer: coarse)').matches;
  const quality = coarse || innerWidth < 900 ? 4 : 5;
  const hosts = new Set();
  let program = null, U = {}, ready = false, drewLast = false, transit = null, board3d = null, inkBoardBox = null;
  let effect = null, stopTick = null;
  let opening = null, openingSurface = canvas, generation = 0, starting = earlyCover;
  // Insert both fixed surfaces in the initial layout. Appending a second
  // canvas mid-gesture invalidates WebKit's composited cover and header.
  if (gpuModule) {
    openingSurface = document.createElement('canvas');
    openingSurface.className = 'opening-surface';
    openingSurface.setAttribute('aria-hidden', 'true');
    canvas.after(openingSurface);
  }
  let requestChapters;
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
  let drift = 0, lastOrbitP = 0, orbitRest = 0;
  let time = 7, ptrX = innerWidth * 0.62, ptrY = innerHeight * 0.4, tx = ptrX, ty = ptrY, ptrOn = 0, ptrTarget = 0;

  // On WebKit, COMPLETION_STATUS_KHR can be true several seconds
  // before the driver finishes compiling the first draw of the site.
  // Keep native scrolling available while that pipeline warms up.
  function primeWebKit(vertex, fragment, jobs) {
    return new Promise(resolve => {
      let worker;
      const finish = event => {
        canvas.removeEventListener('webglcontextlost', finish);
        clearTimeout(timer);
        worker?.terminate();
        resolve(event?.data === true);
      };
      const timer = setTimeout(finish, !vertex ? 2500 : jobs ? 30000 : 10000);
      canvas.addEventListener('webglcontextlost', finish);
      try {
        const src = import.meta.resolve?.('./prime-worker.js') ?? new URL('./prime-worker.js', import.meta.url);
        worker = new Worker(src);
        worker.onmessage = worker.onerror = finish;
        worker.postMessage({ vertex, fragment, jobs });
      } catch { finish(); }
    });
  }

  // ---- program ------------------------------------------------------------------------------
  async function compile(restored = false) {
    const current = ++generation;
    const stale = () => current !== generation || gl.isContextLost();
    // WebKit serializes WebGL draws with Metal compilation even when
    // compilation runs in a worker. WebGPU has an independent queue.
    if (gpuModule && !restored) {
      const gpu = await gpuModule;
      if (stale()) return false;
      if (gpu) {
        const lost = async error => {
          if (stale()) return;
          console.warn('Switching the opening to WebGL.', error);
          clearOpening();
          const first = await openingModule;
          if (!stale() && first) opening = first.prepareOpening(gl);
        };
        try {
          const renderer = await gpu.createGPUOpening(openingSurface, lost);
          if (stale()) { renderer?.dispose(); return false; }
          if (renderer) {
            opening = renderer;
            document.dispatchEvent(new Event('opening:ready'));
            // Let Metal finish the first shot before starting the much
            // larger WebGL worker batch on the same cold compiler.
            await renderer.compiled;
            if (stale()) return false;
          }
        } catch (error) { console.warn('Using the WebGL opening.', error); }
      }
    }
    if (!opening) {
      if (openingSurface !== canvas) {
        openingSurface.remove();
        openingSurface = canvas;
      }
      const first = await openingModule;
      if (stale() || !first) return false;
      if (earlyCover && canPrime && !restored) {
        // Older WebKit still has a worker WebGL context. Give it only
        // the draws needed for the opening before the first scroll.
        await primeWebKit(null, null, first.openingPipelines());
        if (stale()) return false;
      }
      opening = first.prepareOpening(gl);
    }
    const sources = await modules;
    if (!sources || stale()) return false;
    // WebGL shares a queue with the opening and must wait until it ends.
    // WebGPU can compile ahead during playback, but the worker competes
    // for CPU during a cold flick. Let that gesture settle first.
    if (earlyCover && !restored && hosts.size && document.body.dataset.page === 'home' &&
        (openingSurface === canvas || performance.now() - lastRush < 160)) {
      await new Promise(resolve => { requestChapters = resolve; });
      requestChapters = null;
      if (stale()) return false;
    }
    const [{ VERTEX, fragment }, { createTransit }, { createBoard3D }] = sources;
    const source = fragment(quality);
    let primed = false;
    if (!restored && canPrime) {
      const jobs = openingSurface !== canvas ? await import('./prime-jobs.js').then(m => m.collectPrimeJobs()).catch(() => null) : null;
      if (stale()) return false;
      primed = await primeWebKit(VERTEX, source, jobs || undefined);
      if (stale() || ready) return false;
    }
    return new Promise(resolve => {
      const ext = gl.getExtension('KHR_parallel_shader_compile');
      const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      const vs = make(gl.VERTEX_SHADER, VERTEX);
      const fs = make(gl.FRAGMENT_SHADER, source);
      const p = gl.createProgram();
      gl.attachShader(p, vs);
      gl.attachShader(p, fs);
      gl.linkProgram(p);
      const check = () => {
        if (stale()) return resolve(false);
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
        gl.uniform1i(U.uPlate, 7);
        gl.uniform1i(U.uB3, 11);
        gl.uniform1i(U.uB3Mask, 12);
        // (Outdoors → Photography: the window's field and the lens's discs, bound by transit.js while it draws.)
        gl.uniform1i(U.uLensField, 14);
        gl.uniform1i(U.uLensAcc, 15);
        // Use the same target as the worker for the first Metal draw.
        // Never clear the visible WebGL opening with a trial pixel.
        if (openingSurface !== canvas || !openingState) {
          gl.viewport(0, 0, 1, 1);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        transit = createTransit(gl, { renderWorld, renderPane, coarse, board3d: () => board3d, restored, primed });
        ready = true;
        // Chess uses the live board for playback and link navigation.
        board3d = createBoard3D(gl, { coarse });
        // Adding five sticky chapters involves layout and repaint. A
        // playing cover has its own canvas and needs none of that work.
        function reveal() {
          if (!ready || stale()) return;
          if (openingSurface !== canvas && openingState && performance.now() - lastMove < 160) {
            requestAnimationFrame(reveal);
            return;
          }
          root.classList.add('gl');
        }
        requestAnimationFrame(reveal);
        resolve(true);
      };
      check();
    });
  }

  function clearOpening() {
    starting = false;
    requestChapters?.();
    opening?.dispose();
    openingSurface.classList.remove('is-opening');
    if (openingSurface !== canvas) openingSurface.remove();
    openingSurface = canvas;
    opening = openingState = still = null;
    document.dispatchEvent(new Event('opening:ready'));
  }

  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    generation++;
    ready = false;
    effect?.abort?.();
    transit?.dispose();
    transit = null;
    board3d?.dispose();
    board3d = null;
    root.classList.remove('gl');
    clearOpening();
  });
  canvas.addEventListener('webglcontextrestored', () => { compile(true); });

  // ---- input ---------------------------------------------------------------------------------
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    tx = e.clientX; ty = e.clientY; ptrTarget = 1;
  }, { passive: true });
  document.addEventListener('pointerleave', () => { ptrTarget = 0; });
  addEventListener('blur', () => { ptrTarget = 0; });

  // ---- drawing --------------------------------------------------------------------------------
  function resize(opening, wetGlass, mountains, supernova = false) {
    const w = vpW, h = vpH;
    const density = Math.min(devicePixelRatio || 1, w < 900 ? 1.25 : 1.5);
    let d = density * scale;
    // One framebuffer budget from the first plot to the last reflection.
    // Changing resolution mid-flight can stall the close-up on Retina.
    if (opening)
      d = Math.min(Math.max(1,density),Math.sqrt(OPENING_PX/Math.max(1,w*h)));
    // A click's transition is all motion: on big screens it draws at no more than about 6 megapixels.
    if (effect) d = Math.min(d, Math.sqrt(EFFECT_PX / Math.max(1, w * h)));
    if (wetGlass || mountains) {
      // Scattering in the valley is evaluated on every terrain ray.
      // Trim only excess supersampling on this flight. Keep at least
      // the native grid where it already fits the wet-glass budget.
      const area = Math.max(1, w * h);
      let budget = area > 2.5e6 ? DEW_PX_BIG : DEW_PX;
      // The two skies, shock fronts and scattering overlap at the start.
      // Reserve their headroom up front instead of repeatedly resizing
      // after missed frames. Restore the finer grid as the dust clears.
      if (wetGlass && !effect) budget = supernova ? SUPERNOVA_PX : DEW_PX_BIG;
      if (mountains) budget = Math.min(budget, Math.max(area, DEW_PX_BIG));
      d = Math.min(d, Math.sqrt(budget / area));
    }
    const surface = opening ? openingSurface : canvas;
    const width = Math.max(1, Math.round(w * d)), height = Math.max(1, Math.round(h * d));
    if (w === cssW && h === cssH && d === dpr && surface.width === width && surface.height === height) return;
    still = null;
    cssW = w; cssH = h; dpr = d;
    surface.width = width;
    surface.height = height;
  }

  const easel = new Float32Array(EASEL_WORDS * 4);
  const empty = new Float32Array(4);
  function skyBounds(sky) {
    gl.uniform4fv(U.uSkyCopy,sky?.copy ?? empty);
    gl.uniform4fv(U.uSkyStar,sky?.star ?? empty);
  }
  // s.clip, where given, is the part of the region to show (a held seam scrolling in or out).
  function clipRegion(s) {
    const [cx, cy, cw, ch] = s.clip || s.region;
    const X0 = Math.max(0, Math.floor(cx * dpr)), Y1 = Math.min(canvas.height, Math.ceil((cy + ch) * dpr));
    const X1 = Math.min(canvas.width, Math.ceil((cx + cw) * dpr)), Y0 = Math.max(0, Math.floor(cy * dpr));
    if (X1 <= X0 || Y1 <= Y0) return false;
    gl.scissor(X0, canvas.height - Y1, X1 - X0, Y1 - Y0);
    return true;
  }
  // Same projection and scissor as the bands on either side. The
  // terrain and the easel both read the same signed progress P.
  function drawPeaks(s, { p, U }) {
    if (!clipRegion(s)) return false;
    const [x, y, w, h] = s.region, P = transitP(s.p), c = s.card;
    gl.useProgram(p);
    gl.uniform2f(U.uView, cssW, cssH);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uDpr, dpr);
    gl.uniform4f(U.uRegion, x, y, w, h);
    gl.uniform1f(U.uH, P);
    gl.uniform1f(U.uVel, s.vel ?? 0);
    gl.uniform1f(U.uTime, time);
    gl.uniform1f(U.uNight, lastNight);
    gl.uniform2f(U.uPointer, ptrX, ptrY);
    gl.uniform1f(U.uPtrOn, ptrOn);
    gl.uniform4fv(U.uGlass, s.glass || empty);
    gl.uniform1f(U.uPlateOn, transit.bindPlate() ? 1 : 0);
    gl.uniform1f(U.uRelief, s.terrainReady ? 1 : 0);
    gl.uniform4fv(U.uCard, c || empty);
    if (c && P <= EASEL.close + .001) gl.uniform4fv(U.uEasel, easelPose(w, h, c, P, easel));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }
  function draw(s) {
    if (!clipRegion(s)) return false;
    const [x, y, w, h] = s.region;
    const paused = motion.paused;
    gl.uniform1i(U.uMode, s.mode);
    if (s.a === STYLE_ID.folio || s.b === STYLE_ID.folio) {
      gl.uniform4fv(U.uGlass, s.glass || empty);
      const measured = s.b !== STYLE_ID.folio && s.glass && transit?.bindHeight();
      gl.uniform1f(U.uRelief, measured ? 1 : 0);
    }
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
    gl.uniform4f(U.uCard, c ? c[0] : 0, c ? c[1] : 0, c ? c[2] : 0, c ? c[3] : 0);
    gl.uniform1f(U.uCardR, s.cardR ?? 24);
    // (The text over a darkroom, which its motes leave clear: glsl/darkroom.js drKeep.)
    const k = s.keep;
    gl.uniform4f(U.uKeep, k ? k[0] : 0, k ? k[1] : 0, k ? k[2] : 0, k ? k[3] : 0);
    // A Chess link uses the live board image and a mask of its pieces.
    const bb = s.b3box;
    gl.uniform4f(U.uB3Box, bb ? bb[0] : 0, bb ? bb[1] : 0, bb ? bb[2] : 1, bb ? bb[3] : 1);
    gl.uniform1f(U.uB3On, s.b3on ? 1 : 0);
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
    if (s.a === STYLE_ID.cosmos || s.b === STYLE_ID.cosmos || s.mode === 7) skyBounds(s.sky);
    if (s.storm) {
      gl.uniform4fv(U.uRiver, s.river ?? empty);
      gl.uniform4fv(U.uStorm, s.storm.wave);
      gl.uniform4fv(U.uFormation, s.storm.formation);
      const { centre, size, dock } = s.storm.pose;
      gl.uniform4f(U.uFieldView, centre[0], centre[1], size, dock);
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
    gl.uniform4fv(U.uGlass, empty);
    gl.uniform1f(U.uVel, motion.paused ? 0 : (vel ?? 0));
    gl.uniform4f(U.uCard, 0, 0, 0, 0);
    gl.uniform4f(U.uKeep, 0, 0, 0, 0);
    gl.uniform1f(U.uCardMix, 0);
    if (style === STYLE_ID.cosmos) skyBounds();
    gl.uniform1f(U.uPlateOn, transit?.bindPlate() ? 1 : 0);
    // (noDrops: Science → Racing's sky, { P, gone }: its progress, and which giants have ended.)
    const sky = !!noDrops;
    if (sky) { gl.uniform1f(U.uNoDrops, 1); gl.uniform1f(U.uSkyP, noDrops.P + 10); gl.uniform1i(U.uGone, noDrops.gone); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (sky) { gl.uniform1f(U.uNoDrops, 0); gl.uniform1f(U.uSkyP, 0); gl.uniform1i(U.uGone, 0); }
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

  let openingState = null, still = null, lastNight, lastMove = -Infinity, lastRush = -Infinity;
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
    if (gl.isContextLost() || root.classList.contains('no-gl')) return;
    // The opening fills the viewport and has its own depth and colour
    // attachments. Keep its frame and scroll clock through scene startup.
    const plot = !effect && !paused && states[0]?.opening && states[0];
    if (requestChapters && (!plot || opening?.unavailable() ||
        (openingSurface !== canvas && performance.now() - lastMove >= 160))) requestChapters();
    if (plot && opening?.ready()) {
      resize(true, false, false);
      const now = performance.now(), night = root.dataset.theme === 'dark' ? 1 : 0;
      transit?.sweep(now);
      if (plot === still && night === lastNight) return;
      if (plot.opening.phase !== openingState?.p) {
        // Normal playback takes at least 12 s. A reverse or a forward
        // sweep faster than 8 s gets priority over background compilation.
        const step = plot.opening.phase - (openingState?.p ?? 0);
        if (step < 0 || step > dt / 8) lastRush = now;
        lastMove = now;
      }
      const view={ now, night, vpW: cssW, vpH: cssH };
      exposeCity(opening,openingSurface,plot.opening.print,view);
      if (opening.draw(plot, view)) {
        still = plot;
        lastNight = night;
        if (!openingState) openingSurface.classList.add('is-opening');
        openingState = { active: true, p: plot.opening.phase, frame: plot.opening.frame, paper: plot.opening.paper };
        drewLast = true;
        return;
      }
    }
    // Direct links may bypass the entire landing. A stop change needs
    // only the train updated, leaving the page and other bands in flow.
    if (!effect && !paused && states[0]?.print && opening?.ready() &&
        (opening.riverReady?.() ?? true)) {
      if(openingSurface!==canvas || !cssW)resize(true,false,false);
      exposeCity(opening,openingSurface,states[0].print,{now:performance.now()});
    }
    if (openingState) {
      openingSurface.classList.remove('is-opening');
      openingState = still = null;
    }
    if (!ready) return;
    opening?.sweep(performance.now());
    const seam = !effect && states.find(s => s.mode === 6 && s.p > 0 && s.p < 1 &&
      (s.a === STYLE_ID.glass || s.b === STYLE_ID.glass));
    const wetGlass = effect ? effect.racing : seam?.a === STYLE_ID.cosmos && seam.b === STYLE_ID.glass;
    const mountains = seam?.a === STYLE_ID.glass && seam.b === STYLE_ID.folio;
    resize(false, wetGlass, mountains, wetGlass && !effect && transitP(seam.p) < .38);
    const front = effect?.front ? effect.state() : null;
    const behind = !front && effect?.behind ? effect.state() : null;
    // (A reveal under the page it uncovers keeps clear the text that page's host keeps: the host draws
    // the same room once the reveal ends, so it lands on that room mote for mote. glsl/darkroom.js drKeep.)
    if (behind && !behind.keep) behind.keep = keepOf(states, behind.a);
    const list = front ? [front] : behind ? [behind] : states;
    // The printed cover and fallback paper have no time input. The cover reuses
    // their poses until a scroll or measurement. Keep running the hosts,
    // touch tour and cleanup while retaining the last presented frame.
    const hero = !effect && list.length === 1 && list[0].mode === 7 ? list[0] : null;
    const night = root.dataset.theme === 'dark' ? 1 : 0;
    if (night !== lastNight) { still = null; lastNight = night; }
    const reusable = hero && !hero.opening;
    if (reusable && still === hero) {
      transit.sweep(performance.now());
      adapt(dt, false);
      return;
    }
    still = null;
    if (!list.length) {
      if (drewLast) { gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); drewLast = false; }
      return;
    }
    gl.useProgram(program);
    // Both passes use the same viewing angle. On reversal, blend back to
    // the baked launch positions before the first fragments reassemble.
    const orbit = list.find(s => s.mode === 6 && s.a === STYLE_ID.cosmos && s.b === STYLE_ID.glass);
    const orbitP = orbit ? transitP(orbit.p) : 0;
    // Let the scroll clock own motion while scrolling. Ease into the
    // idle drift after a short hold and retain that angle on resuming.
    orbitRest = !paused && orbitP === lastOrbitP ? orbitRest + dt : 0;
    lastOrbitP = orbitP;
    drift = orbitDrift(drift, orbitP, dt * smoothstep((orbitRest - .05) / .16));
    const orbitPhase = drift * smoothstep((orbitP - .63) / .07);
    gl.uniform1f(U.uOrbitPhase, orbitPhase);
    gl.uniform1f(U.uTime, time);
    gl.uniform1f(U.uNight, night);
    gl.uniform2f(U.uPointer, ptrX, ptrY);
    gl.uniform1f(U.uPtrOn, ptrOn);
    gl.uniform2f(U.uView, cssW, cssH);
    // Transits first refresh their snapshots off screen. With reduced motion the
    // seams stay the plain, still ones.
    const now = performance.now();
    const info = transit && !paused ? { scale, now, time, orbitPhase, night, vpW: cssW, vpH: cssH, ptr: { x: ptrX, y: ptrY, on: ptrOn } } : null;
    if (info) {
      transit.inkBoard(inkBoardBox, cssW, cssH);
      transit.prepareChessMask(cssW, cssH);
      if(list.some(s=>s.a===STYLE_ID.folio||s.b===STYLE_ID.folio))
        transit.preparePhotography(now,!mountains&&!effect);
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
    if (board3d) {
      for (const s of list) {
        if (s.board) s.boardOk = board3d.render(s.board.rect, s.board.pos);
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
    for (const s of list) {
      const drew = s.transit ? transit.draw(s, info, drawGround, restoreMain) : draw(s);
      if (reusable && drew) still = hero;
      if (drew && s.units) { transit.drawEffect(s, info); restoreMain(); }
      if (drew && s.boardOk && (s.board.alpha ?? 1) > 0) boards.push(s);
      drewLast = drew || drewLast;
    }
    // Chess's board is the band's content, as its card was: over every world, a seam's strip too (with motion
    // paused, the seam into Chess straddles the band's top, where the board is), and not cut to the band's
    // world (that strip's half is not the band's region, though the board's box is in the band).
    if (boards.length) {
      gl.disable(gl.SCISSOR_TEST);
      for (const s of boards) { board3d.blit(s.board.rect, dpr, canvas.height, s.board.alpha ?? 1); restoreMain(); }
      gl.enable(gl.SCISSOR_TEST);
    }
    adapt(dt, list.some(s => (s.a === 2 && (s.mode === 2 || s.mode === 3)) || (s.b === 2 && s.mode === 6)));
  }

  const drawGround = (s, peaks) => {
    if (peaks) return drawPeaks(s, peaks);
    gl.useProgram(program);
    return draw(s);
  };
  const restoreMain = () => gl.useProgram(program);

  // Dynamic resolution: drop the buffer scale when frames run long, recover when they are quick.
  function adapt(dt, racing) {
    const late = .0205, quick = .0178;
    if (dt > late) { slow++; fast = 0; } else if (dt < quick) { fast++; slow = Math.max(0, slow - 1); }
    // Frames just over budget miss every other vsync: no run of slow frames, but half of them late.
    // Their share over the last fifty or so counts too.
    slowShare += ((dt > late ? 1 : 0) - slowShare) * 0.02;
    const behind = slow > 24 || slowShare > 0.15;
    // Drop only fine fractures and secondary glints before reducing principal ice quality.
    if (behind && racing && iceDetail > 0) { iceDetail = 0; slow = 0; slowShare = 0; }
    else if (behind && scale > .5) {
      scale = Math.max(.5, scale - .15);
      slow = 0; slowShare = 0;
    }
    // A 30 Hz display or browser power policy also produces long frames. Keep the
    // prepared scene alive at the minimum scale until the browser schedules it faster.
    // Quick again for a while: the resolution back first, then the fine detail.
    if (fast > 300 && scale < 1) {
      scale = Math.min(1, scale + .1);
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
  function sleepIfIdle() {
    if (!hosts.size && !effect && stopTick) {
      requestChapters?.();
      stopTick();
      stopTick = null;
    }
  }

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
        // Chess links use the board in its starting position.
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
    loadingStatus: () => ready && transit && root.classList.contains('gl') && !gl.isContextLost() &&
      (document.body.dataset.page !== 'home' || opening?.ready() || opening?.unavailable())
      ? transit.loadingStatus(vpW, vpH, document.body.dataset.page === 'home')
      : { stage: 'light', ready: false, failed: root.classList.contains('no-gl') },
    add(host) { hosts.add(host); wake(); return () => { hosts.delete(host); sleepIfIdle(); }; },
    open,
    requestChapters: () => requestChapters?.(),
    openingSurface: () => openingSurface,
    riverReady: () => opening?.riverReady?.() ?? true,
    openingStarting: () => starting && !opening?.ready() && !opening?.unavailable(),
    openingReady: () => !!opening?.ready() && !root.classList.contains('no-gl'),
    openingFailed: () => root.classList.contains('no-gl') || !!opening?.unavailable(),
    chapterReady: style => root.classList.contains('no-gl') || !!transit?.chapterReady(style, vpW, vpH),
    openingState: () => openingState,
    cosmosState: () => transit?.cosmosState(),
    iceReady: () => !!transit?.iceReady(vpW,vpH),
    iceClickReady: () => !!transit?.iceClickReady(vpW,vpH),
    iceStats: () => ({ ...transit?.iceStats(vpW,vpH), renderScale: scale, detail: iceDetail, fallback: !ready }),
    get pointer() { return { x: ptrX, y: ptrY, on: ptrOn }; },
    // Whether Chess's board is drawn by the scene (its tile then gives way to it).
    boardDrawn: () => !!board3d?.drawn,
    // Keep Chess link masks registered to the live board in CSS pixels.
    setInkBoard(box) {
      inkBoardBox = box;
      transit?.inkBoard(box, vpW, vpH);
      still = null;
    },
  };
  // Submit the small opening programs while the homepage is mounting.
  api.compiled = document.body.dataset.page === 'home' ? compile()
    : new Promise(r => requestAnimationFrame(() => setTimeout(() => compile().then(r), 0)));
  return api;
}
