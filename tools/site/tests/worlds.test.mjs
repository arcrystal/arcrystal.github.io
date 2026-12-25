// The solar system between the galaxies and the disc (Science → Racing, worlds-plan.js): the remnants and
// their secondary condensations, their paths, the collisions, the debris, the clock they all
// keep, and that a click's data is not touched by any of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDewPlan, makeSystem, packDew, forDewCard, holdStartP, SHARD_TEXELS } from '../../../static/site/scene/dew-plan.js';
import { makeWorlds, makeSwarm, pathRows, readPath, radiusOf, worldAt, viewAt } from '../../../static/site/scene/worlds-plan.js';
import { ACCRETION, bakeClock, potential, prepareAccretion } from '../../../static/site/scene/accretion-plan.js';
import { BAKE, DEW, NOVAE, WORLDS, SN, STARDUST, ICE_SPRAY } from '../../../static/site/scene/dew-config.js';
import { DISC_CLOCK, GRAVITY_SECONDS, glassRaw, glassEase, HOLD, transitP } from '../../../static/site/lerp.js';
import { TRACK } from '../../../static/site/scene/track-plan.js';

// The first galaxy of a click, on a wide screen and a narrow one.
const GOLD = { 1440: '-0.011862', 390: '0.097926' };
const near = (a, b, e, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} != ${b}`);
const screens = [[1440, 900], [1920, 1080], [820, 1180], [390, 844], [667, 375]];
const systems = screens.map(([w, h]) => { const p = makeDewPlan(w, h, { samplePaths: false }); makeWorlds(p); return p; });

test('scroll ignitions overlap the exit from Science and every collision gets a distinct beat', () => {
  for (const p of systems) {
    const { small, bodies } = p.worlds;
    const pin = small ? HOLD.pinTouch : HOLD.pin, seconds = GRAVITY_SECONDS;
    const starts = small ? NOVAE.tall : NOVAE.wide;
    assert.equal(starts.length, p.events.length);
    assert.ok(starts.at(-1) < SN.end && starts[0] < holdStartP(small));
    const hits = bodies.filter(b => b.role === 'behind').map(b => b.contact);
    for (const group of [starts, hits]) for (let i=0; i<group.length; i++) {
      const raw = glassRaw(group[i], pin);
      near(transitP(glassEase(raw, pin)), group[i], 1e-7, 'reverse seek');
      if (i) assert.ok((raw-glassRaw(group[i-1], pin))*seconds > .25, 'time between peaks');
    }
    const mirror = bodies.find(b => b.drop === 0);
    const ring = bodies.find(b => b.role === 'ahead' && b.pair === mirror.pair);
    assert.equal(ring.ring, 1);
    assert.equal(mirror.release, ring.release);
    assert.ok(ring.release + .016 + .208 < .84, 'the last grain cools before the draw ends');
  }
});

test('the dust streams have a source and time to reach every host before the gas pass closes', () => {
  assert.ok(STARDUST.primary > 0 && STARDUST.primary < STARDUST.streams);
  for (const {worlds:{bodies,small}} of systems) {
    const burst = small ? NOVAE.tall : NOVAE.wide;
    // Check both ends of the stagger in carriedGrain, even for a
    // late fragment from the fourth or seventh shell.
    for (const b of bodies) {
      const source = burst[b.event ?? b.parent];
      const d = STARDUST;
      const start = b.born[0] + d.delay;
      const span = d.finish + d.stagger * (b.born[1] - d.reference) - start;
      const first = b.sun ? d.solar : start + span * d.first;
      const last = b.sun ? first + d.solarTrain + d.solarScatter : first + span * (d.train + d.scatter);
      if (!b.sun) {
        assert.ok(span > 0);
        const head = start + span * (d.flight + d.front);
        assert.ok(head < start + span * d.solid && start + span * d.solid < first,
          'the leading plume arrives before solid rock, then grains cover the surface');
        assert.ok(last > start + span * 1.03, 'grains keep arriving until the final size');
        assert.ok(start + span * (d.flight + d.tail) < WORLDS.still, 'the tail clears before the pass ends');
      }
      assert.ok(Math.max(source + .034, STARDUST.start) < first, 'launch precedes capture');
      assert.ok(last < WORLDS.still, 'entire stream reaches the growing surface');
    }
  }
});

test('free dust overlaps formation, solar collapse and the first two strikes', () => {
  const d = STARDUST.orbit;
  const seconds = P => glassRaw(P)*GRAVITY_SECONDS;
  assert.ok(d.start < STARDUST.solar && d.lit <= WORLDS.settled);
  assert.ok(d.drain > WORLDS.dies[0] && d.drain < WORLDS.dies[1]);
  assert.ok(seconds(d.end)-seconds(WORLDS.dies[1]) > 2);
  for (const {worlds:{bodies,small}} of systems) {
    const hits = bodies.filter(b=>b.role === 'behind').map(b=>b.contact).sort((a,b)=>a-b);
    assert.ok(seconds(d.end)-seconds(hits[1]) > .6 && d.end < hits[2]);
    const n = small ? d.tall : d.wide;
    assert.ok(n > 0 && n < STARDUST.streams * (small ? STARDUST.tall : STARDUST.wide) * bodies.length);
  }
});

test('the two visible limbs stay pressed together until their plates separate', () => {
  for (const {worlds: {bodies,plane}} of systems) {
    const mirror = bodies.find(b => b.drop === 0), ring = bodies.find(b => b.ring);
    const gap = P => {
      const [x,y] = plane.toScreen(worldAt(mirror,P),P), [u,v] = plane.toScreen(worldAt(ring,P),P);
      return Math.hypot(x-u,y-v) / plane.scale - mirror.hitR - ring.hitR;
    };
    const at=mirror.contact;
    near(gap(at),0,1e-6);
    // Foreshortening used to stall the approach in portrait. Measure
    // separation in projection, right up to first contact.
    const speed=(p,dt)=> (gap(p-dt)-gap(p))/dt;
    assert.ok(speed(at,.002)>.94*speed(at-.006,.002),'carry closing speed through the last tenth of a second');
    assert.ok(speed(at,.002)>1.3*speed(at-.018,.002),'accelerate into the collision');
    near(speed(at+1e-6,1e-6)/speed(at,1e-6),1,.005,'continuous closing speed at contact');
    for (let p=mirror.contact+.0005; p<=mirror.release; p+=.0005) assert.ok(gap(p)<gap(p-.0005));
    assert.ok(gap(mirror.release)<-.24);
  }
});

test('one clock: it runs forward, slowly while the worlds collide, and the shader keeps the same', () => {
  near(bakeClock(BAKE.from), 0, 1e-12);
  let last = -Infinity;
  for (let P = 0.2; P <= 1; P += 0.005) {
    const t = bakeClock(P);
    assert.ok(t > last); last = t;
    near(bakeClock.inverse(t), P, 1e-9, 'its inverse');
    near((bakeClock(P + 1e-6) - bakeClock(P - 1e-6)) / 2e-6, bakeClock.speed(P), 1e-5, 'its speed');
  }
  near(bakeClock.speed(0.55), BAKE.slow, 1e-12); near(bakeClock.speed(0.60), BAKE.slow, 1e-12);
  // glsl/accretion.js acTimeOf, term by term.
  const src = readFileSync(new URL('../../../static/site/scene/glsl/accretion.js', import.meta.url), 'utf8');
  assert.match(src, /u\*u\*u-\.5\*u\*u\*u\*u\)\+max\(0\.0,P-\$\{g\(BAKE\.ramp\[1\]\)\}\)/);
});

test('every world starts in a remnant, with planets sharing an explosion and moons splitting from their hosts', () => {
  for (const p of systems) {
    const { bodies, small } = p.worlds;
    assert.deepEqual(bodies.filter(b => b.event !== undefined).map(b => b.event).sort((a, b) => a - b), p.events.map((_, i) => i));
    assert.deepEqual(bodies.filter(b => b.drop !== undefined).map(b => b.drop).sort((a, b) => a - b), [0, 1, 2, 3, 4, 5]);
    assert.equal(bodies.filter(b => b.sun).length, 1); assert.ok(bodies.at(-1).sun);
    assert.equal(bodies.filter(b => b.role).length, 8);
    const parents = bodies.filter(b => b.role).map(b => b.event ?? b.parent);
    assert.ok(new Set(parents).size < parents.length, 'at least two planets from the same nova');
    for (const b of bodies) {
      assert.ok(b.born[0] > SN.end && b.born[1] <= WORLDS.still + 1e-9, 'gathered before the gas is kept still');
      const e = p.events[b.event ?? b.parent];
      assert.ok(e);
      if (b.moon) {
        const host = bodies[b.host];
        assert.equal(b.parent, host.event ?? host.parent);
        assert.ok(b.born[0] > host.born[0]);
        const [x,y] = worldAt(host, WORLDS.from), [u,v] = worldAt(b, WORLDS.from);
        assert.ok(Math.hypot(x-u,y-v) < host.u+b.u+.32);
      } else if (b.drop !== undefined) {
        const d = Math.hypot(b.q[0]-e.S[0],b.q[1]-e.S[1]);
        assert.ok(d > 0 && d <= 1.1*e.Rmax, 'secondary knot on an arm');
        assert.ok(b.born[0] > WORLDS.split && b.born[1] < WORLDS.settled);
      } else if (b.sun) {
        assert.deepEqual(b.q,p.worlds.plane.center);
        for (const t of [WORLDS.from, ...b.born, ...WORLDS.dies]) assert.deepEqual(worldAt(b,t),[0,0]);
      } else assert.deepEqual(b.q,e.S);
      assert.equal(b.u0,b.u);
      const s = p.worlds.plane.toScreen(worldAt(b, WORLDS.from), WORLDS.from);
      near(s[0], b.q[0], 0.01); near(s[1], b.q[1], 0.01);
    }
  }
});

test('the worlds go round one way, meet their partners where and when they should, and keep clear of the rest', () => {
  for (const p of systems) {
    const { bodies } = p.worlds, label = `${p.W}×${p.H}`;
    for (const b of bodies) {
      if (b.sun || b.moon) continue;
      let back = 0, sum = 0;
      for (let P = WORLDS.from; P < b.contact; P += 0.001) { const d = b.path(P + 0.001)[1] - b.path(P)[1]; back = Math.max(back, d); sum += Math.max(d, 0); }
      assert.ok(back < 0.012 && sum < 0.12, `${label}: ${b.i} never swings back (${back}, ${sum} in all)`);
    }
    for (const [i, a] of bodies.entries()) for (const b of bodies.slice(i + 1)) {
      const mates = a.pair !== undefined && a.pair === b.pair;
      const gap = P => { const A = worldAt(a, P), B = worldAt(b, P); return Math.hypot(A[0] - B[0], A[1] - B[1]) - radiusOf(a, P) - radiusOf(b, P); };
      if (mates && a.role && b.role) near(gap(a.contact), 0, 0.02, `${label}: ${a.i} touches ${b.i}`);
      // (A moon may be caught between the two as they close.)
      const until = Math.min(a.release, b.release, mates ? a.contact - (a.moon || b.moon ? 0.03 : 0.004) : 1);
      for (let P = 0.44; P < until; P += 0.004) assert.ok(gap(P) > 0, `${label}: ${a.i} clear of ${b.i} at ${P.toFixed(3)} (${gap(P).toFixed(2)})`);
    }
  }
});

test('nothing swings behind the menu once the galaxies start to fall (a phone on its side has no room)', () => {
  for (const p of systems) {
    const { bodies, plane } = p.worlds;
    for (const b of bodies) for (let P = 0.28; P < 0.55; P += 0.002) {
      if (b.drop === undefined && P < (b.born[0] + b.born[1]) / 2) continue;
      const top = plane.toScreen(worldAt(b, P), P)[1] - radiusOf(b, P) * plane.scale;
      assert.ok(top > (p.H < 500 ? -80 : 40), `${p.W}×${p.H}: ${b.i} at ${P.toFixed(3)} (${top.toFixed(0)})`);
    }
  }
});

// The order the shader draws them in (glsl/worlds.js WORLDS_VS), farthest first.
test('no two worlds change places while one covers the other', () => {
  const src = readFileSync(new URL('../../../static/site/scene/glsl/worlds.js', import.meta.url), 'utf8');
  assert.match(src, /then = min\(P, worldCell\(j, 1\)\.z - \.01\)/);
  assert.match(src, /order\[j\] = is\.x > 1\.5 \? -1e6 : worldDepth\(worldPlane\(j, then\), P\) - \(is\.z > \.5 \? \.5 \* worldRadius\(j, then\) : 0\.0\)\s+\+ \(moon \? \(P < \.48 \? 1e5 \* float\(j \+ 1\) : 0\.0\) : is\.x > \.5 && P < \.38 \? 5e4 : 0\.0\);/);
  for (const [w, h] of [...screens, [1024, 768], [1280, 720], [3440, 1440], [360, 640], [932, 430]]) {
    const p = makeDewPlan(w, h, { samplePaths: false }), { bodies, plane, cast } = makeWorlds(p);
    const key = (b, P) => {
      if (b.sun) return -1e6;
      const then = Math.min(P, b.contact - 0.01), early = b.moon ? (P < 0.48 ? 1e5 * (b.i + 1) : 0) : b.reflective && P < 0.38 ? 5e4 : 0;
      return (worldAt(b, then)[1] * Math.sqrt(1 - viewAt(cast.camera, P) ** 2) - (b.ring ? 0.5 * radiusOf(b, then) : 0)) * plane.scale + early;
    };
    for (const [i, a] of bodies.entries()) for (const b of bodies.slice(i + 1)) {
      let was = null;
      const seen = c => P => c.drop !== undefined || P > c.born[0] + 0.3 * (c.born[1] - c.born[0]);
      for (let P = WORLDS.from; P < Math.min(a.release, b.release); P += 0.0005) {
        const now = Math.sign(key(a, P) - key(b, P));
        if (was !== null && now !== was && seen(a)(P) && seen(b)(P)) {
          const A = plane.toScreen(worldAt(a, P), P), B = plane.toScreen(worldAt(b, P), P), ra = radiusOf(a, P) * plane.scale, rb = radiusOf(b, P) * plane.scale;
          const over = (ra + rb - Math.hypot(A[0] - B[0], A[1] - B[1])) / (2 * Math.min(ra, rb));
          assert.ok(over < 0.04, `${w}×${h}: ${a.i} and ${b.i} at ${P.toFixed(4)} (${(100 * over).toFixed(0)}% covered)`);
        }
        was = now;
      }
    }
  }
});

test('a click’s galaxies keep their own time, whatever pace the scroll is given', () => {
  for (const [w, h, first] of [[1440, 900, DEW.first[0]], [390, 844, DEW.first[1]]]) {
    const { phone, events } = makeDewPlan(w, h, { samplePaths: false });
    near(holdStartP(phone), -.064, .002, 'full viewport at the same point on both layouts');
    assert.ok(first > holdStartP(phone), 'click schedule is independent of the scroll hold');
    assert.equal(Math.min(...events.map(e => e.t)).toFixed(6), GOLD[w]);
  }
  const src = readFileSync(new URL('../../../static/site/scene/dew-plan.js', import.meta.url), 'utf8');
  assert.match(src, /plan\.events = makeEvents\(W, H, phone \? DEW\.first\[1\] : DEW\.first\[0\], seed\)/);
});

test('the projected system carries its motion out of the dust and into the first orbit', () => {
  // Compare the final 1.5 s of gathering to the next 1.4 s. An even
  // angular clock alone cannot catch a burst just before settlement.
  const start = GRAVITY_SECONDS * glassRaw(WORLDS.settled);
  for (const {W,H,worlds:{bodies,plane}} of systems) {
    const planets = bodies.filter(b => b.role);
    const projected = frame => {
      const P = transitP(glassEase((start + frame/60) / GRAVITY_SECONDS));
      return planets.map(b => plane.toScreen(worldAt(b, P), P));
    };
    let last = projected(-90), peak = 0, floor = Infinity;
    for (let frame = -89; frame <= 84; frame++) {
      const now = projected(frame);
      const distance = now.reduce((d,[x,y],i) => d + Math.hypot(x-last[i][0], y-last[i][1]), 0);
      const speed = distance * 60 / (planets.length * plane.scale);
      if (frame <= 0) peak = Math.max(peak, speed);
      else floor = Math.min(floor, speed);
      last = now;
    }
    assert.ok(floor > 4.5 && peak < 2.5*floor, `${W}×${H} projected speeds ${peak} → ${floor}`);
  }
});

test('settled worlds and moons keep their angular velocity through the stellar collapse', () => {
  const start = GRAVITY_SECONDS * glassRaw(WORLDS.settled);
  for (const { worlds: { bodies } } of [systems[0], systems[3]]) {
    const rows = bodies.map(b => pathRows(b).map(row => Float32Array.from(row)));
    const baked = (b, P) => readPath(rows[b.i], b, P);
    for (const b of bodies.filter(b => !b.sun)) {
      // Each pair starts matching speeds .015 before its .062 approach.
      // Measure moons relative to the moving host all the way to contact.
      const duration = GRAVITY_SECONDS * glassRaw(b.contact) - start;
      const free = b.moon ? duration : duration * (1 - .077 / (b.contact - WORLDS.settled));
      for (const [sample, tolerance] of [[worldAt, .0005], [baked, .006]]) {
        const at = frame => {
          const P = transitP(glassEase((start + frame / 60) / GRAVITY_SECONDS));
          const [x, y] = sample(b, P);
          if (!b.moon) return [x, y];
          const [u, v] = sample(bodies[b.host], P);
          return [x - u, y - v];
        };
        let [x, y] = at(0), low = Infinity, high = 0;
        for (let frame = 1; frame <= free * 60; frame++) {
          const [u, v] = at(frame);
          const speed = 60 * Math.atan2(u*y - v*x, u*x + v*y);
          low = Math.min(low, speed); high = Math.max(high, speed);
          x = u; y = v;
        }
        assert.ok(low > 0 && high / low < 1 + tolerance, `body ${b.i} at ${low}–${high} rad/s`);
      }
    }
  }
});

test('on their orbits the worlds are the same on every screen of a kind, and the baked paths follow them', () => {
  const [a, b] = systems;
  for (const [i, x] of a.worlds.bodies.entries()) {
    const y = b.worlds.bodies[i];
    if (x.role) for (let P = WORLDS.settled; P < x.release; P += 0.01) { const A = worldAt(x, P), B = worldAt(y, P); near(A[0], B[0], 1e-6); near(A[1], B[1], 1e-6); }
  }
  for (const p of systems) for (const w of p.worlds.bodies) {
    const rows = pathRows(w);
    for (let P = WORLDS.from; P < w.release; P += 0.0013) { const q = readPath(rows, w, P), s = worldAt(w, P); assert.ok(Math.hypot(q[0] - s[0], q[1] - s[1]) * p.worlds.plane.scale < 2, `${p.W}: ${w.i} at ${P}`); }
  }
  // The camera ends at the disc's own tilt.
  near(viewAt(54, WORLDS.tip[1]), Math.cos(70 * Math.PI / 180), 1e-12);
});

test('the worlds break into bound debris, each piece leaving its own world as it lets go', () => {
  for (const p of systems) {
    makeSwarm(p);
    const { bodies, plane, small } = p.worlds, N = p.swarm.length;
    assert.equal(N, small ? 1050 : 3000);
    for (const s of p.swarm) {
      const r = Math.hypot(s.x, s.y), L = s.y * s.vx - s.x * s.vy;
      assert.ok(L > 0 && 0.5 * (s.vx ** 2 + s.vy ** 2) + potential(r) < 0, 'prograde and bound');
      const at = plane.toScreen([s.x, s.y], s.t0);
      near(at[0], s.start[0], 0.01); near(at[1], s.start[1], 0.01);
      if (s.world < 0) continue;
      if (r > 5) assert.ok(s.x*s.vx + s.y*s.vy < 0, 'outer debris heads inward from release');
      const b = bodies[s.world], home = plane.toScreen(worldAt(b, s.t0), s.t0);
      assert.ok(s.t0 >= b.release - 0.0021 && s.t0 <= b.release + 0.0075);
      assert.ok(Math.hypot(at[0] - home[0], at[1] - home[1]) <= b.hitR * plane.scale * 1.001, 'from within its world');
    }
    for (const b of bodies) if (!b.sun) { const own = p.swarm.slice(b.first, b.first + b.facets); assert.ok(own.length >= 7 && own.every(s => s.facet && s.world === b.i)); }
  }
});

test('the facing hemispheres break more finely than the backs of both worlds', () => {
  for (const p of systems) {
    const { bodies, small } = p.worlds;
    const swarm = p.swarm ?? makeSwarm(p);
    for (const b of bodies.filter(b => b.ring || b.drop === 0)) {
      const plates = swarm.slice(b.first,b.first + b.facets);
      assert.ok(plates.length >= (small ? 60 : 125), 'resolve the fracture fan on both layouts');
      const toward = s => (s.start[0]-s.c[0])*b.nick[0]+(s.start[1]-s.c[1])*b.nick[1];
      const near = plates.filter(s => toward(s)>0), far = plates.filter(s => toward(s)<=0);
      const mean = a => a.reduce((sum,s)=>sum+s.mass,0)/a.length;
      assert.ok(near.length>far.length && mean(near)<.8*mean(far), 'lighter, denser fragments near the impact');
      const dust = swarm.filter(s=>s.world===b.i && !s.facet);
      assert.ok(dust.length>0 && dust.every(s=>s.mass>0), 'retain fine grains within the solver budget');
    }
  }
});

test('the scroll is packed beside a click, not over it, and every body can be read back', async () => {
  const p = makeDewPlan(390, 844, { samplePaths: false }), click = packDew(p);
  const before = JSON.stringify([p.shards, p.records]);
  makeSystem(p);
  await prepareAccretion(p, { retainHistory: false });
  // Every piece either enters the shadow or spends a full revolution
  // on a bound orbit before the disc hands its material to the lanes.
  assert.ok(p.accretion.stats.collectedMass > .98);
  for (const s of p.swarm) {
    if (s.world < 0) continue;
    const [radius, angle] = s.acFinal;
    if (s.absorbed) {
      assert.ok(radius < ACCRETION.absorb && s.t1 < BAKE.to);
    } else {
      assert.ok(radius < ACCRETION.outer && s.t1 > BAKE.to);
      assert.ok(Math.atan2(s.y,s.x) - angle > 2*Math.PI, 'a full turn of the surviving shard');
    }
  }
  assert.equal(JSON.stringify([p.shards, p.records]), before, 'the click’s plan is as it was');
  const full = packDew(p), at = i => [...full.data.subarray(4 * i, 4 * i + 4)], was = i => [...click.data.subarray(4 * i, 4 * i + 4)];
  assert.ok(full.data.every(Number.isFinite));
  assert.equal(full.stats.shards, click.stats.shards); assert.equal(full.stats.records, click.stats.records);
  // Its records and shards, where a click looks for them.
  const recBase = was(2)[0], [, shardBase, count] = was(18);
  assert.equal(at(2)[0], recBase); assert.deepEqual(at(18).slice(0, 3), was(18).slice(0, 3));
  for (let i = recBase; i < shardBase + count * SHARD_TEXELS; i++) assert.deepEqual(at(i), was(i), `cell ${i}`);
  for (let i = 4; i < 10; i++) assert.deepEqual(at(i), was(i));
  // The scroll's own.
  const { bodies, plane } = p.worlds, [, worldBase, pathBase] = at(1), [, swarmBase, swarm, n] = at(2);
  assert.equal(n, bodies.length); assert.equal(swarm, p.swarm.length);
  assert.equal(full.stats.motes, n * STARDUST.streams * STARDUST.tall);
  assert.equal(full.stats.motesFrom, STARDUST.start);
  assert.equal(click.stats.motes, 0);
  assert.deepEqual(at(23).slice(1), [Math.fround(p.accretion.duration), Math.fround(plane.scale), 1]);
  // Read the clock from the address used by acClocks, including the
  // tangents between the collision, collection and braking intervals.
  const clockBase = at(23)[0] - DISC_CLOCK.count;
  // The dust belt extrapolates the tangent at launch in angular time.
  // It must enter the solver on the same frame with the same velocity.
  const knot = (BAKE.from - DISC_CLOCK.from) * DISC_CLOCK.density;
  near(knot, Math.round(knot), 1e-8);
  const launch = at(clockBase + Math.round(knot));
  near(launch[0], 0, 1e-7);
  const dp = 1e-5;
  const slope = (bakeClock(BAKE.from + dp) - bakeClock(BAKE.from)) /
    (bakeClock.phase(BAKE.from + dp) - bakeClock.phase(BAKE.from));
  near(launch[2] / launch[3], slope, 1e-5, 'belt velocity at launch');
  for (const P of [.5615, .6388, .6542, .7791, .8597, .8825, .9418]) {
    const x = (P - DISC_CLOCK.from) * DISC_CLOCK.density, i = Math.floor(x), u = x - i, v = 1 - u;
    const a = at(clockBase + i), b = at(clockBase + i + 1);
    const read = k => a[k] + (b[k] - a[k]) * u*u*(1+2*v) + u*v*(v*a[k+2] - u*b[k+2]);
    near(read(0), bakeClock(P), 1e-7, 'solver time');
    near(read(1), bakeClock.phase(P), 1e-6, 'gas azimuth');
  }
  for (const [i, b] of bodies.entries()) {
    const t = at(worldBase + 5 * i + 1);
    near(t[2], b.contact, 1e-6); near(t[3], b.release, 1e-6);
    const first = at(pathBase + i * (WORLDS.samples[0] + WORLDS.samples[1] + 2)), here = worldAt(b, WORLDS.from);
    near(first[0], here[0], 1e-4); near(first[1], here[1], 1e-4);
  }
  for (const k of [0, 200, swarm - 1]) {
    const s = at(swarmBase + k * SHARD_TEXELS), shard = p.swarm[k];
    near(s[0], shard.c[0], 1e-3); near(at(swarmBase + k * SHARD_TEXELS + 1)[1], shard.t0, 1e-6);
    // acWinding measures travel from the first unwrapped Hermite knot, including at a direct seek.
    const launch = at(at(at(23)[0]+2*k)[0] + at(24)[2])[3];
    near(launch, Math.atan2(shard.y,shard.x), 1e-5, 'launch azimuth');
  }
  // Where the collisions that feed the disc were (glsl/accretion.js acFed), and no more of them.
  const feed = at(17)[3], pairs = bodies.filter(b => b.role === 'behind');
  assert.equal(was(17)[3], 0);
  for (let j = 0; j < 4; j++) {
    const b = pairs[j], row = at(feed + j);
    if (!b) { assert.equal(row[2], 9); continue; }
    const mate = worldAt(bodies.find(o => o.pair === b.pair && o.role === 'ahead'), b.release), [x, y] = worldAt(b, b.release).map((v, c) => (v + mate[c]) / 2);
    near(row[0], Math.atan2(y, x), 1e-5); near(row[1], Math.hypot(x, y), 1e-5); near(row[2], b.release, 1e-6); near(row[3], bakeClock.phase(b.release), 1e-5);
  }
  // Ice particles follow real facets through the entire first bend.
  const ice = bodies.filter(b => b.role && b.contact === ICE_SPRAY.contact);
  assert.equal(ice.length, 2);
  assert.deepEqual(at(feed+4), ice.flatMap(b => [b.first, b.facets]));
  for (const b of ice) for (const s of p.swarm.slice(b.first, b.first+b.facets)) {
    assert.ok(s.facet && s.world === b.i && !s.absorbed);
    const atDisc = s.acFit.segments.find(([,z]) => z[0] >= bakeClock(.84)*BAKE.rate);
    assert.ok(Math.atan2(s.y,s.x)-atDisc[0][2] > .92*2*Math.PI, 'ice reaches the disc before the pass ends');
  }
  // Which galaxy falls into which world, and when (in place of the phases its remnant had).
  const [events, eventBase] = at(25);
  const clickBase = was(25)[1];
  const secondary = bodies.filter(b => b.parent !== undefined);
  assert.equal(was(25)[3], 0);
  assert.equal(at(25)[3], secondary.length);
  for (const [j,b] of secondary.entries()) {
    const base = eventBase + 5*(events+j);
    assert.deepEqual(at(base).slice(0,2), b.q.map(Math.fround));
    assert.equal(at(base+1)[1], b.parent);
    assert.ok(at(base)[2] < at(base+3)[0], 'gas gathers before the surface grows');
    assert.equal(at(base+3)[2], b.i);
    near(at(base+3)[0], b.born[0], 1e-6);
    assert.deepEqual(at(base+4).slice(0,2), (b.moon ? b.q : p.events[b.parent].S).map(Math.fround));
  }
  for (let i = 0; i < events; i++) {
    const base = eventBase + 5*i, [, , t, span] = at(base);
    near(t, NOVAE.tall[i], 1e-6);
    near(t + span, SN.cover, 1e-6);
    assert.equal(at(base+4)[3], was(clickBase+5*i)[2], 'click keeps its original ignition on the full texture');
  }
  const [, , mirror, guide] = at(10);
  assert.ok(guide>0 && guide<=swarm);
  assert.equal(p.swarm[guide-1].world, mirror);
  assert.ok(!p.swarm[guide-1].absorbed);
  assert.equal(at(worldBase+5*at(worldBase+5*mirror+3)[3]+2)[2], 1, 'the guide comes from the ring collision');
  for (let i = 0; i < events; i++) { const e = at(eventBase + 5 * i + 3), b = bodies[e[2]]; assert.equal(b.event, i); near(e[0], b.born[0], 1e-6); near(e[1], b.born[1], 1e-6); }
  // Moving the card moves nothing else.
  const card = [10.75, 20.125, 340, 260], moved = forDewCard(full, card);
  assert.deepEqual([...moved.data.subarray(19 * 4, 20 * 4)], card);
  near(TRACK.tilt, -12 * Math.PI / 180, 1e-12);
});
