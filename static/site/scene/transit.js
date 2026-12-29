// Transits: four seams of the homepage, where one world comes apart into small pieces that fly,
// flow and settle into the next. The scene (scene.js) hands over each seam it would draw; for the
// pairs below, this draws instead:
//
//   1. snapshots: the two worlds over the seam's region, rendered by the scene's own shader into
//      half-resolution textures (one of the two refreshed each frame);
//   2. the ground (mode 8 of the scene's shader, glsl/transit.js): each point's live world while it
//      is at rest, and what shows through while its piece is away;
//   3. the units (glsl/units.js), instanced: one or two draw calls per seam, each unit placed by
//      the seam's progress and its own seed alone, so scrolling back un-builds it (a click into
//      Science draws its cubes the same way, over its cover: prepareEffect, drawEffect);
//   Racing reads a worker-prepared condensation plan (dew-plan.js); no time-integrated state.
//
// Only seams on screen do any work, and only rows of units that can be in flight are drawn. The
// grids coarsen on touch screens and when the scene's resolution has dropped; reduced motion keeps
// the scene's plain seams.
import { createWarmupTarget } from './opening.js';
import { compilePrograms, later } from './programs.js';
import { createVortex, VORTEX_JOBS } from './vortex.js';
import { IGNITION, WIND_END } from './vortex-plan.js';
import { createDewResources } from './dew-resources.js';
import { createTerrainResources } from './terrain-resources.js';
import { makeLead } from './lead-plan.js';
import { EXPOSE } from './afterimage-plan.js';
import { createAfterimage, AFTERIMAGE_JOBS } from './afterimage.js';
import { createLens } from './lens-resources.js';
import { LENS } from './lens-plan.js';
import { UNIT_PROGRAMS } from './glsl/units.js';
import { PEAKS_JOB } from './glsl/index.js';
import { transitP, carveMaze, vortexPlan, vortexPlanTexels } from '../lerp.js';
import { SPOTS, CLICK, SKY, SN, NOVAE, WORLDS, STARDUST, ICE_SPRAY } from './dew-config.js';

// Upper style id - lower style id (scene.js STYLE_ID) → the seam, each told apart by its process.
// plan: its choreography is worked out ahead in lerp.js (PLANS below) and read from unit 5. mips: the
// lower world's snapshot is mipmapped, to be read blurred; mipsA: the upper world's too. live: both
// worlds are drawn live where they show, so no snapshots are kept.
const KINDS = {
  '0-3': { id: 'cubes', units: ['cubes:back', 'flow', 'cubes:front'], plan: true, mips: true },   // About Me → Science: a vortex
  '3-2': { id: 'dew', units: ['embers', 'currents', 'stardust', 'streams', 'motes', 'trails', 'fieldlines', 'worlds', 'shards', 'ringDust', 'meets'], mipsA: true },   // Racing draws its destination live. Only the Science sky is sampled.
  '2-4': { id: 'peaks', units: [], live: true },                     // Racing → Outdoors: paint into the White Mountains into art glass
  '4-5': { id: 'lens', units: ['lensDiscs'], live: true },           // Outdoors → Photography: Sidereal with a thin-lens fallback
};
// Cell sizes in CSS px (fine pointer, touch).
const CELL = { cubes: [18, 22], streaks: [26, 36], flow: [30, 44], clickCubes: [13, 17], clickStreaks: [20, 24], glitter: [7, 11] };
const FLY = 420;   // how far, CSS px, a unit can stray from its row
// Outdoors' layers of sheets (glsl/flight.js layerGrid): [cols, rows] of layer k.
const SHEET_LAYERS = 3;
const SETTLE_MS = 4000;   // after a restored context, how long a seam waits for its programs before it latches plain
function layerGrid(k, w, h) {
  const rows = Math.max(3, Math.floor(h / (112 + 26 * k) + 0.5));
  return [Math.max(3, Math.floor(w / ((h / rows) * 0.9) + 0.5)), rows];
}

