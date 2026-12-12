// Outdoors → Photography's GPU side, "Circles of confusion": the lens's plan (lens-plan.js, built in
// lens-worker.js) as a texture, and the window's field (glsl/lens.js lensField), drawn at half size and
// mipmapped so the ground can gather it through the aperture.
//
// Tier A: the field is RGBA16F (linear light) where the browser can render to half floats; tier B:
// RGBA8 storing √lin. The plan waits for the plate (terrain-resources.js), since the summits and tarns
// are its; until it is in, ready() is false and transit.js plays the plain seam.
import { REDS, JEWELS } from './glsl/folio.js';
import { HIKED } from './terrain-plan.js';
import { poolTexels } from './lens-plan.js';

const FREE_MS = 4000, RESIZE_MS = 150, ACC_MAX = 3.3e6;
// The last plan made, kept past a lost context: the lens that replaces this one (scene.js rebuilds the
// transit) uploads it again rather than baking it again.
let kept = null;

export function createLens(gl, { terrain, later, coarse = false }) {
  const tierA = !!gl.getExtension('EXT_color_buffer_float');
  // (Workers have their own module map: the versioned URLs from the page's; board3d.js does the same.)
  const sibling = rel => { if (import.meta.resolve) return import.meta.resolve(rel); const u = new URL(rel, import.meta.url); u.search = new URL(import.meta.url).search; return u.href; };
  let tex = null, cpu = null, key = '', asked = '', pending = '', failed = false, worker = null, timer = 0, dead = false, stats = null;
  let field = null;   // { t, fb, tw, th, used, P, ok, frame }: ok once drawn, P where it was
  let last = null;    // the last plan asked for: { W, H, world, k }

  const keyOf = (W, H) => `${Math.round(W)}x${Math.round(H)}`;
  function upload(data, n) {
    if (dead || gl.isContextLost()) return;
    if (!tex) tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 3, n, 0, gl.RGBA, gl.FLOAT, data);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.activeTexture(gl.TEXTURE0);
  }
  function arrive(k, data, n, s) {
    if (dead || k !== asked) return;
    cpu = { data, n }; key = k; stats = s; summits = null; kept = { k, data, n, s };
    upload(data, n);
  }

  // The summits' pools as they land on the safelight's glow (lens-plan.js poolTexels; glsl/lens.js
  // lnPools): the plan's summits, read once from its texels; each frame the pools under way into a small
  // float texture (two texels a pool, nothing allocated after the first), and how much of the glow is
  // already the glow itself.
  let summits = null, poolTex = null, poolRows = 0, poolBuf = null;
  const head = [0, 0, 0, 0];
  function pools(P, region, W, H) {
    if (dead || !cpu || gl.isContextLost()) return null;
    if (!summits) {
      summits = [];
      const d = cpu.data;
      for (let k = 0; k < cpu.n; k++) if (d[12 * k + 3] === 1) summits.push({ x: d[12 * k], y: d[12 * k + 1], g: d[12 * k + 6], w: d[12 * k + 11] });
    }
    const rows = Math.max(1, summits.length);
    if (!poolBuf || poolBuf.length !== 8 * rows) poolBuf = new Float32Array(8 * rows);
    const { n, done } = poolTexels(P, summits, region[0], region[1], W, H, poolBuf);
    gl.activeTexture(gl.TEXTURE5);
    if (!poolTex || poolRows !== rows) {
      if (poolTex) gl.deleteTexture(poolTex);
      poolTex = gl.createTexture(); poolRows = rows;
      gl.bindTexture(gl.TEXTURE_2D, poolTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 2, rows, 0, gl.RGBA, gl.FLOAT, poolBuf);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    } else if (n > 0) {
      gl.bindTexture(gl.TEXTURE_2D, poolTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 2, n, gl.RGBA, gl.FLOAT, poolBuf, 0);
    }
    gl.activeTexture(gl.TEXTURE0);
    head[0] = n; head[1] = done; head[2] = 1;
    return { tex: poolTex, head };
  }
  async function onPage(W, H, world, k) {
    try {
      const { census, select, planTexels } = await import('./lens-plan.js');
      const sel = select(W, H, census(W, H, world), { keep: 'all' });
      const t = planTexels(sel);
      arrive(k, t.data, t.height, sel.stats);
    } catch (e) { failed = true; console.warn('The lens plan did not build; Outdoors → Photography plays plain.', e); }
  }
  function ask(W, H) {
    const plate = terrain.plateData?.();
    if (!plate) return;
    const k = keyOf(W, H);
    if (k === asked) return;
    asked = k;
    const world = { km: plate.km, n: plate.n, reds: REDS, jewels: JEWELS, hiked: HIKED };
    last = { W, H, world, k };
    try {
      if (!worker) {
        worker = new Worker(sibling('./lens-worker.js'), { type: 'module' });
        // (A worker that cannot start: the plan last asked for, on the page.)
        worker.onerror = () => { worker?.terminate(); worker = null; const q = last; if (q) later(() => onPage(q.W, q.H, q.world, q.k)); };
      }
      worker.onmessage = ({ data }) => {
        if (data.error) { console.warn('The lens plan is built on the page instead.', data.error); const q = last; if (q && q.k === data.key) later(() => onPage(q.W, q.H, q.world, q.k)); return; }
        arrive(data.key, data.data, data.n, data.stats);
      };
      worker.postMessage({ plan: sibling('./lens-plan.js'), W, H, world, key: k, keep: 'all' });
    } catch { worker = null; later(() => onPage(W, H, world, k)); }
  }

  // The field's target: half the canvas (0.35 on a phone), mipmapped for the gather.
  function fieldTarget(cw, ch, now) {
    const sc = coarse ? 0.35 : 0.5;
    const tw = Math.max(1, Math.round(cw * sc)), th = Math.max(1, Math.round(ch * sc));
    if (field && (field.tw !== tw || field.th !== th)) dropField();
    if (!field) {
      // (On unit 14, the field's own slot: nothing else there to disturb.)
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE14);
      gl.bindTexture(gl.TEXTURE_2D, t);
      const levels = 1 + Math.floor(Math.log2(Math.max(tw, th)));
      gl.texStorage2D(gl.TEXTURE_2D, levels, tierA ? gl.RGBA16F : gl.RGBA8, tw, th);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
      if (!ok) { gl.deleteFramebuffer(fb); gl.deleteTexture(t); failed = true; return null; }
      field = { t, fb, tw, th, used: now, P: NaN, ok: false, frame: 0 };
    }
    field.used = now;
    return field;
  }
  function dropField() { if (!field) return; gl.deleteFramebuffer(field.fb); gl.deleteTexture(field.t); field = null; }

  // The discs' target (tier A): the canvas's size, at most 3.3 MP, linear light, cleared and summed into
  // each frame. One that will not build leaves the discs to tier B's path (onto the canvas).
  let acc = null, accBad = false;
  function accTarget(cw, ch, now) {
    if (!tierA || accBad) return null;
    const sc = Math.min(1, Math.sqrt(ACC_MAX / (cw * ch)));
    const tw = Math.max(1, Math.round(cw * sc)), th = Math.max(1, Math.round(ch * sc));
    if (acc && (acc.tw !== tw || acc.th !== th)) dropAcc();
    if (!acc) {
      // (On unit 15, the acc's own slot.)
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE15);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, tw, th);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.activeTexture(gl.TEXTURE0);
      if (!ok) { gl.deleteFramebuffer(fb); gl.deleteTexture(t); accBad = true; return null; }
      acc = { t, fb, tw, th, used: now };
    }
    acc.used = now;
    return acc;
  }
  function dropAcc() { if (!acc) return; gl.deleteFramebuffer(acc.fb); gl.deleteTexture(acc.t); acc = null; }

  return {
    tier: tierA ? 1 : 0,
    failed: () => failed,
    stats: () => stats,
    // The plan for this screen: asked for (debounced on resize) until it is in. A plan made for another
    // size serves meanwhile, so a resize mid-hold (a phone's toolbar included) keeps the lens playing
    // rather than latching the plain seam for the rest of the hold.
    ready(W, H) {
      if (failed) return false;
      const k = keyOf(W, H);
      if (k !== key) {
        if (!key && kept?.k === k) { asked = k; arrive(k, kept.data, kept.n, kept.s); }
        else if (!asked || !key) ask(W, H);
        // (Re-armed only when the size changes again: asked every frame, it would never fire.)
        else if (k !== asked && k !== pending) { clearTimeout(timer); pending = k; timer = setTimeout(() => { pending = ''; ask(W, H); }, RESIZE_MS); }
      }
      // Back to the plan's own size (a flick of the toolbar): nothing is asked for, and a plan already
      // asked for the passing size is dropped when it comes.
      else { if (pending) { clearTimeout(timer); pending = ''; } asked = key; }
      return !!(tex && key);
    },
    texture: () => tex,
    pools,
    // How many sources the plan holds (the discs' instances).
    count: () => (tex && cpu ? cpu.n : 0),
    fieldTarget,
    accTarget,
    field: () => field,
    // After the field is drawn at P: its mipmaps, for the gather; left bound on unit 14 for the ground.
    finishField(P) {
      if (!field) return;
      gl.activeTexture(gl.TEXTURE14);
      gl.bindTexture(gl.TEXTURE_2D, field.t);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.activeTexture(gl.TEXTURE0);
      field.P = P; field.ok = true;
    },
    sweep(now) {
      if (field && now - field.used > FREE_MS) dropField();
      if (acc && now - acc.used > FREE_MS) dropAcc();
    },
    dispose() {
      dead = true; clearTimeout(timer);
      worker?.terminate(); worker = null;
      if (!gl.isContextLost()) { if (tex) gl.deleteTexture(tex); if (poolTex) gl.deleteTexture(poolTex); dropField(); dropAcc(); }
      tex = null; field = null; acc = null; poolTex = null;
    },
  };
}
