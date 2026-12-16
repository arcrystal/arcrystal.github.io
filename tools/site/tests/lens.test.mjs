// Outdoors → Photography. Both Sidereal and its Circles of confusion fallback
// use the window and pacing table. The lens also draws
// the separate Photography click. Stage 0: Outdoors' plate stays on unit 7 for every
// draw that reads it. Chess's ink binds its own textures to unit 7 (ink-material.js) from its first bake
// while the page is idle; the plate read through that unit tore the art-glass window along straight rows.
// Stage 1: Photography's one palette (photo-palette.js) and the darkroom the lens lands on.
// Stage 2: the lens's plan (lens-plan.js) and the hold's new pacing (lerp.js LENS_PACE).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { PHOTO, photoGLSL } from '../../../static/site/scene/photo-palette.js';
import { DARKROOM } from '../../../static/site/scene/glsl/darkroom.js';
import { fragment } from '../../../static/site/scene/glsl/index.js';
import * as L from '../../../static/site/scene/lens-plan.js';
import { GLASS, REDS, JEWELS, FOLIO, leadCell } from '../../../static/site/scene/glsl/folio.js';
import { TERRAIN, FT, HIKED, toHalf } from '../../../static/site/scene/terrain-plan.js';
import { HOLD, HELD, holdFor, holdAt, darkroomEase, darkroomRaw, afterimageRaw, lensRaw, easeFor, transitP } from '../../../static/site/lerp.js';

const src = f => readFileSync(new URL(`../../../static/site/scene/${f}`, import.meta.url), 'utf8');
const body = (code, head) => {
  const i = code.indexOf(head);
  assert.ok(i >= 0, `${head} not found`);
  let depth = 0;
  for (let j = code.indexOf('{', i); j < code.length; j++) {
    if (code[j] === '{') depth++;
    else if (code[j] === '}' && --depth === 0) return code.slice(i, j + 1);
  }
  throw Error(`${head}: unbalanced`);
};

test('the plate is bound to unit 7 again before every main-program draw', () => {
  const scene = src('scene.js');
  for (const head of ['function draw(s)', 'function renderWorld(']) {
    const fn = body(scene, head);
    const bind = fn.indexOf('transit?.bindPlate()'), drawCall = fn.indexOf('gl.drawArrays(');
    assert.ok(bind >= 0, `${head} binds the plate`);
    assert.ok(drawCall > bind, `${head} binds the plate before it draws`);
  }
  assert.match(scene, /gl\.uniform1i\(U\.uPlate, 7\)/, 'uPlate reads unit 7');
});

test('bindPlate puts the plate (or nothing, before it arrives) on unit 7 and leaves unit 0 active', () => {
  const terrain = body(src('terrain-resources.js'), 'bindPlate()');
  // Unconditional: before the plate arrives unit 7 holds null, never another world's texture.
  assert.doesNotMatch(terrain, /if \(!plate\) return/);
  assert.match(terrain, /gl\.activeTexture\(gl\.TEXTURE7\); gl\.bindTexture\(gl\.TEXTURE_2D, plate\); gl\.activeTexture\(gl\.TEXTURE0\);/);
  assert.match(terrain, /return !!plate;/);
  assert.match(src('transit.js'), /bindPlate: \(\) => terrain\.bindPlate\(\),/);
  assert.doesNotMatch(src('terrain-resources.js'), /nothing else uses that unit/);
});

test('every shader that reads the plate asks uPlateOn first', () => {
  for (const f of ['folio.js', 'opens.js', 'peaks.js']) {
    const code = src(`glsl/${f}`);
    const calls = [...code.matchAll(/^.*\bfgLeading\(.*$/gm)].map(m => m[0]).filter(l => !/^\s*void fgLeading/.test(l));
    assert.ok(calls.length, `${f} calls fgLeading`);
    for (const l of calls) assert.match(l, /if \(uPlateOn > \.5\) fgLeading\(/, `${f}: ${l.trim()}`);
  }
  assert.match(src('glsl/peaks.js'), /float sdM\[FG_NB\], solder = 1e3, sd\[FG_NB\];\n\s*for \(int k = 0; k < FG_NB; k\+\+\) sdM\[k\] = 1\.0;/);
});

// The measuring tools decode screenshots in process (lens-common.mjs). A PNG written here with every
// row filter (none, sub, up, average, Paeth) in RGBA, RGB and grey must come back exactly.
test('decode reads every PNG row filter exactly', async () => {
  const { deflateSync, crc32 } = await import('node:zlib');
  const { decode } = await import('../lens-common.mjs');
  const chunk = (kind, data) => {
    const b = Buffer.alloc(12 + data.length);
    b.writeUInt32BE(data.length, 0); b.write(kind, 4, 'latin1'); data.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length);
    return b;
  };
  const paeth = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
  for (const [type, ch] of [[6, 4], [2, 3], [0, 1]]) {
    const w = 13, h = 10, stride = w * ch;
    const px = Buffer.alloc(h * stride);
    for (let i = 0; i < px.length; i++) px[i] = (i * 73 + (i >> 3) * 29 + ((i * i) >> 5)) & 255;
    const rows = [];
    for (let y = 0; y < h; y++) {
      const f = y % 5, line = Buffer.alloc(stride + 1); line[0] = f;
      for (let x = 0; x < stride; x++) {
        const v = px[y * stride + x], a = x >= ch ? px[y * stride + x - ch] : 0, b = y ? px[(y - 1) * stride + x] : 0, c = x >= ch && y ? px[(y - 1) * stride + x - ch] : 0;
        line[x + 1] = (v - [0, a, b, (a + b) >> 1, paeth(a, b, c)][f]) & 255;
      }
      rows.push(line);
    }
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = type;
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
    const img = decode(png);
    assert.equal(img.w, w); assert.equal(img.h, h);
    const want = Buffer.alloc(w * h * 3);
    for (let i = 0; i < w * h; i++) for (let k = 0; k < 3; k++) want[i * 3 + k] = px[i * ch + (ch < 3 ? 0 : k)];
    assert.ok(img.rgb.equals(want), `PNG colour type ${type}`);
  }
});

// ---- Stage 1: the palette and the darkroom ------------------------------------------------------------

test('PHOTO.css is the darkroom style in styles.json, token for token', () => {
  const styles = JSON.parse(readFileSync(new URL('../../../static/site/styles.json', import.meta.url), 'utf8'));
  assert.deepEqual({ ...PHOTO.css }, styles.styles.darkroom.colors);
  assert.equal(PHOTO.lens.white, PHOTO.css.ink);
  assert.equal(PHOTO.lens.accent, PHOTO.css.accent);
});

test('photoGLSL writes the darkroom constants exactly as the scene drew them', () => {
  const g = photoGLSL();
  // The literals glsl/darkroom.js and units.js had before the palette (so the floats are the same).
  for (const line of ['const vec3 DR_BG = vec3(0.043, 0.039, 0.035);', 'const vec3 DR_RED = vec3(0.78, 0.19, 0.16);',
    'const vec3 DR_LAMP = vec3(1.0, 0.4, 0.32);', 'const vec3 DR_DUST = vec3(1.0, 0.6, 0.5);', 'const vec3 DR_CREST = vec3(1.0, 0.55, 0.45);',
    'const vec3 DR_NEAR = vec3(1.0, 0.45, 0.38);', 'const vec3 LN_WHITE = vec3(0.94902, 0.93333, 0.90196);', 'const vec3 LN_ACCENT = vec3(0.89804, 0.28235, 0.24706);'])
    assert.ok(g.includes(line), line);
  assert.ok(Object.isFrozen(PHOTO.scene.red) && Object.isFrozen(PHOTO.css));
});

test('the darkroom colours live only in photo-palette.js', () => {
  const root = new URL('../../../static/site/', import.meta.url);
  const files = [];
  const walk = d => { for (const n of readdirSync(d)) { const f = new URL(n, d); if (statSync(f).isDirectory()) walk(new URL(`${n}/`, d)); else if (n.endsWith('.js')) files.push(f); } };
  walk(root);
  for (const f of files) {
    if (f.pathname.endsWith('/photo-palette.js')) continue;
    const code = readFileSync(f, 'utf8');
    for (const lit of ['vec3(0.78, 0.19, 0.16)', 'vec3(0.043, 0.039, 0.035)', 'vec3(1.0, 0.4, 0.32)']) assert.ok(!code.includes(lit), `${f.pathname} copies ${lit}`);
  }
  assert.match(src('glsl/darkroom.js'), /\$\{photoGLSL\(\)\}/);
  assert.match(src('glsl/units.js'), /\$\{photoGLSL\(\)\}/);
  assert.equal(fragment(5).match(/const vec3 DR_RED\b/g).length, 1, 'the scene shader defines DR_RED once');
});

test('DR_RICH 0 keeps the old darkroom path; sceneDarkroom is drCompose at rest', () => {
  // The bit-for-bit proof is on the GPU: node tools/site/darkroom_bench.mjs (ref against DR_RICH 0).
  assert.match(DARKROOM, /\n#define DR_RICH 1\n/);
  const i = DARKROOM.indexOf('#if DR_RICH'), e = DARKROOM.indexOf('#else', i), z = DARKROOM.indexOf('#endif', e);
  assert.ok(i > 0 && e > i && z > e);
  const old = DARKROOM.slice(e, z);
  // What DR_RICH 0 compiles (the rich branch out, comments and spacing aside), as it was when
  // darkroom_bench last proved it 9bd7f74's darkroom on the GPU. A change here needs that proof again:
  // node tools/site/darkroom_bench.mjs, then record the new hash.
  const plain = (DARKROOM.slice(0, i) + DARKROOM.slice(e + 5, z) + DARKROOM.slice(z + 6)).replace('#define DR_RICH 1\n', '')
    .replace(/\/\/[^\n]*/g, '').replace(/\s+/g, ' ').trim();
  assert.equal(createHash('sha256').update(plain).digest('hex'), '3809f9bdf24d86469ee78076493b6118ad95f42727c62f478ddfa63faed8bdce',
    'DR_RICH 0 changed: re-run node tools/site/darkroom_bench.mjs and, if it is still bit for bit, record the new hash');
  // The old dust: scrolling up 9 px/s on a 34 px lattice, jitter 0.7, twinkling.
  assert.match(old, /vec2 p = \(px \+ vec2\(0\.0, T \* 9\.0\)\) \/ 34\.0;/);
  assert.match(old, /\(hash2\(id\) - 0\.5\) \* 0\.7\) \* 34\.0/);
  assert.match(old, /\* gl \* 0\.6 \* \(0\.5 \+ 0\.5 \* sin\(T \+ b \* 30\.0\)\);/);
  // eR and gD enter as exact multiplies by 1 at rest (on their own, never inside a sum the compiler
  // could fuse), so the old path's arithmetic is unchanged.
  assert.match(DARKROOM, /float tray = smoothstep\(0\.66, 0\.86, uv\.y\) \* eR;/);
  assert.match(old, /float gl = glow \* gD;/);
  assert.match(DARKROOM, /vec3 sceneDarkroom\(vec2 px\) \{ return drCompose\(px, drLight\(px\), drGlow\(px\), 1\.0, 1\.0\); \}/);
});

test('nothing the richer darkroom adds lands on the text over it (drKeep)', () => {
  // The host's measured text box (uKeep), from each mote's edge, so a mote goes whole; without one, the
  // column where a band's heading sits.
  const keep = body(DARKROOM, 'float drKeep(vec2 at, float r)');
  assert.ok(keep.includes('if (uKeep.z > 0.0) return smoothstep(16.0, 48.0, length(max(max(uKeep.xy - at, at - uKeep.xy - uKeep.zw), 0.0)) - r);'));
  assert.ok(keep.includes('return R.x >= R.y ? smoothstep(0.40, 0.50, uv.x) : smoothstep(0.45, 0.58, uv.y);'));
  const rich = DARKROOM.slice(DARKROOM.indexOf('#if DR_RICH'), DARKROOM.indexOf('#else'));
  const adds = rich.split('\n').filter(l => /col \+=/.test(l));
  assert.equal(adds.length, 3, 'point dust, near dust, glints');
  // Each at its own centre and radius: the point's Gaussian (σ 1 px) is gone by 3 px.
  ['* drKeep(cd, 3.0) * gD;', '* drKeep(c, r) * gD;', '* drKeep(cg, rg) * gD;'].forEach((k, i) => assert.ok(adds[i].trim().endsWith(k), adds[i].trim()));
  // The mirror: nothing within 16 px of the box, everything beyond 48.
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const k = (at, r, [x, y, w, h]) => sm(16, 48, Math.hypot(Math.max(x - at[0], at[0] - x - w, 0), Math.max(y - at[1], at[1] - y - h, 0)) - r);
  const box = [96, 300, 420, 180];
  assert.equal(k([200, 400], 10, box), 0, 'inside');
  assert.equal(k([96 - 10 - 16, 400], 10, box), 0, 'a disc 16 px from the box');
  assert.equal(k([96 - 10 - 48, 400], 10, box), 1, 'a disc 48 px from the box');
  // Wired: declared, set per draw from the host's keep, cleared for snapshots.
  assert.match(src('glsl/common.js'), /uniform vec4 uKeep;/);
  const scene = src('scene.js');
  assert.match(scene, /'uKeep'/);
  assert.match(body(scene, 'function draw(s)'), /const k = s\.keep;\n\s*gl\.uniform4f\(U\.uKeep, k \? k\[0\] : 0, k \? k\[1\] : 0, k \? k\[2\] : 0, k \? k\[3\] : 0\);/);
  assert.match(body(scene, 'function renderWorld('), /gl\.uniform4f\(U\.uKeep, 0, 0, 0, 0\);/);
  // The hosts: each band's heading (and a seam's, from the Photography band beside it); the gallery's hero
  // text and the Next card's.
  const home = readFileSync(new URL('../../../static/site/home.js', import.meta.url), 'utf8');
  assert.match(home, /const keep = textBox\(b\.querySelector\('\.band-head'\), r\);/);
  assert.match(home, /e: e < 1 \? e : 0, keep: keepAt\(s\) \};/);
  assert.equal(home.match(/keep: darkKeep\(a, c\) \};/g)?.length, 2, 'both seam returns');
  assert.match(home, /range\.selectNodeContents\(el\);/);
  const hero = readFileSync(new URL('../../../static/site/hero.js', import.meta.url), 'utf8');
  assert.match(hero, /text: hero\?\.querySelector\('\.d-hero-inner'\)/);
  assert.match(hero, /text: next\?\.querySelector\('\.d-next-inner'\)/);
  assert.match(hero, /keep: k \? \[k\[0\], k\[1\] \+ y, k\[2\], k\[3\]\] : undefined/);
});

