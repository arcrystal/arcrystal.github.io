import { printSources, PHOTO_ROUTES, MOUNTAIN } from '../mountain-print.js';
import { RIDGE_CROP, RIDGE_COLUMNS, RIDGE_ROWS, RIDGE_TEXTURE_SIZE } from './glsl/ink-ridge.js';
// Scroll positions the camera. The droplets, their impacts and the
// submerged material advance together on the plunge clock.
import { SNOW_COLUMNS, SNOW_ROWS, MELT_COLUMNS, MELT_ROWS } from './glsl/mountain-print.js';
import { INK_DRIP_INSTANCES } from './glsl/ink-impact.js';
import { PRECIPITATION, PLUME_COUNT } from './ink-tank.js';
import { inkLens } from './ink-assembly.js';
import { createInkMaterial } from './ink-material.js';
import { createInkTiles } from './ink-tiles.js';
import { createInkMaterialClock } from './ink-material-clock.js';
import { inkWaterLayout } from './ink-material-layout.js';

// Leave the free-ink targets in place after warming the finished board.
// The first waterline crossing can then use those same allocations.
const WARM_STATES=[.18,.66,.746,.87,1.04,1.15,.18];
// Decode the same local exposures as the monitor wall independently of
// lazy DOM visibility. One atlas borrows the airborne target until the dive.
// Clamp samples to texel centres inside each cell to keep adjacent dyes apart.
function printAtlas(prints, {width,height}){
  const columns=width>=height?4:3,rows=prints.length/columns;
  const canvas=document.createElement('canvas'),ridge=document.createElement('canvas');
  const cw=Math.max(1,Math.floor(width/columns)),ch=Math.max(1,Math.floor(height/rows));
  canvas.width=columns*cw;canvas.height=rows*ch;
  ridge.width=ridge.height=RIDGE_TEXTURE_SIZE;
  const context=canvas.getContext('2d'),atlas={canvas,ridge,columns,rows,ready:false};
  let remaining=prints.length;
  for(const [i,print] of prints.entries()){
    const image=new Image();
    image.decoding='async';
    image.onload=()=>{
      context.drawImage(image,i%columns*cw,Math.floor(i/columns)*ch,cw,ch);
      if(i===MOUNTAIN){
        const [x,y,w,h]=RIDGE_CROP,W=image.naturalWidth,H=image.naturalHeight;
        ridge.getContext('2d').drawImage(image,x*W,y*H,w*W,h*H,0,0,ridge.width,ridge.height);
      }
      atlas.ready=--remaining===0;
    };
    // A missing source leaves the collection unready. The normal airborne
    // ink remains available for the full visit, even offline.
    image.src=print.src;
  }
  return atlas;
}

