import test from 'node:test';
import assert from 'node:assert/strict';
import { mountainPrint, printLayout, PHOTO_ROUTES, MOUNTAIN } from '../../../static/site/mountain-print.js';
import { screenRects } from '../../../static/site/scene/afterimage-vault.js';
import { HOLD, inkRaw } from '../../../static/site/lerp.js';
import { PLUMES, CAMERA } from '../../../static/site/scene/ink-tank.js';

const aspects = [.75,1.5,.75,1.6,4/3,4/3,2/3,1.6,4/3,1.59,1.5,.75];

test('twelve exposures each feed the bath, with a single donor per inlet and the tracked ridge on p33', () => {
  assert.equal(PHOTO_ROUTES.length, 12);
  assert.ok(PHOTO_ROUTES.every(ids => ids.length === 1 || ids.length === 2));
  assert.deepEqual(PHOTO_ROUTES.flat().sort((a,b) => a-b), PLUMES.map(p => p.id));
  assert.ok(PHOTO_ROUTES[MOUNTAIN].includes(0));
});

test('the two or three drying lines fit all twelve tilted photos between the header and bath', () => {
  for (const [W,H] of [[1440,900],[1280,800],[3440,1440],[390,844],[320,568],[844,390],[768,1024],[1024,1024]]) {
    const layout = printLayout(W, H, aspects);
    assert.equal(new Set(layout.map(p => p.lane)).size, W < H ? 3 : 2);
    const boxes = layout.map(({rect:[x,y,w,h],tilt}) => {
      const dx = Math.abs(Math.sin(tilt)) * h/2, dy = Math.abs(Math.sin(tilt)) * w/2;
      return [x-dx,y-dy,x+w+dx,y+h+dy];
    });
    for (const [i, [l,t,r,b]] of boxes.entries()) {
      assert.ok(l > 0 && r < W && t > Math.min(60,H*.115) && b < .475*H, `${W} × ${H}, print ${i}`);
      for (const [L,T,R,B] of boxes.slice(i+1)) {
        assert.ok(R < l || r < L || B < t || b < T, `${W} × ${H}, overlap at print ${i}`);
      }
    }
  }
});

function fixture(W = 1280, H = 800, pin = HOLD.pin) {
  const boxes = screenRects(W, H);
  const screens = pin === HOLD.pin ? 12 : 6.6;
  let scroll;
  const classes = new Set(), style = new Map();
  let reads = 0;
  const prints = aspects.map((aspect,i) => ({
    src: i === MOUNTAIN ? '/photos/p33-960.webp' : '/photos/' + i,
    getAttribute: name => name === 'width' ? aspect * 600 : 600,
    getBoundingClientRect() {
      reads++;
      const [left, top, width, height] = boxes[i];
      return { left, top: top - scroll, width, height };
    }
  }));
  const reel = {
    classList: classes, style: {
      setProperty: (k,v) => style.set(k,v), removeProperty: k => style.delete(k),
    },
    querySelectorAll: () => prints,
  };
  classes.remove = classes.delete.bind(classes);
  const print = mountainPrint(reel);
  const seek = (P,ready=true) => {
    const distance = (HOLD.leadIn - inkRaw(P, pin) * screens) * H;
    scroll = H - distance;
    return print.update(distance, P, W, H, ready);
  };
  return { reel, style, seek, prints, reads: () => reads };
}

test('ink lifts all twelve exposures from their own glass before moving them into rows', () => {
  for (const [w,h,pin] of [[1440,900,HOLD.pin],[390,844,HOLD.pinTouch],[844,390,HOLD.pinTouch]]) {
    const {seek, reads} = fixture(w,h,pin);
    const boxes = screenRects(w,h);
    for (const p of [-.1999,-.1955,-.191]) {
      const photo = seek(p);
      const scroll = h * (1 - HOLD.leadIn + inkRaw(p,pin) * (pin === HOLD.pin ? 12 : 6.6));
      const expected = boxes.flatMap(([x,y,width,height]) => [x,y-scroll,width,height]);
      photo.rects.forEach((v,i) => assert.ok(Math.abs(v - expected[i]) < .001));
      assert.equal(photo.pose.length, 3 * boxes.length);
      if (p === -.1955) assert.ok(Math.abs(photo.transfer - .5) < 1e-6);
      if (p === -.191) assert.equal(photo.transfer, 1);
    }
    const rows = printLayout(w,h,aspects);
    assert.deepEqual(seek(-.08).rects, Float32Array.from(rows.flatMap(row => row.rect)));
    assert.equal(reads(), 12);
  }
});

test('scrolling either way reconstructs the same exposure positions, with one DOM measurement per visit', () => {
  const {reel,style,seek,reads} = fixture();
  const opening = seek(-.15).rects.slice(), held = seek(-.06).rects.slice();
  assert.equal(style.get('--reel-ink'), '0');
  assert.deepEqual(seek(.19).rects, held);
  const under = seek(CAMERA.end);
  assert.equal(under.submerged, true);
  assert.deepEqual(Float32Array.from(under.rect), held.slice(4,8));
  assert.deepEqual(seek(-.15).rects, opening);
  assert.equal(reads(), 12);
  assert.equal(seek(-.2), null);
  assert.ok(!reel.classList.has('is-spilling') && !style.size);
});

test('late or missing prints leave the whole visit to the normal ink path', () => {
  const {seek,reel,prints,reads} = fixture();
  assert.equal(seek(-.17, false), null);
  assert.equal(seek(-.05), null);
  assert.equal(seek(.65), null);
  assert.equal(reads(), 0);
  assert.equal(seek(-.2), null);
  assert.ok(seek(.65).submerged);
  assert.equal(reads(), 0);
  assert.ok(seek(.15));
  assert.equal(seek(.16, false), null);
  assert.ok(!reel.classList.has('is-spilling'));
  prints.pop();
  assert.equal(mountainPrint(reel), null);
});