test('the darkroom\'s motes are the lens\'s circles of confusion and stay inside their cells', () => {
  // Thin lens, f = 50 mm, focused on the room (2 m) at f/2; 66.2 CSS px per mm on a 900 px screen.
  const coc = (z, s = 2000, N = 2, f = 50) => 66.2 * (f / N) * f * Math.abs(z - s) / (z * (s - f));
  assert.ok(Math.abs(coc(1350) / 2 - 10.2) < 0.05, 'near dust at 1.35 m: radius 10.2 px');
  assert.ok(Math.abs(coc(1600) / 2 - 5.3) < 0.05, 'near dust at 1.6 m: radius 5.3 px');
  assert.ok(Math.abs(coc(1800) - 4.7) < 0.05, 'the tray at 1.8 m: a 4.7 px disc');
  const rich = DARKROOM.slice(DARKROOM.indexOf('#if DR_RICH'), DARKROOM.indexOf('#else'));
  for (const s of ['mix(5.3, 10.2, hash(idn + 5.3)) * kv', 'float cn = 90.0 * kv;', '(hash2(idn + 17.9) - 0.5) * 0.6) * cn + 4.0 * kv', 'float rg = min(2.35 * kv, 5.1)',
    '(hash2(ig + 5.7) - 0.5) * 0.55) * 24.0', 'smoothstep(0.12, 0.5, drCrest(cg))', '(id + 0.5 + (hash2(id) - 0.5) * 0.5) * 34.0 + drBob(id)'])
    assert.ok(rich.includes(s), s);
  assert.match(DARKROOM, /vec2\(1\.5 \* sin\(.*\), 2\.5 \* sin\(/);
  // Each evaluated in its own cell only, so each must fit there (CSS px; kv = √(min(W, H) / 900)).
  for (const kv of [0.6, 1, 1.26, 1.55, 2, 3]) {
    assert.ok(0.3 * 90 * kv + 4 * kv + 10.2 * kv + 0.3 <= 45 * kv + 1e-9, `near dust fits its ${90 * kv} px cell`);
    assert.ok(0.275 * 24 + Math.min(2.35 * kv, 5.1) + 0.3 <= 12 + 1e-9, `a glint fits its 24 px cell at kv ${kv}`);
  }
  // A point mote: 8.5 px of jitter and 2.5 of bob, its Gaussian (σ 1 px) gone by 6 px: inside 17.
  assert.ok(0.25 * 34 + 2.5 + 6 <= 17);
});

// ---- Stage 2: the lens's plan and the hold's pacing ------------------------------------------------------

const near = (a, b, e, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} != ${b}`);
const SIZES = [[1440, 900], [390, 844], [2560, 1440]];
// The plate as the GPU has it (terrain-resources.js: feet → km in float32 → half floats → back).
const world = (() => {
  const buf = readFileSync(new URL('../../../static/site/scene/data/plate.bin', import.meta.url));
  const ft = new Uint16Array(buf.buffer, buf.byteOffset, buf.length / 2), km = Float32Array.from(ft, v => v * 0.0003048);
  return { km: L.asGPU(km), raw: km, n: Math.round(Math.sqrt(ft.length)), reds: REDS, jewels: JEWELS, hiked: HIKED };
})();
const BEATS = ['rest', 'letGo', 'circles', 'stop', 'night', 'gather', 'settle', 'band'];
// What folio.js's GLSL was compiled with: fgFt's km a foot (FG_KM, written to four places, float32 on the
// GPU) and the glass's opalescence, a band's and a summit's and a tarn's.
const nums = s => s.split(',').map(Number);
const FG = (() => {
  const km = FOLIO.match(/const float FG_S = [\d.]+, FG_M = [\d.]+, FG_KM = ([\d.]+);/);
  const red = FOLIO.match(/tint = vec3\(\.7, \.12, \.06\); opal = ([\d.]+); gain = \.08;/), tarn = FOLIO.match(/tint = vec3\(\.5, \.78, \.82\); opal = ([\d.]+);/);
  return { km: Math.fround(Number(km[1])), opal: nums(FOLIO.match(/const float FG_OPAL\[7\] = float\[7\]\(([^)]*)\)/)[1]), redOpal: Number(red[1]), tarnOpal: Number(tarn[1]) };
})();
// darkroom.js's cone (drCone: the lamp's place and the spread, screen fractions) and how fast its glow
// and its lamp's bloom fall off across it.
const CONE = (() => {
  const at = DARKROOM.match(/vec2 L = R \* vec2\(([-\d.]+), ([-\d.]+)\);/), by = DARKROOM.match(/return \(px - L\) \/ vec2\(R\.x \* ([\d.]+), R\.y \* ([\d.]+)\);/);
  const k = name => Number(DARKROOM.match(new RegExp(`float ${name}\\(vec2 px\\) \\{ vec2 dl = drCone\\(px\\); return exp\\(-dot\\(dl, dl\\) \\* ([\\d.]+)\\); \\}`))[1]);
  return { at: [Number(at[1]), Number(at[2])], by: [Number(by[1]), Number(by[2])], glow: k('drGlow'), lamp: k('drLamp') };
})();
const drAt = (x, y, W, H, k) => { const dx = (x - CONE.at[0] * W) / (CONE.by[0] * W), dy = (y - CONE.at[1] * H) / (CONE.by[1] * H); return Math.exp(-(dx * dx + dy * dy) * k); };

test('the original lens clock keeps each beat and the hold starts on the resting window', () => {
  assert.equal(HOLD.by.darkroom.pin, 4.98, 'the hold includes the shorter flight and the extra exposure time');
  assert.deepEqual(HELD.darkroom, [L.LENS.surface[0], L.LENS.surface[1]-L.LENS.surface[0]]);
  // Screens a beat, desktop and touch: the lead-in gives way so the rest stays a screen.
  const want = { [HOLD.pin]: [0.99, 0.89, 1.52, 1.47, 1.29, 2.41, 0.47, 1.01], [HOLD.pinTouch]: [0.99, 0.46, 0.78, 0.75, 0.66, 1.24, 0.24, 0.51] };
  for (const pin of [HOLD.pin, HOLD.pinTouch]) {
    const screens = 5.2 * pin + HOLD.leadIn;
    BEATS.forEach((b, k) => {
      const [a, z] = L.LENS.beats[b];
      // The table is to two places; the plan's ±0.02 is met to ±0.01.
      near((lensRaw(z, pin) - lensRaw(a, pin)) * screens, want[pin][k], 0.01, `pin ${pin} ${b}`);
    });
    for (const P of [-0.19, -0.15, -0.1, 0.06, 0.3, 0.7, 0.99, 1.1, 1.19]) near(transitP(darkroomEase(darkroomRaw(P, pin), pin)), P, 2e-3, `pin ${pin} round trip`);
    for (let r = 0; r < 1; r += 0.01) assert.ok(darkroomEase(r + 0.01, pin) >= darkroomEase(r, pin), 'the ease never runs backward');
    // While the band's top edge comes up the screen nothing has moved: the lead-in ends in the rest.
    for (const vh of [900, 844]) {
      const H = holdFor('darkroom', pin), T = 5000, h = vh * (1 + pin * H.pin);
      const P = transitP(easeFor('darkroom', pin)(holdAt(T, T, h, vh, H.leadIn, H.leadOut).p));
      assert.ok(P <= -0.133 && P > L.LENS.beats.rest[0], `pin ${pin} vh ${vh}: the lead-in ends at ${P}`);
    }
  }
  // Each beat keeps one pace: the pace (screens a unit of P) is flat inside every beat and changes only in
  // a step of ±0.006 about its boundary; the lead-in's stretch gives way by -0.133, before the lens lets go.
  for (const pin of [HOLD.pin, HOLD.pinTouch]) {
    const pace = P => (lensRaw(P + 1e-5, pin) - lensRaw(P - 1e-5, pin)) / 2e-5;
    BEATS.forEach(b => {
      const [a, z] = L.LENS.beats[b], from = b === 'rest' ? a + 0.001 : a + 0.007, to = b === 'rest' ? -0.143 : z - 0.007, p0 = pace(from);
      for (let P = from; P <= to; P += 0.001) near(pace(P) / p0, 1, 1e-6, `pin ${pin}: ${b} keeps one pace at ${P}`);
    });
    const half = (pace(-0.19) + pace(-0.1)) / 2;
    let lo = -0.16, hi = -0.11;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (pace(m) > half) lo = m; else hi = m; }
    assert.ok(lo <= -0.133, `pin ${pin}: the lead-in gives way at ${lo}`);
  }
  assert.equal(easeFor('darkroom'), darkroomEase);
  assert.equal(easeFor('darkroom', HOLD.pinTouch)(0.37), darkroomEase(0.37, HOLD.pinTouch));
  assert.equal(holdFor('darkroom').leadOut, 0, 'the band is held to the very end');
});

test('Sidereal retains the approach and hands off to the prints on a reversible clock', () => {
  for (const [pin, seconds] of [[HOLD.pin, 20], [HOLD.pinTouch, 10.286]]) {
    const hold = holdFor('darkroom',pin);
    const span = hold.pin * pin + hold.leadIn;
    const ease = easeFor('darkroom', pin);
    near(hold.pin * pin / .6, seconds, .001);
    near(darkroomRaw(-.13,pin)*span, .99, 1e-8);
    let previous = 0;
    for (let i=0; i<=1400; ++i) {
      const p=(i-200)/1000;
      const raw=darkroomRaw(p,pin);
      assert.ok(raw>=previous);
      near(transitP(ease(raw)),p,1e-8);
      previous=raw;
    }
  }
});

test('the original exposure curve preserves the relative timing of the sunrise and print release', () => {
  for (const [pin, seconds] of [[HOLD.pin, 16.108], [HOLD.pinTouch, 9.053]]) {
    const hold = holdFor('darkroom', pin);
    const screens = HOLD.by.darkroom.pin * pin + hold.leadIn;
    const reference = 5.2 * pin + HOLD.leadIn;
    const stretch = P => (afterimageRaw(P, pin) * screens - lensRaw(P, pin) * reference) / pin;
    near(screens/.6, seconds, .001);
    near(afterimageRaw(-.13, pin) * screens, .99, 1e-8);
    near(stretch(.76), -.57, .0001);
    near(stretch(1.2)-stretch(.76), .35, .0001);
    let previous = 0;
    for (let i = 0; i <= 1400; i++) {
      const P = (i - 200) / 1000;
      const added = stretch(P);
      if (P <= .08) near(added, 0, 1e-9);
      if (P <= .755) assert.ok(added <= previous+1e-9);
      if (P >= .765) assert.ok(added >= previous-1e-9);
      previous = added;
      near(transitP(darkroomEase(darkroomRaw(P, pin), pin)), P, 1e-8);
    }
    // The gain and release of the shutter pause must leave no velocity step.
    const h = 1e-7;
    for (const P of [.755, .795, .84, .89, .925, 1.17, 1.2]) {
      near((stretch(P + h) - 2 * stretch(P) + stretch(P - h)) / h, 0, 1e-5);
    }
  }
});

test('the lens: f/8, f/1.41, f/32, f/2; focus leaves the glass for the room once; the exposure is held', () => {
  const { LENS, stopAt, focusAt, exposureAt, coc, cocAt, kvOf, airy, lampAt, MIRROR } = L;
  // The beats tile the clock.
  BEATS.slice(1).forEach((b, k) => assert.equal(LENS.beats[b][0], LENS.beats[BEATS[k]][1], `${b} follows ${BEATS[k]}`));
  assert.deepEqual([LENS.beats.rest[0], LENS.beats.band[1]], [-0.2, 1.2]);
  assert.deepEqual(LENS.open, LENS.beats.letGo);
  assert.deepEqual(LENS.close, LENS.beats.stop);
  assert.ok(LENS.reopen[0] === LENS.beats.gather[0] && LENS.reopen[1] <= LENS.beats.gather[1]);
  // The knots (±0.5%).
  for (const [P, N] of [[-0.2, 8], [-0.13, 8], [0.06, Math.SQRT2], [0.32, Math.SQRT2], [0.556, 32], [0.74, 32], [0.98, 2], [1.2, 2]]) near(stopAt(P) / N, 1, 5e-3, `f-number at ${P}`);
  // The aperture's one arc: open, closed, open; never back over a beat.
  for (let P = -0.2; P < 1.2; P += 0.002) {
    const d = stopAt(P + 0.002) - stopAt(P);
    if (P + 0.002 <= LENS.open[1]) assert.ok(d <= 1e-12, `opening at ${P}`);
    else if (P >= LENS.close[0] && P + 0.002 <= LENS.close[1]) assert.ok(d >= -1e-12, `closing at ${P}`);
    else if (P >= LENS.reopen[0]) assert.ok(d <= 1e-12, `reopening at ${P}`);
    assert.ok(focusAt(P + 0.002) >= focusAt(P) - 1e-9, 'focus never comes back');
  }
  near(focusAt(-0.2), LENS.z.glass, 1e-9); near(focusAt(0.06), LENS.z.room, 1e-9); near(focusAt(1.2), LENS.z.room, 1e-9);
  near(exposureAt(-0.2), 1, 1e-12);
  for (const P of [0.06, 0.3, 0.5, 0.9, 1.2]) near(exposureAt(P), Math.sqrt(8 / Math.SQRT2), 1e-9, 'the shutter holds the exposure');
  // A source at the focus is a point; the window is sharp at rest.
  for (const z of [1000, 1750, 2000]) assert.equal(coc(z, z, 2, 66.2), 0);
  assert.equal(cocAt(-0.2, LENS.z.glass, 1440, 900), 0);
  // The circles frame: the glass's circles, and the lantern's reflection, the one near-sharp point.
  [60.0, 39.5, 75.9].forEach((c, k) => near(cocAt(LENS.at, LENS.z.glass, ...SIZES[k]), c, 0.1, `c_W at ${SIZES[k]}`));
  near(cocAt(LENS.at, LENS.z.lantern, 1440, 900), 8.6, 0.1);
  near(kvOf(1440, 900), 66.2, 1e-12);
  near(airy(32, kvOf(1440, 900)), 2.84, 0.01, 'the Airy disc at f/32');
  // Petzval: a circle at the corner is 18% wider.
  near(cocAt(LENS.at, LENS.z.glass, 1440, 900, 1) / cocAt(LENS.at, LENS.z.glass, 1440, 900, 0), 1.18, 1e-12);
  // The lantern: idle at rest, toward the summits once the lens is open, the safelight's lamp at the end.
  for (const [P, at] of [[-0.2, MIRROR.idle], [0.5, LENS.lamp.walk], [1.2, LENS.lamp.top]]) lampAt(P).forEach((v, i) => near(v, at[i], 1e-12, `the lantern at ${P}`));
  assert.deepEqual([...LENS.lamp.top], [0.5, -0.1], 'darkroom.js drCone\'s lamp');
  // (Carried on through the circles, so they are never a still frame: at least 100 px of it on desktop.)
  const [a, b] = [lampAt(LENS.beats.circles[0]), lampAt(LENS.beats.circles[1])];
  assert.ok(Math.hypot((a[0] - b[0]) * 1440, (a[1] - b[1]) * 900) >= 100, 'the lantern moves through the circles');
  assert.equal(LENS.lamp.span[1], LENS.close[0], 'set down as the iris closes');
  assert.ok(DARKROOM.includes('vec2 L = R * vec2(0.5, -0.1);'));
});

test('lens-plan.js imports nothing, and every copy in it is its source\'s', () => {
  const plan = src('lens-plan.js');
  assert.doesNotMatch(plan, /^\s*import\b|\bimport\s*\(/m, 'a worker loads it by URL: no imports (their ?v= is lost)');
  const { MIRROR } = L;
  assert.equal(MIRROR.size, TERRAIN.size);
  assert.equal(MIRROR.ft, FG.km, 'the plate\'s feet as fgFt divides them out (FG_KM as compiled)');
  assert.notEqual(FG.km, Math.fround(FT), 'if folio.js writes FT in full, the plan follows it');
  assert.equal(MIRROR.module, GLASS.module); assert.deepEqual([...MIRROR.bands], GLASS.bands);
  assert.equal(MIRROR.top, GLASS.top); assert.equal(MIRROR.focal, GLASS.focal);
  assert.deepEqual([...MIRROR.opal], FG.opal);
  const red = FOLIO.match(/tint = vec3\(([^)]*)\); opal = ([\d.]+); gain = \.08;/);
  assert.deepEqual([...MIRROR.redTint], nums(red[1])); assert.equal(MIRROR.redOpal, FG.redOpal);
  assert.equal(MIRROR.tarnOpal, FG.tarnOpal);
  assert.ok(FOLIO.includes(`const vec3 FG_LANTERN = vec3(${MIRROR.lantern.map(v => (v === 1 ? '1.0' : String(v).replace(/^0/, ''))).join(', ')});`), 'the lantern\'s colour');
  assert.ok(FOLIO.includes('FG_LANTERN * pow(light, 3.0)'), 'the lantern\'s colour, where it lights the glass');
  assert.ok(FOLIO.includes(`const vec3 BRASS = vec3(${MIRROR.brass.join(', ')});`));
  assert.ok(FOLIO.includes(`float light = exp(-pow(length(px - lamp) / (${MIRROR.reach}.0 * ns), 2.0))`), 'the lantern\'s reach');
  assert.ok(FOLIO.includes('FG_NIGHT_AREA = 1425.0 * 900.0') && MIRROR.area === 1425 * 900 && FOLIO.includes('mix(1.0, sqrt(R.x * R.y / FG_NIGHT_AREA), gNight)'), 'its reach at night');
  assert.equal(L.reachAt(1425, 900, -0.2), MIRROR.reach); assert.equal(L.reachAt(390, 844), MIRROR.reach * Math.sqrt(390 * 844 / MIRROR.area));
  assert.ok(FOLIO.includes(`vec2 idle = R * vec2(${MIRROR.idle.map(v => String(v).replace(/^0/, '')).join(', ')})`), 'the lantern\'s idle place');
  assert.deepEqual([...MIRROR.drRed], [...PHOTO.scene.red]); assert.deepEqual([...MIRROR.drLamp], [...PHOTO.scene.lamp]);
  // The framing, the bubbles and the came as fgShade draws them.
  assert.ok(FOLIO.includes('float fgSpan() { return min(${f(GLASS.top)}, 1.07 * FG_S * min(1.0, R.y / R.x) * .97) / ${f(GLASS.focal)}; }'.replace(/\$\{f\(GLASS\.(\w+)\)\}/g, (_, k) => GLASS[k].toFixed(4))));
  for (const [W, H] of SIZES) near(L.spanOf(W, H), Math.min(GLASS.top, 1.07 * TERRAIN.size * Math.min(1, H / W) * 0.97) / GLASS.focal, 1e-12);
  for (const line of ['float seed = float(band) * 7.3 + glow * 3.1;', 'vec2 bi = floor(px / 7.0);', 'vec2 bo = (hash2(bi + seed) - .5) * 4.0;',
    'float bub = step(band == 1 ? .95 : .99, hash(bi + seed * 3.0)) * (1.0 - opal) * step(float(band), 2.5);', 'br = .7 + .9 * hash(bi + 5.0);',
    'float w = clamp(mpx * .09, 1.1, 2.2)', 'vec2 fgMap(vec2 px) { return vec2(FG_S * .5) + vec2(px.x - R.x * .5, R.y * .5 - px.y) / R.y * fgSpan(); }'])
    assert.ok(FOLIO.includes(line), line);
  // The safelight the pools add up to.
  for (const line of ['float drGlow(vec2 px) { vec2 dl = drCone(px); return exp(-dot(dl, dl) * 2.0); }', 'float drLamp(vec2 px) { vec2 dl = drCone(px); return exp(-dot(dl, dl) * 14.0); }',
    `col += DR_RED * drGlow(px) * ${L.LENS.pool.red};`, `col += DR_LAMP * drLamp(px) * ${L.LENS.pool.lampAmp};`, 'return (px - L) / vec2(R.x * 0.6, R.y * 0.8);'])
    assert.ok(DARKROOM.includes(line), line);
  // The hash, step by step in float32 as common.js has it.
  const common = src('glsl/common.js');
  assert.ok(common.includes('float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }'));
  assert.ok(common.includes('vec2 hash2(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }'));
  const f32 = x => Math.fround(x), fr = x => f32(x - Math.floor(x));
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 4000; n++) {
    const x = Math.floor(rnd() * 600) + [0, 0.5, 7.3, 21.9][n % 4], y = Math.floor(rnd() * 400) + [0, 3.1, 5.3, 71.3][n % 4];
    // Written out again from the GLSL, independently of lens-plan.js's arrangement.
    // p3 = fract(p.xyx * k); p3 += dot(p3, p3.yzx + 33.33).
    const stir = k => {
      const p = [fr(f32(f32(x) * f32(k[0]))), fr(f32(f32(y) * f32(k[1]))), fr(f32(f32(x) * f32(k[2])))];
      const d = f32(f32(f32(p[0] * f32(p[1] + f32(33.33))) + f32(p[1] * f32(p[2] + f32(33.33)))) + f32(p[2] * f32(p[0] + f32(33.33))));
      return p.map(v => f32(v + d));
    };
    const q = stir([0.1031, 0.1031, 0.1031]), h = L.hash(x, y);
    assert.equal(h, fr(f32(f32(q[0] + q[1]) * q[2])));
    assert.ok(h >= 0 && h < 1);
    // hash2: fract((p3.xx + p3.yz) * p3.zy).
    const r = stir([0.1031, 0.1030, 0.0973]);
    assert.deepEqual(L.hash2(x, y), [fr(f32(f32(r[0] + r[1]) * r[2])), fr(f32(f32(r[0] + r[2]) * r[1]))]);
  }
  // The plate as terrain-resources.js uploads it, and reads it back.
  assert.ok(Buffer.from(L.toHalf(world.raw).buffer).equals(Buffer.from(toHalf(world.raw).buffer)), 'toHalf');
  assert.ok(src('terrain-resources.js').includes(`const fromHalf = ${L.fromHalf.toString()};`), 'fromHalf');
  for (const [v, h] of [[1, 0x3c00], [0.5, 0x3800], [65504, 0x7bff], [0, 0]]) { assert.equal(L.toHalf([v])[0], h); assert.equal(L.fromHalf(h), v); }
  // The came, as leadCell finds it, on every kind of cell.
  seed = 5;
  for (let n = 0; n < 3000; n++) {
    const v = [0, 1, 2, 3].map(() => 1000 + rnd() * 4000), mid = 1000 + rnd() * 4000, thr = [1200, 1700, 2400, 3200, 4000, 4800][n % 6];
    if (n % 7 === 0) { v[0] = v[2] = thr + 50; v[1] = v[3] = thr - 50; }
    assert.deepEqual(L.cameSegs(v, mid, thr), leadCell(v, mid, thr).segs);
  }
});

// fgShade's glass at a W×H screen, written out again from folio.js: the plate filtered as the GPU does
// (LINEAR, clamped to the edge, texel centres at (i + .5) / n), fgFt over FG_KM as compiled, fgLeading's
// corners (00, 10, 01, 11), fgMS, then the summits' and the tarns' sheets over the band's.
function shaderGlass(W, H) {
  const { km, n } = world, SZ = TERRAIN.size, M = GLASS.module, C = SZ / 2;
  const span = Math.min(GLASS.top, 1.07 * SZ * Math.min(1, H / W) * 0.97) / GLASS.focal, kpx = span / H;
  const texel = (i, j) => km[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
  const fgFt = (x, z) => {
    const s = x / SZ * n - 0.5, t = z / SZ * n - 0.5, i = Math.floor(s), j = Math.floor(t), a = s - i, b = t - j;
    return ((texel(i, j) * (1 - a) + texel(i + 1, j) * a) * (1 - b) + (texel(i, j + 1) * (1 - a) + texel(i + 1, j + 1) * a) * b) / FG.km;
  };
  const fgMS = (u, v, c, mid, thr) => {
    const b = c.map(h => h > thr), k = b.filter(Boolean).length;
    if (k === 0) return 1;
    if (k === 4) return -1;
    const dd = [u + v, 1 - u + v, u + 1 - v, 2 - u - v].map(d => (d - 0.5) * 0.70711);
    if (k === 1) return dd[b.indexOf(true)];
    if (k === 3) return -dd[b.indexOf(false)];
    if (b[0] && b[1]) return v - 0.5;
    if (b[2] && b[3]) return 0.5 - v;
    if (b[0] && b[2]) return u - 0.5;
    if (b[1] && b[3]) return 0.5 - u;
    const up = mid > thr;
    if (b[0]) return up ? -Math.min(dd[1], dd[2]) : Math.min(dd[0], dd[3]);
    return up ? -Math.min(dd[0], dd[3]) : Math.min(dd[1], dd[2]);
  };
  return (px, py) => {
    const x = C + (px - W / 2) / H * span, z = C + (H / 2 - py) / H * span;
    const mx = (x - C) / M, mz = (z - C) / M, i = Math.floor(mx), j = Math.floor(mz), ox = C + i * M, oz = C + j * M;
    const c = [fgFt(ox, oz), fgFt(ox + M, oz), fgFt(ox, oz + M), fgFt(ox + M, oz + M)], mid = fgFt(ox + M / 2, oz + M / 2);
    let band = 0, came = 1e3;
    for (const t of GLASS.bands) { const sd = fgMS(mx - i, mz - j, c, mid, t); band += sd < 0 ? 1 : 0; came = Math.min(came, Math.abs(sd)); }
    let edge = came * M, glow = 0, opal = FG.opal[band], glass = band;
    for (const r of REDS) {
      const s = Math.max(Math.abs(x - r.c[0]) - r.h[0], Math.abs(z - r.c[1]) - r.h[1]);
      if (s > M) continue;
      edge = Math.min(edge, Math.abs(s));
      if (s < 0) { glow = 1; opal = FG.redOpal; glass = 7; }
    }
    for (const t of JEWELS) {
      const s = Math.abs(x - t.p[0]) + Math.abs(z - t.p[1]) - Math.max(0.3, t.r * 1.1);
      if (s > M) continue;
      edge = Math.min(edge, Math.abs(s) * 0.70711);
      if (s < 0) { opal = FG.tarnOpal; glass = 8; }
    }
    return { band, glow, opal, glass, came: edge / kpx, w: Math.min(2.2, Math.max(1.1, M / kpx * 0.09)) };
  };
}

test('what the plan reads off the window and the darkroom is what their shaders draw, number for number', () => {
  const f32 = Math.fround;
  let seed = 3;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [W, H] of SIZES) {
    const tag = `${W}×${H}`, glass = L.makeGlass(W, H, world), gpu = shaderGlass(W, H);
    // The glass at random points: its band, its sheet and the came.
    for (let k = 0; k < 2000; k++) {
      const x = rnd() * W, y = rnd() * H, a = glass.at(x, y), b = gpu(x, y);
      assert.deepEqual([a.band, a.glow, a.opal, a.glass], [b.band, b.glow, b.opal, b.glass], `${tag}: the glass at ${x}, ${y}`);
      near(a.came, b.came, 1e-6, `${tag}: the came at ${x}, ${y}`);
    }
    // Every summit's and tarn's middle is its own sheet. (Their middles sit on the module lattice, where
    // which cell, so which band, is a rounding tie; the sheet over it is not.)
    for (const r of REDS) {
      const [x, y] = glass.toPx(r.c[0], r.c[1]), a = glass.at(x, y), b = gpu(x, y);
      assert.deepEqual([a.glow, a.opal, a.glass], [b.glow, b.opal, b.glass]); assert.deepEqual([b.glow, b.opal, b.glass], [1, FG.redOpal, 7], `${tag}: a summit is red glass`);
    }
    for (const t of JEWELS) {
      const [x, y] = glass.toPx(t.p[0], t.p[1]);
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const a = glass.at(x, y), b = gpu(x, y);
      assert.deepEqual([a.opal, a.glass], [b.opal, b.glass]); assert.deepEqual([b.opal, b.glass], [FG.tarnOpal, 8], `${tag}: a tarn is pale glass`);
    }
    assert.equal(glass.w, gpu(0, 0).w, `${tag}: the came's width`);
    // folio.js's bubbles (fgShade: a 7 px lattice; the band's seed, its keep, the jitter and the ring),
    // found again where the glass is the band and glow they were drawn for and clear of the came.
    const B = { cell: 7, band: 7.3, glow: 3.1, seedy: 0.95, clear: 0.99, jitter: 4, base: 0.7, spread: 0.9, salt: 5, ring: 0.7, clearBands: 2.5 };
    for (const line of [`float seed = float(band) * ${B.band} + glow * ${B.glow};`, `vec2 bi = floor(px / ${B.cell}.0);`, `vec2 bo = (hash2(bi + seed) - .5) * ${B.jitter}.0;`,
      `float bub = step(band == 1 ? ${String(B.seedy).slice(1)} : ${String(B.clear).slice(1)}, hash(bi + seed * 3.0)) * (1.0 - opal) * step(float(band), ${B.clearBands});`,
      `float bd = length(px - (bi + .5) * ${B.cell}.0 - bo), br = ${String(B.base).slice(1)} + ${String(B.spread).slice(1)} * hash(bi + ${B.salt}.0);`,
      `smoothstep(.6, .0, abs(bd - br * ${String(B.ring).slice(1)}))`]) assert.ok(FOLIO.includes(line), line);
    const want = [];
    for (let by = 0; by * B.cell < H; by++) for (let bx = 0; bx * B.cell < W; bx++) for (let band = 0; band < B.clearBands; band++) for (const glow of [0, 1]) {
      const sd = f32(f32(band * f32(B.band)) + f32(glow * f32(B.glow))), s3 = f32(sd * 3);
      if (L.hash(f32(bx + s3), f32(by + s3)) < f32(band === 1 ? B.seedy : B.clear)) continue;
      const [ox, oy] = L.hash2(f32(bx + sd), f32(by + sd));
      const x = (bx + 0.5) * B.cell + f32(f32(ox - 0.5) * B.jitter), y = (by + 0.5) * B.cell + f32(f32(oy - 0.5) * B.jitter);
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const g = gpu(x, y);
      if (g.band !== band || g.glow !== glow || g.came < g.w + 1) continue;
      want.push(`${x},${y},${(B.base + B.spread * L.hash(f32(bx + B.salt), f32(by + B.salt))) * B.ring}`);
    }
    const cen = L.census(W, H, world);
    assert.deepEqual(cen.seeds.map(s => `${s.x},${s.y},${s.r}`).sort(), want.sort(), `${tag}: the seeds are the bubbles`);
    // A bubble's light is its ring's (bub: its length, through the glass's opalescence).
    const per = cen.seeds.map(s => s.weight / (s.r * (1 - gpu(s.x, s.y).opal)));
    for (const v of per) near(v / per[0], 1, 1e-12, `${tag}: a seed's light, its ring through its glass`);
    // darkroom.js's motes (DR_RICH), written out again: the beam's points (a 34 px lattice, one cell in
    // ten), the near dust (90 px cells), the tray's glints (24 px), each at its brightest, left of the
    // text the drKeep way.
    const D = { cell: 34, keep: 0.9, jit: 0.5, amp: 0.3, size: 3, ncell: 90, nsalt: 71.3, nkeep: 0.9, r: [5.3, 10.2], rsalt: 5.3, osalt: 17.9, njit: 0.6, namp: 0.25, ref: 7, cap: 1.3,
      gcell: 24, gsalt: 5.7, gjit: 0.55, gr: 2.35, gmax: 5.1, tray: [0.66, 0.86], lsalt: 9.1, lkeep: 0.35, bsalt: 3.3, bright: [0.55, 0.45], gamp: 0.5, gbase: 0.4 };
    const g1 = v => (Number.isInteger(v) ? v.toFixed(1) : String(v));
    const rich = DARKROOM.slice(DARKROOM.indexOf('#if DR_RICH'), DARKROOM.indexOf('#else'));
    for (const line of [`vec2 id = floor(px / ${g1(D.cell)});`, `if (hash(id) > ${D.keep}) {`, `vec2 cd = (id + 0.5 + (hash2(id) - 0.5) * ${D.jit}) * ${g1(D.cell)} + drBob(id);`,
      `col += DR_DUST * exp(-d * d * 0.5) * glow * ${D.amp} * drKeep(cd, ${g1(D.size)}) * gD;`, `float cn = ${g1(D.ncell)} * kv;`, `vec2 idn = floor(px / cn), hn = hash2(idn + ${D.nsalt});`,
      `if (hn.x > ${D.nkeep}) {`, `float r = mix(${D.r[0]}, ${D.r[1]}, hash(idn + ${D.rsalt})) * kv;`, `vec2 c = (idn + 0.5 + (hash2(idn + ${D.osalt}) - 0.5) * ${D.njit}) * cn + `,
      `float a = min(${D.cap}, ${D.namp} * gc * gc * gc * (${g1(D.ref)} / r) * (${g1(D.ref)} / r));`, `col += DR_NEAR * (0.8 + 0.2 * (1.0 - rho * rho)) * clamp((r - dc) / 0.6 + 0.5, 0.0, 1.0) * a * drKeep(c, r) * gD;`,
      `vec2 ig = floor(px / ${g1(D.gcell)}), cg = (ig + 0.5 + (hash2(ig + ${D.gsalt}) - 0.5) * ${D.gjit}) * ${g1(D.gcell)};`,
      `float rg = min(${D.gr} * kv, ${D.gmax}), dg = length(px - cg), tg = smoothstep(${D.tray[0]}, ${D.tray[1]}, cg.y / R.y) * eR;`,
      `if (dg < rg + 0.3 && tg > 0.0 && hash(ig + ${D.lsalt}) > ${D.lkeep}) {`, `float lit = smoothstep(0.12, 0.5, drCrest(cg)) * (${D.bright[0]} + ${D.bright[1]} * hash(ig + ${D.bsalt}));`,
      `col += DR_CREST * clamp((rg - dg) / 0.6 + 0.5, 0.0, 1.0) * lit * tg * (${D.gbase} + drGlow(cg)) * ${D.gamp} * drKeep(cg, rg) * gD;`]) assert.ok(rich.includes(line), line);
    const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (const line of ['if (uKeep.z > 0.0) return smoothstep(16.0, 48.0, length(max(max(uKeep.xy - at, at - uKeep.xy - uKeep.zw), 0.0)) - r);',
      'return R.x >= R.y ? smoothstep(0.40, 0.50, uv.x) : smoothstep(0.45, 0.58, uv.y);']) assert.ok(DARKROOM.includes(line), line);
    for (const box of [undefined, [40, 120, 0.35 * W, 0.4 * H]]) {
      const keep = (x, y, r) => (box ? ss(16, 48, Math.hypot(Math.max(box[0] - x, x - box[0] - box[2], 0), Math.max(box[1] - y, y - box[1] - box[3], 0)) - r)
        : W >= H ? ss(0.4, 0.5, x / W) : ss(0.45, 0.58, y / H));
      const glow = (x, y) => drAt(x, y, W, H, CONE.glow), kv = Math.sqrt(Math.min(W, H) / 900), SEEN = 2 / 255;
      const pts = [], nr = [], gl = [];
      for (let j = 0; j * D.cell < H; j++) for (let i = 0; i * D.cell < W; i++) {
        if (!(L.hash(i, j) > f32(D.keep))) continue;
        const [hx, hy] = L.hash2(i, j), x = (i + 0.5 + (hx - 0.5) * D.jit) * D.cell, y = (j + 0.5 + (hy - 0.5) * D.jit) * D.cell, a = D.amp * glow(x, y) * keep(x, y, D.size);
        if (x < W && y < H && a >= SEEN) pts.push([x, y, a, 0]);
      }
      const cn = D.ncell * kv, ad = v => (k => f32(k + f32(v)));
      for (let j = 0; j * cn < H; j++) for (let i = 0; i * cn < W; i++) {
        if (!(L.hash2(ad(D.nsalt)(i), ad(D.nsalt)(j))[0] > f32(D.nkeep))) continue;
        const r = (D.r[0] + (D.r[1] - D.r[0]) * L.hash(ad(D.rsalt)(i), ad(D.rsalt)(j))) * kv, [ox, oy] = L.hash2(ad(D.osalt)(i), ad(D.osalt)(j));
        const x = (i + 0.5 + (ox - 0.5) * D.njit) * cn, y = (j + 0.5 + (oy - 0.5) * D.njit) * cn, g = glow(x, y);
        const a = Math.min(D.cap, D.namp * g * g * g * (D.ref / r) * (D.ref / r)) * keep(x, y, r);
        if (x < W && y < H && a >= SEEN) nr.push([x, y, a, r]);
      }
      const rg = Math.min(D.gr * kv, D.gmax);
      for (let j = 0; j * D.gcell < H; j++) for (let i = 0; i * D.gcell < W; i++) {
        const [ox, oy] = L.hash2(ad(D.gsalt)(i), ad(D.gsalt)(j)), x = (i + 0.5 + (ox - 0.5) * D.gjit) * D.gcell, y = (j + 0.5 + (oy - 0.5) * D.gjit) * D.gcell, tg = ss(D.tray[0], D.tray[1], y / H);
        if (!(tg > 0 && L.hash(ad(D.lsalt)(i), ad(D.lsalt)(j)) > f32(D.lkeep)) || x >= W || y >= H) continue;
        const a = (D.bright[0] + D.bright[1] * L.hash(ad(D.bsalt)(i), ad(D.bsalt)(j))) * tg * (D.gbase + glow(x, y)) * D.gamp * keep(x, y, rg);
        if (a >= SEEN) gl.push([x, y, a, rg]);
      }
      const m = L.motes(W, H, box), same = (got, exp, what) => {
        const k = v => `${v[0].toFixed(6)},${v[1].toFixed(6)}`, byKey = new Map(exp.map(v => [k(v), v]));
        assert.equal(got.length, exp.length, `${tag} ${what}: how many`);
        for (const d of got) {
          const e = byKey.get(k([d.x, d.y]));
          assert.ok(e, `${tag} ${what}: a mote at ${d.x}, ${d.y} the shader has none at`);
          near(d.a, e[2], 1e-9 * Math.max(1, e[2]), `${tag} ${what}: brightness`); near(d.r, e[3], 1e-9, `${tag} ${what}: radius`);
        }
      };
      same(m.points, pts, 'points'); same(m.near, nr, 'near dust'); same(m.glints, gl, 'glints');
    }
    // The safelight's glow and its lamp's bloom (drGlow, drLamp) and the pools' widths they imply.
    for (let j = 0; j <= 20; j++) for (let i = 0; i <= 20; i++) {
      const x = i / 20 * W, y = j / 20 * H;
      near(L.glowAt(x, y, W, H), drAt(x, y, W, H, CONE.glow), 1e-12, `${tag}: drGlow`);
      near(L.lampGlowAt(x, y, W, H), drAt(x, y, W, H, CONE.lamp), 1e-12, `${tag}: drLamp`);
    }
  }
  // exp(-k |dl|²) is a Gaussian of σ = spread / √(2k).
  [0, 1].forEach(i => {
    near(L.LENS.pool.glow[i], CONE.by[i] / Math.sqrt(2 * CONE.glow), 1e-15, 'the glow\'s width');
    near(L.LENS.pool.lamp[i], CONE.by[i] / Math.sqrt(2 * CONE.lamp), 1e-15, 'the lamp\'s width');
  });
  assert.deepEqual([...L.LENS.lamp.top], CONE.at, 'the lamp, where the cone starts');
});

