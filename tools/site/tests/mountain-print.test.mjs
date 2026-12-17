import test from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import { mountainPrint, galleryLayout, printLayout, PHOTO_ROUTES, MOUNTAIN } from '../../../static/site/mountain-print.js';
import { HOLD, holdFor, inkRaw, inkEase, transitP } from '../../../static/site/lerp.js';
import { PLUMES, CAMERA } from '../../../static/site/scene/ink-tank.js';
import { POUR_TIMES, POUR_WICK } from '../../../static/site/scene/glsl/mountain-print.js';
import { createInkMaterialClock, precipitationAt } from '../../../static/site/scene/ink-material-clock.js';

const aspects = [4/3,2000/1333,.75,2000/1248,4/3,4/3,.667,2000/1248,4/3,2000/1256,2000/1333,.75];
const sizes = [[1440,900],[1280,800],[3440,1440],[390,844],[320,568],[844,390],[568,320],
  [768,1024],[1024,1024],[999,1000],[1001,1000]];

test('the developed sky leads the twelve live prints on the film entry side',()=>{
  const home=readFileSync(new URL('../../../index.html',import.meta.url),'utf8');
  const reel=home.match(/<ol [^>]*data-reel[^>]*>(.*?)<\/ol>/s)[1];
  const prints=[...reel.matchAll(/<img src="([^"]+)" width="(\d+)" height="(\d+)"/g)];
  assert.deepEqual(prints.map(([,src,w,h])=>w/h),aspects);
  assert.equal(new Set(prints.map(m=>m[1])).size,12);
  assert.match(prints[0][1],/\/atacama\.jpg\?v=/);
  assert.ok(reel.includes('href="'+prints[0][1]+'" data-lightbox-item'));
  assert.match(prints[11][1],/t-torres-towers-/);
  assert.doesNotMatch(reel,/\/p54-/);
  for(const [w,h] of sizes){
    const prints=galleryLayout(w,h,aspects);
    const top=prints.filter(p=>p.lane===-.5).map(p=>p.rect[0]);
    assert.equal(prints[0].rect[0],w<h?Math.max(...top):Math.min(...top));
    assert.equal(prints[11].lane,.5);
    assert.equal(prints[11].rect[0],Math.max(...prints.filter(p=>p.lane===.5).map(p=>p.rect[0])));
  }
});

test('twelve exposures each feed the bath, with a single donor per inlet and the tracked ridge on p33', () => {
  assert.equal(PHOTO_ROUTES.length, 12);
  assert.ok(PHOTO_ROUTES.every(ids => ids.length === 1 || ids.length === 2));
  assert.deepEqual(PHOTO_ROUTES.flat().sort((a,b) => a-b), PLUMES.map(p => p.id));
  assert.ok(PHOTO_ROUTES[MOUNTAIN].includes(0));
});

test('each print strikes the surface before its current feeds the corresponding plume',()=>{
  assert.deepEqual(POUR_TIMES.map(p=>p.id),PHOTO_ROUTES.flat());
  const arrivals=POUR_TIMES.map(p=>p.contact);
  assert.ok(Math.max(...arrivals)-Math.min(...arrivals)>.10);
  for(const {id,contact,rain,finish} of POUR_TIMES){
    const atContact=createInkMaterialClock().sample(contact,0);
    assert.equal(atContact.precipitation,rain,'the contact wave and the surface film start together');
    assert.ok(PLUMES[id].hit-rain>.035,'enough time for the surface current to reach the inlet');
    assert.ok(precipitationAt(finish)>PLUMES[id].hit,'the inlet is already taking paint when the tail strikes');
  }
});

test('the lens follows falling paint before the first impact and starts diving with it',()=>{
  const first=Math.min(...POUR_TIMES.map(p=>p.contact));
  const start=Math.max(...POUR_TIMES.map(p=>p.contact));
  const end=Math.min(...POUR_TIMES.map(p=>p.finish));
  assert.ok(CAMERA.follow<first && CAMERA.start<start && start<end);
  assert.equal(CAMERA.start,.082);
  for(const pin of [HOLD.pin,HOLD.pinTouch]){
    const hold=holdFor('ink',pin);
    const span=hold.leadIn+pin*hold.pin+hold.leadOut;
    const seconds=(a,b)=>(inkRaw(b,pin)-inkRaw(a,pin))*span/.6;
    assert.ok(seconds(CAMERA.follow,first)>.13 && seconds(CAMERA.follow,first)<.16,'track the drops in air');
    assert.ok(Math.abs(seconds(first,CAMERA.start))<.001,'the lens dips within a millisecond of contact');
    assert.ok(seconds(first,start)>.33 && seconds(first,start)<.36,'the leading drops land in succession');
    assert.ok(seconds(CAMERA.start,end)>.90,'the whole overlap falls inside the dive');
    assert.ok(Math.abs(seconds(start,end)-(pin===HOLD.pin?.590:.600))<.01,'all streams overlap during the melt');
  }
});

