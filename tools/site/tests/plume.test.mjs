import test from 'node:test';
import assert from 'node:assert/strict';
import { START, SHAPES, GLYPH, pieceAt, distances, signedBytes } from '../../../static/site/scene/ink-plan.js';
import { UNMIX, SLOTS, cureAt } from '../../../static/site/scene/unmix-plan.js';
import { CAMERA, tankCamera, projectTank, tankRayPoint, waterXZ, SINK, CLEAR, tankLevel } from '../../../static/site/scene/ink-tank.js';
import { UNMIX_GLSL } from '../../../static/site/scene/glsl/unmix.js';
import { PLUME_GLSL } from '../../../static/site/scene/glsl/plume.js';
import { HELD, HOLD, holdFor, inkRaw, easeFor, inkScrollFollower, transitP } from '../../../static/site/lerp.js';
import { TALL, TYPES, BOARD, project } from '../../../static/site/scene/staunton.js';
import { bedPoint, boxCamera, clearanceAt, landingAt, LANDING } from '../../../static/site/scene/ink-seabed.js';
import { inkWaterImmersion } from '../../../static/site/scene/glsl/ink-material-water-light.js';
import { INK_ASSEMBLY, KNIGHT_SHOT, inkScreenPoint } from '../../../static/site/scene/ink-assembly.js';
import { swimCamera, swimPoint } from '../../../static/site/scene/ink-swim.js';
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
        const P = SINK.start + i * (LANDING.contact - SINK.start) / 60;
        const [u,v] = project(cam, [x,-BOARD.slab-landingAt(P).floor,z]);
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

test('the last drop transfers its speed to a single short camera response with the frame planted', () => {
  const { start, contact, steady, clear } = LANDING;
  assert.ok(INK_ASSEMBLY.pieces.every(p => p.land < start));
  assert.ok(INK_ASSEMBLY.tiles.every(t => t.dock < start));
  assert.ok(start < contact && contact < steady && steady < clear && clear < CLEAR[1]);
  near(contact, HELD.ink[0], 1e-12);
  const step = 1e-7;
  const before = landingAt(contact-step), after = landingAt(contact+step);
  near(before.board / step, -after.board / step, .01, 'no pause on impact');
  assert.ok(before.board / step > 2 * clearanceAt(start) / (contact-start));
  let lastGap = clearanceAt(start);
  for (let i=1; i<=100; i++) {
    const gap = clearanceAt(start + (contact-start)*i/100);
    assert.ok(gap >= 0 && gap < lastGap, 'the camera overtakes the board without reversing the fall');
    lastGap = gap;
  }
  const poses = Array.from({length:151}, (_,i) => landingAt(contact + (steady-contact)*i/150));
  assert.ok(poses.every(p => p.board + p.floor === 0), 'no separation after contact');
  const heights = poses.map(p => p.board);
  assert.ok(Math.min(...heights) < -.14 && Math.min(...heights) > -.30);
  assert.ok(Math.max(...heights) > .01 && Math.max(...heights) < .06);
  for (let i=150; i>=0; i--) assert.deepEqual(landingAt(contact + (steady-contact)*i/150), poses[i]);
  for (const P of [steady, clear, CLEAR[1], 1.2]) assert.deepEqual(landingAt(P), {board:0, floor:0});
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
    const hold=holdFor('ink',pin),after=hold.pin*pin+hold.leadIn;
    assert.equal(hold.leadOut,0);
    const seconds=(a,b)=>(inkRaw(b,pin)-inkRaw(a,pin))*after/.6;
    const desktop=pin===HOLD.pin;
    near(seconds(-.2,1.2),desktop?22.149:15.216,.001,'entire hold, including the lead');
    const intake=Math.min(...INK_ASSEMBLY.pieces.map(piece=>piece.start));
    near(intake,.690,1e-12,'first gathering');
    near(seconds(-.2,intake),3,1e-9,'three seconds from the real gallery to the first intake');
    near(seconds(-.2,CAMERA.follow),desktop?.885:.900,.01,'follow the falling paint before contact');
    near(seconds(-.2,CAMERA.start),desktop?1.030:1.048,.01,'dive with the first splash');
    near(seconds(CAMERA.start,CAMERA.end),desktop?1.733:1.763,.03,'camera in motion throughout the pours');
    near(seconds(CAMERA.end,intake),desktop?.236:.190,.03,'travel into the plumes as the water clears the lens');
    near(seconds(.90,1.04),desktop?3.948:2.571,.001,'board travel before descent');
    near(seconds(1.04,1.2),desktop?2.482:1.539,.001,'descent and release');
    near(seconds(intake,.90),desktop?12.720:8.107,.001,'the portrait, swim and reveal');
    near(seconds(intake,KNIGHT_SHOT.out),desktop?3.956:2.715,.001,'the knight gathers during the approach');
    near(seconds(.76,.815),desktop?2.156:1.469,.001,'a suspended head and a separate polish');
    near(seconds(KNIGHT_SHOT.out,KNIGHT_SHOT.wide),desktop?8.335:5.119,.001,'from the knight to the wide view');
    near(seconds(intake,.818),desktop?4.356:2.974,.001,'eye reflection');
    near(seconds(intake,.86),desktop?9.196:5.936,.001,'the knight leaves during the dive');
    near(seconds(intake,.934),desktop?13.709:8.751,.001,'finish the pullback in flight');
    const playback=easeFor('ink',pin);
    for(let i=1400;i>=0;i--){
      const P=i*.001-.2;
      near(transitP(playback(inkRaw(P,pin))),P,1e-5,'reverse and direct seek');
    }
  }
});