test('the thinning: brightest first under the lantern, crowns only where it reaches, the spare seeds feed the dust', () => {
  const { KIND, LANDS, MIRROR } = L;
  // What the lantern gives a point on the glass, and the plan's priority: a seed by its light through its
  // glass, a crown (thinner, its line along the came) by less.
  const light = (x, y, [lx, ly], r) => Math.exp(-((x - lx) ** 2 + (y - ly) ** 2) / r ** 2);
  for (const [W, H] of SIZES) {
    const r = L.reachAt(W, H);
    const score = (c, lamp) => c.kind === KIND.seed ? c.weight * (0.02 + 0.17 * light(c.x, c.y, lamp, r)) : c.weight * 0.45 * (0.05 + 0.55 * light(c.x, c.y, lamp, r));
    const cen = L.census(W, H, world), sel = L.select(W, H, cen), tag = `${W}×${H}`;
    // The came's crowns are sources only where the lantern reaches them, and all the way to that edge.
    const lit = cen.crowns.map(c => light(c.x, c.y, cen.lamp, r));
    assert.ok(cen.crowns.length > 0 && Math.min(...lit) >= 0.15, `${tag}: every crown is lantern-lit`);
    assert.ok(Math.min(...lit) < 0.17, `${tag}: the crowns reach to where the lantern leaves off (${Math.min(...lit)})`);
    // One lead line is one line, however many bands it bounds.
    assert.equal(new Set(cen.crowns.map(c => `${c.x},${c.y}`)).size, cen.crowns.length, `${tag}: each crown counted once`);
    // Poisson-disk, brightest first: no two kept within dmin of each other or of a fixed unit, and every
    // source thinned away lies within dmin of a fixed unit or of a kept one at least as bright.
    const cands = [...cen.seeds.map(s => ({ ...s, kind: KIND.seed })), ...cen.crowns.map(c => ({ ...c, kind: KIND.crown }))].map(c => ({ ...c, score: score(c, cen.lamp) }));
    const k = c => `${c.kind},${c.x},${c.y}`, keptKeys = new Set(sel.units.filter(u => (u.kind === KIND.seed || u.kind === KIND.crown) && !u.late).map(k));
    const kept = cands.filter(c => keptKeys.has(k(c))), thinned = cands.filter(c => !keptKeys.has(k(c)));
    assert.equal(kept.length, sel.stats.kept, `${tag}: the kept are sources`);
    const fixed = sel.units.filter(u => u.kind === KIND.summit || u.kind === KIND.tarn), d2 = sel.dmin ** 2;
    const close = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < d2;
    kept.forEach((a, i) => {
      assert.ok(!fixed.some(f => close(a, f)), `${tag}: a kept source clear of the fixed`);
      for (let j = i + 1; j < kept.length; j++) assert.ok(!close(a, kept[j]), `${tag}: kept sources dmin apart`);
    });
    for (const c of thinned) assert.ok(fixed.some(f => close(c, f)) || kept.some(o => o.score >= c.score && close(c, o)), `${tag}: ${k(c)} gave way to a brighter one`);
    assert.ok(sel.stats.kept > 20, `${tag}: thinning keeps a field of sources`);
  }
  // When the summits' circles leave no seed room (here a summit every 40 px), the spare seeds come late:
  // each visible mote still gets its own source, a seed nobody else took.
  const [W, H] = SIZES[0], cen = L.census(W, H, world), s0 = cen.summits[0], summits = [];
  for (let y = 20; y < H; y += 40) for (let x = 20; x < W; x += 40) summits.push({ ...s0, x, y });
  const sel = L.select(W, H, { ...cen, summits }), late = sel.units.filter(u => u.late);
  assert.equal(sel.stats.kept, 0, 'no seed kept');
  assert.equal(sel.stats.fed, sel.stats.points + sel.stats.near, 'every mote fed');
  assert.equal(late.length, sel.stats.fed, 'all of them late');
  const seeds = new Set(cen.seeds.map(s => `${s.x},${s.y}`)), used = new Set(late.map(u => `${u.x},${u.y}`));
  assert.equal(used.size, late.length, 'a seed feeds one mote');
  for (const u of late) assert.ok(u.kind === KIND.seed && seeds.has(`${u.x},${u.y}`) && (u.tkind === LANDS.point || u.tkind === LANDS.near), 'a late unit is a seed, to a mote');
});

