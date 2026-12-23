// Photography. The last snow becomes the stars on frame 01.
import {HOLD} from '../lerp.js';
import {VERTEX} from './glsl/index.js';
import {SUMMIT_CELLS} from './glsl/folio.js';
import {printSources,galleryLayout} from '../mountain-print.js';
import {GATE,ridgeFlight,siderealMotion} from './sidereal-motion.js';
import {printOpacity,siderealTime} from './afterimage-plan.js';
import {readStars} from './star-field.js';
import {SKY,GLOW,EARTH_VS,EARTH_FS,NX,NZ,STAR_VS,STAR_FS} from './glsl/sidereal.js';
import {REFLEX,STUDIO} from './glsl/reflex.js';
import {TRAILS, SEGMENTS, TRAIL_VS, TRAIL_FS, SPARKS, SPARK_VS, SPARK_FS, FLARE,
 RIBBON_VS,RIBBON_FS,X,Y} from './glsl/reel.js';
export const AFTERIMAGE_JOBS=[
 {name:'nightSky',vs:VERTEX,fs:SKY},
 {name:'ridge',vs:EARTH_VS,fs:EARTH_FS},
 {name:'sidereal',vs:STAR_VS,fs:STAR_FS},
 {name:'echoes',vs:TRAIL_VS,fs:TRAIL_FS},
 {name:'reflex',vs:VERTEX,fs:REFLEX},
 {name:'studio',vs:VERTEX,fs:STUDIO},
 {name:'stock',vs:RIBBON_VS,fs:RIBBON_FS},
 {name:'dust',vs:SPARK_VS,fs:SPARK_FS},
 {name:'transportLight',vs:VERTEX,fs:FLARE},
 {name:'diffusion',vs:VERTEX,fs:GLOW},
];

function edgeCodes(){
 const canvas=document.createElement('canvas');
 canvas.width=4096;canvas.height=224;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='black';ctx.fillRect(0,0,4096,224);
 ctx.fillStyle='white';ctx.font='bold 8px monospace';
 for(let j=0;j<16;j++){
   const x=j*256;
   ctx.fillText(j===0?'A T A C A M A':'A. CRYSTAL   /   35',x+54,9);
   ctx.fillText('▶  '+String(j+1).padStart(2,'0'),x+11,9);
   ctx.fillText(String(j+1).padStart(2,'0')+' A',x+17,221);
   for(let k=0;k<24;k++)ctx.fillRect(x+142+k*3,215,1+((k*11+j*3)%7)%2,6);
 }
 return canvas;
}

// Same twelve URLs as the prints and ink. Decode independently of
// lazy DOM visibility. Store the whole negative so the crop can open as it lifts.
// Transparent frames are unexposed stock, including on a failed load.
function contactSheet(){
  const canvas=document.createElement('canvas');
  const width=720,height=480;
  canvas.width=4*width; canvas.height=3*height;
  const ctx=canvas.getContext('2d');
  const sheet={canvas,version:0,aspects:new Float32Array(12).fill(1.5)};
  const prints=printSources(document.querySelector('[data-reel]'));
  if(ctx)prints?.forEach((print,i)=>{
    sheet.aspects[i]=+print.getAttribute("width") / +print.getAttribute("height");
    if(i===0)return; // Frame 01 samples the full-resolution sky directly.
    const image=new Image();
    image.decoding='async';
    image.onload=()=>{
      ctx.drawImage(image,i%4*width,Math.floor(i/4)*height,width,height);
      sheet.version++;
    };
    image.src=print.src;
  });
  return sheet;
}

