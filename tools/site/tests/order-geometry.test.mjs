import assert from 'node:assert/strict';
import test from 'node:test';
import { DETAIL, TALL, TYPES } from '../../../static/site/scene/staunton.js';
import { sculpt } from '../../../static/site/scene/order/sculpt.js';
import { shellSamples } from '../../../static/site/scene/order/condensation.js';

const set = Object.fromEntries([...TYPES].map(type => [type, sculpt(type)]));

test('the mist fills the surface by area, independent of how many triangles describe it', () => {
  // Two triangles with area ratio 1:4, separated so we can count both.
  const vertices = [[0,0],[1,0],[0,1],[3,0],[5,0],[3,2]].flatMap(([x,y]) => [x,y,0,0,0,1]);
  const mesh = { vertices, indices:[0,1,2,3,4,5] };
  const sample = shellSamples(mesh, 2400, 772);
  assert.deepEqual(sample, shellSamples(mesh, 2400, 772));
  let small = 0;
  for (let i=0; i<sample.length; i+=6) {
    const [x,y,z] = sample.subarray(i,i+3);
    assert.equal(z,0);
    assert.ok(y>=0 && ((x>=0 && x+y<=1) || (x>=3 && x+y<=5)));
    if (x<3) small++;
    if (i===479*6) assert.ok(small>65 && small<125, 'distant shells retain both surfaces');
  }
  assert.equal(small,480);
});

test('the collecting mist traces the muzzle without filling in the hollow beneath it', () => {
  const sample = shellSamples(set.N, 2400, 773);
  let nose = 0, neck = 0;
  for (let i=0; i<sample.length; i+=6) {
    const x=sample[i], y=sample[i+1];
    if (x>.25 && y>.56 && y<.71) nose++;
    if (x<0 && y>.38 && y<.5) neck++;
    assert.ok(!(x>.22 && y>.42 && y<.50));
  }
  assert.ok(nose>20 && neck>20);
});

for (const [type, mesh] of Object.entries(set)) {
  test(`${type} has a grounded, deformable surface in board units`, () => {
    const { vertices: v, indices, height } = mesh;
    assert.ok(v instanceof Float32Array && indices instanceof Uint32Array);
    assert.equal(v.length % 6, 0);
    assert.equal(indices.length % 3, 0);
    const triangles = indices.length / 3;
    assert.ok(triangles >= 2000 && triangles <= (type === 'P' ? 6500 : 18000), `${triangles} triangles`);
    assert.ok(v.every(Number.isFinite));
    assert.ok(indices.every(i => i < v.length / 6));

    let bottom = Infinity, top = -Infinity, footing = 0;
    for (let i = 0; i < v.length; i += 6) {
      bottom = Math.min(bottom, v[i + 1]);
      top = Math.max(top, v[i + 1]);
      const radius = Math.hypot(v[i], v[i + 2]);
      assert.ok(radius < .5, 'overhangs a square');
      if (v[i + 1] === 0) footing = Math.max(footing, radius);
      const length = Math.hypot(v[i + 3], v[i + 4], v[i + 5]);
      assert.ok(Math.abs(length - 1) < 1e-6, 'non-unit normal');
    }
    assert.equal(bottom, 0);
    assert.ok(footing > .2, 'needs a broad contact patch');
    assert.equal(height, TALL[type]);
    assert.ok(Math.abs(top - height) < 1e-6);

    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 6, b = indices[i + 1] * 6, c = indices[i + 2] * 6;
      const bx = v[b] - v[a], by = v[b + 1] - v[a + 1], bz = v[b + 2] - v[a + 2];
      const cx = v[c] - v[a], cy = v[c + 1] - v[a + 1], cz = v[c + 2] - v[a + 2];
      const longest = Math.max(Math.hypot(bx, by, bz), Math.hypot(cx, cy, cz), Math.hypot(cx - bx, cy - by, cz - bz));
      assert.ok(longest < .1, 'edge spans a tenth of a square or more');
      const nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx;
      assert.ok(Math.hypot(nx, ny, nz) > 1e-10, 'collapsed triangle');
      const dot = k => nx * v[k + 3] + ny * v[k + 4] + nz * v[k + 5];
      assert.ok(dot(a) + dot(b) + dot(c) > 0, 'winding disagrees with normals');
    }
  });
}