test('the census and the selection: discs cover half the frame at every size, each its own light, every mote fed', () => {
  const { KIND, LANDS } = L;
  for (const [W, H] of SIZES) {
    const cen = L.census(W, H, world), sel = L.select(W, H, cen), tag = `${W}×${H}`;
    near(sel.coverage, L.LENS.coverage, 0.05, `${tag} coverage`);
    // Measured again, pixel by pixel: the circles every unit makes at P 0.2 (a diameter each, the
    // field's curve with them) cover half the frame.
    assert.equal(L.LENS.at, 0.2); assert.equal(L.LENS.coverage, 0.5);
    const hit = new Uint8Array(W * H);
    for (const u of sel.units) {
      if (u.late) continue;
      const r2 = ((u.x - W / 2) ** 2 + (u.y - H / 2) ** 2) / ((W / 2) ** 2 + (H / 2) ** 2), r = L.cocAt(0.2, u.z, W, H, r2) / 2;
      for (let y = Math.max(0, Math.floor(u.y - r)); y <= Math.min(H - 1, Math.ceil(u.y + r)); y++) for (let x = Math.max(0, Math.floor(u.x - r)); x <= Math.min(W - 1, Math.ceil(u.x + r)); x++) {
        if ((x + 0.5 - u.x) ** 2 + (y + 0.5 - u.y) ** 2 <= r * r) hit[y * W + x] = 1;
      }
    }
    const covered = hit.reduce((a, b) => a + b, 0) / (W * H);
    near(covered, 0.5, 0.05, `${tag}: the circles cover half the frame, counted pixel by pixel`);
    near(covered, sel.coverage, 0.01, `${tag}: what select measured on its 3 px grid is what the circles cover`);
    assert.ok(sel.dmin > 0, `${tag}: thinned`);
    const of = k => sel.units.filter(u => u.kind === k);
    assert.equal(of(KIND.lantern).length, 1);
    assert.equal(of(KIND.lantern)[0].tkind, LANDS.lamp);
    assert.equal(of(KIND.summit).length, REDS.length, `${tag}: every summit, on screen or off`);
    assert.equal(of(KIND.tarn).length, cen.tarns.length);
    near(of(KIND.summit).reduce((s, u) => s + u.tr, 0), 1, 1e-12, 'the shares');
    for (const u of sel.units) {
      assert.ok(Number.isFinite(u.x + u.y + u.z + u.weight + u.tx + u.ty + u.tr), `${tag}: finite`);
      if (u.kind !== KIND.summit) assert.ok(u.x >= 0 && u.y >= 0 && u.x < W && u.y < H, `${tag}: only the summits are off screen`);
      if (u.kind === KIND.summit) assert.equal(u.tkind, LANDS.pool);
    }
    // The light is kept: what the thinned sources had, the kept ones carry.
    const had = cen.tarns.reduce((s, t) => s + Math.PI * t.r * t.r, 0) + cen.seeds.reduce((s, x) => s + x.weight, 0) + cen.crowns.reduce((s, x) => s + x.weight, 0);
    const carry = sel.units.filter(u => u.kind >= KIND.tarn && !u.late).reduce((s, u) => s + u.weight, 0);
    near(carry / had, 1, 1e-9, `${tag}: flux`);
    // Every visible mote of the darkroom is fed, once.
    const m = L.motes(W, H), key = (x, y) => `${x},${y}`;
    const want = new Set([...m.points, ...m.near].map(d => key(d.x, d.y)));
    const got = sel.units.filter(u => u.tkind === LANDS.point || u.tkind === LANDS.near).map(u => key(u.tx, u.ty));
    assert.equal(got.length, want.size, `${tag}: one unit a mote`);
    assert.deepEqual(new Set(got), want, `${tag}: every mote`);
    assert.equal(sel.stats.fed, sel.stats.points + sel.stats.near);
    assert.equal(sel.stats.tarnsToGlints, Math.min(cen.tarns.length, m.glints.length), `${tag}: water to water`);
    const toGlints = sel.units.filter(u => u.tkind === LANDS.glint).map(u => key(u.tx, u.ty)).sort();
    assert.deepEqual(toGlints, m.glints.slice(0, sel.stats.tarnsToGlints).map(d => key(d.x, d.y)).sort(), `${tag}: the tarns become the tray's brightest glints`);
    for (const u of sel.units.filter(u => u.late)) assert.equal(u.kind, KIND.seed, 'only seeds join late');
    // Baked twice, the same bytes.
    const a = L.planTexels(sel), b = L.planTexels(L.select(W, H, L.census(W, H, world)));
    assert.equal(a.width, 3); assert.equal(a.height, sel.units.length); assert.equal(a.data.length, 12 * sel.units.length);
    assert.ok(Buffer.from(a.data.buffer).equals(Buffer.from(b.data.buffer)), `${tag}: deterministic`);
  }
});

