import test from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import { fitCaption, galleryLayout, printLayout, MOUNTAIN } from '../../../static/site/mountain-print.js';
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