// Shoot through the actual triangles. Front probes measure both sides of a
// feature, overhead probes read its elevation. An empty ray has no hits.
function probe({ vertices: v, indices }, x, y, overhead = false) {
  const row = overhead ? 2 : 1, depth = overhead ? 1 : 2;
  let near = -Infinity, far = Infinity;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 6, b = indices[i + 1] * 6, c = indices[i + 2] * 6;
    const bx = v[b] - v[a], by = v[b + row] - v[a + row];
    const cx = v[c] - v[a], cy = v[c + row] - v[a + row];
    const det = bx * cy - cx * by;
    if (Math.abs(det) < 1e-12) continue;
    const dx = x - v[a], dy = y - v[a + row];
    const u = (dx * cy - dy * cx) / det, w = (dy * bx - dx * by) / det;
    if (u < -1e-6 || w < -1e-6 || u + w > 1 + 1e-6) continue;
    const hit = (1 - u - w) * v[a + depth] + u * v[b + depth] + w * v[c + depth];
    near = Math.max(near, hit);
    far = Math.min(far, hit);
  }
  return { near, far };
}

function solid(mesh, x, y, reach) {
  const { near, far } = probe(mesh, x, y);
  assert.ok(near > reach && far < -reach, `expected thickness on both sides at ${x}, ${y}`);
}

function elevation(mesh, r, angle) {
  return probe(mesh, r * Math.cos(angle), r * Math.sin(angle), true).near;
}

test('the king has projecting cross arms and a narrower stem', () => {
  const [y, width, h, depth] = DETAIL.cross;
  for (const x of [-.75 * width, .75 * width]) {
    solid(set.K, x, y, .8 * depth);
    assert.equal(probe(set.K, x, y + 2 * h).near, -Infinity);
  }
  solid(set.K, 0, y + 2 * h, .8 * depth);
});

test('the queen has eight raised pearls with clear valleys between them', () => {
  const [r, y, bead] = DETAIL.tines;
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    assert.ok(elevation(set.Q, r, angle) > y + .8 * bead);
    assert.ok(elevation(set.Q, r, angle + Math.PI / 8) < y - bead);
  }
});

test('six battlements ring the recessed rook platform', () => {
  const [, depth, outer] = DETAIL.crenel;
  const floor = TALL.R - depth;
  assert.ok(Math.abs(elevation(set.R, 0, 0) - floor) < 1e-5);
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3;
    assert.ok(elevation(set.R, .8 * outer, angle) > TALL.R - .005);
    assert.ok(Math.abs(elevation(set.R, .8 * outer, angle + Math.PI / 6) - floor) < 1e-5);
  }
});

test('the bishop cut passes through the mitre between two solid cheeks', () => {
  const [x0, y0, x1, y1] = DETAIL.slit;
  for (const t of [.1, .3, .5]) {
    assert.equal(probe(set.B, x0 + t * (x1 - x0), y0 + t * (y1 - y0)).near, -Infinity);
  }
  solid(set.B, .03, .72, .1);
  solid(set.B, .03, .86, .1);
});

test('the knight faces positive x with an opening below the muzzle', () => {
  solid(set.N, .30, .63, .05);
  assert.equal(probe(set.N, .23, .49).near, -Infinity);
  solid(set.N, -.08, .49, .10);
});

test('the pawn head flares above its neck in both axes', () => {
  solid(set.P, 0, .65, .11);
  solid(set.P, .09, .65, .06);
  assert.equal(probe(set.P, .09, .53).near, -Infinity);
});
