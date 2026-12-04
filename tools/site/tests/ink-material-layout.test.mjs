import test from 'node:test';
import assert from 'node:assert/strict';
import {TILE_INSTANCE_BYTES} from '../../../static/site/scene/ink-tiles.js';
import {inkBoundedSize,inkWaterLayout,inkMaterialLayout,inkFineDisplay,INK_RESOURCE_LIMIT,INK_UHD_PIXELS} from '../../../static/site/scene/ink-material-layout.js';

import {inkHeadCells} from '../../../static/site/scene/ink-material-config.js';

const views=[
 ['desktop',1440,900,2,false],['narrow',1024,900,1,false],['phone',390,844,3,true],
 ['16:9',1920,1080,2,false],['ultrawide',3440,1440,2,false],['phone-landscape',844,390,3,true],
 ['square',1024,1024,2,false],['tall',820,1800,2,false],
];
const geometryBytes=129*48+18*4+64*16+33*48+TILE_INSTANCE_BYTES;
test('all-owned allocations retain the reserve across view shapes and parcel partitions',()=>{
 for(const [label,w,h,dpr,mobile]of views)for(const textureLimit of [2048,4096,16384]){
  const count=mobile?4096:8192,headCells=inkHeadCells(mobile,textureLimit);
  const water=inkWaterLayout({w,h,dpr,mobile,textureLimit,geometryBytes});
  for(const sheetFraction of [.18,.36,.52,.8]){
   const sheetCount=Math.floor(count*sheetFraction),headCount=Math.floor((count-sheetCount)*.6);
   const p=inkMaterialLayout({w,h,dpr,mobile,textureLimit,count,headCount,sheetCount,headCells,quadratureBytes:4096,externalBytes:water.bytes});
   assert.ok(p.totalBytes+p.reserveBytes<=p.limitBytes,`${label}/${textureLimit}/${sheetFraction} budget`);
   assert.equal(p.reserveBytes,INK_RESOURCE_LIMIT.reserve);assert.equal(p.headN,headCells);
   assert.ok(p.fw*p.fh<=(mobile?300000:750000));assert.ok(p.dw*p.dh<=(mobile?75000:250000));
   assert.ok(p.cw*p.ch<=(mobile?360000:960000));
   assert.ok(p.cw>=p.fw&&p.ch>=p.fh);
   assert.equal(p.materialBytes,p.fixedBytes+8*(p.fw*p.fh+p.cw*p.ch));
   for(const size of [p.fw,p.fh,p.cw,p.ch,p.dw,p.dh,p.aw,p.ah,p.headW,p.headH])assert.ok(size>0&&size<=textureLimit);
  }
 }
});
test('floor-based dimensions do not overshoot pixel ceilings',()=>{
 for(let i=0;i<400;i++){
  const w=320+(i*227)%3600,h=320+(i*337)%1900,pixels=75000+(i*7919)%1200000;
  const size=inkBoundedSize(w,h,1+(i%4),pixels,4096);
  assert.ok(size.width*size.height<=pixels);assert.ok(Math.max(size.width,size.height)<=4096);
 }
});
test('larger packet partitions trim only screen caches, preserving volume resolution',()=>{
 const base={w:1440,h:900,dpr:2,count:8192,headCount:2000,headCells:40,quadratureBytes:4096,externalBytes:inkWaterLayout({w:1440,h:900,dpr:2,geometryBytes}).bytes};
 const small=inkMaterialLayout({...base,sheetCount:2500}),large=inkMaterialLayout({...base,sheetCount:5500});
 assert.ok(large.fixedBytes>small.fixedBytes);
 assert.ok(large.fw*large.fh<=small.fw*small.fh);
 for(const key of ['headN','n','dw','dh','headW','headH'])assert.equal(large[key],small[key]);
});

test('the empty lip grids fund the collecting pieces and tiles on both budgets',()=>{
 for(const mobile of [false,true]){
  const w=mobile?390:1920,h=mobile?844:1080,dpr=2;
  const input={w,h,dpr,mobile,displayDpr:mobile?0:dpr,count:mobile?4096:8192,headCount:mobile?850:1700,
   headCells:inkHeadCells(mobile,16384),sheetCount:mobile?1400:2800,quadratureBytes:4096,
   externalBytes:inkWaterLayout({w,h,dpr,mobile,geometryBytes}).bytes};
  const early=inkMaterialLayout(input),late=inkMaterialLayout({...input,localCaps:false});
  assert.equal(early.fixedBytes-late.fixedBytes,early.capW*early.capH*8);
  assert.ok(late.fw*late.fh>early.fw*early.fh);
  assert.ok(late.totalBytes-late.displayBytes+late.reserveBytes<=(mobile?INK_RESOURCE_LIMIT.mobile:INK_RESOURCE_LIMIT.desktop));
  for(const k of ['dw','dh','aw','ah','headW','headH','headN','capN','frameBytes'])assert.equal(late[k],early[k]);
 }
});

test('impossible fixed allocations fail explicitly before texture creation',()=>{
 assert.throws(()=>inkMaterialLayout({w:1440,h:900,count:8192,headCount:2000,sheetCount:3000,headCells:24,externalBytes:INK_RESOURCE_LIMIT.desktop}),/fixed resources/);
});

test('display-sized smoke has one sample per output pixel through UHD while volume allocations stay fixed',()=>{
 const base={w:1920,h:1080,dpr:2,count:8192,headCount:2000,sheetCount:2500,headCells:40};
 const compact=inkMaterialLayout(base);
 for(const [ratio,width,height] of [[2,3840,2160],[1.5,2880,1620],[1,1920,1080],[3,3840,2160]]){
  const p=inkMaterialLayout({...base,displayDpr:ratio});
  assert.deepEqual([p.cw,p.ch],[width,height]);
  assert.equal(p.fixedBytes,compact.fixedBytes);assert.equal(p.fw,compact.fw);assert.equal(p.fh,compact.fh);
  assert.equal(p.totalBytes-compact.totalBytes,p.displayBytes);
  assert.ok(p.totalBytes-p.displayBytes+p.reserveBytes<=INK_RESOURCE_LIMIT.desktop);
  assert.ok(p.displayBytes<=INK_UHD_PIXELS*8);
 }
 assert.equal(inkFineDisplay(true,16384,8),false);
 assert.equal(inkFineDisplay(false,16384,4),false);
 assert.equal(inkFineDisplay(false,2048,8),false);
 assert.equal(inkFineDisplay(false,16384,undefined),true);
});

test('the adaptive wide shot and its two native-pitch cap windows share the UHD storage ceiling',()=>{
 const input={w:1920,h:1080,dpr:2,displayDpr:2,count:8192,headCount:2000,sheetCount:2500,headCells:40};
 const full=inkMaterialLayout(input);
 for(const opticalScale of [.85,.7,.55,.5,.4,.35]){
  const layout=inkMaterialLayout({...input,opticalScale});
  assert.equal(layout.nativeWidth,3840);assert.equal(layout.nativeHeight,2160);
  assert.equal(layout.cw,Math.floor(3840*opticalScale));
  assert.ok(layout.patchSize>=.25*2160);
  assert.ok(layout.cw>=2*layout.patchSize);
  assert.equal(layout.ch+layout.patchSize,layout.atlasHeight);
  assert.ok(layout.materialBytes<=full.materialBytes);
  assert.equal(layout.materialBytes,layout.fixedBytes+8*(layout.fw*layout.fh+layout.cw*layout.atlasHeight));
 }
 assert.equal(inkMaterialLayout({...input,opticalScale:.5,mobile:true}).patchSize,0);
});
