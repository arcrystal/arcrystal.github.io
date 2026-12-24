import assert from 'node:assert/strict';
import test from 'node:test';
import { measureEtching } from '../../../static/site/etch.js';

function fixture(t) {
  const width=80, height=78, data=new Uint8ClampedArray(width*height*4);
  // Two strokes enclosing a counter, a space, then a slanting stroke.
  for (let x=0; x<36; x++) {
    for (const y of [10,11,12,25,26,27]) data[(width*y+x)*4+3]=255;
  }
  for (let x=49; x<67; x++) data[(width*(x-39)+x)*4+3]=255;
  for (let x=0; x<24; x++) data[(width*42+x)*4+3]=255;
  for (let x=0; x<54; x++) data[(width*65+x)*4+3]=255;

  const title={data:'O V',rects:{0:[0,6,36,26],2:[49,6,18,26]}};
  const body={data:'one two',rects:{0:[0,36,24,15],4:[0,56,54,15]}};
  const box={left:41,top:7640,width,height}, draws=[];
  let reads=0;
  const ctx={
    measureText:()=>({fontBoundingBoxAscent:10,fontBoundingBoxDescent:5}),
    fillText:(...args)=>draws.push(args),
    getImageData(){ reads++; return {width,height,data}; },
  };
  const head={
    getBoundingClientRect:()=>box,
    querySelectorAll:()=>[title,body],
    ownerDocument:{
      createTreeWalker(node){ return {nextNode(){ const copy=node; node=null; return copy; }}; },
      createRange(){
        return {
          setStart(node,i){ this.rect=node.rects[i]; }, setEnd(){},
          getBoundingClientRect(){
            const [x,y,width,height]=this.rect;
            return {left:box.left+x,top:box.top+y,width,height};
          },
        };
      },
      createElement:()=>({getContext:()=>ctx}),
    },
  };
  globalThis.getComputedStyle=()=>({
    fontStyle:'normal',fontWeight:'650',fontSize:'16px',fontFamily:'sans-serif',letterSpacing:'normal',
  });
  t.after(()=>{ delete globalThis.getComputedStyle; });
  return {head,ctx,box,body,draws,reads:()=>reads};
}

test('rays trace opposite strokes, bridge word spaces and stop on each individual line', t=>{
  const {head,draws,reads}=fixture(t);
  const etching=measureEtching(head), out=new Float32Array(16);
  assert.deepEqual(draws,[['O',0,21.5],['V',49,21.5],['one',0,46],['two',0,66]]);
  const at=x=>Array.from(etching.sample(x,out));
  const forward=Array.from({length:161},(_,i)=>at(i*.5));
  assert.ok(at(1)[0]>25 && at(22)[0]<13);
  assert.ok(at(42)[0]>15 && at(42)[0]<22);
  assert.equal(Math.floor(at(58.5)[0]),19);
  assert.deepEqual(at(20).slice(1,4).map(Math.floor),[42,65,0]);
  assert.deepEqual(at(24).slice(1,4).map(Math.floor),[0,65,0]);
  assert.ok(at(67).every(v=>v===0));
  for (let i=160; i>=0; i--) assert.deepEqual(at(i*.5),forward[i]);
  assert.equal(reads(),1);
});

test('translation reuses the mask and reflow rebuilds it',t=>{
  const {head,box,body,reads}=fixture(t);
  const first=measureEtching(head);
  box.top-=7622;
  assert.equal(measureEtching(head),first);
  body.rects[4]=[33,36,34,15];
  const second=measureEtching(head);
  assert.equal(reads(),2);
  assert.equal(second.sample(4,new Float32Array(16))[2],0);
});

test('a writing ray brightens on ink, coasts over gaps and fades before the line ends',t=>{
  const {head,reads}=fixture(t);
  const etching=measureEtching(head), rays=new Float32Array(16), points=new Float32Array(16);
  function sample(x) {
    etching.sampleRays(x,rays);
    etching.sample(x,points);
    for (let i=0;i<rays.length;i++) {
      assert.ok(Math.abs(Math.floor(rays[i])/16-points[i])<=1/32+.001);
      if (!points[i]) assert.equal(rays[i],0);
    }
    return rays[0]%1;
  }
  const ink=sample(21), gap=sample(43);
  assert.ok(gap>0 && ink>3*gap);
  assert.ok(sample(57)>sample(66));
  assert.equal(sample(67),0);
  assert.equal(sample(43),gap);
  assert.equal(sample(21),ink);
  assert.equal(reads(),1);
});

test('blocked readback keeps the fan aligned to wrapped line centres',t=>{
  const {head,ctx}=fixture(t);
  ctx.getImageData=()=>{throw Error('readback disabled');};
  const out=new Float32Array(3), etching=measureEtching(head);
  assert.deepEqual([...etching.sample(0,out)],[19,43.5,63.5]);
  assert.deepEqual([...etching.sample(25,out)],[19,0,63.5]);
});