export function createTransit(gl, { renderWorld, renderPane, coarse, board3d, restored = false, primed = false }) {
  // When this transit replaces one lost with its context (scene.js), and from when: see prepare.
  const born = performance.now();
  const dew = createDewResources(gl, coarse);
  const terrain = createTerrainResources(gl, coarse);
  // Where Racing's card sits during its hold (home.js measures it and says so): its fragments' field
  // lines end there. Read from the page too, in case that was said before this was listening.
  function prepareHolds(w, h, card) {
    dew.request(w, h, card);
    terrain.request(w, h);
    if (!lensPending) ahead(20);
  }
  const updateCard = e => {
    // A reserved scrollbar can put the canvas in a narrower content box
    // than the root. Use its painted size for both the worker and playback
    // so measuring the card never cancels the plan currently being drawn.
    if (Array.isArray(e.detail)) prepareHolds(gl.canvas.clientWidth, gl.canvas.clientHeight, e.detail);
  };
  document.addEventListener('dew:card', updateCard);
  const heldCard = () => {
    const card = document.querySelector('.seam-wrap > .band--racing .r-band-race'), band = card?.closest('.band--racing');
    if (!card) return undefined;
    const cr = card.getBoundingClientRect(), br = band.getBoundingClientRect();
    return [cr.left, cr.top - br.top, cr.width, cr.height];
  };
  const programs = {};
  const afterimage = createAfterimage(gl, programs, renderPane, coarse, terrain);
  const vortex = createVortex(gl, programs, coarse);
  const snaps = new Map();
  const scratch = createWarmupTarget(gl);

  // ---- programs, compiled off the main thread where the driver allows ------------------------------
  function endWarmup() {
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.enable(gl.SCISSOR_TEST);
    gl.activeTexture(gl.TEXTURE0);
  }
  // Background compilation can finish while the visitor is looking at a
  // stationary frame. Keep all of its trial draws on a private surface.
  function warm({ p, U }, def) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, scratch.buffer);
    gl.disable(gl.SCISSOR_TEST);
    gl.viewport(0, 0, 1, 1);
    gl.useProgram(p);
    gl.uniform4f(U.uGrid ?? U.uGrid2, 1, 1, 1, 1);
    if (U.uGrid2) gl.uniform4f(U.uGrid2, 1, 1, 1, 1);
    gl.uniform4f(U.uRegion, 0, 0, 1, 1);
    gl.uniform2f(U.uView, 1, 1);
    if (def.blend !== 'opaque') { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, def.blend === 'add' ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA); }
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, 1);
    endWarmup();
  }
  const jobs = [
    ...VORTEX_JOBS,
    PEAKS_JOB,
    ...AFTERIMAGE_JOBS,
    ...Object.entries(UNIT_PROGRAMS).map(([name, def]) => ({ name, vs: def.vs, fs: def.fs, def })),
  ];
  let completed = 0;
  const stopCompiling = compilePrograms(gl, jobs, (name, prog) => {
    if (name === 'peaks' && prog) {
      const { p, U } = prog;
      gl.useProgram(p);
      gl.uniform1i(U.uTerrain, 4);
      gl.uniform1i(U.uReach, 5);
      gl.uniform1i(U.uTerrainDetail, 6);
      gl.uniform1i(U.uPlate, 7);
      gl.uniform1i(U.uClouds, 8);
      gl.uniform1f(U.uH, .2); // Warm the linen fallback before the terrain arrives.
      gl.uniform1f(U.uDpr, 1);
      gl.uniform2f(U.uRes, 1, 1);
      if (!primed && scratch) warm(prog, { blend: 'opaque' });
    }
    const def = UNIT_PROGRAMS[name];
    if (!primed && prog && def && scratch) warm(prog, def);
    programs[name] = prog;
    completed++;
  }, { stagger: primed });

  // The scene's own shader drawing into a snapshot is a new pipeline too: warm it the same way.
  later(() => {
    if (!scratch || gl.isContextLost()) return;
    renderWorld(0, scratch.buffer, 1, 1, [0, 0, 1, 1], 0);
    endWarmup();
  });

  const kindOf = s => KINDS[`${s.a}-${s.b}`] || null;
  const tiers = new Map();   // a seam's kind → how it is playing: { whole, seen } (prepare)
  function usable(K) {
    if (K.id === 'peaks') return !!programs.peaks;
    if (K.id === 'lens' && afterimage.ready()) return true;
    for (const u of K.units) if (!programs[u.split(':')[0]]) return false;
    return true;
  }

  // ---- snapshots ------------------------------------------------------------------------------------
  function texture(w, h, internal, format, type) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return t;
  }
  function target(tex) {
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return fb;
  }
  function dropSnap(snap) {
    snap.tex.forEach(t => gl.deleteTexture(t));
    if (snap.ink) gl.deleteTexture(snap.ink);
    snap.fb.forEach(f => gl.deleteFramebuffer(f));
    if (snap.gas) { gl.deleteTexture(snap.gas.t); gl.deleteFramebuffer(snap.gas.fb); }
  }
  // The second sampler is free during Gravity. Pack only the occupied
  // pixels of the outgoing type and replace them when the layout changes.
  function bindInk(snap, ink) {
    gl.activeTexture(gl.TEXTURE1);
    if (!snap.ink) snap.ink = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, snap.ink);
    if (ink !== snap.print) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1024, ink.data.length/4096, 0, gl.RGBA, gl.FLOAT, ink.data);
      snap.print = ink;
    }
    gl.activeTexture(gl.TEXTURE0);
  }
  // Racing's lit gas (glsl/dew.js dewGasField): soft, so drawn at a fraction of the screen's resolution
  // each frame it changes, into its own texture, for the ground to sample (on unit 3). Once the galaxies
  // have all fallen into their worlds (WORLDS.still) it no longer changes, and is drawn once and kept.
  // Until then they turn on the clock too: at rest it is drawn again at 30 Hz. A click's (still, as the
  // plan has it) is drawn once.
  const gasOn = P => P > -0.196 && P < 1.0;
  function gasPass(snap, s, w, h, P, time = null) {
    // Limit the soft gas atlas on a wide canvas. Cores, ejecta, ring
    // particles and all solid silhouettes still draw at scene resolution.
    const base = w * h > 2.5e6 ? 0.32 : w * h > 0.6e6 ? 0.6 : 0.75;
    // The fine, folded shock fronts need more samples than the
    // diffuse gas. Keep this size fixed so scrubbing never reallocates.
    const sc = time === null ? base : Math.min(.86, Math.sqrt(4.8e5/(w*h)));
    const tw = Math.max(1, Math.round(w * sc)), th = Math.max(1, Math.round(h * sc));
    if (!snap.gas || snap.gas.tw !== tw || snap.gas.th !== th) {
      if (snap.gas) { gl.deleteTexture(snap.gas.t); gl.deleteFramebuffer(snap.gas.fb); }
      const t = texture(tw, th, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
      snap.gas = { t, fb: target(t), tw, th };
    }
    // Shock fronts must travel with the flash even on a fast seek or reversal.
    // The field is a function of progress only, including before it freezes.
    const click = time === null, at = click ? P : Math.min(P, WORLDS.still);
    if (snap.gas.at === at && (click || at >= WORLDS.still || time === snap.gas.time || Math.abs(time - snap.gas.time) < 0.032)) return;
    snap.gas.at = at;
    snap.gas.time = time;
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
    renderPane({ ...s, mode: 9, h: (at + 0.2) / 1.4, e: click ? 1 : 0, clip: null }, snap.gas.fb, tw, th);
  }
  // Science's sky as the scroll photographs it: its small stars stay (only a click condenses them), the
  // giants that have ended do not come back.
  const skyAt = (P, w, h) => ({ P: Math.min(P, SKY.c0 - 0.025), gone: P > SN.end ? dew.stats(w, h)?.gone ?? 0 : 0 });
  function snapFor(K, w, h) {
    let snap = snaps.get(K.id);
    if (snap && (snap.w !== w || snap.h !== h)) { dropSnap(snap); snap = null; }
    if (!snap) {
      const tex = Array.from({ length: K.id === 'dew' ? 1 : 2 }, () => texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE));
      // The world below read blurred, from its mipmaps (glsl/flight.js vortexBlur).
      for (const [i, on] of [[1, K.mips], [0, K.mipsA]]) {
        if (!on) continue;
        gl.bindTexture(gl.TEXTURE_2D, tex[i]);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.bindTexture(gl.TEXTURE_2D, null);
      }
      snap = { w, h, tex, fb: tex.map(target), fresh: true, flip: 0, used: 0, mips: !!K.mips, mipsA: !!K.mipsA };
      snaps.set(K.id, snap);
    }
    return snap;
  }

  // ---- instanced unit grids -----------------------------------------------------------------------
  function grid(name, w, h, f) {
    const coarsen = f.scale < 0.8 ? 1.35 : 1;
    const cell = CELL[name][coarse ? 1 : 0] * coarsen;
    const cols = Math.max(1, Math.round(w / cell)), rows = Math.max(1, Math.round(h / cell));
    return [cols, rows, w / cols, h / rows];
  }
  // The rows near the screen, as [first instance, count] (a held seam's region is the screen).
  function span(g, s, f) {
    const [cols, rows, , ch] = g;
    let [from, to] = [0, rows];
    const y = s.region[1];
    from = Math.max(from, Math.floor((-y - FLY) / ch));
    to = Math.min(to, Math.ceil((f.vpH - y + FLY) / ch));
    return to > from ? [from * cols, (to - from) * cols] : [0, 0];
  }

  // A maze for a click (opens.js): carved by depth-first backtracking from the click's cell, one
  // texel per cell, nearest-sampled: visit order in r, g (16 bits) and the side entered from in b.
  const MCELL = 34;
  let maze = null;
  function mazeTexture(O, w, h) {
    const cols = Math.ceil(w / MCELL), rows = Math.ceil(h / MCELL);
    const start = [Math.min(cols - 1, Math.max(0, Math.floor(O[0] / MCELL))), Math.min(rows - 1, Math.max(0, Math.floor(O[1] / MCELL)))];
    const key = `${cols} ${rows} ${start}`;
    if (maze?.key === key) return maze.t;
    const { order, from } = carveMaze(cols, rows, start, cols * 131 + rows * 17 + start[0] * 7 + start[1]);
    const data = new Uint8Array(cols * rows * 4);
    const n = Math.max(1, cols * rows - 1);
    for (let i = 0; i < cols * rows; i++) {
      const v = Math.round(order[i] / n * 65535);
      data.set([v >> 8, v & 255, from[i], 255], i * 4);
    }
    if (maze) gl.deleteTexture(maze.t);
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    maze = { key, t };
    return t;
  }

  // A click into Outdoors: when its lead reaches each joint of the window's came (lead-plan.js), once
  // per click (from the plate, once it is in; until then the cover spreads straight out).
  let lead = null;
  function leadTexture(O, far, w, h) {
    const plate = terrain.plateData();
    if (!plate) return null;
    const key = `${Math.round(O[0])} ${Math.round(O[1])} ${Math.round(w)} ${Math.round(h)}`;
    if (lead?.key === key) return lead.t;
    const p = makeLead(plate.km, plate.n, O, far, w, h);
    if (lead) gl.deleteTexture(lead.t);
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, p.w, p.h, 0, gl.RGBA, gl.FLOAT, p.data);
    for (const q of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, q, gl.NEAREST);
    for (const q of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, q, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    lead = { key, t };
    return t;
  }

  // Plans: a seam's choreography worked out ahead in lerp.js, as float texels its shaders read from
  // uReach. Each kind's entry gives, for the screen (w, h) and its cube grid g, a key and the texture
  // (width, height, data), made once per key. The vortex: a texel a cell (the cell its cube lands on,
  // when it leaves, when the cube bound for it lands). Racing owns its separate worker resources.
  const PLANS = {
    cubes: (w, h, g) => ({ key: `${g[0]} ${g[1]}`, make: () => ({ tw: g[0], th: g[1], plan: vortexPlan(g[0], g[1]) }) }),
  };
  const plans = new Map();
  function planTexture(kind, w, h, g) {
    const spec = PLANS[kind](w, h, g);
    const had = plans.get(kind);
    if (had?.key === spec.key) return had.t;
    const { tw, th, plan } = spec.make();
    const data = vortexPlanTexels(plan);
    if (had) gl.deleteTexture(had.t);
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, tw, th, 0, gl.RGBA, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    plans.set(kind, { key: spec.key, t, plan });
    return t;
  }
  // Made ahead, while the page is idle, for this screen, so the seams start without the work.
  later(() => {
    if (gl.isContextLost()) return;
    const w = gl.canvas.clientWidth, h = gl.canvas.clientHeight;
    planTexture('cubes', w, h, grid('cubes', w, h, { scale: 1 }));
    // Direct visits still need the click effects, but never fly over the
    // terrain. A later router return or motion resume measures the holds.
    const card = heldCard();
    if (card) prepareHolds(w, h, card);
    else if (!document.documentElement.classList.contains('motion-paused')) dew.clickReady(w, h);
  });

  // Fallback for Outdoors → Photography (glsl/lens.js): the lens's plan (lens-plan.js, from Outdoors' plate, built in
  // lens-worker.js) and the window's field, which the ground gathers through the aperture. Asked for
  // ahead, for this screen, once the plate has arrived.
  const lens = createLens(gl, { terrain, later, coarse });
  let lensPending = false;
  function ahead(tries) {
    lensPending = true;
    // (At the canvas's size, which is the seam's: scene.js vpW × vpH.)
    later(() => {
      if (!gl.isContextLost() && !lens.failed() && !lens.ready(gl.canvas.clientWidth, gl.canvas.clientHeight) && tries > 0)
        setTimeout(() => ahead(tries - 1), 500);
      else lensPending = false;
    });
  }
  // Photography's fallback lens uses a unique half-float target.
  // Even a trial draw can block WebKit for seconds. Give the normal
  // photographs until Outdoors to decode before warming this path.
  let lensQueued = false;
  function warmLens() {
    later(() => {
      if (!scratch || gl.isContextLost() || afterimage.ready() || lens.failed() || programs.lensDiscs === null) return;
      if (!programs.lensDiscs || AFTERIMAGE_JOBS.some(j => programs[j.name] === undefined)) { warmLens(); return; }
      const t = texture(2, 2, lens.tier ? gl.RGBA16F : gl.RGBA8, gl.RGBA, lens.tier ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE), fb = target(t);
      renderPane({ mode: 9, a: 4, b: 5, region: [0, 0, 1, 1], clip: null, h: 0, e: 0, vel: 0, lensTier: lens.tier + 1 }, fb, 2, 2);
      gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
      gl.useProgram(programs.lensDiscs.p);
      gl.disable(gl.SCISSOR_TEST);
      gl.enable(gl.BLEND);
      const out = scratch.buffer;
      for (const [into, b] of [[fb, gl.ONE], [out, gl.ONE], [out, gl.ONE_MINUS_SRC_COLOR], [out, gl.ONE_MINUS_SRC_ALPHA]]) {
        if (into === fb && !lens.tier) continue;
        gl.bindFramebuffer(gl.FRAMEBUFFER, into);
        gl.viewport(0, 0, 1, 1);
        gl.blendFunc(gl.ONE, b);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 1);
      }
      endWarmup();
      gl.deleteFramebuffer(fb);
      gl.deleteTexture(t);
    });
  }
  // The seam: the window's field when it is due, then the ground over it. The field is drawn while the
  // window shows (−0.13 < P < 0.86): every frame as the lens opens, every other frame after (or at once,
  // if the scroll has run on), and once for the night photograph (0.556–0.74), where it barely changes.
  const NIGHT = [LENS.close[1] - 0.006, LENS.reopen[0] + 0.005];
  // The discs (glsl/lens.js LENS_UNITS): one instanced draw, a quad per source in the plan; into the acc
  // (out 0, linear light), onto the canvas over the ground (out 1, as film, screened), or, once the window
  // is gone, laid over the room as they land on its motes (out 2, premultiplied).
  function drawDiscs(s, f, n, out) {
    const { p, U } = programs.lensDiscs;
    gl.useProgram(p);
    gl.uniform4f(U.uRegion, ...s.region);
    gl.uniform2f(U.uView, f.vpW, f.vpH);
    gl.uniform1f(U.uTime, f.time);
    gl.uniform2f(U.uPointer, f.ptr.x, f.ptr.y);
    gl.uniform1f(U.uPtrOn, f.ptr.on);
    gl.uniform1f(U.uH, s.p ?? 0);
    gl.uniform1i(U.uReach, 5);
    gl.uniform1f(U.uLnOut, out);
    const k = s.keep;
    gl.uniform4f(U.uKeep, k ? k[0] : 0, k ? k[1] : 0, k ? k[2] : 0, k ? k[3] : 0);
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, lens.texture()); gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.BLEND);
    if (out === 2) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    else if (out) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); else gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
    gl.disable(gl.BLEND);
  }
  function lensDraw(s, f, drawGround, restore) {
    const P = transitP(s.p ?? 0), tier = lens.tier + 1;
    let on = tier, fld = null;
    if (P > LENS.open[0] && P < LENS.fieldOff) {
      fld = lens.fieldTarget(gl.drawingBufferWidth, gl.drawingBufferHeight, f.now);
      if (!fld) on = 0;
      else {
        const night = P > NIGHT[0] && P < NIGHT[1];
        const due = !fld.ok || (night ? !(fld.P > NIGHT[0] && fld.P < NIGHT[1])
          : P < LENS.open[1] || ++fld.frame % 2 === 0 || Math.abs(fld.P - P) > 0.02);
        if (due) {
          // (Unit 14 is the field's own: not bound while it is drawn into.)
          gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
          renderPane({ ...s, mode: 9, h: s.p ?? 0, e: 0, vel: 0, clip: null, lensTier: tier }, fld.fb, fld.tw, fld.th);
          lens.finishField(P);
        }
      }
    }
    // The discs while the window shows: tier A sums them into the acc, which the ground adds before its
    // exposure; tier B (or an acc that will not build) screens them over the ground. Once the window is
    // gone (LENS.fieldOff) both lay them over the room, where they land on its motes and go (LENS.settle).
    const n = programs.lensDiscs ? lens.count() : 0;
    const discs = on > 0 && n > 0 && P > LENS.dark[0] && P < LENS.settle[1];
    const acc = discs && on === 2 && P < LENS.fieldOff ? lens.accTarget(gl.drawingBufferWidth, gl.drawingBufferHeight, f.now) : null;
    if (acc) {
      // (Unit 15 is the acc's own: not bound while it is drawn into.)
      gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, acc.fb);
      gl.viewport(0, 0, acc.tw, acc.th);
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      drawDiscs(s, f, n, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.enable(gl.SCISSOR_TEST);
      restore();
    }
    gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, on && fld ? fld.t : null);
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, acc ? acc.t : null); gl.activeTexture(gl.TEXTURE0);
    // The summits' pools, as they climb into the safelight (the room's, from LENS.rise).
    const pool = on && P > LENS.rise[0] && P < LENS.surface[0] ? lens.pools(P, s.region, f.vpW, f.vpH) : null;
    const drew = drawGround({ ...s, mode: 8, h: s.p ?? 0, iceReady: true, lensTier: on && acc ? 3 : on,
      baked: pool ? pool.tex : null, lensPool: pool ? pool.head : null });
    gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
    // (The units keep the ground's scissor: while the strip scrolls in or out, they stay in it.)
    if (drew && discs && !acc) { drawDiscs(s, f, n, P >= LENS.fieldOff ? 2 : 1); restore(); }
    return drew;
  }

  const inkB = { box: null, W: 0, H: 0, mask: null, key: '' };
  // (Away from the homepage, a click into Chess still builds the board: the tile's size, in the middle.)
  const inkBox = (W, H) => { if (inkB.box) return inkB.box; const w = Math.min(560, W * 0.86), h = w / 1.2; return [(W - w) / 2, (H - h) / 2, w, h]; };
  function prepareChessMask(W,H) {
    if (gl.isContextLost() || !W || !H) return;
    const b3 = board3d?.();
    if (b3?.ready()) {
      const box = inkBox(W, H), bw = inkB.box ? inkB.W : W, bh = inkB.box ? inkB.H : H;
      const key = `${box.map(Math.round).join(' ')} ${bw} ${bh}`;
      if (key !== inkB.key) { inkB.key = key; inkB.at = box; inkB.mask = b3.renderMask(box, bw, bh, 1024, Math.round(1024 * bh / bw)); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
    }
  }

  let frame = 0;
  // A click into Racing (glsl/dew.js dewClick draws the ground): before the frame, the plan bound and
  // the remnants' gas drawn (once a size, still: the click shows it grown); after it, the drops, the
  // shards and their lines on the click's clocks. False until the plan and the programs are in.
  const clickGas = {};
  function prepareDewClick(s, f) {
    const w = f.vpW, h = f.vpH;
    if (!programs.drops || !programs.shards || !programs.fieldlines || !renderPane || !dew.bind(w, h, undefined, true)) return false;
    gasPass(clickGas, { ...s, region: [0, 0, w, h] }, w, h, SPOTS.still);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, clickGas.gas.t);
    gl.activeTexture(gl.TEXTURE0);
    return true;
  }
  function drawDewClick(s, f) {
    const w = f.vpW, h = f.vpH, st = dew.stats(w, h) ?? {};
    const P = -0.2 + 1.04 * (s.e ?? 0);
    gl.disable(gl.SCISSOR_TEST);
    dew.bind(w, h, undefined, true);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, clickGas.gas?.t ?? null);
    gl.activeTexture(gl.TEXTURE0);
    for (const name of ['fieldlines', 'drops', 'shards']) {
      const count = name === 'drops' ? (P > -0.1 && P < CLICK.freeze[0] + CLICK.freeze[1] + CLICK.split + 0.01 ? st.records ?? 0 : 0) : (P > CLICK.freeze[0] && P < 0.86 ? st.shards ?? 0 : 0);
      if (!count) continue;
      const { p, U } = programs[name], def = UNIT_PROGRAMS[name];
      gl.useProgram(p);
      gl.uniform4f(U.uRegion, 0, 0, w, h);
      gl.uniform2f(U.uView, w, h);
      gl.uniform1f(U.uTime, f.time);
      gl.uniform1f(U.uH, (P + 0.2) / 1.4);
      gl.uniform1f(U.uVel, 0);
      gl.uniform4f(U.uGrid, 1, 1, 1, 1);
      gl.uniform1i(U.uFirst, 0);
      gl.uniform1f(U.uClick, 1);
      gl.uniform2f(U.uO, ...(s.origin ?? s.point ?? [w / 2, h / 2]));
      gl.uniform1i(U.uTexA, 0);
      gl.uniform1i(U.uTexB, 1);
      gl.uniform1i(U.uReach, 5);
      if (U.uGas) gl.uniform1i(U.uGas, 3);
      gl.enable(gl.BLEND);
      if (def.blend === 'add') gl.blendFunc(gl.ONE, gl.ONE); else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArraysInstanced(def.strip ? gl.TRIANGLE_STRIP : gl.TRIANGLES, 0, def.verts, count);
    }
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.SCISSOR_TEST);
  }
  return {
    // A direct seek can beat a worker to its chapter. Wait only for that
    // chapter's resources, and accept the existing fallbacks on failure.
    chapterReady(style, w, h) {
      const settled = job => programs[job.name] !== undefined;
      switch (style) {
        case 'cosmos': return VORTEX_JOBS.every(settled) && programs.cubes !== undefined && programs.flow !== undefined;
        case 'glass': return dew.failed(w, h) || (dew.ready(w, h) &&
          [...KINDS['3-2'].units, 'drops'].every(name => programs[name] !== undefined));
        case 'folio': return programs.peaks === null || (!!programs.peaks && (terrain.ready(w, h) || terrain.failed()));
        case 'darkroom': return afterimage.ready() || (AFTERIMAGE_JOBS.every(settled) &&
          (programs.lensDiscs === null || terrain.failed() || lens.failed() || lens.ready(w, h)));
        default: return true;
      }
    },
    loadingStatus(w, h, home) {
      if (completed < jobs.length) return { stage: 'light', ready: false, percent: 4 + (home ? 10 : 94) * completed / jobs.length };
      if (home && !primed && scratch) vortex.warm(scratch);
      if (home && !primed) afterimage.warm();
      const failed = jobs.some(j => !programs[j.name] && !VORTEX_JOBS.includes(j) &&
        !AFTERIMAGE_JOBS.includes(j) && !(j.name === 'lensDiscs' && afterimage.ready()));
      if (!home || failed) return { stage: 'ready', ready: !failed, failed };
      if (terrain.failed() || dew.failed(w, h)) return { stage: 'ready', ready: false, failed: true };
      if (!dew.ready(w, h)) return { stage: 'motion', ready: false, percent: 14 + .79 * dew.percent(w, h) };
      terrain.request(w, h);
      // Keep the compact lens plan on standby for allocation failures.
      // Sidereal can start without waiting for this worker.
      const ready = terrain.ready(w, h);
      if (ready) lens.ready(w, h);
      return { stage: ready ? 'ready' : 'finish', ready, percent: ready ? 99 : 96 };
    },
    // Racing's plan (names kept from the ice transition this replaced; scene.js and the tools use them).
    iceReady: (w, h) => dew.ready(w, h),
    iceClickReady: (w,h) => !!programs.shards && !!programs.drops && !!programs.fieldlines && dew.clickReady(w,h),
    preparePhotography(now, atWindow) {
      afterimage.approach(now, atWindow);
      if (!lensQueued && !afterimage.ready()) {
        lensQueued = true;
        warmLens();
      }
    },
    // Outdoors' height plate shares texture unit 7 with Racing.
    plateReady: () => terrain.plateReady(),
    bindPlate: () => terrain.bindPlate(),
    bindHeight: () => terrain.bindHeight(),
    bindIce: (w, h) => dew.bind(w, h, undefined, true),
    iceStats: (w, h) => dew.stats(w, h),
    prepareChessMask,
    cosmosState: vortex.inspect,
    // The board for a click into Chess: where it stands, and its ink (null until drawn).
    inkClick: (W, H) => (inkB.mask ? { box: inkB.at || inkBox(W, H), mask: inkB.mask } : null),
    inkBoard(box, W, H) { inkB.box = box; inkB.W = W; inkB.H = H; },
    dispose() { stopCompiling(); scratch?.dispose(); vortex.dispose(); afterimage.dispose(); document.removeEventListener('dew:card', updateCard); dew.dispose(); terrain.dispose(); lens.dispose(); snaps.forEach(dropSnap); snaps.clear(); plans.forEach(p=>gl.deleteTexture(p.t)); if (lead) gl.deleteTexture(lead.t); lead = null; },
    // What a click's cover reads (opens.js), made once per click from its origin O and far corner:
    // the maze (house), the lead's run (Outdoors); null for processes computed on the fly.
    bakeEffect(style, O, far, w, h) {
      if (style === 0) return mazeTexture(O, w, h);
      if (style === 4) return leadTexture(O, far, w, h);
      return null;
    },
    // Whether this seam is a transit, and ready.
    handles(s) { const K = kindOf(s); return !!K && usable(K); },

    // Before drawing: refresh the snapshots.
    prepare(s, dt, f) {
      const K = kindOf(s);
      if (!K) return false;
      const [, , w, h] = s.region;
      // A seam plays as it began, whole or plain (the lens waits for its plan), until it
      // is at an end of its hold or has been off the screen: what it needs coming in mid-way must not
      // change it in front of the visitor.
      const was = tiers.get(K.id), fresh = !was || f.now - was.seen > 400 || !(s.p > 0.02 && s.p < 0.98);
      const can = usable(K) && (K.id !== 'lens' || afterimage.ready() || lens.ready(w, h));
      const whole = can && (fresh || was.whole);
      // (While this transit, rebuilt after a lost context, re-links its programs and re-uploads what it
      // kept: the restore has already broken the picture, so a seam in view then plays whole once they are
      // in, as it did before the loss. For a few seconds at most; after that it latches as ever.)
      const settling = restored && !whole && f.now - born < SETTLE_MS;
      tiers.set(K.id, { whole, seen: settling ? -Infinity : f.now });
      if (!whole) return false;
      if (K.live) return true;
      // The dew is seen through drops and frost: its worlds' snapshots can be coarser on big screens.
      const ts = (K.id === 'dew' ? (w > 1800 ? 0.36 : coarse ? 0.45 : 0.5) : coarse || w > 1800 ? 0.5 : 0.6) * Math.max(0.5, f.scale);
      const tw = Math.max(1, Math.round(w * ts)), th = Math.max(1, Math.round(h * ts));
      const snap = snapFor(K, tw, th);
      // A held transition may reuse both faces for several seconds.
      // Relight both on the same frame, even with the scroll stationary.
      if (snap.night !== f.night) { snap.night = f.night; snap.fresh = true; }
      // Refresh both paper and sky when a backwards seek brings the
      // carriers back into view after the live field filled the screen.
      const past = K.id === 'cubes' ? vortex.inspect() : null;
      if (past?.active && past.P >= WIND_END && transitP(s.p) < WIND_END) snap.fresh = true;
      snap.used = f.now;
      if (K.id === 'dew' && (snap.planMode === undefined || (!snap.planMode && (s.p <= 0 || s.p >= 1)))) snap.planMode = dew.ready(w, h);
      // Which snapshots this frame rendered: both when fresh, else the one whose turn it is.
      const drew = [snap.fresh, snap.fresh];
      if (snap.fresh) {
        renderWorld(s.a, snap.fb[0], tw, th, s.region, s.vel, K.id === 'dew' ? skyAt(transitP(s.p ?? 0), w, h) : false);
        if (snap.fb[1]) renderWorld(s.b, snap.fb[1], tw, th, s.region, s.vel);
        snap.fresh = false;
      } else if (K.id === 'dew') {
        // Refresh the sky immediately on entry or a large seek, then at
        // 15 Hz during flight, half that at rest. Dawn needs no new sky.
        const P = transitP(s.p ?? 0);
        const still = snap.lastP === P;
        snap.lastP = P;
        if (P > .29 && P < .86 && (snap.skyP == null || Math.abs(P - snap.skyP) > .046 ||
            f.now - snap.skyAt >= (still ? 128 : 64))) {
          renderWorld(s.a, snap.fb[0], tw, th, s.region, s.vel, skyAt(P, w, h));
          snap.skyP = P;
          snap.skyAt = f.now;
          drew[0] = true;
        }
      } else if (past?.active && transitP(s.p) >= WIND_END) {
        // The last paper faces leave at .407. Only the soft reflection
        // beyond the pressure wave still samples the sky snapshot. Once
        // the wave clears the corners, every pixel is already live.
        const P = transitP(s.p);
        if (P < IGNITION.end && (past.P >= IGNITION.end ||
            Math.abs(P-past.P) > .046 || snap.skyAt == null || f.now - snap.skyAt >= 64)) {
          renderWorld(s.b, snap.fb[1], tw, th, s.region, 0);
          snap.skyAt = f.now;
          drew[1] = true;
        }
      } else {
        snap.flip ^= 1;
        renderWorld(snap.flip ? s.b : s.a, snap.fb[snap.flip], tw, th, s.region, s.vel);
        drew[snap.flip] = true;
      }
      for (const [i, on] of [[1, snap.mips], [0, snap.mipsA]]) {
        if (!on || !drew[i]) continue;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, snap.tex[i]);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.activeTexture(gl.TEXTURE0);
      }
      return true;
    },

    // On the canvas: the ground through the scene's shader, then the units.
    draw(s, f, drawGround, restore) {
      const K = kindOf(s);
      const snap = K.live ? null : snaps.get(K.id);
      if (!snap && !K.live) return false;
      const [, , w, h] = s.region;
      if (K.id === 'peaks') {
        const terrainReady = terrain.bind(w, h);
        const drew = drawGround({ ...s, terrainReady }, programs.peaks);
        terrain.unbind();
        restore();
        return drew;
      }
      if (K.id === 'lens') {
        const P = transitP(s.p);
        // Develop against the actual darkroom. Once the paper has
        // settled the real image links are the only foreground layer.
        if (P >= EXPOSE[1]) return drawGround({ ...s, mode: 0, a: 5, e: 0 });
        if (P <= LENS.open[0]) return drawGround({ ...s, mode: 0, a: 4, e: 0 });
        if (afterimage.ready()) {
          if (P > EXPOSE[0]) drawGround({ ...s, mode: 0, a: 5, e: 0 });
          const drew = afterimage.draw(s, f, P);
          restore();
          if (drew) {
            s.archive?.classList.toggle('has-archive', true);
            return true;
          }
        }
        s.archive?.classList.remove('has-archive');
        if (P >= LENS.surface[0]) return drawGround({ ...s, mode: 0, a: 5, e: 0 });
        return lensDraw(s, f, drawGround, restore);
      }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, snap?.tex[0] ?? null);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, snap?.tex[1] ?? null);
      // Keep the permutation fixed through a quality change. The storm
      // reduces its secondary lights and trails before touching the grid.
      const ground = K.id === 'cubes' ? grid('cubes', w, h, { scale: 1 }) : null;
      // The seam's plan (Racing's binds its own below).
      const reach = K.plan ? planTexture(K.id, w, h, ground) : null;
      gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, reach);
      gl.activeTexture(gl.TEXTURE0);
      const iceReady = K.id === 'dew' && snap.planMode && dew.bind(w, h);
      // The drops from the first until the last has split, the shards and their lines until the last has
      // fused (the drops' lenses read Science's snapshot, unit 0, and its gas, unit 3).
      const P = transitP(s.p ?? 0), st = K.id === 'dew' && iceReady && renderPane ? dew.stats(w, h) : null;
      // Stop issuing whole instanced passes as each material disappears. The
      // simpler non-orbital bake keeps its own, longer fracture schedule.
      const orbits = st?.accretion;
      // The primary fragments finish as granules embedded in the track.
      const nShards = st && P > .38 && P < (orbits ? 1.11 : 1.19) ? st.orbit : 0;
      const nTrails = st && P > .502 && P < 1.035 ? st.orbit : 0;
      const nWorlds = orbits && P > WORLDS.fall[0] && P < WORLDS.until + 0.05 ? st.worlds : 0;
      // The impact jets follow the mirror into the disc. Keep drawing
      // their leading world slots until the last grain joins the wake.
      const sparks = orbits && P > .564 && P < .746 ? (st.worlds<12 ? 4300 : 8500) : 0;
      const ring = orbits && P > .552 && P < .84 ? (w < 700 ? 800 : 1900) : 0;
      const ice = ring && P > ICE_SPRAY.contact ? (w < 700 ? ICE_SPRAY.tall : ICE_SPRAY.wide) : 0;
      // Draw the free grains and the grains being captured in one pass.
      // uFirst marks the first captured grain so its seed never changes.
      const dust = STARDUST.orbit;
      const loose = orbits && P > dust.start && P < dust.end ? (w < 700 ? dust.tall : dust.wide) : 0;
      const folds = STARDUST.folds;
      const swirl = orbits && P > folds.start && P < folds.end;
      const counts = {
        currents: swirl ? folds.arms * folds.strips : 0,
        stardust: swirl ? (w < 700 ? folds.tall : folds.wide) : 0,
        embers: orbits && P >= (w<700 ? NOVAE.tall : NOVAE.wide)[0] && P < NOVAE.spent ? s.sky?.ink?.count ?? 0 : 0,
        streams: orbits && P > .20 && P < WORLDS.still ? st.worlds - 1 : 0,
        motes: loose + (orbits && P > st.motesFrom && P < WORLDS.still ? st.motes : 0),
        trails: nWorlds, worlds: nWorlds, meets: sparks ? st.worlds + sparks : P > .53 ? nWorlds : 0,
        ringDust: ring + ice, shards: nShards, fieldlines: nTrails };
      const secondary = orbits && P > .62 && P <= .86 ? Math.ceil(nShards / 8) : 0;
      // The gas, while it shows: drawn now (it needs the plan, bound above), sampled by the ground.
      const gas = K.id === 'dew' && iceReady && renderPane && gasOn(P);
      if (gas) { gasPass(snap, s, w, h, P, f.time); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, snap.gas.t); gl.activeTexture(gl.TEXTURE0); }
      const simOn = K.id === 'cubes' && vortex.prepare(s, f, ground, plans.get('cubes').plan, snap.tex, reach);
      // The river starts inside the departing illustration, above the
      // nominal seam. Keep the old clip for the basic fallback.
      const drew = drawGround({ ...s, clip: simOn && s.river && P > -.2 ? null : s.clip,
        mode: 8, h: s.p ?? 0, grid: ground, simOn, iceReady,
        storm: simOn ? vortex.inspect() : null });
      if (drew && simOn) {
        vortex.composite();
        restore();
        return true;
      }
      const unbindGas = () => { if (gas) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); } };
      if (!drew || !K.units.length) { unbindGas(); return drew; }
      // The units keep the ground's scissor: while the strip scrolls in or out, they stay in it.
      for (const unit of K.units) {
        // name:pass, where a kind draws in passes (Science's cubes: behind the wind, then in front).
        const [name, pass] = unit.split(':');
        const snow = K.id === 'dew' ? counts[name] + (name === 'shards' ? secondary : 0) : null;
        if (snow === 0) continue;
        const prog = programs[name], def = UNIT_PROGRAMS[name];
        const g = name === 'sheets' || snow ? [1, 1, 1, 1] : name === 'cubes' ? ground : grid(name, w, h, f);
        // The vortex carries its cubes the whole height of the screen, one a cell. The sheets draw a
        // layer at a time, the lowest first.
        const [first, count] = name === 'sheets' ? [0, 1] : snow ? [0, snow] : name === 'flow' ? [0, g[0] * g[1]]
          : name === 'cubes' ? [0, g[0] * g[1]] : span(g, s, f);
        if (!count) continue;
        const { p, U } = prog;
        gl.useProgram(p);
        gl.uniform4f(U.uRegion, ...s.region);
        gl.uniform2f(U.uView, f.vpW, f.vpH);
        gl.uniform1f(U.uTime, f.time);
        if (U.uOrbitPhase) gl.uniform1f(U.uOrbitPhase, f.orbitPhase);
        if (U.uNight) gl.uniform1f(U.uNight, f.night);
        gl.uniform1f(U.uH, s.p ?? 0);
        gl.uniform1f(U.uVel, s.vel ?? 0);
        gl.uniform4f(U.uGrid, ...g);
        gl.uniform1i(U.uFirst, name === 'motes' ? loose : name === 'ringDust' ? ring : first);
        if (name === 'embers') {
          const { ink, star } = s.sky;
          bindInk(snap, ink);
          gl.uniform1f(U.uPitch, ink.pitch);
          gl.uniform1f(U.uNight, f.night);
          gl.uniform2f(U.uPulsar, star[0]+.5*star[2], star[1]+.5*star[3]);
        }
        if (U.uClick) gl.uniform1f(U.uClick, 0);
        if (U.uPass) gl.uniform1i(U.uPass, pass === 'back' ? 0 : pass === 'front' ? 1 : 2);
        gl.uniform1i(U.uTexA, 0);
        gl.uniform1i(U.uTexB, 1);
        gl.uniform1i(U.uReach, 5);
        if (U.uGas) gl.uniform1i(U.uGas, 3);
        if (def.blend === 'opaque') gl.disable(gl.BLEND);
        else {
          gl.enable(gl.BLEND);
          if (def.blend === 'add') gl.blendFunc(gl.ONE, gl.ONE); else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        }
        if (name === 'sheets') {
          for (let k = SHEET_LAYERS - 1; k >= 0; k--) {
            const [cols, rows] = layerGrid(k, w, h);
            gl.uniform1i(U.uLayer, k);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, def.verts, (cols + 1) * rows);
          }
        } else gl.drawArraysInstanced(def.strip ? gl.TRIANGLE_STRIP : gl.TRIANGLES, 0, def.verts, count);
      }
      gl.disable(gl.BLEND);
      unbindGas();
      restore();
      return true;
    },

    // A click into Science: its cubes build the page out of a vortex at the click (opens.js draws the
    // ground). Before the frame: Science's world into a snapshot for the cubes' faces, and the grid
    // the cover and the cubes share (s.grid). False until the programs are in.
    prepareEffect(s, f) {
      if (s.a === 2) return prepareDewClick(s, f);
      if (!programs.cubes || !programs.streaks) return false;
      const w = f.vpW, h = f.vpH;
      const ts = (coarse || w > 1800 ? 0.5 : 0.6) * Math.max(0.5, f.scale);
      const tw = Math.max(1, Math.round(w * ts)), th = Math.max(1, Math.round(h * ts));
      const snap = snapFor({ id: 'click' }, tw, th);
      snap.used = f.now;
      // The world moves: refreshed every other frame.
      if (snap.fresh || snap.night !== f.night || (snap.flip ^= 1)) renderWorld(3, snap.fb[1], tw, th, [0, 0, w, h], 0);
      snap.fresh = false;
      snap.night = f.night;
      s.grid = grid('clickCubes', w, h, f);
      return true;
    },
    // After the cover: the cubes, then the luminous streamlines over them.
    drawEffect(s, f) {
      if (s.a === 2) { drawDewClick(s, f); return; }
      const snap = snaps.get('click');
      if (!snap || !s.grid) return;
      const w = f.vpW, h = f.vpH;
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, snap.tex[1]);
      gl.activeTexture(gl.TEXTURE0);
      gl.disable(gl.SCISSOR_TEST);
      for (const name of ['cubes', 'streaks']) {
        const { p, U } = programs[name], def = UNIT_PROGRAMS[name];
        const g = name === 'cubes' ? s.grid : grid('clickStreaks', w, h, f);
        gl.useProgram(p);
        gl.uniform4f(U.uRegion, 0, 0, w, h);
        gl.uniform2f(U.uView, w, h);
        gl.uniform1f(U.uTime, f.time);
        gl.uniform1f(U.uH, (s.e ?? 0) * 1.04);
        gl.uniform1f(U.uVel, 0);
        gl.uniform4f(U.uGrid, ...g);
        gl.uniform1i(U.uFirst, 0);
        gl.uniform1f(U.uClick, 1);
        if (U.uPass) gl.uniform1i(U.uPass, 2);
        gl.uniform2f(U.uO, s.origin[0], s.origin[1]);
        gl.uniform1i(U.uTexA, 0);
        gl.uniform1i(U.uTexB, 1);
        gl.uniform1i(U.uReach, 5);
        if (def.blend === 'opaque') gl.disable(gl.BLEND);
        else { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
        gl.drawArraysInstanced(gl.TRIANGLES, 0, def.verts, g[0] * g[1]);
      }
      gl.disable(gl.BLEND);
      gl.enable(gl.SCISSOR_TEST);
    },

    // Let go of the snapshots of seams that have been off screen for a while.
    sweep(now) {
      if (++frame % 120) return;
      vortex.sweep(now);
      lens.sweep(now);
      afterimage.sweep(now);
      for (const [id, snap] of snaps) if (now - snap.used > 4000) { dropSnap(snap); snaps.delete(id); }
    },
  };
}
