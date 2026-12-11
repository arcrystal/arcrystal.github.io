// Outdoors → Photography's GPU side, "Circles of confusion": the lens's plan (lens-plan.js, built in
// lens-worker.js) as a texture, and the window's field (glsl/lens.js lensField), drawn at half size and
// mipmapped so the ground can gather it through the aperture.
//
// Tier A: the field is RGBA16F (linear light) where the browser can render to half floats; tier B:
// RGBA8 storing √lin. The plan waits for the plate (terrain-resources.js), since the summits and tarns
// are its; until it is in, ready() is false and transit.js plays the plain seam.
import { REDS, JEWELS } from './glsl/folio.js';
import { HIKED } from './terrain-plan.js';

const FREE_MS = 4000, RESIZE_MS = 150;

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
    cpu = { data, n }; key = k; stats = s;
    upload(data, n);
  }
  async function onPage(W, H, world, k) {
    try {
      const { census, select, planTexels } = await import('./lens-plan.js');
      const sel = select(W, H, census(W, H, world), {});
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
      worker.postMessage({ plan: sibling('./lens-plan.js'), W, H, world, key: k });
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
        if (!asked || !key) ask(W, H);
        // (Re-armed only when the size changes again: asked every frame, it would never fire.)
        else if (k !== asked && k !== pending) { clearTimeout(timer); pending = k; timer = setTimeout(() => { pending = ''; ask(W, H); }, RESIZE_MS); }
      }
      return !!(tex && key);
    },
    texture: () => tex,
    fieldTarget,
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
    sweep(now) { if (field && now - field.used > FREE_MS) dropField(); },
    // After a lost context: the plan again from its CPU copy (no re-bake); the field when next drawn.
    restore() { tex = null; field = null; if (cpu) upload(cpu.data, cpu.n); },
    dispose() {
      dead = true; clearTimeout(timer);
      worker?.terminate(); worker = null;
      if (!gl.isContextLost()) { if (tex) gl.deleteTexture(tex); dropField(); }
      tex = null; field = null;
    },
  };
}