test('the safelight: the summits pool in the order they were climbed, the Presidentials last, and add up to its glow', () => {
  const { CLIMBS, climbAt, climbOf, poolsAt, glowAt, lampGlowAt, MIRROR, LENS } = L;
  // The climbs are peaks.json's hikes by date, and HIKED's order.
  const peaks = JSON.parse(readFileSync(new URL('../../../outdoors/page/peaks.json', import.meta.url), 'utf8'));
  const byDate = new Map();
  for (const h of peaks.hikes) byDate.set(h.date, [...(byDate.get(h.date) || []), ...h.peaks]);
  assert.deepEqual(CLIMBS.map(c => ({ date: c.date, peaks: [...c.peaks] })), [...byDate].sort((a, b) => a[0].localeCompare(b[0])).map(([date, p]) => ({ date, peaks: p })));
  assert.deepEqual(CLIMBS.flatMap(c => c.peaks), [...HIKED]);
  assert.deepEqual({ ...CLIMBS.at(-1), peaks: [...CLIMBS.at(-1).peaks] },
    { date: '2026-08-01', peaks: ['Washington', 'Adams', 'Jefferson', 'Monroe', 'Madison', 'Eisenhower', 'Pierce', 'Jackson'] });
  for (const name of HIKED) assert.ok(climbOf(name) >= 0, name);
  // One climb after another, all done by 0.985; none before the gather.
  for (let P = 0.7; P <= 1.2; P += 0.001) for (let g = 1; g < CLIMBS.length; g++) assert.ok(climbAt(P, g - 1) >= climbAt(P, g));
  assert.equal(climbAt(LENS.climb.t0, 0), 0);
  assert.equal(climbAt(0.985, CLIMBS.length - 1), 1);
  // Every summit is in a climb; the Presidentials' glass is in the last.
  for (const [W, H] of SIZES) {
    const cen = L.census(W, H, world);
    assert.equal(cen.summits.length, REDS.length);
    for (const s of cen.summits) assert.ok(CLIMBS[s.g]?.peaks.includes(HIKED[s.order]), `${HIKED[s.order]} pools with the day it was climbed`);
    const last = cen.summits.filter(s => s.g === CLIMBS.length - 1);
    assert.equal(last.length, REDS.filter(r => CLIMBS.at(-1).peaks.includes(HIKED[r.order])).length, 'every Presidential pools last');
    assert.ok(last.length >= 4);
  }
  // Nothing pools before the gather; from 0.985 the sum is the darkroom's glow and lamp, exactly.
  for (const [W, H] of SIZES) {
    const { summits } = L.census(W, H, world);
    let err = 0, before = 0;
    for (let j = 0; j <= 40; j++) for (let i = 0; i <= 40; i++) {
      const x = i / 40 * W, y = j / 40 * H;
      before = Math.max(before, ...poolsAt(0.74, x, y, W, H, summits));
      for (const P of [0.985, 1, 1.05, 1.2]) {
        const p = poolsAt(P, x, y, W, H, summits), g = glowAt(x, y, W, H), l = lampGlowAt(x, y, W, H);
        for (let c = 0; c < 3; c++) err = Math.max(err, Math.abs(p[c] - (LENS.pool.red * g * MIRROR.drRed[c] + LENS.pool.lampAmp * l * MIRROR.drLamp[c])));
      }
    }
    assert.equal(before, 0, `${W}×${H}: nothing before the gather`);
    assert.ok(err < 1e-6, `${W}×${H}: the pools are the glow (${err})`);
  }
});

