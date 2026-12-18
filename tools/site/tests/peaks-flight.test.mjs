// The camera as the shader receives it, after planning, texture packing and interpolation.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { HOLD, holdFor, folioRaw, folioEase, transitP } from '../../../static/site/lerp.js';
import { DIVE, FLY, RISE, EXAG, appendFlight, sampleFlight } from '../../../static/site/scene/peaks-flight.js';
import { PAINT, paintWindow } from '../../../static/site/scene/paint-plan.js';
import { TERRAIN, FT, sample } from '../../../static/site/scene/terrain-plan.js';
import { decodeMountains, flightPeaks } from '../../../static/site/scene/white-mountains.js';
import { THAW_REACH } from '../../../static/site/scene/glsl/peaks-weather.js';

const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
const minus = (a, b) => a.map((v, i) => v - b[i]);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, `${a} ≈ ${b}`);
const paint = { w: PAINT.grid, h: 3, data: new Float32Array(PAINT.grid * 3 * 4).fill(0.25) };
const ground = (field, x, z) => EXAG * Math.max(sample(field, x, z), sample(field, x, z, 1));

test('appending the flight preserves paint and raises the entire approach to an unexpected obstacle', () => {
  const N = 128, size = TERRAIN.size, data = new Float32Array(N * N * 4);
  const field = { N, size, data };
  const low = appendFlight(paint, field, 1440, 900, false);
  assert.deepEqual(low.data.subarray(0, paint.data.length), paint.data);
  assert.equal(low.data.length, low.w * low.h * 4);
  const [x, , z] = sampleFlight(low, 0.6).ro;
  // A lake in the camera's path whose surface, not its bed, must be cleared.
  const i = Math.floor(x * N / size), j = Math.floor(z * N / size);
  for (let r = j - 1; r <= j + 1; r++) for (let c = i - 1; c <= i + 1; c++) data[(r * N + c) * 4 + 1] = 2.1;
  const high = appendFlight(paint, field, 1440, 900, false);
  assert.ok(sampleFlight(high, 0.58).ro[1] > sampleFlight(low, 0.58).ro[1] + 0.1);
  for (let i = 560; i <= 640; i++) {
    const [x, y, z] = sampleFlight(high, i / 1000).ro;
    assert.ok(y > ground(field, x, z) + 0.3);
  }
});

// Approximate the skyline from a few columns across the frame and locate the foreground.
function frame(field, camera, aspect) {
  const { ro, fw, rt, up, focal } = camera;
  let sky = 0, forest = 0;
  const nx = 15, ny = 24;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const u = ((i + 0.5) / nx - 0.5) * aspect, v = 0.5 - (j + 0.5) / ny;
    const ray = fw.map((f, k) => f * focal + rt[k] * u + up[k] * v);
    for (let t = 0.1; t < 125; ) {
      const x = ro[0] + ray[0] * t, y = ro[1] + ray[1] * t, z = ro[2] + ray[2] * t;
      if (Math.min(x, z) < 0 || Math.max(x, z) > field.size || y > 3) { sky++; break; }
      const h = ground(field, x, z);
      if (y <= h) {
        if (j >= ny - 4 && h < EXAG * 0.85) forest++;
        break;
      }
      t += Math.max(0.015, (y - h) * 0.25);
    }
  }
  return { sky: sky / (nx * ny), forest: forest / (nx * 4) };
}

