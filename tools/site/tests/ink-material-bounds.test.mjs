import test from 'node:test';
import assert from 'node:assert/strict';
import {bodyDepositBounds,bodyPaddedBounds,bodyRayBounds,pigmentBounds,densityBounds} from '../../../static/site/scene/ink-material-bounds.js';

const clampIndex=(i,n)=>Math.max(0,Math.min(n-1,i));
const filterPair=(at,n)=>{
 const first=Math.floor(at*n-.5);
 return [clampIndex(first,n),clampIndex(first+1,n)];
};

test('the optical crop retains the whole lens and all filtered overhead shadow samples',()=>{
 for(const [w,h,cw,ch,shadowW,shadowH] of [
  [1265,800,743,470,162,103],[390,844,407,882,64,139],[1920,810,910,384,199,84]
 ]){
  const layout={cw,ch,shadowW,shadowH},aspect=w/h;
  for(const reach of [.065,.205])for(const lens of [[.5,.5,1],[.5,.5,1.56],[.07,.54,2.32],[.95,.5,2.32],[.5,.1,3],[.5,.93,3]]){
   const [x,y,zoom]=lens;
   const [l,b,width,height]=pigmentBounds(lens,layout,aspect,reach);
   assert.ok(l>=0&&b>=0&&l+width<=cw&&b+height<=ch);
   if(zoom===1)assert.deepEqual([l,b,width,height],[0,0,cw,ch]);
   if(zoom>2)assert.ok(width*height<.6*cw*ch);
   const covered=(u,v)=>{
    const [x0,x1]=filterPair(u,cw),[y0,y1]=filterPair(v,ch);
    assert.ok(x0>=l&&x1<l+width&&y0>=b&&y1<b+height);
   };
   for(const sx of [0,1])for(const sy of [0,1]){
    const u=x+(sx-x)/zoom,v=y+(sy-y)/zoom;
    for(const dx of [-2,2])for(const dy of [-2,2])covered(u+dx/cw,v+dy/ch);
    for(const ix of filterPair(u,shadowW))for(const iy of filterPair(v,shadowH)){
     for(let j=0;j<16;j++){
      const t=(j+.5)/16,distance=reach*t;
      const a=(ix+.5)/shadowW-.32*distance/aspect,z=(iy+.5)/shadowH+distance;
      if(z>=1)break;
      const dx=1.0392305*(.003+.025*t)/aspect;
      for(const px of [a-dx,a,a+dx])if(px>=0&&px<1)covered(px,z);
     }
    }
   }
  }
 }
});

test('density crops enclose the full gradient and cone traced by each composite corner',()=>{
 const taps=[[-1,-1],[-1,1],[1,1],[1,-1],...[2,4.5,8,13].map(s=>[-.75*s,1.35*s])];
 for(const [dw,dh,cw,ch] of [[628,397,743,470],[185,402,407,882],[769,324,910,384]]){
  const layout={dw,dh,cw,ch};
  for(const crop of [[0,0,cw,ch],[0,57,174,148],[41,37,120,275],[cw-110,ch-230,110,230]]){
   const [x,y,w,h]=crop,[l,b,width,height]=densityBounds(crop,layout);
   assert.ok(l>=0&&b>=0&&l+width<=dw&&b+height<=dh);
   if(w<cw)assert.ok(width*height<dw*dh);
   for(const ix of [x,x+w-1])for(const iy of [y,y+h-1]){
    for(const [dx,dy] of taps){
     const [u0,u1]=filterPair((ix+.5)/cw+dx/dw,dw);
     const [v0,v1]=filterPair((iy+.5)/ch+dy/dh,dh);
     assert.ok(u0>=l&&u1<l+width&&v0>=b&&v1<b+height);
    }
   }
  }
 }
});

let seed=714029;
const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const weights=t=>[(1-t)**3/6,(4-6*t*t+3*t*t*t)/6,(1+3*t+3*t*t-3*t*t*t)/6,t**3/6];
const half=x=>{if(x===0)return x;const a=Math.abs(x),step=2**Math.max(-24,Math.floor(Math.log2(a))-10);return Math.sign(x)*Math.round(a/step)*step;};

