import assert from 'node:assert/strict';
import test from 'node:test';
import { measureOpeningType, sampleOpeningType, openingTypeRelief } from '../../../static/site/scene/opening-type.js';

const type = {
  text:'About Me', box:[20,141,180,54], font:'normal 700 41.6px "DM Sans"',
  letterSpacing:'-2.08px', fontKerning:'normal',
};

test('only a single visible run of text can receive the opening', t => {
  const rect = {left:20,top:141,width:180,height:54};
  const rects = [rect];
  const range = {selectNodeContents() {}, getClientRects:()=>rects};
  const link = {textContent:'About Me', ownerDocument:{createRange:()=>range}};
  globalThis.getComputedStyle = () => ({
    fontStyle:'normal', fontWeight:'700', fontSize:'41.6px', fontFamily:'"DM Sans"',
    letterSpacing:type.letterSpacing, fontKerning:type.fontKerning,
  });
  t.after(() => { delete globalThis.getComputedStyle; });
  assert.deepEqual(measureOpeningType(link),type);
  rects.push(rect);
  assert.equal(measureOpeningType(link),null);
  rects.pop();
  rect.width = 0;
  assert.equal(measureOpeningType(link),null);
  assert.equal(measureOpeningType({textContent:'  '}),null);
  assert.equal(measureOpeningType(null),null);
});

test('seeded flecks cover the two inked areas evenly in left-to-right order', t => {
  // An artificial mask with a wide central gap and equal ink on each side.
  const width=360, height=108;
  const data = new Uint8ClampedArray(4*width*height);
  for (let y=24; y<84; y++) for (let x=0; x<width; x++) {
    if (x<90 || x>=270) data[4*(x+y*width)+3]=255;
  }
  const ctx = {
    measureText:()=>({width:180,fontBoundingBoxAscent:41,fontBoundingBoxDescent:13}),
    scale() {}, fillText(...args) { this.draw=args; },
    getImageData:()=>({width,height,data}),
  };
  globalThis.document = {createElement:()=>({getContext:()=>ctx})};
  t.after(() => { delete globalThis.document; });
  for (const count of [12288,20480]) {
    const points = sampleOpeningType(type,count);
    assert.ok(points instanceof Float32Array);
    assert.equal(points.length,4*count);
    assert.deepEqual(ctx.draw,['About Me',0,41]);
    assert.ok(points.every(v=>v>=0 && v<1));
    assert.deepEqual(sampleOpeningType({...type,box:[12,312,180,54]},count),points);
    let previous=-1, left=0;
    for (let i=0; i<points.length; i+=4) {
      const x=Math.floor(points[i]*width), y=Math.floor(points[i+1]*height);
      assert.ok(x>=previous);
      assert.equal(data[4*(x+y*width)+3],255);
      if (x<90) left++;
      previous=x;
    }
    assert.ok(Math.abs(left/count-.5)<.01);
  }
  data.fill(0);
  assert.equal(sampleOpeningType(type,9000),null);
  ctx.getImageData=()=>{throw Error('Readback unavailable');};
  assert.equal(sampleOpeningType(type,9000),null);
  assert.equal(sampleOpeningType(null,9000),null);
});

test('a canvas without tracking reproduces the measured advances and kerning', t => {
  const draws = [];
  const ctx = {
    measureText(text) {
      const width = 25*text.length - (text.includes('Ab') ? 4 : 0);
      return { width, fontBoundingBoxAscent:41, fontBoundingBoxDescent:13 };
    },
    scale() {}, fillText(...args) { draws.push(args); },
    getImageData:()=>({width:1,height:1,data:new Uint8Array([0,0,0,255])}),
  };
  globalThis.document = {createElement:()=>({getContext:()=>ctx})};
  t.after(() => { delete globalThis.document; });
  assert.ok(openingTypeRelief({...type,letterSpacing:'-2px'}));
  const positions = [0,19,42,65,88,111,134,157];
  assert.deepEqual(draws,positions.map((x,i)=>[type.text[i],x,41]));
  assert.equal(openingTypeRelief({...type,letterSpacing:'-5px'}),null);
  assert.equal(draws.length,8);
});

test('the relief measures both sides of the contour up to sixteen texels', t => {
  const width=83, height=61;
  const data = new Uint8ClampedArray(4*width*height);
  const ctx = {
    measureText:()=>({width:180,fontBoundingBoxAscent:41,fontBoundingBoxDescent:13}),
    scale() {}, fillText() {}, getImageData:()=>({width,height,data}),
  };
  globalThis.document = {createElement:()=>({getContext:()=>ctx})};
  t.after(() => { delete globalThis.document; });
  assert.equal(openingTypeRelief(null),null);
  assert.equal(openingTypeRelief(type),null);
  // Solid rectangle with a partially covered left edge.
  for (let y=10; y<51; y++) for (let x=21; x<64; x++) {
    data[4*(x+y*width)+3] = x===21 ? 64 : 255;
  }
  const field = openingTypeRelief(type);
  assert.ok(field.data instanceof Uint8Array);
  assert.deepEqual([field.width,field.height,field.data.length],[width,height,width*height]);
  const at = (x,y) => field.data[x+y*width];
  assert.equal(at(42,30),255);
  assert.equal(at(0,30),0);
  assert.equal(at(63,30),132);
  assert.equal(at(64,30),124);
  assert.equal(at(42,10),132);
  assert.equal(at(42,9),124);
  assert.equal(at(21,30),125);
  assert.equal(at(22,30),133);
  // Nearest crossing at the lower right is (63.5,50).
  assert.equal(at(67,53),128-Math.round(8*Math.hypot(3.5,3)));
});