export function createLivingInk(gl,coarse,programs){
  const material=createInkMaterial(gl,coarse);
  const clock=createInkMaterialClock();
  document.addEventListener('visibilitychange',clock.suspend);
  const textureLimit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  let staticOnly=document.documentElement.classList.contains('ink-static')||(!gl.isContextLost()&&!gl.getExtension('EXT_color_buffer_float'));
  let tiles=staticOnly?null:createInkTiles(gl,programs);
  function selectStatic(){
    // Context restoration constructs a fresh transit and worker. A lost
    // device can report a failed link, allocation or fence before its loss
    // event runs; none of those outcomes should persist on the document.
    if(gl.isContextLost())return;
    staticOnly=true;
    // A failed or cancelled preparation must not retain its large caches
    // after this instance has selected the permanent static presentation.
    material.dispose();tiles?.dispose();tiles=null;
    meta=null;curves=[];clock.reset();
    if(warmFence)gl.deleteSync(warmFence);
    warmFence=null;warmed=false;
    release(air);release(ripples);air=ripples=null;
    if(bathRoom)gl.deleteTexture(bathRoom);
    if(ridgeTexture)gl.deleteTexture(ridgeTexture);
    bathRoom=roomImage=atlas=photoTarget=ridgeTexture=null;
    printAir=false;
    if(!gl.isContextLost()&&!document.documentElement.classList.contains('ink-static')){
      document.documentElement.classList.add('ink-static');
      document.dispatchEvent(new Event('ink:static'));
    }
  }
  let meta=null,bathRoom=null,roomImage=null;
  let atlas=null, photoTarget=null, printAir=false;
  let ridgeTexture=null;
  let air=null,ripples=null,warmFence=null,warmed=false,warmStep=0,failed=false,preparedKey='';
  let ripplesOccupied=false;
  let curves=[];
  if(staticOnly)selectStatic();
  // Instance zero draws the wet lip. Each other record describes one physical
  // drop for both the airborne silhouette and its water-surface impulse.
  const dripGeometry=gl.createVertexArray(),dripEvents=gl.createBuffer(),dripCorners=gl.createBuffer();
  gl.bindVertexArray(dripGeometry);
  gl.bindBuffer(gl.ARRAY_BUFFER,dripEvents);
  gl.bufferData(gl.ARRAY_BUFFER,INK_DRIP_INSTANCES,gl.STATIC_DRAW);
  for(let field=0;field<3;field++){
    gl.enableVertexAttribArray(field);
    gl.vertexAttribPointer(field,4,gl.FLOAT,false,48,16*field);
    gl.vertexAttribDivisor(field,1);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,dripCorners);
  gl.bufferData(gl.ARRAY_BUFFER,Float32Array.from({length:18},(_,i)=>i),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3,1,gl.FLOAT,false,0,0);
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER,null);
  function texParams(type,filter){
    for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(type,p,filter);
    for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(type,p,gl.CLAMP_TO_EDGE);
  }
  function release(target){
    if(!target)return;
    target.textures.forEach(t=>gl.deleteTexture(t));gl.deleteFramebuffer(target.fb);
    if(target.depth)gl.deleteRenderbuffer(target.depth);
    if(target.depthTexture)gl.deleteTexture(target.depthTexture);
  }
  function resize(target,w,h,count,depth=false,format=gl.RGBA8){
    if(target?.w===w && target.h===h)return target;
    release(target);const fb=gl.createFramebuffer(), textures=[],attachments=[];
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    for(let i=0;i<count;i++){
      const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
      gl.texStorage2D(gl.TEXTURE_2D,1,format,w,h);texParams(gl.TEXTURE_2D,gl.LINEAR);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t,0);
      textures.push(t);attachments.push(gl.COLOR_ATTACHMENT0+i);
    }
    gl.drawBuffers(attachments);
    let z=null,depthTexture=null;
    if(depth==='sample'){
      depthTexture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,depthTexture);
      gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT16,w,h);
      texParams(gl.TEXTURE_2D,gl.NEAREST);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depthTexture,0);
    }else if(depth){z=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,z);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,z);}
    return {w,h,textures,fb,depth:z,depthTexture};
  }
  function bind(unit,type,tex,loc){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(type,tex);gl.uniform1i(loc,unit);}
  function target(t){gl.bindFramebuffer(gl.FRAMEBUFFER,t.fb);gl.viewport(0,0,t.w,t.h);}
  function waterAllocation(w,h){
    // Account for a replacement reflection at its decoded dimensions.
    return inkWaterLayout({w,h,dpr:devicePixelRatio||1,mobile:coarse||w<700,textureLimit,
      reflectionWidth:roomImage?.naturalWidth||1152,reflectionHeight:roomImage?.naturalHeight||461,
      geometryBytes:4*RIDGE_TEXTURE_SIZE**2+INK_DRIP_INSTANCES.byteLength+18*4+(tiles?.bytes??0)});
  }
  function prepare(w,h,box,board){
    if(staticOnly||gl.isContextLost())return;
    // Do not reallocate an invisible chess surface as other scenes change
    // render scale. draw() checks the live pixel budget before rendering.
    if(warmed && (ridgeTexture || programs.mountainPrint===null) &&
        preparedKey===`${Math.round(w)}:${Math.round(h)}:${material.version??0}`)return;
    if(['inkImpact','inkRipple','inkTile'].some(name=>programs[name]===null)){selectStatic();return;}
    material.prepare(w,h,board,waterAllocation(w,h).bytes);
    if(gl.isContextLost())return;
    if(material.failed()){selectStatic();return;}
    meta=material.meta;
    if(!atlas && programs.mountainPrint){
      const prints=printSources(document.querySelector('[data-reel]'));
      if(prints)atlas=printAtlas(prints,waterAllocation(w,h).air);
    }
    if(!ridgeTexture && atlas?.ready){
      ridgeTexture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,ridgeTexture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas.ridge);
      texParams(gl.TEXTURE_2D,gl.LINEAR);
    }
    if(!roomImage){roomImage=new Image();roomImage.src=new URL('./data/darkroom-reflection.webp',import.meta.url).href;}
    if(!bathRoom&&roomImage.complete){
      if(!roomImage.naturalWidth){selectStatic();return;}
      bathRoom=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,bathRoom);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,roomImage);texParams(gl.TEXTURE_2D,gl.LINEAR);
    }
    const key=`${Math.round(w)}:${Math.round(h)}:${material.version??0}`;
    if(key!==preparedKey){preparedKey=key;warmed=false;warmStep=0;clock.reset();if(warmFence)gl.deleteSync(warmFence);warmFence=null;}
    if(!material.ready()||!board?.ready()||!bathRoom||!programs.inkImpact||!programs.inkRipple||!programs.inkTile)return;
    if(warmed)return;
    if(!warmFence){
      // Give the compositor and the driver a turn between pipeline states.
      if(!draw(WARM_STATES[warmStep],w,h,box,0,board,{warming:true})||gl.isContextLost())return;
      if(++warmStep<WARM_STATES.length)return;
      clock.reset();warmFence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();
      if(!warmFence&&!gl.isContextLost())warmed=true;
    }else{
      const status=gl.clientWaitSync(warmFence,0,0);
      if(status!==gl.TIMEOUT_EXPIRED){gl.deleteSync(warmFence);warmFence=null;if(status===gl.WAIT_FAILED)selectStatic();else warmed=true;}
    }
  }
  function draw(P,w,h,box,time,board,s={}){
    meta=material.meta;
    if(staticOnly||gl.isContextLost()||!material.ready()||!meta||!board?.ready()||!bathRoom)return false;
    // The ledger arrives after metadata. Read the stable curve array after
    // preparation, so the first idle breath respects every body's mass cap.
    curves=material.massCurves??curves;
    const sample=s.warming?{precipitation:P,material:P,bodyTimes:null}:clock.sample(P,time,{sites:meta.sites,massCurves:curves,hidden:document.hidden});
    const precipitation=sample.precipitation??P;
    const allocation=waterAllocation(w,h);
    tiles.prepare(P,sample.material,w,h,box,board,material.tilePlan,sample.bodyTimes);
    // Warm the depth-writing sheet just as we warm the pieces. Its paper
    // rect is outside the sampled underwater section of this warm frame.
    const ridgePrint=s.photo??(s.warming&&P===.66?{rect:[0,0,w,h]}:null);
    const ridgeActive=ridgeTexture && ridgePrint && P>.40 && P<.89;
    const drawRidge=ridgeActive?(intake)=>drawRidgeFold(5,ridgePrint,P,precipitation,w,h,sample.flowSeconds,intake):null;
    if(!material.draw(precipitation,w,h,box,time,board,{cameraP:P,bloomP:ridgePrint?P:1,drawRidge,tileReserve:tiles.reserve,tilesActive:tiles.active,drawTiles:context=>tiles.draw(context,board),materialP:sample.material,heldSeconds:sample.flowSeconds,sculptureSeconds:sample.sculptureSeconds??0,bodyTimes:sample.bodyTimes,boardPosition:s.board?.pos,externalBytes:allocation.bytes})){
      if(material.failed())selectStatic();return false;
    }
    const poses=material.poses??[];
    if(s.board){const slots=s.board.pos.slots.slice();for(const pose of poses)if(pose.flight<1)slots[pose.slot]=null;s.board.pos={...s.board.pos,slots};}
    // Reserve memory for reconstructed ink while retaining fine reflection
    // and ripple detail. This ceiling is stable for the whole transition.
    const W=allocation.air.width,H=allocation.air.height;
    air=resize(air,W,H,1);
    // The source plate and the airborne paint occupy disjoint shots. Reuse the
    // same RGBA allocation so the settled plumes retain their original resolution.
    printAir=!!s.photo && !s.photo.submerged && printReady();
    const falling=precipitation>0 && precipitation<.68;
    gl.clearColor(0,0,0,0);
    if(printAir){
      if(photoTarget!==air){
        // On resize repack the complete atlas, keeping whole cells.
        const {canvas,columns,rows}=atlas;
        const width=Math.floor(W/columns)*columns,height=Math.floor(H/rows)*rows;
        let photoCopy=canvas;
        if(canvas.width!==width||canvas.height!==height){
          photoCopy=document.createElement('canvas');photoCopy.width=width;photoCopy.height=height;
          photoCopy.getContext('2d').drawImage(canvas,0,0,width,height);
        }
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,air.textures[0]);
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,photoCopy);
        photoTarget=air;
      }
    }else{
      photoTarget=null;
      if(falling){
        target(air);gl.clear(gl.COLOR_BUFFER_BIT);
        drawImpact(P,precipitation,!!s.photo?.submerged);
      }
    }
    ripples=resize(ripples,allocation.ripples.width,allocation.ripples.height,1);
    // After the final splash the sampled ripple field is identically zero.
    // Clear its last impression once, including when scrubbing backwards.
    if(falling||ripplesOccupied){target(ripples);gl.clear(gl.COLOR_BUFFER_BIT);}
    ripplesOccupied=falling;
    if(falling){
      const ripple=programs.inkRipple;gl.useProgram(ripple.p);
      gl.uniform2f(ripple.U.uSize,W,H);gl.uniform1f(ripple.U.uProgress,precipitation);gl.uniform1f(ripple.U.uCameraP,P);
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      gl.bindVertexArray(dripGeometry);
      gl.drawArraysInstanced(gl.TRIANGLES,0,6,PRECIPITATION.length+1);
      gl.bindVertexArray(null);gl.disable(gl.BLEND);
    }
    gl.activeTexture(gl.TEXTURE0);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    return true;
  }
  function printReady(){
    return !staticOnly && !!ridgeTexture && !!programs.mountainPrint && !!atlas?.ready;
  }
  function drawImpact(P,rain,contactOnly){
    const {p,U}=programs.inkImpact;
    gl.useProgram(p);bind(2,gl.TEXTURE_2D,bathRoom,U.uBathRoom);
    gl.uniform2f(U.uSize,air.w,air.h);
    gl.uniform1f(U.uProgress,rain);gl.uniform1f(U.uCameraP,P);
    gl.uniform1i(U.uRibbonEntry,Number(contactOnly));
    // The offscreen air texture is already magnified in the composite.
    gl.uniform3fv(U.uInkLens,printAir?inkLens(P):[.5,.5,1]);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(dripGeometry);
    gl.drawArraysInstanced(gl.TRIANGLES,contactOnly?12:0,contactOnly?6:18,(contactOnly?PLUME_COUNT:PRECIPITATION.length)+1);
    gl.bindVertexArray(null);gl.disable(gl.BLEND);
  }
  function drawRidgeFold(pass,photo,P,rain,w,h,turn,intake){
    const {p,U}=programs.mountainPrint;
    gl.useProgram(p);gl.bindVertexArray(null);
    bind(9,gl.TEXTURE_2D,ridgeTexture,U.uPhoto);
    bind(12,gl.TEXTURE_2D,material.textures.folds,U.uVeinFolds);
    // The surface-ripple branch is inactive in the two ridge passes. Give
    // its sampler a valid input independent of the current depth target.
    gl.uniform1i(U.uSurfaceRipples,9);
    gl.uniform4fv(U.uPrint,photo.rect);
    gl.uniform2f(U.uScreen,w,h);gl.uniform1f(U.uProgress,P);gl.uniform1f(U.uRain,rain);
    gl.uniform1f(U.uRidgeTurn,turn??0);gl.uniform3fv(U.uInkLens,inkLens(P));
    gl.uniform4fv(U.uRidgeIntake,intake??[0,0,0,1]);
    gl.uniform1i(U.uPaper,pass);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(RIDGE_COLUMNS+1),RIDGE_ROWS);gl.disable(gl.BLEND);
  }
  function drawPrint(photo,P,w,h){
    const {p,U}=programs.mountainPrint,rain=clock.state?.precipitation??P;
    gl.useProgram(p);gl.bindVertexArray(null);
    bind(9,gl.TEXTURE_2D,air.textures[0],U.uPhoto);
    gl.uniform2f(U.uAtlas,atlas.columns,atlas.rows);
    gl.uniform4fv(U.uRects,photo.rects);gl.uniform3fv(U.uPose,photo.pose);
    gl.uniform4fv(U.uPrint,photo.rect);
    gl.uniform2f(U.uScreen,w,h);gl.uniform1f(U.uPixelRatio,gl.drawingBufferWidth/w);
    gl.uniform1f(U.uProgress,P);gl.uniform1f(U.uRain,rain);gl.uniform1f(U.uOpacity,photo.transfer);
    gl.uniform3fv(U.uInkLens,inkLens(P));
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1i(U.uSurfaceRipples,5);
    bind(12,gl.TEXTURE_2D,material.textures.folds,U.uVeinFolds);
    if(P>-.146 && P<.49){gl.uniform1i(U.uPaper,2);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(SNOW_COLUMNS+1),PLUME_COUNT*SNOW_ROWS);}
    if(P<.32){gl.uniform1i(U.uPaper,1);gl.drawArraysInstanced(gl.TRIANGLES,0,6,PHOTO_ROUTES.length);}
    if(P>.03){
      gl.uniform1i(U.uPaper,0);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(MELT_COLUMNS+1),PLUME_COUNT*MELT_ROWS);
      gl.uniform1i(U.uPaper,6);gl.drawArraysInstanced(gl.TRIANGLES,0,6,PLUME_COUNT);
    }
    if(P<.54){gl.uniform1i(U.uPaper,3);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(SNOW_COLUMNS+1),PLUME_COUNT*SNOW_ROWS);}
    gl.disable(gl.BLEND);
    if(rain>0 && rain<.68)drawImpact(P,rain,true);
    drawRidgeFold(4,photo,P,rain,w,h,clock.state?.flowSeconds);
  }
  function resourceBytes(){
    return (air?air.w*air.h*4:0)+(ripples?ripples.w*ripples.h*4:0)
      +(bathRoom?roomImage.naturalWidth*roomImage.naturalHeight*4:0)+(ridgeTexture?4*RIDGE_TEXTURE_SIZE**2:0)
      +INK_DRIP_INSTANCES.byteLength+18*4+(tiles?.bytes??0);
  }
  return {prepare,draw,drawPrint,printReady,get printAir(){return printAir;},ready:()=>staticOnly||warmed,progress:()=>staticOnly||warmed?1:Math.min(.99,.95*material.progress()+(bathRoom?.01:0)),
    fallback:()=>staticOnly,failed:()=>failed,
    stats:(detailed=false)=>{const s=material.stats(detailed===true);return {...s,tiles:tiles?.stats(detailed==="tiles"||detailed===true),gpuBytes:(s.gpuBytes||0)+resourceBytes(),waterBytes:resourceBytes(),static:staticOnly,clock:clock.state,delayed:Array(32).fill(0)};},
    get waterPlate(){return air;},
    get pigmentOnly(){return material.pigmentOnly;},
    get precipitationP(){return clock.state?.precipitation??0;},
    get textures(){const t=material.textures;return [t.rear,t.front,t.figures,ripples.textures[0],air.textures[0],bathRoom,t.waterShadow,t.chart,t.folds];},
    dispose(){
      document.removeEventListener('visibilitychange',clock.suspend);
      material.dispose();tiles?.dispose();if(warmFence)gl.deleteSync(warmFence);
      release(ripples);release(air);if(ridgeTexture)gl.deleteTexture(ridgeTexture);if(bathRoom)gl.deleteTexture(bathRoom);
      gl.deleteVertexArray(dripGeometry);gl.deleteBuffer(dripEvents);gl.deleteBuffer(dripCorners);
    }
  };
}