test('the water stays level across the lens and preserves depth rays and surface contacts',()=>{
  for(const aspect of [390/844,1,1.6,2.4]){
    for(let i=0;i<=80;i++){
      const P=CAMERA.start+(CAMERA.end-CAMERA.start)*i/80;
      const cam=tankCamera(P);
      near(swimCamera(P,aspect)[15],0,1e-12,'no camera roll while crossing the surface');
      for(const [x,z] of [[.15,.8],[.43,.115],[.65,.55],[.9,.965]]){
        const [u,v]=projectTank(x,0,z,cam,aspect);
        near(v,projectTank(1-x,0,z,cam,aspect)[1],1e-12,'level at each depth');
        const pool=waterXZ(u,v,cam,aspect);
        near(pool[0],x,1e-12);near(pool[1],z,1e-12);
        const pixel=projectTank(x,.21,z,cam,aspect);
        const ray=tankRayPoint(pixel,z,cam,aspect);
        const a=tankRayPoint(pixel,0,cam,aspect),b=tankRayPoint(pixel,1,cam,aspect);
        near(ray[0],x,1e-12);near(ray[1],.21,1e-12);
        for(let k=0;k<3;k++)near(ray[k],a[k]+(b[k]-a[k])*z,1e-12,'affine volume ray');
      }
    }
  }
});

test('the waterline rises smoothly and clears the lens as the first ink gathers',()=>{
  for(const [pin,aspect] of [[HOLD.pin,1.6],[HOLD.pinTouch,390/844]]){
    const edge=P=>inkScreenPoint(P,1,1,...projectTank(.5,0,1,tankCamera(P),aspect))[1];
    const from=screens(CAMERA.start,pin),step=(screens(.69,pin)-from)/120,dt=step/.6;
    let y=edge(CAMERA.start),speed=0,central=0;
    assert.ok(y<.01 && edge(.69)>=1,'the near lip travels from the bottom past the top');
    for(let i=1;i<=120;i++){
      const next=edge(atScreens(from+i*step,CAMERA.start,.69,pin));
      const v=(next-y)/dt;
      assert.ok(next<0||v>0,'the visible crest never reverses');
      assert.ok(Math.abs(v-speed)/dt<3,'no sudden acceleration through the crossing');
      if(next>.08 && next<.67){
        assert.ok(v>.38 && v<.95,'continuous advance through the centre of the frame');
        central+=dt;
      }
      y=next;speed=v;
    }
    assert.ok(central>.75 && central<.86,'the central glide lasts about eight tenths of a second');
  }
});

