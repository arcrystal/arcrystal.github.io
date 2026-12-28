import test from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import { fitCaption, galleryLayout, printLayout, printEdges, MOUNTAIN, FUJI, DEER, PRINT_FEED } from '../../../static/site/mountain-print.js';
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
  assert.match(prints[FUJI][1],/t-mount-fuji-/);
  assert.match(prints[DEER][1],/p10-/);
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

test('the film can lift into the gallery without crossing sheets, pairing the two full Japan negatives', () => {
  for (const [w,h] of sizes) {
    const prints = galleryLayout(w,h,aspects);
    const tall = w < h;
    const lanes = tall ? [-.5, 0, .5] : [-.5, .5];
    const order = lanes.flatMap((lane, row) => {
      const ids = prints.map((p, i) => i).filter(i => prints[i].lane === lane);
      ids.sort((a,b) => prints[a].rect[0]-prints[b].rect[0]);
      if (row === 0) assert.deepEqual(ids.slice(ids.length/2-1, ids.length/2+1), [FUJI, DEER]);
      return (row % 2 === 0) === tall ? ids.reverse() : ids;
    });
    assert.deepEqual(order, tall ? PRINT_FEED.tall : PRINT_FEED.wide);
    const [x,y,fw,fh] = prints[FUJI].rect, [dx,dy,dw,dh] = prints[DEER].rect;
    assert.equal(y,dy);
    assert.equal(fh,dh);
    assert.ok(Math.abs(fw/fh-aspects[FUJI]) < 1e-6 && Math.abs(dw/dh-aspects[DEER]) < 1e-6);
    assert.ok(Math.abs(w-x-dx-dw) < .001, 'centred as one pair');
    assert.ok(dx-x-fw > 7.99, 'room for both paper edges');
    assert.ok(y < prints[0].rect[1], 'the pair sits higher than the frame at the entrance');
  }
});

test('the first pours still leave adjacent prints in the lower row', () => {
  for (const [w,h] of sizes) {
    const prints = galleryLayout(w,h,aspects);
    const [x,y,width,height] = prints[5].rect;
    assert.equal(prints[5].lane,.5);
    const right = prints.filter(({rect:[a,b,c,d]}) =>
      a+c/2 > x+width/2 && Math.abs(b+d-y-height) < .6*height);
    right.sort((a,b) => a.rect[0]-b.rect[0]);
    assert.equal(right[0], prints[w<h ? 4 : 7]);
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

test('all twelve pictures stay legible on the separate drying lines', () => {
  for (const [w,h] of sizes) {
    const layout = printLayout(w,h,aspects), links = galleryLayout(w,h,aspects);
    assert.equal(links.length, aspects.length);
    checkBounds(layout,w,0,h);
    checkBounds(links,w,0,h);
    links.forEach(({rect:[x,y,width,height],tilt,lane},i) => {
      const print = layout[i];
      assert.deepEqual([x,width,height,tilt,lane],[print.rect[0],print.rect[2],print.rect[3],print.tilt,print.lane]);
      assert.ok(y > print.rect[1]);
      assert.ok(width > 0 && height > 0);
    });
    assert.equal(layout[MOUNTAIN].tilt,0);
  }
});

test('the same four painted edges survive both handoffs, including a large caption', () => {
  const edges = ([x,y,w,h]) => [x,y,x+w,y+h];
  for (const [width,height] of sizes) {
    for (const bottom of [0, height * .62]) {
      const fitted = fitCaption(galleryLayout(width,height,aspects), height, bottom);
      const painted = fitted.map(item => ({...item, rect: printEdges(item.rect)}));
      painted.forEach(({rect},i) => {
        assert.deepEqual(edges(rect),edges(fitted[i].rect).map(Math.round));
        assert.deepEqual(printEdges(rect),rect);
        assert.ok(rect[1] >= Math.round(bottom));
      });
      // The heading reserves at least 14px for tilted corners.
      checkBounds(painted,width,Math.max(0,bottom-14),height);
    }
  }
});

test('enlarged type leaves the caption clear of all twelve prints without stretching them', () => {
  for (const [width,height] of sizes) {
    const original = galleryLayout(width,height,aspects);
    assert.equal(fitCaption(original,height,0),original);
    const bottom = height * .62;
    const fitted = fitCaption(original,height,bottom);
    fitted.forEach(({rect: [x,y,w,h],tilt},i) => {
      const [x0,,w0,h0] = original[i].rect;
      assert.ok(y >= bottom && y+h < height && h > 0);
      assert.ok(Math.abs(w/h-w0/h0) < 1e-8);
      assert.ok(Math.abs(x+w/2-x0-w0/2) < 1e-8);
      assert.equal(tilt, original[i].tilt);
    });
  }
});
