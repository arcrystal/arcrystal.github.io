import test from 'node:test';
import assert from 'node:assert/strict';
import {fluidSize,FLUID_GRID,layeredFluidSize,layeredFluidBytes} from '../../../static/site/scene/ink-sim.js';

test('fluid resolves square cells and keeps the dye four times finer than the velocity',()=>{
 for(const [w,h]of [[1440,900],[390,844],[800,800],[2560,1080]])for(const mobile of [false,true]){
  const {nx,ny,dx,dy}=fluidSize(w,h,mobile),limit=FLUID_GRID[mobile?'mobile':'desktop'];
  assert.equal(Math.max(dx,dy),limit.dye);assert.equal(Math.max(nx,ny),limit.velocity);
  assert.ok(Math.abs(nx/ny-w/h)<.015);assert.ok(Math.abs(dx/dy-w/h)<.004);
  assert.ok(Math.abs(dx/nx-4)<.05);assert.ok(Math.abs(dy/ny-4)<.05);
 }
});

test('active fluid grids stay bounded on wide, narrow and resized screens',()=>{
 for(const [w,h]of [[1440,900],[390,844],[8000,800],[80,800]])for(const mobile of [false,true]){
  const {nx,ny,dx,dy}=fluidSize(w,h,mobile);
  const bytes=nx*ny*80+dx*dy*24+Math.ceil(dx/2)*Math.ceil(dy/2)*8+Math.ceil(nx/16)*Math.ceil(ny/16)*8+8;
  assert.ok(bytes<(mobile?8:32)*1024*1024);
  assert.ok([nx,ny,dx,dy].every(x=>Number.isInteger(x)&&x>=16));
 }
});


test('the shared carrier retains depth-separated pigment with bounded material fields',()=>{
 for(const [w,h]of [[1440,900],[390,844],[800,800],[2560,1080]])for(const mobile of [false,true]){
  const size=layeredFluidSize(w,h,mobile),{nx,ny,dx,dy,ax,ay,layers}=size;
  assert.equal(layers,mobile?4:6,'distinct depth layers preserve crossings and split plumes');
  assert.equal(Math.max(dx,dy),mobile?256:512);
  assert.equal(Math.max(nx,ny),mobile?128:192);
  assert.equal(Math.max(ax,ay),mobile?64:128);
  assert.ok(Math.abs(dx/dy-w/h)<.015);
  assert.ok([nx,ny,dx,dy,ax,ay].every(x=>Number.isInteger(x)&&x>=16));
  assert.ok(layeredFluidBytes(size)<(mobile?6:24)*1024*1024,'carrier leaves room for actual occupied piece volumes');
 }
});

test('layered storage stays bounded through wide, narrow and square resizes',()=>{
 for(const [w,h]of [[8000,800],[80,800],[800,800],[1440,900]])for(const mobile of [false,true]){
  const size=layeredFluidSize(w,h,mobile),bytes=layeredFluidBytes(size);
  assert.ok(Number.isInteger(bytes)&&bytes>0);
  assert.ok(bytes<(mobile?6:24)*1024*1024);
 }
});