test('forward travel begins before the dive and carries through the gathering into the flight',()=>{
  const {entry,out}=KNIGHT_SHOT;
  assert.equal(entry,CAMERA.follow);
  assert.ok(entry<CAMERA.start);
  for(const [pin,aspect] of [[HOLD.pin,1.6],[HOLD.pinTouch,390/844]]){
    const eye=P=>swimCamera(P,aspect);
    const start=screens(entry,pin),step=(screens(out,pin)-start)/180,dt=step/.6;
    let z=eye(entry)[11],speed=0;
    assert.ok(eye(CAMERA.start)[11]>z,'the eye is already moving at the first splash');
    assert.ok(eye(CAMERA.end)[11]>z+.25,'the dive carries the eye into the pool');
    for(let i=1;i<=180;i++){
      const P=atScreens(start+i*step,entry,out,pin);
      const next=eye(P)[11],v=(next-z)/dt;
      assert.ok(v>=0 && Math.abs(v-speed)/dt<1.5,'smooth forward acceleration');
      if(P>=.69)assert.ok(v>.19 && v<.35,'keep moving through the portrait');
      z=next;speed=v;
    }
    near(z,0,1e-6,'the eye reaches the flight origin');
    // Compare two frozen points without the lens zoom. The foreground
    // must expand faster than the distant ink by the three-second mark.
    const growth=d=>swimPoint(eye(.69),.7,.5,d)[2]/swimPoint(eye(entry),.7,.5,d)[2];
    assert.ok(growth(.82)>1.15*growth(.32),'depth parallax through the first plumes');
  }
});

test('Play Page keeps a steady tempo through formation and the approach to the seabed',()=>{
  for(const pin of [HOLD.pin,HOLD.pinTouch]){
    for(const P of [-.17,-.05,CAMERA.follow,CAMERA.start,.085,.160,.285,CAMERA.end,.651,.655,.674,.69,.715,.722,.736,.769,.804,
      .810,KNIGHT_SHOT.out,.816,.824,.825,.828,.848,.874,.877,KNIGHT_SHOT.wide,.898,.9,.901,.929,1.01,1.04,1.07,1.085]){
      // Second-order one-sided slopes cancel the acceleration within
      // the steep entrance ramp while preserving a jump at a handoff.
      const dt=1e-6,here=screens(P,pin);
      const before=(3*here-4*screens(P-dt,pin)+screens(P-2*dt,pin))/(2*dt);
      const after=(4*screens(P+dt,pin)-3*here-screens(P+2*dt,pin))/(2*dt);
      near(before,after,.001,'continuous scroll speed through a handoff');
    }
    for(const [start,end] of [[.804,.810],[.929,1.01],[1.085,1.195]]){
      const durations=[];
      for(let p=start;p+.001<=end;p+=.001)durations.push((screens(p+.001,pin)-screens(p,pin))/.6);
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

test('a wheel step stays damped through the fast pour in both directions',()=>{
  for(const pin of [HOLD.pin,HOLD.pinTouch]){
    const ease=easeFor('ink',pin),span=screens(1.2,pin);
    for(const P of [.13,.34,.53,.61]){
      const start=inkRaw(P,pin);
      for(const direction of [-1,1]){
        const follow=inkScrollFollower(pin),dt=1/60;
        const from=follow(ease(start),dt),to=ease(start+direction*.14/span);
        const fraction=(follow(to,dt)-from)/(to-from);
        assert.ok(fraction>0&&fraction<.3,'one notch should ease in during the pour');
        for(let i=0;i<30;i++)follow(to,dt);
        near(follow(to,dt),to,1e-7);
        near(follow(ease(start-direction*.45/span),dt),ease(start-direction*.45/span),1e-14,'a seek stays exact');
      }
    }
  }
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
