// Outdoors → Photography ("Circles of confusion"). Stage 0: Outdoors' plate stays on unit 7 for every
// draw that reads it. Chess's ink binds its own textures to unit 7 (ink-material.js) from its first bake
// while the page is idle; the plate read through that unit tore the art-glass window along straight rows.
// Stage 1: Photography's one palette (photo-palette.js) and the darkroom the lens lands on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { PHOTO, photoGLSL } from '../../../static/site/scene/photo-palette.js';
import { DARKROOM } from '../../../static/site/scene/glsl/darkroom.js';
import { fragment } from '../../../static/site/scene/glsl/index.js';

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