for (const [W, H, phone, N] of [[1440, 900, false, 1536], [1680, 700, false, 1536], [390, 844, true, 1024]]) {
  test(`White Mountains ${W}×${H} — a continuous sweep with a summer view of Washington`, async () => {
    const file = new URL(`../../../static/site/scene/data/whites-v1-${N}.bin`, import.meta.url);
    const field = await decodeMountains(readFileSync(file), N);
    const plan = appendFlight(paint, field, W, H, phone), pose = P => sampleFlight(plan, P);
    // Use the actual stream channel and ray through the measured shoulder.
    // At the wider crop the river can be below the bottom of the frame.
    const [x, z] = THAW_REACH;
    assert.ok(sample(field,x,z,2) > .92, 'the thaw reflection is centred on mapped water');
    const water = [x, ground(field,x,z), z];
    const occluded = ({ro}, target = water) => {
      const ray = minus(target,ro);
      for(let j=1; j<245; j++){
        const u=j/256;
        if(ro[1]+u*ray[1] < ground(field,ro[0]+u*ray[0],ro[2]+u*ray[2]))return true;
      }
      return false;
    };
    assert.ok(occluded(pose(.575)) && !occluded(pose(.586)), 'the snowy spur uncovers the channel');
    const gap = pose(.586), ray = minus(water,gap.ro);
    if (W/H <= 1.6) assert.ok(Math.abs(dot(ray,gap.up)*gap.focal/dot(ray,gap.fw)) < .43);
    // As the sightline steepens the peak of the sky reflection moves
    // downstream. The next bend is still behind the bank at that angle.
    const bend = [29.17,ground(field,29.17,35.29),35.29], later = pose(.587);
    const slope = ([u,v,w]) => (.28*u + 2.28*w)/-v;
    assert.ok(Math.abs(slope(minus(water,pose(.585).ro))-3.03) < .09);
    assert.ok(sample(field,bend[0],bend[2],2) > .92 && Math.abs(slope(minus(bend,later.ro))-3.03) < .09);
    assert.ok(occluded(later,bend), 'the next stretch of the reflection is behind the ridge');
    for (const P of [-0.2, DIVE, 0.94, 1.2]) {
      const { ro, fw, rt, up, focal } = pose(P);
      near(ro[0], field.size / 2); near(ro[2], field.size / 2);
      near(ro[1] / focal, 2 * paintWindow(W, H).hy);
      near(rt[0], 1); near(fw[1], -1); near(up[2], 1);
    }
    // Measure angular speed at even scroll increments, including both changes of pitch.
    const pin = phone ? HOLD.pinTouch : HOLD.pin, hold = holdFor('folio', pin);
    const screens = pin * hold.pin + hold.leadIn + hold.leadOut, step = 0.002;
    // The same 26.79 km traverse takes fewer screens on the new hold.
    const cruiseSpeed = 26.79 / ((folioRaw(RISE,pin)-folioRaw(FLY,pin))*screens);
    const forward = [];
    let prev;
    for (let r = folioRaw(DIVE, pin); r <= folioRaw(0.94, pin); r += step / screens) {
      const P = transitP(folioEase(r, pin)), c = pose(P), [x, y, z] = c.ro;
      forward.push([r, c]);
      assert.ok(y > ground(field, x, z) + 0.35, `terrain clearance at ${P}`);
      near(dot(c.rt, c.fw), 0); near(dot(c.up, c.up), 1);
      // The bank angle is undefined at the pole. Check the overhead basis separately above.
      if (Math.abs(c.fw[1]) < .9999) assert.ok(Math.abs(c.bank) < 5, `bank at ${P}`);
      if (prev) {
        const mid = P > FLY && P < RISE;
        const trace = dot(c.rt, prev.rt) + dot(c.up, prev.up) + dot(c.fw, prev.fw);
        const rate = Math.acos(Math.min(1, (trace - 1) / 2)) * 180 / Math.PI / step;
        assert.ok(rate < (mid ? 35 : 145) * (phone ? 1.65 : 1), `angular speed ${rate} at ${P}`);
        if (mid) {
          const [dx, dy, dz] = minus(c.ro, prev.ro), speed = Math.hypot(dx, dz) / step;
          near(Math.hypot(...c.fw), 1);
          assert.ok(dx > 0 && dz > 0 && Math.abs(c.bank) <= 4.1);
          assert.ok(Math.abs(speed / cruiseSpeed - 1) < 0.05, `steady flight at ${P}`);
          assert.ok(Math.abs(dy) < 0.22 * Math.hypot(dx, dz), `no sudden lift at ${P}`);
        }
      }
      prev = c;
    }
    for (const [raw, camera] of forward.reverse())
      assert.deepEqual(pose(transitP(folioEase(raw, pin))), camera, 'same frame on the return flight');
    const shots = [0.44, 0.54, 0.62, 0.72, RISE].map(P => [P, pose(P)]);
    for (const [P, camera] of shots) {
      const { sky, forest } = frame(field, camera, W / H);
      assert.ok(sky > 0.28 && sky < 0.43, `sky at ${P}: ${sky}`);
      if (P === 0.44 || P === RISE) assert.ok(forest > 0.65, `valley in view at ${P}`);
    }
    const summit = flightPeaks.find(p => p.name === 'Washington');
    for (const P of [0.7, 0.73, RISE]) {
      const { ro, fw, rt, up, focal } = pose(P);
      const delta = minus([summit.p[0], summit.ft * FT * EXAG, summit.p[1]], ro);
      const scale = focal / dot(fw, delta);
      const u = 0.5 + scale * dot(rt, delta) * H / W, v = 0.5 - scale * dot(up, delta);
      assert.ok(u > 0.3 && u < 0.51 && v > 0.25 && v < 0.4, `Washington at ${u}, ${v}`);
      for (let t = 0.01; t < 0.98; t += 0.01) {
        const [x, y, z] = ro.map((n, k) => n + delta[k] * t);
        assert.ok(y > ground(field, x, z), `unobstructed summit at ${P}`);
      }
    }
  });
}