test('the pools on their way: each a Gaussian centred on its path, carrying its share of the glow as it climbs', () => {
  const { climbAt, poolsAt, lampAt, LENS, MIRROR } = L;
  assert.equal(LENS.pool.path, 1.6);
  const S3 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // A Gaussian's peak, its widths from how it falls 3 px out, and so the light it carries, channel by channel.
  // Its width grows from a red core's 5 px to the glow's geometrically, as u^0.75 (a tight pool for the
  // first part of the climb), and its light comes up as u·min(1, u/0.15)² while the core it leaves fades.
  assert.equal(LENS.pool.s0, 5); assert.equal(LENS.pool.grow, 0.75); assert.equal(LENS.pool.swell, 0.15);
  const gain = u => u * Math.min(1, u / 0.15) ** 2;
  const measure = (f, mx, my, u, wx, wy) => {
    const p = f(mx, my), d = 3;
    for (const [dx, dy] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) assert.ok(f(mx + dx, my + dy)[0] <= p[0] * (1 + 1e-12), 'the peak is where its path has it');
    const sx = d / Math.sqrt(2 * Math.log(p[0] / f(mx + d, my)[0])), sy = d / Math.sqrt(2 * Math.log(p[0] / f(mx, my + d)[0])), k = u ** 0.75;
    near(sx / (5 * (wx / 5) ** k), 1, 1e-6, 'its width across'); near(sy / (5 * (wy / 5) ** k), 1, 1e-6, 'its width down');
    return p.map(v => v * 2 * Math.PI * sx * sy);
  };
  const mixc = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
  for (const [W, H] of SIZES) {
    const { summits } = L.census(W, H, world), tag = `${W}×${H}`;
    const gx = CONE.by[0] / Math.sqrt(2 * CONE.glow) * W, gy = CONE.by[1] / Math.sqrt(2 * CONE.glow) * H, tx = CONE.at[0] * W, ty = CONE.at[1] * H;
    let seen = 0;
    for (const P of [0.8, 0.85, 0.9, 0.95]) {
      for (const s of summits) {
        const u = climbAt(P, s.g);
        if (u < 0.05 || u > 0.95) continue;
        const m = u ** 1.6, f = (x, y) => { const a = poolsAt(P, x, y, W, H, [s]), b = poolsAt(P, x, y, W, H, []); return a.map((v, i) => v - b[i]); };
        const got = measure(f, s.x + (tx - s.x) * m, s.y + (ty - s.y) * m, u, gx, gy), want = mixc(MIRROR.redTint, PHOTO.scene.red, u).map(c => LENS.pool.red * s.w * 2 * Math.PI * gx * gy * gain(u) * c);
        got.forEach((v, c) => near(v / want[c], 1, 1e-6, `${tag}: ${HIKED[s.order]}'s light at ${P}`));
        seen++;
      }
      // The lantern's pool: up from its reflection to the lamp, its own share of the lamp's bloom.
      const u = S3(...LENS.rise, P);
      if (u < 0.05 || u > 0.95) continue;
      const lx = CONE.by[0] / Math.sqrt(2 * CONE.lamp) * W, ly = CONE.by[1] / Math.sqrt(2 * CONE.lamp) * H, [fx, fy] = lampAt(P);
      const got = measure((x, y) => poolsAt(P, x, y, W, H, []), fx * W, fy * H, u, lx, ly), want = mixc(MIRROR.lantern, PHOTO.scene.lamp, u).map(c => LENS.pool.lampAmp * 2 * Math.PI * lx * ly * gain(u) * c);
      got.forEach((v, c) => near(v / want[c], 1, 1e-6, `${tag}: the lantern's light at ${P}`));
    }
    assert.ok(seen >= 10, `${tag}: summits measured on their way (${seen})`);
  }
});

test('the ground draws the plan\'s pools: poolTexels through lnPools, with the lantern\'s, is poolsAt', () => {
  const { poolTexels, poolsAt, climbAt, glowAt, LENS, MIRROR, S: S3, lampAt } = L;
  const lens = src('glsl/lens.js');
  // The shader's lantern pool is poolsAt's: the same width law and the same gain, from the same knots.
  assert.match(body(lens, 'vec3 lnLampPool('), /float v = min\(1\.0, u \/ LN_SWELL\);/);
  assert.match(body(lens, 'vec3 lnLampPool('), /sg = LN_S0 \* pow\(l \/ LN_S0, vec2\(pow\(u, LN_GROW\)\)\)/);
  assert.match(body(lens, 'vec3 lnLampPool('), /\* u \* v \* v \* exp\(-0\.5 \* dot\(d, d\)\) \* mix\(LN_LANTERN, DR_LAMP, u\)/);
  assert.match(body(lens, 'void lnPools('), /light = uLensPool\.y \* DR_RED \* 0\.62 \* g0;/);
  assert.match(body(lens, 'void lnPools('), /float g = exp\(-\(d\.x \* d\.x \* t0\.z \+ d\.y \* d\.y \* t0\.w\)\);/);
  // lnPools and lnLampPool, as the shader works them out, from poolTexels' texels.
  const ground = (P, x, y, W, H, summits, ox = 0, oy = 0) => {
    const buf = new Float32Array(8 * Math.max(1, summits.length)), { n, done } = poolTexels(P, summits, ox, oy, W, H, buf);
    const g0 = glowAt(x, y, W, H), light = MIRROR.drRed.map(c => done * c * LENS.pool.red * g0);
    let glow = done * g0;
    for (let i = 0; i < n; i++) {
      const o = 8 * i, dx = x - buf[o], dy = y - buf[o + 1], g = Math.exp(-(dx * dx * buf[o + 2] + dy * dy * buf[o + 3]));
      for (let c = 0; c < 3; c++) light[c] += buf[o + 4 + c] * g;
      glow += buf[o + 7] * g;
    }
    const u = S3(...LENS.rise, P);
    if (u > 0) {
      const v = Math.min(1, u / LENS.pool.swell), lx = LENS.pool.lamp[0] * W, ly = LENS.pool.lamp[1] * H;
      const sx = LENS.pool.s0 * (lx / LENS.pool.s0) ** (u ** LENS.pool.grow), sy = LENS.pool.s0 * (ly / LENS.pool.s0) ** (u ** LENS.pool.grow);
      const [fx, fy] = lampAt(P), d2 = ((x - fx * W) / sx) ** 2 + ((y - fy * H) / sy) ** 2;
      const e = LENS.pool.lampAmp * (lx * ly) / (sx * sy) * u * v * v * Math.exp(-0.5 * d2);
      for (let c = 0; c < 3; c++) light[c] += e * (MIRROR.lantern[c] + (MIRROR.drLamp[c] - MIRROR.lantern[c]) * u);
    }
    return { light, glow, n, done };
  };
  for (const [W, H] of SIZES) {
    const { summits } = L.census(W, H, world), tag = `${W}×${H}`;
    // Every share of the glow is a summit's, and they add up to it.
    near(summits.reduce((a, s) => a + s.w, 0), 1, 1e-12, `${tag}: the shares`);
    let err = 0, gerr = 0;
    for (let P = 0.74; P <= 1.08; P += 0.01) {
      for (let j = 0; j <= 16; j++) for (let i = 0; i <= 16; i++) {
        const x = i / 16 * W, y = j / 16 * H, got = ground(P, x, y, W, H, summits), want = poolsAt(P, x, y, W, H, summits);
        for (let c = 0; c < 3; c++) err = Math.max(err, Math.abs(got.light[c] - want[c]) / Math.max(1, Math.abs(want[c])));
        // The glow (it lights the tray and the dust): each pool carries its share of it, as its light does.
        let g = 0;
        for (const s of summits) {
          const u = climbAt(P, s.g); if (u <= 0) continue;
          if (u >= 1) { g += s.w * glowAt(x, y, W, H); continue; }
          const sx = L.poolWidth(u, LENS.pool.glow[0] * W), sy = L.poolWidth(u, LENS.pool.glow[1] * H), m = u ** LENS.pool.path;
          const mx = s.x + (LENS.lamp.top[0] * W - s.x) * m, my = s.y + (LENS.lamp.top[1] * H - s.y) * m;
          g += s.w * (LENS.pool.glow[0] * W * LENS.pool.glow[1] * H) / (sx * sy) * L.poolGain(u) * Math.exp(-((x - mx) ** 2 / (2 * sx * sx) + (y - my) ** 2 / (2 * sy * sy)));
        }
        gerr = Math.max(gerr, Math.abs(got.glow - g) / Math.max(1, g));
      }
      // The plan's summits are the seam region's; each pool leaves from where its summit is on screen
      // (region 37 px down) and climbs to the screen's lamp.
      const moved = summits.map(s => ({ ...s, y: s.y + 37 })), x = W / 2, y = H / 3;
      const a = ground(P, x, y, W, H, summits, 0, 37), b = poolsAt(P, x, y, W, H, moved);
      for (let c = 0; c < 3; c++) near(a.light[c], b[c], 1e-5, `${tag}: the region's offset at ${P}`);
    }
    // (Within float32, relative where a tight pool's peak is above 1: the texels are a float texture's.)
    assert.ok(err < 1e-5, `${tag}: the ground's pools are poolsAt's (${err})`);
    assert.ok(gerr < 1e-5, `${tag}: and their glow (${gerr})`);
    // Done by 0.985: nothing in flight, the whole glow landed.
    const end = ground(0.985, W / 2, H / 2, W, H, summits);
    assert.equal(end.n, 0); near(end.done, 1, 1e-12, `${tag}: all landed`);
  }
});

test('the gather is wired: pools from the rise to the surface, discs over the room until the settle, nothing after', () => {
  const transit = src('transit.js'), scene = src('scene.js'), res = src('lens-resources.js');
  assert.match(transit, /const pool = on && P > LENS\.rise\[0\] && P < LENS\.surface\[0\] \? lens\.pools\(P, s\.region, f\.vpW, f\.vpH\) : null;/);
  assert.match(transit, /baked: pool \? pool\.tex : null, lensPool: pool \? pool\.head : null/);
  assert.match(transit, /P > LENS\.dark\[0\] && P < LENS\.settle\[1\]/, 'no disc is drawn after the settle');
  assert.match(transit, /drawDiscs\(s, f, n, P >= LENS\.fieldOff \? 2 : 1\)/);
  assert.match(transit, /if \(out === 2\) gl\.blendFunc\(gl\.ONE, gl\.ONE_MINUS_SRC_ALPHA\);/, 'developed discs are laid over the room');
  assert.match(scene, /gl\.uniform4f\(U\.uLensPool, lp \? lp\[0\] : 0, lp \? lp\[1\] : 0, lp \? lp\[2\] : 0, lp \? lp\[3\] : 0\);/);
  assert.ok(/'uLensPool'/.test(scene), 'uLensPool is looked up');
  assert.match(res, /poolTexels\(P, summits, region\[0\], region\[1\], W, H, poolBuf\)/);
  // The settle ends before the surface: the ground is the darkroom alone from LN_END, with no disc over it.
  assert.ok(L.LENS.settle[1] < L.LENS.surface[0]);
  assert.match(src('glsl/lens.js'), /if \(P >= LN_END\) return sceneDarkroom\(px\);/);
});

