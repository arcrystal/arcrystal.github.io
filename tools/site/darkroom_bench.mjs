#!/usr/bin/env node
// The darkroom (glsl/darkroom.js) on the GPU, alone: proves DR_RICH 0 is the darkroom of an earlier
// revision bit for bit, and times what DR_RICH 1 costs. Each variant is the scene's own header and
// noise plus that darkroom, drawing sceneDarkroom(px) over a full screen; the same uniforms for all.
//   node tools/site/darkroom_bench.mjs [--rev 9bd7f74] [--size 1440x900@2] [--frames 240] [--json FILE]
//     [--still DIR --t 37.25,90]   also write the ref and rich frames at those times as PNGs
//     [--raw-dpr]   draw at the size's device pixel ratio, not the scene's (scene.js: at most 1.25 below
//                   900 px wide, 1.5 above)
// Identity: every float of an RGBA32F render compared bitwise (and the 8-bit render byte for byte) at
// several times, with and without a pointer stirring the tray. Timing: the variants drawn in turn
// (A B C A B C …), each batch closed by a 1-pixel readback; ms per full-screen draw, median of batches.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { launch, parseSize, REPO_ROOT } from './cdp.mjs';

const { values: o } = parseArgs({ options: {
  rev: { type: 'string', default: '9bd7f74' },
  size: { type: 'string', default: '1440x900@2' },
  frames: { type: 'string', default: '240' },
  json: { type: 'string' },
  still: { type: 'string' },
  t: { type: 'string', default: '37.25' },
  'raw-dpr': { type: 'boolean', default: false },
} });
const size = parseSize(o.size);
// The canvas's own resolution, as the scene draws it (scene.js).
const dpr = o['raw-dpr'] ? size.deviceScaleFactor : Math.min(size.deviceScaleFactor, size.width < 900 ? 1.25 : 1.5);
const { HEADER, NOISE, COMMON } = await import(pathToFileURL(path.join(REPO_ROOT, 'static/site/scene/glsl/common.js')));
const { VERTEX } = await import(pathToFileURL(path.join(REPO_ROOT, 'static/site/scene/glsl/index.js')));
const { DARKROOM } = await import(pathToFileURL(path.join(REPO_ROOT, 'static/site/scene/glsl/darkroom.js')));
// The earlier darkroom, as that revision had it (it imported nothing then).
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'darkroom-'));
const refFile = path.join(tmp, 'darkroom-ref.mjs');
fs.writeFileSync(refFile, execFileSync('git', ['-C', REPO_ROOT, 'show', `${o.rev}:static/site/scene/glsl/darkroom.js`]));
const { DARKROOM: REF } = await import(pathToFileURL(refFile));
fs.rmSync(tmp, { recursive: true, force: true });
if (!/#define DR_RICH 1\n/.test(DARKROOM)) throw Error('glsl/darkroom.js has no "#define DR_RICH 1"');

const MAIN = `
void main() {
  R = uView; T = uTime; PTR = uPointer;
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  outColor = vec4(sceneDarkroom(px), 1.0);
}`;
const frag = dr => [HEADER, '#define Q 5', NOISE, COMMON, dr, MAIN].join('\n');
const variants = { ref: frag(REF), plain: frag(DARKROOM.replace('#define DR_RICH 1\n', '#define DR_RICH 0\n')), rich: frag(DARKROOM) };

const browser = await launch({ preset: 'gpu' });
let out, failed = false;
try {
  const page = await browser.newPage({ width: 64, height: 64, timeout: 120000 });
  await page.goto('about:blank');
  out = await page.eval(async ({ VERTEX, variants, W, H, dpr, frames, stills }) => {
    const cv = document.createElement('canvas'); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const gl = cv.getContext('webgl2', { antialias: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!gl) return { error: 'no webgl2' };
    const floatOK = !!gl.getExtension('EXT_color_buffer_float');
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
    const progs = {};
    for (const [k, src] of Object.entries(variants)) {
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VERTEX)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, src)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return { error: `${k}: ${gl.getProgramInfoLog(p)}` };
      progs[k] = p;
    }
    gl.bindVertexArray(gl.createVertexArray());
    const w = cv.width, h = cv.height;
    const use = (k, t, ptr) => {
      const p = progs[k]; gl.useProgram(p);
      const u = n => gl.getUniformLocation(p, n);
      gl.uniform2f(u('uRes'), w, h); gl.uniform1f(u('uDpr'), dpr); gl.uniform2f(u('uView'), W, H); gl.uniform1f(u('uTime'), t);
      // The historical reference is a night exposure.
      gl.uniform1f(u('uNight'), 1);
      gl.uniform2f(u('uPointer'), ptr ? ptr[0] : 0, ptr ? ptr[1] : 0); gl.uniform1f(u('uPtrOn'), ptr ? 1 : 0);
    };
    const target = (internal, format, type) => {
      const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, internal, w, h);
      const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { fb, format, type, ok: gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE };
    };
    const f32 = floatOK ? target(gl.RGBA32F, gl.RGBA, gl.FLOAT) : null, u8 = target(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
    const render = (tg, k, t, ptr) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, tg.fb); gl.viewport(0, 0, w, h); use(k, t, ptr); gl.drawArrays(gl.TRIANGLES, 0, 3);
      const buf = tg.type === gl.FLOAT ? new Float32Array(w * h * 4) : new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, tg.format, tg.type, buf);
      return buf;
    };
    // Identity: ref against plain, bitwise; rich against ref, how much it changes.
    const identity = [];
    const ptr = [W * 0.62, H * 0.82];
    for (const t of [0.5, 37.25, 1234.567]) for (const p of [null, ptr]) {
      const rec = { t, pointer: !!p };
      if (f32?.ok) {
        const a = new Uint32Array(render(f32, 'ref', t, p).buffer), b = new Uint32Array(render(f32, 'plain', t, p).buffer);
        let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
        rec.floatsDiffer = n;
      }
      const a = render(u8, 'ref', t, p), b = render(u8, 'plain', t, p), c = render(u8, 'rich', t, p);
      let n = 0, changed = 0, maxUp = 0, sumUp = 0;
      for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) n++;
        if ((i & 3) !== 3 && c[i] !== a[i]) { changed++; maxUp = Math.max(maxUp, c[i] - a[i]); sumUp += c[i] - a[i]; }
      }
      Object.assign(rec, { bytesDiffer: n, richChanged: +(changed / (a.length * 0.75)).toFixed(5), richMaxUp: maxUp, richMeanDelta: +(sumUp / (a.length * 0.75)).toFixed(4) });
      identity.push(rec);
    }
    const still = [];
    for (const t of stills) for (const k of ['ref', 'rich']) {
      const b = render(u8, k, t, null), rows = [];
      // readPixels is bottom-up; flip, and send as base64 rows of RGBA.
      const flip = new Uint8Array(b.length);
      for (let y = 0; y < h; y++) flip.set(b.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      let bin = ''; for (let i = 0; i < flip.length; i += 0x8000) bin += String.fromCharCode.apply(null, flip.subarray(i, i + 0x8000));
      still.push({ t, k, data: btoa(bin) });
    }
    // Timing on the default framebuffer: batches of 8 draws per variant, in turn.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
    const px1 = new Uint8Array(4), ms = { ref: [], plain: [], rich: [] };
    const batch = (k, t) => { use(k, t, null); const t0 = performance.now(); for (let i = 0; i < 8; i++) gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1); return (performance.now() - t0) / 8; };
    for (let i = 0; i < 6; i++) for (const k of Object.keys(ms)) batch(k, 10 + i);
    for (let i = 0; i < Math.ceil(frames / 8); i++) for (const k of Object.keys(ms)) ms[k].push(batch(k, 20 + i * 0.13));
    const med = a => { const s = [...a].sort((x, y) => x - y); return +s[s.length >> 1].toFixed(3); };
    return { still, device: [w, h], floatOK, identity, ms: Object.fromEntries(Object.entries(ms).map(([k, v]) => [k, med(v)])), renderer: gl.getParameter(gl.RENDERER) };
  }, { VERTEX, variants, W: size.width, H: size.height, dpr, frames: Number(o.frames), stills: o.still ? o.t.split(',').map(Number) : [] });
} finally { await browser.close(); }
if (out.error) { console.log('error', out.error); process.exit(1); }
if (o.still) {
  fs.mkdirSync(o.still, { recursive: true });
  for (const { t, k, data } of out.still) {
    const file = path.join(o.still, `${k}-t${t}.png`);
    const r = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', out.device.join('x'), '-i', '-', file], { input: Buffer.from(data, 'base64'), maxBuffer: 1 << 30 });
    if (r.status) throw Error(String(r.stderr));
  }
  console.log('stills in', o.still);
}
delete out.still;
out = { rev: o.rev, size: o.size, ...out, richCost: +(out.ms.rich - out.ms.ref).toFixed(3) };
for (const r of out.identity) {
  console.log(JSON.stringify(r));
  if (r.bytesDiffer || r.floatsDiffer) failed = true;
}
console.log('ms per draw', JSON.stringify(out.ms), 'rich − ref', out.richCost, '|', out.renderer, out.device.join('×'));
console.log(failed ? 'DR_RICH 0 differs from the reference' : `DR_RICH 0 is ${o.rev}'s darkroom, bit for bit`);
if (o.json) { fs.mkdirSync(path.dirname(o.json), { recursive: true }); fs.writeFileSync(o.json, JSON.stringify(out, null, 2)); }
process.exit(failed ? 1 : 0);