test('body bounds include every clipped cubic deposit and its trilinear tent',()=>{
 let contributions=0;
 for(const cells of [8,14,20,24])for(let sample=0;sample<220;sample++){
  const extent=[1.77,1.652+random()*.7,1.77],local=extent.map(e=>(random()*1.6-.8)*e),box=bodyDepositBounds(local,extent,cells),v=local.map((x,c)=>(x/extent[c]+.5)*cells-.5),base=v.map(x=>Math.floor(x)-1),w=v.map(x=>weights(x-Math.floor(x)));
  for(let z=0;z<4;z++)for(let y=0;y<4;y++)for(let x=0;x<4;x++){
   const at=[base[0]+x,base[1]+y,base[2]+z];if(at.some(i=>i<0||i>=cells)||w[0][x]*w[1][y]*w[2][z]===0)continue;
   assert.ok(box);contributions++;
   for(let c=0;c<3;c++){
    const center=((at[c]+.5)/cells-.5)*extent[c],tent=extent[c]/cells;
    assert.ok(center-tent>=box.lo[c]-1e-14);assert.ok(center+tent<=box.hi[c]+1e-14);
   }
  }
 }
 assert.ok(contributions>10000);
 assert.equal(bodyDepositBounds([10,0,0],[1.77,2,1.77],24),null);
});

test('outward padding encloses half-float-rounded minima and negative maxima',()=>{
 for(let exponent=-25;exponent<=5;exponent++)for(let j=0;j<100;j++)for(const sign of [-1,1]){
  const actual=sign*2**exponent*(1+random()),stored=half(Math.fround(actual)),bounds=bodyPaddedBounds([stored],[stored]);
  assert.ok(bounds.lo[0]<=actual);assert.ok(bounds.hi[0]>=actual);
 }
 for(let run=0;run<200;run++){
  const boxes=Array.from({length:12},()=>{const center=[random()-.5,random()-.5,random()-.5],width=[random()*.2,random()*.2,random()*.2];return {lo:center.map((v,c)=>v-width[c]),hi:center.map((v,c)=>v+width[c])};});
  const lo=[0,1,2].map(c=>Math.min(...boxes.map(b=>half(Math.fround(b.lo[c]))))),hi=[0,1,2].map(c=>-Math.min(...boxes.map(b=>half(Math.fround(-b.hi[c]))))),padded=bodyPaddedBounds(lo,hi);
  for(const b of boxes)for(let c=0;c<3;c++){assert.ok(padded.lo[c]<=b.lo[c]);assert.ok(padded.hi[c]>=b.hi[c]);}
 }
});

test('slab rejection preserves every ray through represented support, including parallel and grazing rays',()=>{
 for(let i=0;i<4000;i++){
  const extent=[1.77,2,1.77],local=[random()-.5,random()-.5,random()-.5],box=bodyDepositBounds(local,extent,24),point=box.lo.map((v,c)=>v+(box.hi[c]-v)*random()),direction=[random()-.5,random()-.5,random()-.5],L=Math.hypot(...direction);
  for(let c=0;c<3;c++)direction[c]/=L;
  const distance=1+random()*8,origin=point.map((v,c)=>v-direction[c]*distance),lo=box.lo.map(x=>half(Math.fround(x))),hi=box.hi.map(x=>-half(Math.fround(-x)));
  assert.equal(bodyRayBounds(origin,direction,lo,hi,0,10),true);
 }
 const lo=[-1,-1,-1],hi=[1,1,1];
 assert.equal(bodyRayBounds([0,0,-3],[0,0,1],lo,hi,0,5),true);
 assert.equal(bodyRayBounds([1,0,-3],[0,0,1],lo,hi,0,5),true);
 assert.equal(bodyRayBounds([2,0,-3],[0,0,1],lo,hi,0,5),false);
 assert.equal(bodyRayBounds([0,0,3],[0,0,-1],lo,hi,0,5),true);
 assert.equal(bodyRayBounds([0,0,3],[0,0,1],lo,hi,0,5),false);
 assert.equal(bodyRayBounds([1.2,0,0],[-5e-13,0,0],lo,hi,0,1e12),true);
 assert.equal(bodyRayBounds([0,0,0],[0,0,1],[65504,65504,65504],[-65504,-65504,-65504],0,10),false);
});
