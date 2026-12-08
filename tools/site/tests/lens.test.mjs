// Outdoors → Photography ("Circles of confusion"). Stage 0: Outdoors' plate stays on unit 7 for every
// draw that reads it. Chess's ink binds its own textures to unit 7 (ink-material.js) from its first bake
// while the page is idle; the plate read through that unit tore the art-glass window along straight rows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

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