test('the final bead hits the same surface and its splash clears before full submersion',()=>{
  for(const {force,contact,finish} of POUR_TIMES){
    // Evaluate the forward trajectory independently of the inverse
    // contact-time solve. The tail leaves one wick interval later.
    const front=.35-.053;
    const firstAge=(1.8*front+Math.sqrt((1.8*front)**2+4*force*front))/(2*force);
    const lastAge=firstAge+finish-contact-POUR_WICK;
    const slide=force*lastAge**2/(1+1.8*lastAge);
    assert.ok(Math.abs(slide-1/(1+2.2*slide)-front)<1e-9);
    assert.ok(finish>contact && finish+.081<CAMERA.end);
  }
});

function checkBounds(layout, W, top, bottom) {
  const boxes = layout.map(({rect:[x,y,w,h],tilt}) => {
    const dx = Math.abs(Math.sin(tilt)) * h/2, dy = Math.abs(Math.sin(tilt)) * w/2;
    return [x-dx,y-dy,x+w+dx,y+h+dy];
  });
  for (const [i, [l,t,r,b]] of boxes.entries()) {
    assert.ok(l > 0 && r < W && t > top && b < bottom, `width ${W}, clipped print ${i}`);
    for (const [L,T,R,B] of boxes.slice(i+1)) {
      assert.ok(R < l || r < L || B < t || b < T, `width ${W}, overlap at print ${i}`);
    }
  }
}

test('the landing and drying lines have two rows in landscape and three in portrait, with room for every print', () => {
  for (const [W,H] of sizes) {
    const gallery = galleryLayout(W,H,aspects), ink = printLayout(W,H,aspects);
    assert.equal(gallery.length,PHOTO_ROUTES.length);
    assert.equal(new Set(gallery.map(p => p.lane)).size, W < H ? 3 : 2);
    checkBounds(gallery, W, .35*H, .85*H);
    checkBounds(ink, W, Math.min(60,H*.115), .475*H);
    for (const [i,{rect:[x,y,w,h],tilt,lane}] of gallery.entries()) {
      assert.ok(w >= 24 && h >= 24, `${W} × ${H}, small click target ${i}`);
      assert.ok(y > ink[i].rect[1]);
      assert.deepEqual(ink[i], {rect:[x,ink[i].rect[1],w,h],tilt,lane});
    }
  }
});

test('the WebGL atlas and the image links agree to a thousandth of a CSS pixel', () => {
  const atlas=Float32Array.from(aspects);
  for (const [w,h] of sizes) {
    const links=galleryLayout(w,h,aspects);
    const paper=galleryLayout(w,h,atlas);
    assert.equal(paper.length,links.length);
    paper.forEach(({rect,tilt,lane},i) => {
      assert.equal(tilt,links[i].tilt);
      assert.equal(lane,links[i].lane);
      rect.forEach((n,j) => assert.ok(Math.abs(Math.fround(n)-links[i].rect[j]) < .001));
    });
  }
});

function fixture(W = 1280, H = 800, pin = HOLD.pin) {
  const hold = holdFor('ink',pin);
  const screens = hold.leadIn + hold.pin * pin;
  const classes = new Set(), style = new Map();
  const prints = aspects.map((aspect,i) => ({
    src: i === MOUNTAIN ? '/photos/p33-960.webp' : '/photos/' + i,
    getAttribute: name => name === 'width' ? aspect : 1,
    getBoundingClientRect() { assert.fail('a tilted DOM bounding box would distort the print'); },
  }));
  const reel = {
    classList: classes, style: {
      setProperty: (k,v) => style.set(k,v), removeProperty: k => style.delete(k),
    },
    querySelectorAll: () => prints,
  };
  classes.remove = classes.delete.bind(classes);
  const print = mountainPrint(reel);
  const distance = P => (hold.leadIn - inkRaw(P, pin) * screens) * H;
  const seek = (P,ready=true) => print.update(distance(P), P, W, H, ready);
  return { reel, style, seek, prints, distance };
}

