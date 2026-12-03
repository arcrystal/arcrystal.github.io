import {INK_HEAD_MOMENT_BINS,INK_PLUME_COUNT} from './ink-material-config.js';
import {INK_EDDY_BYTES} from './ink-material-eddies.js';
import {capGridLayout} from './ink-cap-grid.js';
import {INK_STUDY_BYTES} from './ink-material-folds.js';

// Exact texture/buffer accounting is independent of screen shape. Reserve the
// not-yet-uploaded history too, so preparation cannot exceed the eventual cap.
export const INK_RESOURCE_LIMIT=Object.freeze({desktop:32*1024*1024,mobile:16*1024*1024,reserve:64*1024});
export const INK_UHD_PIXELS=3840*2160;
// Only the two display-colour layers grow with a high-resolution monitor.
// The material history, density volumes and receiver keep their own budgets.
export function inkFineDisplay(mobile,textureLimit,deviceMemory){
 return !mobile&&textureLimit>=4096&&!(deviceMemory>0&&deviceMemory<=4);
}
export function inkBoundedSize(w,h,dpr,pixels,textureLimit=16384,minimum=1){
 const scale=Math.min(dpr||1,textureLimit/Math.max(w,h),Math.sqrt(Math.max(1,pixels)/(w*h)));
 let width=Math.max(minimum,Math.floor(w*scale)),height=Math.max(minimum,Math.floor(h*scale));
 if(width*height>pixels)height=Math.max(minimum,Math.floor(pixels/width));
 if(width*height>pixels)width=Math.max(minimum,Math.floor(pixels/height));
 return {width,height};
}
export function inkWaterLayout({w,h,dpr=1,mobile=false,textureLimit=16384,reflectionWidth=1152,reflectionHeight=461,geometryBytes=0}){
 const air=inkBoundedSize(w,h,dpr,mobile?780000:1150000,textureLimit);
 const ripples={width:Math.max(1,Math.floor(air.width*.58)),height:Math.max(1,Math.floor(air.height*.58))};
 const bytes=4*(air.width*air.height+ripples.width*ripples.height+reflectionWidth*reflectionHeight)+geometryBytes;
 return {air,ripples,bytes};
}
export function inkMaterialLayout({w,h,dpr=1,displayDpr=0,opticalScale=1,mobile=false,localCaps=true,textureLimit=16384,count,headCount,sheetCount,headCells,keys=96,plumeCount=INK_PLUME_COUNT,quadratureBytes=0,externalBytes=0}){
 const layers=2,density=inkBoundedSize(w,h,1,mobile?75000:250000,textureLimit,8);
 const n=Math.min(mobile?20:24,2*Math.floor((Math.sqrt(1+textureLimit/4)-1)/2));
 const aw=8*(n+2),ah=4*n*(n+2),headW=plumeCount*(headCells+2),headH=headCells*(headCells+2),maskN=mobile?16:32;
 // Local cap voxels follow the head, so extending the neck never dilutes the lip.
 const {capN,capFarN,capW,capH}=capGridLayout(mobile,plumeCount);
 const currentRows=Math.ceil(count/256),packetRows=Math.max(1,Math.ceil(sheetCount*4/256));
 const nodeBytes=Math.ceil((count*4+headCount+sheetCount)/256)*256*16;
 const frameBytes=(keys+1)*plumeCount*8*4;
 const sheetDivisions=mobile?2:4;
 const shadow=inkBoundedSize(w,h,1,mobile?9000:24000,textureLimit);
 const capBytes=localCaps?capW*capH*8:0;
 const fixedBytes=shadow.width*shadow.height+INK_EDDY_BYTES+INK_STUDY_BYTES+6*sheetDivisions*sheetDivisions+density.width*density.height*layers*8+aw*ah*6+headW*headH*4+capBytes+plumeCount*maskN*maskN+512+plumeCount*(INK_HEAD_MOMENT_BINS+1)*4
  +Math.ceil(count*2/256)*256*8*4+nodeBytes+frameBytes+1024+256*currentRows*16+256*packetRows*16+quadratureBytes;
 const baseLimit=mobile?INK_RESOURCE_LIMIT.mobile:INK_RESOURCE_LIMIT.desktop;
 const screenBytes=baseLimit-INK_RESOURCE_LIMIT.reserve-externalBytes-fixedBytes;
 if(screenBytes<64*16)throw Error('Ink fixed resources exceed the device memory budget');
 // The receiver needs color and depth. The two smoke outputs each need only
 // color, so spend the remaining budget on resolving fine translucent folds.
 const figures=inkBoundedSize(w,h,dpr,Math.min(mobile?300000:750000,Math.floor(screenBytes/16)),textureLimit);
 const figurePixels=figures.width*figures.height;
 const opticalPixels=Math.floor(screenBytes/8)-figurePixels;
 const compact=inkBoundedSize(w,h,dpr,Math.min(mobile?360000:960000,opticalPixels),textureLimit);
 const fine=displayDpr>0&&!mobile&&textureLimit>=4096;
 const native=fine?inkBoundedSize(w,h,displayDpr,INK_UHD_PIXELS,textureLimit):compact;
 const optical=fine&&opticalScale<.90?inkBoundedSize(native.width,native.height,Math.max(.35,opticalScale),INK_UHD_PIXELS,textureLimit):native;
 // The adaptive wide shot occupies the bottom of both optical textures.
 // The row above holds two patches resolved at the native pixel pitch.
 const patchSize=optical===native?0:Math.max(0,Math.min(Math.ceil(.25*native.height),Math.floor(optical.width/2),
   textureLimit-optical.height,Math.floor(native.width*native.height/optical.width)-optical.height));
 const atlasHeight=optical.height+patchSize,opticalPixelsAllocated=optical.width*atlasHeight;
 const displayBytes=8*Math.max(0,opticalPixelsAllocated-compact.width*compact.height);
 const limitBytes=fine?baseLimit+8*INK_UHD_PIXELS:baseLimit;
 const materialBytes=fixedBytes+8*(figurePixels+opticalPixelsAllocated);
 return {localCaps,sheetDivisions,shadowW:shadow.width,shadowH:shadow.height,dw:density.width,dh:density.height,fw:figures.width,fh:figures.height,cw:optical.width,ch:optical.height,
  nativeWidth:native.width,nativeHeight:native.height,atlasHeight,patchSize,layers,n,aw,ah,headN:headCells,headW,headH,capN,capFarN,capW,capH,maskN,currentRows,packetRows,
  frameBytes,fixedBytes,materialBytes,displayBytes,externalBytes,totalBytes:materialBytes+externalBytes,limitBytes,reserveBytes:INK_RESOURCE_LIMIT.reserve};
}