test('the film lands on twelve real Photography links at their shared gallery positions', () => {
  const home = repo('static/site/home.js'), css = repo('static/site/site.css');
  const html = repo('index.html');
  const band = html.split('id="band-photography"')[1].split('</section>')[0];
  const photos = [...band.matchAll(/<a href="([^"]+)" data-lightbox-item [^>]+><figure><img src="([^"]+)"/g)];
  assert.equal(photos.length, 12);
  for (const i of [1, 2]) assert.equal(new Set(photos.map(m => m[i])).size, 12);
  assert.equal((html.match(/<dialog class="mt-lightbox"/g) || []).length, 1);
  assert.match(home, /createLightbox\(main, scope\)/);
  assert.match(home, /galleryLayout\(width, height, aspects\)/);
  assert.match(src('afterimage.js'), /galleryLayout\(w,h,sheet.aspects\)/);
  assert.match(home, /printOpacity\(transitP\(p\)\)/);
  assert.doesNotMatch(home, /reel\.scrollLeft|bandCoC/);
  assert.match(css, /\.band--photography \.band-body .*opacity: var\(--printed, 1\)/);
  const transit = src('transit.js');
  const live = transit.indexOf('afterimage.draw(s, f, P)');
  const landing = transit.indexOf('if (P >= EXPOSE[1]) return drawGround');
  assert.ok(landing >= 0 && landing < live, 'only the darkroom remains once the real links take over');
  assert.ok(live < transit.indexOf('if (P >= LENS.surface[0])'), 'the lens remains the fallback');
  assert.ok(transit.includes("s.archive?.classList.remove('has-archive')"), 'fallback restores the HTML photographs');
});

// Stage 3: the floor.
test('the film keeps the blacks black: the window\'s light is clamped at zero before the toe, and the curve only rises', async () => {
  const { LENS_GLSL } = await import('../../../static/site/scene/glsl/lens.js');
  const f = body(LENS_GLSL, 'vec3 lnFilm(');
  assert.ok(f.indexOf('x = max(x, 0.0);') >= 0 && f.indexOf('x = max(x, 0.0);') < f.indexOf('vec3 toe'), 'clamped before the toe');
  assert.ok(f.includes('vec3 toe = x * x * x / (x * x + TOE * TOE);'), 'the toe, as below');
  const K = +f.match(/K = ([\d.]+)/)[1], TOE = +f.match(/TOE = ([\d.]+)/)[1];
  const film = (x0, w) => {
    const x = Math.max(x0, 0), toe = x * x * x / (x * x + TOE * TOE), sh = K + (1 - K) * (1 - Math.exp(-(toe - K) / (1 - K)));
    return x + ((toe < K ? toe : sh) - x) * w;
  };
  for (const w of [0, 0.07, 0.42, 1]) {
    let prev = -Infinity;
    for (let x = -0.01; x <= 4; x += 0.0001) {
      const y = film(x, w);
      assert.ok(Number.isFinite(y) && y >= 0 && y <= Math.max(1, x) + 1e-9, `film(${x}, ${w}) = ${y}`);
      assert.ok(y >= prev - 1e-12, `the curve only rises (x ${x}, w ${w})`);
      prev = y;
    }
    assert.equal(film(-0.0019, w), 0, 'below zero it is black');
    assert.ok(film(TOE / 4, 1) < TOE / 60, 'under a quarter of TOE it barely registers');
  }
});

// Stage 4: the discs. The fragment's profile, as the shader has it (the lines it stands in for are
// pinned), at every aperture and across the frame; fw the pixel's width in CSS px (at 2x). (Before the
// landing: λ, the mote's shape taking over, is 0 until P 1.)
async function discProfile() {
  const { LENS_UNITS } = await import('../../../static/site/scene/glsl/lens.js');
  const { vs, fs } = LENS_UNITS.lensDiscs;
  for (const line of [
    'float se = sqrt(vD.y * vD.y + 0.25 * fw * fw);',
    'float b = r * (1.0 - p * 0.5 * (1.0 + cos(7.0 * (phi - LN_TH0))));',
    'float sd = max(d - b, length(vO - vC) - vD.w);',
    'float sd0 = max(-r * (1.0 - p), length(vC) - vD.w);',
    'float cov = (1.0 - smoothstep(-2.5 * se, 2.5 * se, sd)) / max(1.0 - smoothstep(-2.5 * se, 2.5 * se, sd0), 1e-3);',
    'float rho = min(d / max(r, 1e-3), 1.0);',
    'float dS = cov * (0.8 + 0.2 * (1.0 - rho * rho));',
    'vec3 I = vCol * dS;',
  ]) assert.ok(fs.includes(line), `the fragment: ${line}`);
  for (const line of [
    'float r = 0.5 * cg, sA = 0.172 * dA;',
    'float se = sqrt(sA * sA + 0.09 + 0.002 * r * r);',
    'float rl = sqrt(r2), rb = 1.6 * r + 3.0 * se;',
    'vC = (1.0 - lam) * (0.6 + 0.6 * r2) * r * rh / max(rl, 1e-4);',
    'vD = vec4(r, se, (1.0 - lam) * 0.028 * smoothstep(1.4, 16.0, N), rb);',
    'float h = r + 3.0 * se + 1.5 + 0.3 * r2 * r * (1.0 - lam);',
    'vec2 cen = v + (star > 0.0 ? vec2(0.0) : 0.3 * rh * rl * r * (1.0 - lam));',
  ]) assert.ok(vs.includes(line), `the vertex: ${line}`);
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const TH0 = 11 * Math.PI / 180, fw = 0.5;
  // A disc of radius r at f/N, its source at rh (r̂: 1 at the corner); dA the Airy disc's width there.
  return (r, N, rh) => {
    const dA = 2.84 * N / 32, sA = 0.172 * dA, seV = Math.sqrt(sA * sA + 0.09 + 0.002 * r * r);
    const rl = Math.hypot(rh[0], rh[1]), rb = 1.6 * r + 3 * seV, k = (0.6 + 0.6 * rl * rl) * r / Math.max(rl, 1e-4);
    const cx = k * rh[0], cy = k * rh[1], p = 0.028 * ss(1.4, 16, N), se = Math.sqrt(seV * seV + 0.25 * fw * fw);
    const sd0 = Math.max(-r * (1 - p), Math.hypot(cx, cy) - rb), n0 = Math.max(1 - ss(-2.5 * se, 2.5 * se, sd0), 1e-3);
    const I = (x, y) => {
      const d = Math.hypot(x, y), phi = Math.atan2(y, x);
      const b = r * (1 - p * 0.5 * (1 + Math.cos(7 * (phi - TH0))));
      const sd = Math.max(d - b, Math.hypot(x - cx, y - cy) - rb);
      const rho = Math.min(d / Math.max(r, 1e-3), 1);
      return (1 - ss(-2.5 * se, 2.5 * se, sd)) / n0 * (0.8 + 0.2 * (1 - rho * rho));
    };
    // The quad the vertex shader draws: its half-size and its centre, from the source.
    const quad = { h: r + 3 * seV + 1.5 + 0.3 * rl * rl * r, cx: 0.3 * rl * r * rh[0], cy: 0.3 * rl * r * rh[1] };
    return { I, h: r + 3 * seV + 1.5, p, quad };
  };
}

test('a disc falls away from its brightest point in every direction: no rim, at any aperture, anywhere in the frame', async () => {
  const disc = await discProfile();
  for (const r of [0.7, 2, 5, 12, 30, 64]) for (const N of [1.414, 2.8, 5.6, 8.5, 16, 32]) for (const rh of [[0, 0], [0.45, -0.2], [-0.8, 0.5], [0.7, 0.7]]) {
    const { I, h } = disc(r, N, rh), st = Math.max(0.2, h / 80);
    let mx = -1, ax = 0, ay = 0;
    for (let y = -h; y <= h; y += st) for (let x = -h; x <= h; x += st) { const v = I(x, y); if (v > mx) { mx = v; ax = x; ay = y; } }
    assert.ok(mx > 0.5, `lit (r ${r}, N ${N}, r̂ ${rh})`);
    // The peak itself (the grid's is within a step of it): climb to it.
    for (let s = st; s > 1e-4; s /= 2) for (let moved = true; moved;) {
      moved = false;
      for (const [ex, ey] of [[s, 0], [-s, 0], [0, s], [0, -s]]) { const v = I(ax + ex, ay + ey); if (v > mx) { mx = v; ax += ex; ay += ey; moved = true; } }
    }
    for (let a = 0; a < 96; a++) {
      const dx = Math.cos(a * Math.PI / 48), dy = Math.sin(a * Math.PI / 48);
      let prev = I(ax, ay);
      for (let t = st / 2; t < 2.2 * h; t += st / 2) {
        const v = I(ax + t * dx, ay + t * dy);
        assert.ok(v <= prev + 1e-3 * mx, `a rim at r ${r}, N ${N}, r̂ ${rh}, ${a * 3.75}° (${v} after ${prev}, ${t} px out)`);
        prev = v;
      }
    }
  }
});

test('the quad holds the whole disc: nothing of a cat\'s eye is left lit at its edge, anywhere in the frame', async () => {
  const disc = await discProfile();
  for (const r of [2, 12, 30, 45, 64]) for (const N of [1.414, 2.8, 8.5, 32]) for (let a = 0; a < 48; a++) for (const rl of [0.3, 0.7, 1]) {
    const rh = [rl * Math.cos(a * Math.PI / 24), rl * Math.sin(a * Math.PI / 24)];
    const { I, quad: q } = disc(r, N, rh), peak = I(0, 0);
    for (let t = -1; t <= 1; t += 1 / 64) for (const [x, y] of [[t, -1], [t, 1], [-1, t], [1, t]]) {
      const v = I(q.cx + x * q.h, q.cy + y * q.h);
      assert.ok(v < 1e-3 * peak, `lit at the quad's edge: ${v / peak} of the peak (r ${r}, f/${N}, r̂ ${rh.map(c => c.toFixed(2))})`);
    }
  }
});

test('the iris keeps the discs round: under 3% out of round while they are 10 px or more across', async () => {
  const disc = await discProfile();
  for (const r of [5, 12, 30, 64]) for (const N of [1.414, 4, 8.5, 16, 32]) {
    const { I, h, p } = disc(r, N, [0, 0]);
    assert.ok(p <= 0.03, `the blades' sagitta ${p}`);
    // The half-light contour, by bisection along 360 rays.
    const half = 0.5 * I(0, 0), radii = [];
    for (let a = 0; a < 360; a++) {
      const dx = Math.cos(a * Math.PI / 180), dy = Math.sin(a * Math.PI / 180);
      let lo = 0, hi = h * 1.5;
      for (let k = 0; k < 40; k++) { const m = 0.5 * (lo + hi); if (I(m * dx, m * dy) > half) lo = m; else hi = m; }
      radii.push(lo);
    }
    const mean = radii.reduce((a, b) => a + b) / radii.length, out = (Math.max(...radii) - Math.min(...radii)) / mean;
    assert.ok(out <= 0.03, `${(out * 100).toFixed(2)}% out of round at r ${r}, f/${N}`);
  }
});

test('the lantern\'s disc stands where the window\'s lamp is, through the hand-off from the pointer', async () => {
  const { LENS_UNITS } = await import('../../../static/site/scene/glsl/lens.js');
  const { FOLIO: FOLIO_GLSL } = await import('../../../static/site/scene/glsl/folio.js');
  const vs = LENS_UNITS.lensDiscs.vs;
  const idle = FOLIO_GLSL.match(/vec2 idle = R \* vec2\(\.8, \.9\) \+ vec2\(sin\(T \* \.21\), cos\(T \* \.17\)\) \* 34\.0;/);
  assert.ok(idle, 'folio idles its lamp so');
  assert.ok(FOLIO_GLSL.includes('lamp = mix(lamp, gLamp.xy, gLamp.w);'), 'and hands it to the lens by gLamp.w');
  assert.ok(vs.includes(idle[0].replace('R *', 'uView *').replace(/\bT \*/g, 'uTime *')), 'the discs idle it the same');
  assert.ok(vs.includes('vec2 lamp = mix(mix(idle, uPointer, uPtrOn), lnLamp(P) * uView, smoothstep(LN_HAND.x, LN_HAND.y, P));'), 'and hand it over on the same knots as gLamp.w');
  assert.ok(/vec2 src = kind == \d+ \? lamp :/.test(vs), 'the lantern\'s disc at it');
  const src = readFileSync(new URL('../../../static/site/scene/transit.js', import.meta.url), 'utf8');
  const draw = src.slice(src.indexOf('function drawDiscs('), src.indexOf('function lensDraw('));
  assert.ok(draw.includes('gl.uniform2f(U.uPointer, f.ptr.x, f.ptr.y);') && draw.includes('gl.uniform1f(U.uPtrOn, f.ptr.on);'), 'given the scene\'s pointer');
});

// Stage 6: the click. One light where the click was, through the lens: the cover closes it down and
// the page's exposure with it; the reveal reopens it into the safelight.
const S01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
async function clickShaders() {
  const { LENS_GLSL } = await import('../../../static/site/scene/glsl/lens.js');
  return { cover: body(LENS_GLSL, 'vec4 lensCover('), reveal: body(LENS_GLSL, 'vec3 lensReveal('), light: body(LENS_GLSL, 'vec3 lnClickLight('), LENS_GLSL };
}