test('the first ink exposure inherits the gallery crop, angle, position and row of every print', () => {
  for (const [w,h,pin] of [[1440,900,HOLD.pin],[390,844,HOLD.pinTouch],[844,390,HOLD.pinTouch]]) {
    const {seek, distance} = fixture(w,h,pin);
    const gallery = galleryLayout(w,h,aspects);
    const pose = Float32Array.from(gallery.flatMap(({tilt,lane},i) => [aspects[i],tilt,lane]));
    for (const p of [-.1999,-.1955,-.191]) {
      const photo = seek(p);
      const scroll = h - distance(p);
      const expected = gallery.flatMap(({rect:[x,y,width,height]}) => [x,y-scroll,width,height]);
      assert.deepEqual(photo.rects, Float32Array.from(expected));
      assert.deepEqual(photo.pose, pose);
      if (p === -.1955) assert.ok(Math.abs(photo.transfer - .5) < 1e-6);
      if (p === -.191) assert.equal(photo.transfer, 1);
    }
    const rows = printLayout(w,h,aspects);
    assert.deepEqual(seek(-.08).rects, Float32Array.from(rows.flatMap(row => row.rect)));
  }
});

test('the lift is continuous, reversible and clear of neighbouring tilted prints', () => {
  for (const [w,h] of sizes) {
    const {seek} = fixture(w,h,w < 900 ? HOLD.pinTouch : HOLD.pin);
    const gallery = galleryLayout(w,h,aspects);
    const sample = i => seek(-.2 + i/1000).rects.slice();
    const forward = [];
    for (let i = 1; i <= 120; i++) {
      const frame = sample(i);
      const layout = gallery.map(({tilt},j) => ({rect:frame.subarray(4*j,4*j+4),tilt}));
      checkBounds(layout,w,0,h);
      if (i > 1) frame.forEach((v,k) => {
        const dy = forward[i-1][k] - v;
        if (k%4 === 1) assert.ok(dy >= 0 && dy < .01*h);
        else assert.equal(dy,0);
      });
      forward[i] = frame;
    }
    for (let i = 120; i > 0; i--) assert.deepEqual(sample(i),forward[i]);
  }
});

test('the photographs coast out of scroll without a sudden stop', () => {
  for (const [w,h] of sizes) {
    const pin=w<900?HOLD.pinTouch:HOLD.pin;
    const {seek}=fixture(w,h,pin),hold=holdFor('ink',pin);
    const span=hold.leadIn+pin*hold.pin;
    // At .6 screens per second the gallery travels .01 screen per frame.
    const frame=i=>seek(transitP(inkEase(i*.01/span,pin))).rects.slice();
    let prev=frame(1);
    const velocity=aspects.map(()=>1);
    for(let i=2;i<=60;i++){
      const next=frame(i);
      for(let j=0;j<velocity.length;j++){
        const v=(prev[4*j+1]-next[4*j+1])/(h*.01);
        assert.ok(Math.abs(v-velocity[j])<.2,'each print eases out of its initial lift');
        velocity[j]=v;
      }
      prev=next;
    }
    assert.ok(velocity.every(v=>Math.abs(v)<.001));
  }
});

test('a direct seek under water keeps the mountain crop and surfaces back on the same prints', () => {
  const {reel,style,seek} = fixture();
  const opening = seek(-.15).rects.slice(), held = seek(-.06).rects.slice();
  assert.equal(style.get('--reel-ink'), '0');
  assert.deepEqual(seek(.19).rects, held);
  const under = seek(CAMERA.end);
  assert.equal(under.submerged, true);
  assert.deepEqual(Float32Array.from(under.rect), held.slice(4,8));
  assert.deepEqual(seek(-.15).rects, opening);
  assert.equal(seek(-.2), null);
  assert.ok(!reel.classList.has('is-spilling') && !style.size);
});

test('late or missing prints leave the whole visit to the normal ink path', () => {
  const {seek,reel,prints} = fixture();
  assert.equal(seek(-.17, false), null);
  assert.equal(seek(-.05), null);
  assert.equal(seek(.65), null);
  assert.equal(seek(-.2), null);
  assert.ok(seek(.65).submerged);
  assert.ok(seek(.15));
  assert.equal(seek(.16, false), null);
  assert.ok(!reel.classList.has('is-spilling'));
  prints.pop();
  assert.equal(mountainPrint(reel), null);
});
