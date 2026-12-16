import test from 'node:test';
import assert from 'node:assert/strict';
import { START, SHAPES, GLYPH, pieceAt, distances, signedBytes } from '../../../static/site/scene/ink-plan.js';
import { UNMIX, SLOTS, cureAt } from '../../../static/site/scene/unmix-plan.js';
import { CAMERA, tankCamera, projectTank, SINK, CLEAR, tankLevel } from '../../../static/site/scene/ink-tank.js';
import { UNMIX_GLSL } from '../../../static/site/scene/glsl/unmix.js';
import { PLUME_GLSL } from '../../../static/site/scene/glsl/plume.js';
import { HELD, HOLD, holdFor, inkRaw, easeFor, inkScrollFollower, transitP } from '../../../static/site/lerp.js';
import { TALL, TYPES, BOARD, project } from '../../../static/site/scene/staunton.js';
import { bedPoint, boxCamera, clearanceAt } from '../../../static/site/scene/ink-seabed.js';
import { inkWaterImmersion } from '../../../static/site/scene/glsl/ink-material-water-light.js';
import { INK_ASSEMBLY, KNIGHT_SHOT } from '../../../static/site/scene/ink-assembly.js';
import { birthSites, LANDED } from '../../../static/site/scene/living-ink-plan.js';