test('a click into Photography is the lens\'s: its cover and reveal, from the click; the fire\'s path is gone', async () => {
  const opens = src('glsl/opens.js'), cover = body(opens, 'vec4 cover('), reveal = body(opens, 'vec3 reveal(');
  assert.ok(cover.includes('return lensCover(px, uPoint, E);'), 'the cover is the lens\'s, at the click');
  assert.ok(reveal.includes('if (s == 5 && uH < 0.5) return lensReveal(px, uPoint, e);'), 'and the reveal');
  assert.ok(!/fire(Cover|Reveal)/.test(opens), 'no fire in the click');
  assert.ok(!src('glsl/index.js').includes('FIRE_GLSL') && !fragment(2).includes('fireCover('), 'the fire\'s ground is no longer built');
  assert.ok(!src('glsl/units.js').includes('FIRE_UNITS'), 'nor its units');
  const transit = src('transit.js'), scene = src('scene.js');
  assert.ok(!/fire-plan|drawFireClick|programs\.embers|RIBBONS|fiery/.test(transit), 'transit.js draws nothing of it');
  assert.ok(!/STYLE_ID\.darkroom\) \{ s\.origin/.test(scene), 'and the scene prepares no units for the click');
  // Nothing is made for a click: no plan, no target, no upload.
  const { cover: c, reveal: r, light } = await clickShaders();
  for (const f of [c, r, light]) assert.ok(!/texture|texelFetch|uLens|uReach/.test(f), 'analytic');
});

test('the click\'s cover covers the page by E 0.95, its exposure falling with the stop; the page untouched at the start', async () => {
  const { cover } = await clickShaders();
  for (const s of ['float on = smoothstep(0.0, 0.1, E), dz = smoothstep(0.06, 0.42, E);', 'float N = exp2(1.0 + 4.0 * smoothstep(0.42, 0.86, E));',
    'float a = max(1.0 - (1.0 - 0.4 * dz) * 4.0 / (N * N), smoothstep(0.8, 0.95, E));',
    'return vec4(drCompose(px, DR_BG, 0.0, 0.0, 0.0) * a + L, max(a, min(1.0, max(L.r, max(L.g, L.b)))));']) assert.ok(cover.includes(s), s);
  const veil = E => { const dz = S01(0.06, 0.42, E), N = 2 ** (1 + 4 * S01(0.42, 0.86, E)); return Math.max(1 - (1 - 0.4 * dz) * 4 / (N * N), S01(0.8, 0.95, E)); };
  assert.equal(veil(0), 0, 'the page as it was');
  let prev = 0;
  for (let E = 0; E <= 1.04 + 1e-9; E += 0.002) { const a = veil(E); assert.ok(a >= prev - 1e-12, `the veil only thickens (E ${E})`); prev = a; }
  for (let E = 0.95; E <= 1.04 + 1e-9; E += 0.01) assert.equal(veil(E), 1, `covered at E ${E}`);
  near(veil(0.86), 1 - 0.6 * 4 / 1024, 1e-9, 'at f/32 the page is as dim as the stop makes it');
});

test('the click\'s reveal starts where the cover ends, lands on the room\'s own glow and lamp, and is the room from e 0.97', async () => {
  const { cover, reveal, light, LENS_GLSL } = await clickShaders();
  assert.ok(reveal.startsWith('vec3 lensReveal(vec2 px, vec2 O, float e) {\n  if (e >= 0.97) return sceneDarkroom(px);'), 'the room itself from 0.97');
  for (const s of ['float k = smoothstep(0.0, 0.3, e), N = exp2(5.0 - 4.0 * k);', 'float u = smoothstep(0.22, 0.93, e), sh = smoothstep(0.0, 0.3, u);',
    'vec2 mu = mix(O, LN_TOP * R, u * u * (3.0 - 2.0 * u));', 'vec2 s0 = vec2(0.5 * Rm), sg = s0 * pow(LN_GLOW_S * R / s0, vec2(u)), sl = s0 * pow(LN_LAMP_S * R / s0, vec2(u));',
    'float g = sh * mix(I / pm, 1.0, u), Gg = exp(-0.5 * dot(dg, dg)), Gl = exp(-0.5 * dot(dl, dl));',
    'vec3 light = DR_BG + Lt + g * (LN_RED_AMP * DR_RED * Gg + LN_LAMP_AMP * DR_LAMP * Gl);', 'return drCompose(px, light, g * Gg, eR, eR);']) assert.ok(reveal.includes(s), s);
  assert.ok(reveal.includes('vec3 Lt = (1.0 - sh) * lnClickLight(px, mu, r,'), 'the disc gives way to the pools');
  assert.ok(cover.includes('vec3 col = mix(LN_LANTERN, LN_ACCENT, smoothstep(0.6, 0.95, E));') && reveal.includes('mix(LN_ACCENT, pc / pm, k)'), 'the accent at the hand-over');
  assert.ok(light.includes('float t = d / (0.115 * R.y * (1.0 + 0.04 * sin(T * 0.9)));'), 'the sunstar the seam\'s lantern has');
  // The hand-over: at the cover's end and the reveal's start, the one light is the same light (its radius,
  // peak, colour, star) over the same black, and the cover is whole. (The bloom has gone with focus.)
  const c = E => ({ N: 2 ** (1 + 4 * S01(0.42, 0.86, E)), dz: S01(0.06, 0.42, E), col: S01(0.6, 0.95, E), star: S01(8, 16, 2 ** (1 + 4 * S01(0.42, 0.86, E))), bloom: 1 - S01(0.06, 0.42, E) });
  const r = e => { const k = S01(0, 0.3, e), N = 2 ** (5 - 4 * k); return { N, dz: 1, col: 1 - k, star: S01(8, 16, N), sh: S01(0, 0.3, S01(0.22, 0.93, e)) }; };
  const ce = c(1.04), r0 = r(0);
  assert.equal(ce.N, r0.N); assert.equal(ce.dz, r0.dz); assert.equal(ce.col, r0.col); assert.equal(ce.star, r0.star); assert.equal(ce.bloom, 0); assert.equal(r0.sh, 0);
  // The landing: from e 0.93 the pools are drGlow and drLamp themselves, at the lamp, at full strength.
  const P = L.LENS.pool;
  assert.ok(LENS_GLSL.includes(`LN_GLOW_S = vec2(${P.glow.map(x => x.toFixed(5)).join(', ')})`) && LENS_GLSL.includes(`LN_RED_AMP = ${P.red.toFixed(5)}`), 'the glow\'s spread and strength, from the plan');
  assert.deepEqual(L.LENS.lamp.top, CONE.at, 'risen to the lamp');
  assert.equal(r(0.93).sh, 1);
  for (const [W, H] of SIZES) {
    const m = Math.min(W, H), s0 = 0.5 * 0.09 * m, u = S01(0.22, 0.93, 0.93);
    const sg = P.glow.map((x, i) => s0 * ((x * [W, H][i]) / s0) ** u), sl = P.lamp.map((x, i) => s0 * ((x * [W, H][i]) / s0) ** u);
    const mu = [CONE.at[0] * W, CONE.at[1] * H];
    for (let y = 0; y <= H; y += H / 12) for (let x = 0; x <= W; x += W / 16) {
      const gg = Math.exp(-0.5 * (((x - mu[0]) / sg[0]) ** 2 + ((y - mu[1]) / sg[1]) ** 2)), gl = Math.exp(-0.5 * (((x - mu[0]) / sl[0]) ** 2 + ((y - mu[1]) / sl[1]) ** 2));
      near(gg, drAt(x, y, W, H, CONE.glow), 1e-6, `the glow at ${x}, ${y} (${W}×${H})`);
      near(gl, drAt(x, y, W, H, CONE.lamp), 1e-5, `the lamp at ${x}, ${y} (${W}×${H})`);
    }
  }
});

// Stage 7: the finish.
const repo = f => readFileSync(new URL(`../../../${f}`, import.meta.url), 'utf8');

test('a lost context mid-seam: the lens re-uploads the plan it kept, and the rebuilt transit does not latch plain while it re-links', () => {
  const transit = src('transit.js'), scene = src('scene.js'), res = src('lens-resources.js');
  assert.match(scene, /canvas\.addEventListener\('webglcontextrestored', \(\) => \{ compile\(true\); \}\);/);
  assert.match(scene, /createTransit\(gl, \{ renderWorld, renderPane, coarse, board3d: \(\) => board3d, restored \}\)/);
  assert.match(transit, /const settling = restored && !whole && f\.now - born < SETTLE_MS;/);
  assert.match(transit, /tiers\.set\(K\.id, \{ whole, seen: settling \? -Infinity : f\.now \}\);/);
  assert.match(res, /^let kept = null;$/m, 'the plan outlives the lens that made it');
  assert.match(res, /kept = \{ k, data, n, s \};/);
  assert.match(res, /if \(!key && kept\?\.k === k\) \{ asked = k; arrive\(k, kept\.data, kept\.n, kept\.s\); \}/);
  assert.ok(!/restore\(\) \{/.test(res), 'no unused restore path');
});

test('reduced motion: Photography\'s band is not held (its seam plays plain) and its click fades', () => {
  const home = repo('static/site/home.js'), expand = repo('static/site/expand.js');
  // The same motion preference now guards every transition, including Photography.
  assert.match(home, /function setHolds\(on\) \{\s*on = on && !racingReduced\.matches;[\s\S]*?if \(on\) \{\s*bands\.forEach[\s\S]*?el\.className = 'seam-hold';/, 'no hold under reduced motion');
  assert.ok(expand.includes("const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;"));
  assert.ok(expand.includes("if (kind === 'glass' && (reduced || !(scene?.iceClickReady?.() ?? scene?.iceReady?.()))) kind = 'fade';"), 'glass as before');
  assert.ok(expand.includes("if (kind === 'darkroom' && reduced) kind = 'fade';"), 'the lens\'s click fades');
  // (Before the scene is asked to run it.)
  assert.ok(expand.indexOf("if (kind === 'darkroom' && reduced)") < expand.indexOf('const run = scene?.ready'));
});

test('Sidereal leads the Photography notes and card, with lens optics for the click and fallback', () => {
  const { algorithms } = JSON.parse(repo('science/page/algorithms.json'));
  const ids = algorithms.map(a => a.id);
  for (const gone of ['wildfire', 'embers', 'abcflow', 'locking', 'veil', 'seams', 'ripples', 'develop']) assert.ok(!ids.includes(gone), gone);
  const film = ['sidereal', 'film-strip', 'print-release'];
  assert.equal(new Set(ids).size, ids.length, 'ids unique');
  const arrival = algorithms.filter(a => a.bands.photography === 'arrival').map(a => a.id);
  assert.deepEqual(arrival, ['instancing', ...film, 'iris'], 'scroll and click');
  const entry = id => algorithms.find(a => a.id === id);
  assert.match(entry('sidereal').what, /White Mountains.*Earth turns.*Milky Way.*aperture.*closes.*opens/);
  assert.match(entry('sidereal').what, /vintage camera/);
  assert.match(entry('print-release').what, /twelve photographs/);
  assert.match(entry('film-strip').what, /camera prints.*strip of film.*perforations.*reverse/);
  assert.match(entry('print-release').what, /two rows.*three.*link/);
  assert.match(entry('coc').what, /plane of focus/i);
  assert.match(entry('iris').where, /Clicking/);
  // The Science catalogue also documents the fallback. Its separate
  // mechanism should not be mistaken for another stage of the flight.
  for (const id of ['coc', 'bokeh', 'exposure', 'climb', 'landing']) {
    assert.equal(entry(id).where, 'Photography’s alternate lens effect');
    assert.equal(entry(id).bands.photography, undefined);
  }
  for (const a of algorithms) if (a.bands.photography) assert.doesNotMatch(a.what, /ember|fire|torus|veil/i, a.id);
  assert.match(algorithms.find(a => a.id === 'instancing').what, /shards and discs|shard or disc/);
  // What they claim, against the plan: 19 days of climbs, 48 summits, the click's sunstar of 14 rays.
  assert.equal(L.CLIMBS.length, 19);
  assert.equal(L.CLIMBS.reduce((s, c) => s + c.peaks.length, 0), 48);
  assert.match(entry('climb').what, /48 summits.*nineteen waves/);
  assert.match(entry('iris').what, /seven-bladed.*fourteen/);
  // The share card and the homepage say the same.
  const card = repo('tools/site/og/card.js'), home = repo('static/site/home.js');
  assert.ok(card.includes("darkroom: 'Sidereal'") && home.includes("darkroom: 'Sidereal'"));
  assert.doesNotMatch(card, /Fire becoming memory|fire becoming memory/);
  const art = body(card, 'ART.darkroom = () => {');
  assert.match(art, /id="sidereal"/);
  assert.match(art, /film\.map/);
  assert.match(art, /url\(#sidereal\)/);
  const readme = repo('design/README.md');
  assert.ok(readme.includes('| Photography | **Sidereal**'));
  assert.ok(readme.includes('| Outdoors → Photography | Sidereal |'));
  assert.ok(readme.includes('**Circles of confusion** WebGL fallback'));
  assert.doesNotMatch(readme, /Fire becoming memory/);
});
