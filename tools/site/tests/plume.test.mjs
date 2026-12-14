import test from 'node:test';
import assert from 'node:assert/strict';
import { START, SHAPES, GLYPH, pieceAt, distances, signedBytes } from '../../../static/site/scene/ink-plan.js';
import { UNMIX, SLOTS, cureAt } from '../../../static/site/scene/unmix-plan.js';
import { CAMERA, tankCamera, projectTank, DRAIN, CLEAR, tankLevel } from '../../../static/site/scene/ink-tank.js';
import { UNMIX_GLSL } from '../../../static/site/scene/glsl/unmix.js';
import { PLUME_GLSL } from '../../../static/site/scene/glsl/plume.js';
import { HELD, HOLD, holdFor, inkRaw, easeFor, inkScrollFollower, transitP } from '../../../static/site/lerp.js';
import { TALL, TYPES, BOARD } from '../../../static/site/scene/staunton.js';
import { FRONT, TIP, LIGHTS, lightsAt, farLine, waterPlane, dryEdge, emergence, boxCamera, screenRay, drainUniforms } from '../../../static/site/scene/ink-drain.js';
import { birthSites, LANDED } from '../../../static/site/scene/living-ink-plan.js';

const near = (a, b, e, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} != ${b}`);
const U = UNMIX;

// Screens of desktop scroll from the start of the hold (lerp.js inkRaw).
const screens = (P, pin = HOLD.pin) => { const h = holdFor('ink', pin); return inkRaw(P, pin) * (h.pin * pin + h.leadIn); };
const atScreens = (d, lo, hi, pin = HOLD.pin) => { for (let i = 0; i < 52; i++) { const m = (lo + hi) / 2; if (screens(m, pin) < d) lo = m; else hi = m; } return (lo + hi) / 2; };

test('the water keeps moving past the opening pose, across the lettering, and off the page', () => {
  // At steady scroll, check the actual row of the waterline. A continuously
  // changing tank level alone can still stall the projected edge as the camera levels.
  for (const pin of [HOLD.pin, HOLD.pinTouch]) {
    const start = screens(CLEAR[0], pin), end = screens(DRAIN.last[0], pin);
    const step = (end - start) / 180, speeds = [];
    let previous = farLine(CLEAR[0]);
    for (let k = 1; k <= 180; k++) {
      const P = atScreens(start + k * step, ...CLEAR, pin), edge = farLine(P);
      assert.ok(edge < previous, 'forward scroll moves the edge down on every step');
      if (edge < .75 && edge > .02) speeds.push((previous - edge) / step);
      previous = edge;
    }
    assert.ok(speeds.length > 60);
    assert.ok(Math.max(...speeds) < 1.25 * Math.min(...speeds), 'the line carries its speed through the heading and board');
  }
  // The return passes through the same open-water view as the entry.
  const opening = tankCamera(DRAIN.opening);
  for (const [x, z] of [[.5, 0], [.2, 1], [.8, .43]]) {
    near(projectTank(x, 0, z, opening, 1.6)[1], projectTank(x, 0, z, CAMERA.above, 1.6)[1], .001);
  }
  assert.ok(farLine(DRAIN.last[0]) + .0018 < 0, 'even the last wave crest has passed the viewport before the sheen dries');
  assert.ok(LIGHTS[0] < DRAIN.opening && LIGHTS[1] > DRAIN.opening);
  assert.equal(lightsAt(CLEAR[0]), 0);
  assert.equal(lightsAt(DRAIN.last[0]), 1);
  assert.ok(lightsAt((LIGHTS[0] + LIGHTS[1]) / 2, true) > lightsAt((LIGHTS[0] + LIGHTS[1]) / 2));
  near(DRAIN.last[1], CLEAR[1], 1e-9);
  near(tankLevel(CLEAR[1]), tankLevel(1.2), 1e-9, 'the water rests below the page at release');
});

test('the water leaves by height: crowns first, back to front, tallest first, the page on the far line', () => {
  const slab = BOARD.slab;
  assert.ok(Math.max(...TIP) < 1.26, 'never as steep as the camera\'s view of the page');
  for (const [W, H, box] of [[1280, 800, [630, 180, 550, 460]], [1440, 900, [440, 217, 560, 467]], [390, 844, [20, 400, 350, 292]]]) {
    const cam = boxCamera(box);
    for (let P = 1.07; P < DRAIN.last[0]; P += .002) {
      const { h, s, row } = waterPlane(P, box, W, H);
      if (row < 2 || row > H - 2 || h > 50) continue;
      // The page's waterline is the far line's row, across the whole screen.
      for (const x of [.1 * W, W / 2, .9 * W]) {
        const d = screenRay(cam, box, x, row), z = cam.eye[2] + d[2] * (-slab - cam.eye[1]) / d[1];
        near(h + s * (z - FRONT), -slab, 2e-3, `waterline at row ${row.toFixed(1)}`);
      }
    }
    const crowns = emergence(box, W, H);
    // Within a rank, the tallest first; across a file, the back rank before the front.
    for (const a of crowns) for (const b of crowns) {
      if (Math.abs(a.z - b.z) < 1e-6 && a.top > b.top + 1e-6) assert.ok(a.P <= b.P + 1e-9, 'tallest first in a rank');
      if (Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.top - b.top) < 1e-6 && a.z < b.z - 1e-6) assert.ok(a.P <= b.P + 1e-9, 'back to front');
    }
    for (const c of crowns) {
      if (c.P <= CLEAR[0] + 1e-6 || c.P >= DRAIN.last[1] - 1e-6) continue;
      const plane = waterPlane(c.P, box, W, H);
      near(plane.h + plane.s * (c.z - FRONT), c.top, 1e-6, 'a crown sends out its ring at the moving water surface');
    }
    let prev = 0;
    for (let P = CLEAR[0]; P <= 1.2; P += .0005) {
      const e = dryEdge(P, box, H);
      assert.ok(e >= prev - 1e-9, 'the page dries from the top of the screen down'); prev = e;
    }
    assert.equal(dryEdge(1.196, box, H), H, 'all of the page is dry at the end');
    assert.deepEqual(drainUniforms(1.0, box, W, H), [99, 0, 0, 0], 'no plane before the water returns');
  }
  // Every piece is down while the water is still falling.
  for (const aspect of [.46, 1, 1.6]) for (const s of birthSites(aspect)) {
    assert.ok(s.land <= LANDED.by + 1e-12 && s.land - s.depart >= LANDED.flight - 1e-12);
  }
  assert.ok(LANDED.by < DRAIN.last[0], 'landed before the water leaves the page');
});

test('the camera follows the last ribbons of paint and leaves time for individual arrivals before the drain', () => {
  assert.ok(U.clear[1]<1.2);
  near(HELD.ink[0],U.clear[0],1e-12,'the type can appear from the first dry row');
  near(HELD.ink[0]+HELD.ink[1],U.clear[1],1e-12,'the game starts when the sheen has dried');
  for(const pin of [HOLD.pin,HOLD.pinTouch]){
    const hold=holdFor('ink',pin),before=3.75*pin+hold.leadIn,after=hold.pin*pin+hold.leadIn;
    assert.equal(hold.leadOut,0);
    const seconds=(a,b)=>(inkRaw(b,pin)-inkRaw(a,pin))*after/.6;
    const desktop=pin===HOLD.pin;
    near(seconds(-.2,1.2),desktop?24.31:13.98,.02,'entire hold, including the lead');
    const dive=seconds(CAMERA.start,CAMERA.end),roll=seconds(CAMERA.end,.69);
    near(dive,desktop?3.85:2.16,.03,'camera in motion during the last pours');
    near(roll,desktop?2.795:1.61,.03,'free roll');
    near(seconds(.90,1.04),desktop?3.22:1.96,.001,'board travel before drain');
    near(seconds(1.04,1.2),desktop?4.86631:2.57028,.001,'drain and release');
    near(inkRaw(.32,pin)*after,.3623735141*before,1e-5,'original print release');
    const playback=easeFor('ink',pin);
    for(let i=1400;i>=0;i--){
      const P=i*.001-.2;
      near(transitP(playback(inkRaw(P,pin))),P,1e-5,'reverse and direct seek');
    }
  }
});

test('the visible waterline cruises through the pour at a bounded speed',()=>{
  for(const pin of [HOLD.pin,HOLD.pinTouch]){
    const edge=P=>projectTank(.5,0,1,tankCamera(P),1.6)[1];
    const speeds=[];
    for(let P=CAMERA.start;P<CAMERA.end;P+=.001){
      const y=edge(P);
      if(y<.08||y>.67)continue;
      const dt=(screens(P+.001,pin)-screens(P,pin))/.6;
      speeds.push((edge(P+.001)-y)/dt);
    }
    assert.ok(speeds.length>100,'long glide in the central field of view');
    assert.ok(Math.max(...speeds)<(pin===HOLD.pin?.38:.67),'no rush through the surface');
    assert.ok(Math.max(...speeds)<1.45*Math.min(...speeds));
  }
});

test('Play Page keeps a steady tempo through formation and the last rows of water',()=>{
  for(const pin of [HOLD.pin,HOLD.pinTouch]){
    for(const P of [.32,CAMERA.start,.555,.60,.69,.90,.933,1.04,1.085]){
      const dt=.00001;
      const before=(screens(P,pin)-screens(P-dt,pin))/dt;
      const after=(screens(P+dt,pin)-screens(P,pin))/dt;
      near(before,after,.001,'continuous scroll speed through a handoff');
    }
    for(const [start,end] of [[.70,1.04],[1.085,1.195]]){
      const durations=[];
      for(let p=start;p+.005<=end;p+=.005)durations.push((screens(p+.005,pin)-screens(p,pin))/.6);
      assert.ok(Math.max(...durations)/Math.min(...durations)<1.001,'equal material intervals take comparable time');
    }
  }
});

test('a small wheel step eases into the pose, while navigation and release are exact',()=>{
  const follow=inkScrollFollower(),dt=1/60;
  near(follow(.84,dt),.84,1e-14);
  let p=follow(.845,dt);
  assert.ok(p>.84 && p<.842);
  for(let i=0;i<30;i++){
    const next=follow(.845,dt);assert.ok(next>=p && next<=.845);p=next;
  }
  near(p,.845,1e-7);
  near(follow(.92,dt),.92,1e-14);
  near(follow(1,dt),1,1e-14);
});

test('a small wheel reversal sheds the old momentum immediately',()=>{
  for(const hz of [30,60,120]){
    const follow=inkScrollFollower(),dt=1/hz;
    follow(.84,dt);
    const start=follow(.845,dt);
    assert.ok(follow(.84,dt)<start);
    for(let i=1;i<Math.ceil(.09*hz);i++)follow(.84,dt);
    near(follow(.84,dt),.84,.05*(start-.84));
  }
});

test('the cure: the 32 pieces, knights first, each from its foot, all done before the world clears', () => {
  assert.equal(SLOTS.length, 32);
  for (const [i, s] of SLOTS.entries()) {
    assert.ok(s.order >= 0 && s.order <= 1, `slot ${i}`);
    assert.equal(s.tall, TALL[TYPES[s.type]]);
    assert.equal(cureAt(s.order, U.harden[0] - 0.01), 0);
    assert.ok(cureAt(s.order, U.harden[1]) > 1 - 1e-9, `slot ${i} cured`);
    let prev = 0;
    for (let P = U.harden[0]; P <= U.harden[1]; P += 0.005) { const c = cureAt(s.order, P); assert.ok(c >= prev); prev = c; }
  }
  const knights = SLOTS.filter(s => s.type === 3), pawns = SLOTS.filter(s => s.type === 5);
  assert.ok(Math.max(...knights.map(s => s.order)) < Math.min(...pawns.map(s => s.order)), 'knights before pawns');
  assert.ok(SLOTS.some(s => s.order === 0) && SLOTS.some(s => s.order === 1));
  // In the FEN's order, as the board (staunton.js startSlots) keeps its slots.
  assert.equal(SLOTS[0].type, TYPES.indexOf('R'));
  assert.equal(SLOTS[4].type, TYPES.indexOf('K'));
  assert.equal(SLOTS[31].type, TYPES.indexOf('R'));
});

test('the pieces: the starting position, knights first, black a beat before white', () => {
  const rows = START.split('/');
  let count = 0;
  for (let row = 0; row < 8; row++) for (let file = 0; file < 8; file++) {
    const p = pieceAt(file, row), ch = /\d/.test(rows[row]) ? null : rows[row][file];
    assert.equal(!!p, !!ch, `(${file}, ${row})`);
    if (!p) continue;
    count++;
    assert.equal(SHAPES[p.shape], ch.toUpperCase());
    assert.equal(p.white, ch === ch.toUpperCase());
    assert.ok(p.when >= 0 && p.when <= 1);
  }
  assert.equal(count, 32);
  assert.ok(pieceAt(1, 0).when < pieceAt(4, 0).when && pieceAt(4, 0).when < pieceAt(0, 0).when && pieceAt(0, 0).when < pieceAt(2, 0).when, 'knight, king, rook, bishop');
  assert.ok(pieceAt(2, 0).when < pieceAt(3, 1).when && pieceAt(3, 1).when < pieceAt(0, 1).when, 'then the pawns, from the middle out');
  assert.ok(pieceAt(1, 0).when < pieceAt(1, 7).when);
});

test('the silhouettes: exact distances, signed about the outline', () => {
  const n = 41, mask = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (Math.hypot(x - 20, y - 20) <= 8) mask[y * n + x] = 255;
  const d = distances(mask, n, n);
  assert.equal(d[20 * n + 20], 0);
  near(d[20 * n + 35], 7, 1e-9, 'straight out');
  near(d[0], Math.hypot(20, 20) - 8, 0.8, 'to the corner');
  const s = signedBytes(mask, n, n, 10);
  assert.ok(s[20 * n + 20] < 40 && s[0] === 255 && Math.abs(s[20 * n + 28] - 128) < 20, 'inside low, outside high, the outline in the middle');
  assert.ok(GLYPH.range < GLYPH.cell / 2);
});

test('the shaders mirror the plan', () => {
  const f = x => (Number.isInteger(x) ? `${x}.0` : String(+x.toFixed(5)));
  for (const s of [`UM_HARDEN = vec2(${f(U.harden[0])}, ${f(U.harden[1])})`, `UM_SQUARES = vec2(${f(U.squares[0])}, ${f(U.squares[1])})`]) assert.ok(UNMIX_GLSL.includes(s), s);
  assert.ok(UNMIX_GLSL.includes(`UM_ORDER[32] = float[32](${SLOTS.map(s => f(s.order)).join(', ')})`));
  assert.ok(UNMIX_GLSL.includes('vec3 groundUnmix(') && UNMIX_GLSL.includes('vec4 umClickCover('));
  for (const src of [UNMIX_GLSL, PLUME_GLSL]) assert.ok(!src.includes('${'), 'every constant written in');
});