const near = (a, b, e, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} != ${b}`);
const U = UNMIX;

// Screens of desktop scroll from the start of the hold (lerp.js inkRaw).
const screens = (P, pin = HOLD.pin) => { const h = holdFor('ink', pin); return inkRaw(P, pin) * (h.pin * pin + h.leadIn); };
const atScreens = (d, lo, hi, pin = HOLD.pin) => { for (let i = 0; i < 52; i++) { const m = (lo + hi) / 2; if (screens(m, pin) < d) lo = m; else hi = m; } return (lo + hi) / 2; };

test('continued scrolling sinks the lens with the board and leaves the surface overhead', () => {
  for (const pin of [HOLD.pin, HOLD.pinTouch]) {
    const start = screens(SINK.start, pin), end = screens(SINK.rest, pin);
    const at = i => atScreens(start + i * (end - start) / 180, SINK.start, SINK.rest, pin);
    const ceiling = P => projectTank(.5, 0, 1, tankCamera(P), 1.6)[1];
    let previous = ceiling(SINK.start);
    const steps = [];
    for (let i = 1; i <= 180; i++) {
      const P = at(i), edge = ceiling(P);
      assert.equal(tankLevel(P), 1, 'the lens stays fully submerged');
      assert.ok(edge > previous, 'both edges of the ceiling move up without reversing');
      steps.push(edge - previous);
      previous = edge;
    }
    assert.ok(ceiling(1.08) > 1.02, 'even the near crest has left the top');
    assert.ok(steps[0] < .0002 && steps.at(-1) < .0002, 'the descent eases in and settles');
    assert.ok(Math.max(...steps) < 2*SINK.travel/180, 'no rush through the middle');
    near(ceiling(SINK.rest), ceiling(1.2), 1e-9);
    for (let i = 180; i > 0; i--) near(ceiling(at(i)) - ceiling(at(i-1)), steps[i-1], 1e-12);
  }
});

test('the approaching seabed meets the board in its own perspective, including the short layout', () => {
  for (const box of [[630,180,550,460], [20,400,350,292], [377,57,346,288]]) {
    const cam = boxCamera(box);
    for (const [x,z] of [[-4,4], [0,0], [4,-4], [-7,2]]) {
      let previous = Infinity;
      for (let i = 0; i <= 60; i++) {
        const P = SINK.start + i * (SINK.rest - SINK.start) / 60;
        const [u,v] = project(cam, [x,-BOARD.slab-clearanceAt(P),z]);
        const px = box[0] + (1+u)*box[2]/2, py = box[1] + (1-v)*box[3]/2;
        assert.ok(py < previous, 'a fixed grain travels upward as the board sinks');
        previous = py;
        const sample = bedPoint(cam,box,px,py,P);
        near(sample[0],x,1e-8);
        near(sample[1],z,1e-8);
      }
    }
  }
  assert.equal(clearanceAt(SINK.rest),0);
  assert.equal(clearanceAt(1.2),0);
});

test('the last flight settles in water before sand and paper meet', () => {
  for (const aspect of [.46, 1, 1.6]) for (const s of birthSites(aspect)) {
    assert.ok(s.land <= LANDED.by + 1e-12 && s.land - s.depart >= LANDED.flight - 1e-12);
  }
  for (const {land} of INK_ASSEMBLY.pieces) {
    assert.ok(clearanceAt(land) > 0);
    near(inkWaterImmersion(land), 1, 1e-10);
  }
  assert.ok(inkWaterImmersion(1.165) > 0 && inkWaterImmersion(1.165) < 1);
  assert.equal(inkWaterImmersion(CLEAR[1]), 0, 'the paper and board have their full colour at release');
});

test('the camera follows the last ribbons of paint and leaves time for individual arrivals before touchdown', () => {
  assert.ok(U.clear[1]<1.2);
  assert.ok(HELD.ink[0]>U.clear[0] && clearanceAt(HELD.ink[0]) < .15,'the lettering waits for the seabed');
  near(HELD.ink[0]+HELD.ink[1],U.clear[1],1e-12,'the game starts when the ink wash is complete');
  for(const pin of [HOLD.pin,HOLD.pinTouch]){
    const hold=holdFor('ink',pin),before=3.75*pin+hold.leadIn,after=hold.pin*pin+hold.leadIn;
    assert.equal(hold.leadOut,0);
    const seconds=(a,b)=>(inkRaw(b,pin)-inkRaw(a,pin))*after/.6;
    const desktop=pin===HOLD.pin;
    near(seconds(-.2,1.2),desktop?35.862:22.373,.001,'entire hold, including the lead');
    const dive=seconds(CAMERA.start,CAMERA.end),roll=seconds(CAMERA.end,.69);
    near(dive,desktop?4.025:2.349,.03,'camera in motion during the last pours');
    near(roll,desktop?4.224:2.665,.03,'free roll');
    near(seconds(.90,1.04),desktop?4.814:3.135,.001,'board travel before descent');
    near(seconds(1.04,1.2),desktop?2.660:1.579,.001,'descent and release');
    near(seconds(.69,.90),desktop?16.115:10.283,.001,'the portrait, swim and reveal');
    near(seconds(.69,KNIGHT_SHOT.out),desktop?5.427:3.708,.001,'the ink coils and sets before the flythrough');
    near(seconds(.76,.815),desktop?2.658:1.809,.001,'a suspended head and a separate polish');
    near(seconds(KNIGHT_SHOT.out,KNIGHT_SHOT.wide),desktop?10.165:6.242,.001,'from the knight to the wide view');
    near(seconds(-.2,.818),desktop?18.188:11.400,.001,'eye reflection');
    near(seconds(-.2,.86),desktop?24.090:15.012,.001,'the knight leaves during the dive');
    near(seconds(-.2,.934),desktop?29.594:18.445,.001,'finish the pullback in flight');
    near(inkRaw(.32,pin)*after,.3623735141*before-.25*pin,1e-5,'shorter pour after lead-in');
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

test('Play Page keeps a steady tempo through formation and the approach to the seabed',()=>{
  for(const pin of [HOLD.pin,HOLD.pinTouch]){
    for(const P of [.056,.146,.24,.317,.32,CAMERA.start,.43,.515,.516,.53,.552,.555,.585,.613,.62,.653,.654,.69,.695,.711,.715,.722,.769,
      .810,KNIGHT_SHOT.out,.816,.824,.825,.828,.848,.874,.877,KNIGHT_SHOT.wide,.898,.9,.901,.929,1.01,1.04,1.07,1.085]){
      // Second-order one-sided slopes cancel the acceleration within
      // the steep entrance ramp while preserving a jump at a handoff.
      const dt=1e-6,here=screens(P,pin);
      const before=(3*here-4*screens(P-dt,pin)+screens(P-2*dt,pin))/(2*dt);
      const after=(4*screens(P+dt,pin)-3*here-screens(P+2*dt,pin))/(2*dt);
      near(before,after,.001,'continuous scroll speed through a handoff');
    }
    for(const [start,end] of [[.769,.810],[.929,1.01],[1.085,1.195]]){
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