export function createAfterimage(gl,programs,renderPane,coarse,terrain) {
  const ready=()=>!failed && field?.available && body.available && edge.available && AFTERIMAGE_JOBS.every(j=>programs[j.name]);
  let failed=false,warmed=false,used=0;
  const small=coarse||gl.getParameter(gl.MAX_TEXTURE_SIZE)<4096;
  const plate=(path,onDecode)=>{
    const image=new Image();
    image.decoding='async';
    const asset={image,texture:null,available:false,refresh:null,bytes:null};
    const file=small?path.replace('.webp','-small.webp'):path;
    const url=import.meta.resolve?.(file) ?? new URL(file,import.meta.url).href;
    async function load(){
      // Keep compressed bytes for subsequent background decodes. A bitmap
      // made from an <img> can still decompress on the animation thread.
      if(typeof createImageBitmap==='function'){
        const response=await fetch(url);
        if(!response.ok)throw Error('Plate unavailable');
        asset.bytes=await response.blob();
      }
      const src=asset.bytes?URL.createObjectURL(asset.bytes):url;
      try{
        image.src=src;
        await image.decode();
        onDecode?.(image);
        asset.available=true;
      } finally {if(asset.bytes)URL.revokeObjectURL(src);}
    }
    load().catch(()=>{failed=true;});
    return asset;
  };
  // The scene persists across page changes. Only the homepage needs
  // these plates, including when reached from a direct gallery visit.
  let field,body,edge,stars,starMesh,skyline;
  function requestPlates(){
    if(field||document.body.dataset.page!=='home')return;
    field=plate('./data/atacama.jpg',image=>{stars=readStars(image);});
    body=plate('./data/reflex.webp');
    edge=plate('./data/edge.webp');
  }
  requestPlates();
  // A decoded <img> can lose its pixel backing during a long chapter.
  // Refresh one plate at a time before the upload, while Outdoors plays.
  // A direct seek can still use the loaded image immediately.
  function refreshed(asset){
    if(!asset.bytes)return true;
    if(!asset.refresh){
      const ticket=asset.refresh={ready:false};
      createImageBitmap(asset.bytes,{premultiplyAlpha:'none'}).then(bitmap=>{
        if(asset.refresh!==ticket){bitmap.close();return;}
        ticket.bitmap=bitmap;
        ticket.ready=true;
      },()=>{ticket.ready=true;});
    }
    return asset.refresh.ready;
  }
  function resolve(asset){
    if(!asset.texture){
      asset.texture=gl.createTexture();
      upload(asset.texture,asset.refresh?.bitmap??asset.image);
      asset.refresh?.bitmap?.close();
      asset.refresh=null;
    }
    return asset.texture;
  }
  let sheet,prints,codes,printed=-1,glass,scene,paper;
  function printTargets(w,h,layout){
    if(paper && paper.w===w && paper.h===h && paper.layout===layout)return paper;
    const targets=layout??galleryLayout(w,h,sheet.aspects);
    paper={w,h,layout,
      // The browser paints the image into a pixel-aligned box before
      // applying the paper's tilt. Use those same four edges here.
      to:Float32Array.from(targets.flatMap(({rect:[x,y,w,h]})=>{
        const left=Math.round(x), top=Math.round(y);
        return [left,top,Math.round(x+w)-left,Math.round(y+h)-top];
      })),
      pose:Float32Array.from(targets.flatMap(p=>[p.tilt,p.lane,0]))};
    return paper;
  }
  const bind=(i,tex)=>{
    gl.activeTexture(gl.TEXTURE0+i);
    gl.bindTexture(gl.TEXTURE_2D,tex);
  };
  function setFilters(min,mag=min){
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,min);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,mag);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  }


  function freeBuffers(){
    for(const target of [glass,scene]){
      if(!target)continue;
      if(target.pane)gl.deleteFramebuffer(target.pane);
      gl.deleteFramebuffer(target.fb);gl.deleteTexture(target.texture);
      if(target.depth)gl.deleteRenderbuffer(target.depth);
    }
    scene=glass=null;
  }
  function dispose(){
    freeBuffers();
    if(starMesh){
      gl.deleteVertexArray(starMesh.vao);
      gl.deleteBuffer(starMesh.buffer);
      starMesh=null;
    }
    for(const asset of [field,body,edge]){
      if(!asset)continue;
      if(asset.texture)gl.deleteTexture(asset.texture);
      asset.refresh?.bitmap?.close();
      asset.refresh=null;
      asset.texture=null;
    }
    if(prints)gl.deleteTexture(prints);
    if(codes)gl.deleteTexture(codes);
    prints=codes=null;printed=-1;
  }
  function buffer(w,h,composite){
    const texture=gl.createTexture(),fb=gl.createFramebuffer();
    bind(0,texture);
    const levels=composite?1+Math.floor(Math.log2(Math.max(w,h))):1;
    gl.texStorage2D(gl.TEXTURE_2D,levels,gl.RGBA8,w,h);
    setFilters(composite?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR,gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    let depth,pane;
    if(composite){
      depth=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
      gl.bindRenderbuffer(gl.RENDERBUFFER,null);
    }
    if(!composite){
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,scene.depth);
      // Reuse the colour-only pipeline warmed for the other page snapshots.
      // Drawing the full page shader into the ridge's depth target can
      // otherwise compile a new pipeline on the first frame of the climb.
      // Both views write the same texture, with no copy or extra pixels.
      pane=gl.createFramebuffer();
      if(!pane)throw Error('Pane unavailable');
      gl.bindFramebuffer(gl.FRAMEBUFFER,pane);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    }
    if(!fb||!texture||gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Surface unavailable');
    bind(0,null);
    return {texture,fb,w,h,depth,pane};
  }
  function surfaces(w,h){
    if(glass&&w===glass.w&&h===glass.h)return;
    freeBuffers();
    scene=buffer(w,h,true);
    glass=buffer(w,h,false);
  }
  function upload(tex,source){
    bind(0,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    gl.generateMipmap(gl.TEXTURE_2D);
    setFilters(gl.LINEAR_MIPMAP_LINEAR,gl.LINEAR);
    bind(0,null);
  }
  // Keep the measured catalogue for the next visit. Only its GPU copy
  // needs to be recreated after the dormant scene has been evicted.
  function uploadStars(){
    const vao=gl.createVertexArray(),buffer=gl.createBuffer();
    if(!vao||!buffer){
      if(vao)gl.deleteVertexArray(vao);
      if(buffer)gl.deleteBuffer(buffer);
      stars=null;
      return;
    }
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,stars,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    gl.vertexAttribDivisor(0,1);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER,null);
    starMesh={vao,buffer,count:stars.length/3};
  }
  // Warm near the previous chapter. Keep residency tied to actual use,
  // not document age. Otherwise the sweep can evict the entire atlas
  // just as the first hill moves, forcing an upload on the critical frame.
  function prepArt(now,stagger){
    used=now;
    if(stars?.length&&!starMesh)uploadStars();
    sheet??=contactSheet();
    if(!prints||printed!==sheet.version){
      prints??=gl.createTexture();
      upload(prints,sheet.canvas);
      printed=sheet.version;
      if(stagger)return;
    }
    for(const asset of [field,edge,body]){
      if(!asset.texture){
        if(stagger&&!refreshed(asset))return;
        resolve(asset);
        if(stagger)return;
      }
    }
    if(!codes){codes=gl.createTexture();upload(codes,edgeCodes());}
  }
  function draw(s,f,P,warm=false){
    if(!ready())return false;
    const {vpW:w,vpH:h}=f;
    const phase=siderealTime(P,coarse||w<700?HOLD.pinTouch:HOLD.pin);
    const motion=siderealMotion(phase,w/h);
    const flight=ridgeFlight(phase,w/h);
    const cw=warm?w:gl.drawingBufferWidth,ch=warm?h:gl.drawingBufferHeight;
    let pixel=null;
    function use(name){
      const {p,U}=programs[name];
      gl.useProgram(p);
      if(U.uPixels)gl.uniform2f(U.uPixels,cw,ch);
      if(U.uNight)gl.uniform1f(U.uNight,f.night??0);
      if(U.uSky)gl.uniform4fv(U.uSky,motion.sky);
      if(U.uEye)gl.uniform4fv(U.uEye,flight.eye);
      if(U.uViewRay)gl.uniform4fv(U.uViewRay,flight.view);
      if(U.uSun)gl.uniform4fv(U.uSun,flight.sun);
      if(U.uLens)gl.uniform4fv(U.uLens,motion.lens);
      if(U.uGate)gl.uniform4fv(U.uGate,motion.gate);
      if(U.uShutter)gl.uniform4fv(U.uShutter,motion.shutter);
      if(U.uPeel)gl.uniform1f(U.uPeel,motion.peel);
      if(U.clock)gl.uniform1f(U.clock,phase);
      if(U.uGalaxy){
        // The camera body occupies unit 2 only in the reflex pass.
        const unit=U.uBody?3:2;
        bind(unit,pixel??resolve(field));gl.uniform1i(U.uGalaxy,unit);
      }
      if(U.uBody){
        bind(1,pixel??resolve(edge));gl.uniform1i(U.uEdge,1);
        bind(2,pixel??resolve(body));gl.uniform1i(U.uBody,2);
        bind(0,glass.texture);gl.uniform1i(U.uView,0);
      }
      if(U.uTerrainDetail)gl.uniform1i(U.uTerrainDetail,6);
      if(U.uHeight)gl.uniform1i(U.uHeight,4);
      if(U.uAspects)gl.uniform1fv(U.uAspects,sheet.aspects);
      if(U.uPrints){bind(3,pixel??prints);gl.uniform1i(U.uPrints,3);}
      return U;
    }
    const quad=()=>gl.drawArrays(gl.TRIANGLES,0,3);
    const strip=(n,m)=>gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,warm?4:n,warm?1:m);
    const over=()=>gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    const add=()=>gl.blendFunc(gl.ONE,gl.ONE);
    try{
      surfaces(cw,ch);
      if(warm){
        // This timer can run during the opening. Exercise the pipelines
        // with one texel, leaving the full uploads to approach() during
        // Outdoors or to the first real draw on a direct seek.
        pixel=gl.createTexture();
        if(!pixel)return false;
        bind(0,pixel);
        gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,1,1);
        setFilters(gl.LINEAR);
        if(stars?.length&&!starMesh)uploadStars();
        used=f.now;
      }else prepArt(f.now,false);
      // Expose the window once, then lift that exposure with the map.
      // The same texture becomes the lens view later, so invalidate
      // before reuse and take a fresh plate on reversal or theme change.
      if(warm||phase<.098){
        const pane=s?.glass;
        if(warm||!glass.frame||glass.night!==f.night||glass.viewW!==w||glass.viewH!==h||
           pane?.some((value,i)=>value!==glass.frame?.[i])){
          // The scroll region can still describe the previous layout on
          // the first tick of a resize. Project in the current CSS view,
          // keeping the drawing buffer's physical pixels separate.
          renderPane({...s,region:[0,0,w,h],clip:null,a:4,mode:10,h:0,e:0,vel:0},glass.pane,cw,ch);
          glass.viewW=w;glass.viewH=h;
          glass.night=f.night;
          glass.frame=s?.region[2]===w&&s.region[3]===h?pane?.slice():null;
        }
      }else glass.frame=null;
      const throughLens=warm||phase>=.266;
      gl.bindFramebuffer(gl.FRAMEBUFFER,throughLens?glass.fb:scene.fb);
      gl.viewport(0,0,cw,ch);
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(true);gl.clearDepth(1);gl.clear(gl.DEPTH_BUFFER_BIT);
      if(warm){bind(4,pixel);bind(6,pixel);}
      else if(phase<.353&&!terrain.bindHeight(true))return false;
      if(warm||phase>.026&&phase<.869){use('nightSky');quad();}
      else{gl.clearColor(.032,.07,.076,1);gl.clear(gl.COLOR_BUFFER_BIT);gl.clearColor(0,0,0,0);}
      gl.enable(gl.BLEND);
      if(warm||phase<.273){
        const U=use('ridge');
        if(!skyline?.isConnected)skyline=document.querySelector('[data-skyline-band] select');
        gl.uniform2fv(U.uSummit,SUMMIT_CELLS.get(skyline?.value)??SUMMIT_CELLS.get('Jackson'));
        bind(0,throughLens?(pixel??prints):glass.texture);gl.uniform1i(U.uWindow,0);
        over();gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
        strip((NX+1)*2,NZ);
        gl.disable(gl.DEPTH_TEST);
      }
      if(starMesh&&(warm||phase>.16&&phase<.353)){
        add();use('sidereal');
        gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(false);
        gl.bindVertexArray(starMesh.vao);
        // Vertex zero stays with the photograph after all the snow has passed.
        const count=phase>=.284&&!warm?1:(small?36:62);
        gl.drawArraysInstanced(gl.POINTS,0,warm?1:count,warm?1:starMesh.count);
        gl.bindVertexArray(null);
        gl.depthMask(true);gl.disable(gl.DEPTH_TEST);
      }
      if(warm||phase<.353)terrain.unbind();
      if(throughLens){
        gl.bindFramebuffer(gl.FRAMEBUFFER,scene.fb);
        gl.disable(gl.BLEND);use('studio');quad();gl.enable(gl.BLEND);
      }
      if(warm||phase>.61&&phase<.897){
        add();use('echoes');strip((SEGMENTS+1)*2,TRAILS);
      }
      if(warm||phase>GATE.open){
        // Before the transport starts, just the leader and the exposed
        // frame lie in view. Avoid drawing twelve full-screen negatives.
        const single=phase<GATE.flat;
        over();gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        const U=use('stock'),bounds=printTargets(w,h,s?.paperLayout);
        gl.uniform2f(U.uViewport,w,h);
        gl.uniform1f(U.uPrinted,printOpacity(P));
        gl.uniform4fv(U.uTo,bounds.to);gl.uniform3fv(U.uPose,bounds.pose);
        bind(1,pixel??codes);gl.uniform1i(U.uCodes,1);
        if(phase<.944||warm){gl.uniform1i(U.uLayer,0);strip(2*(X+1),Y*(single?3:16));}
        if(warm||phase>.769){
          gl.disable(gl.DEPTH_TEST);
          gl.uniform1i(U.uLayer,2);strip(2*(X+1),Y*12);
          gl.enable(gl.DEPTH_TEST);
        }
        gl.uniform1i(U.uLayer,1);strip(2*(X+1),Y*(single?1:12));
        gl.disable(gl.DEPTH_TEST);
      }
      if(warm||phase>.552&&phase<.947){
        add();use('dust');strip(4,SPARKS);
      }
      if(throughLens&&(warm||phase<.869)){
        over();use('reflex');quad();
      }
      if(warm||phase>.552&&phase<.947){add();use('transportLight');quad();}
      gl.bindFramebuffer(gl.FRAMEBUFFER,warm?glass.fb:null);
      bind(0,scene.texture);gl.generateMipmap(gl.TEXTURE_2D);
      over();const U=use('diffusion');gl.uniform1i(U.uScene,0);quad();
      return true;
    }catch(error){
      failed=true;
      console.warn('Using the photographic lens fallback.',error);
      dispose();
      return false;
    }finally{
      gl.bindVertexArray(null);
      gl.disable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);
      gl.disable(gl.BLEND);
      bind(3,null); bind(2,null); bind(1,null); bind(0,null);
      if(pixel)gl.deleteTexture(pixel);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.enable(gl.SCISSOR_TEST);
    }
  }
  return {
    ready,draw,dispose,
    warm(){
      requestPlates();
      if(warmed||glass||!ready())return;
      warmed=true;
      sheet??=contactSheet();
      draw(null,{vpW:48,vpH:32,now:performance.now(),time:0},.34,true);
      freeBuffers();
    },
    approach(now,atWindow=false){
      requestPlates();
      if(!ready())return;
      try{
        // Stagger the full-size colour and depth targets away from
        // the image uploads and the first frame of moving terrain.
        if(atWindow&&codes&&!glass){
          surfaces(gl.drawingBufferWidth,gl.drawingBufferHeight);
          gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        }
        prepArt(now,true);
      }catch(error){
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        failed=true;dispose();console.warn('Preparing photographic plates failed.',error);
      }
    },
    sweep(now){
      if((prints||starMesh)&&now-used>22000)dispose();
      else if(glass&&now-used>4500)freeBuffers();
    },
  };
}
