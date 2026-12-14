// Afterimage, the passage from Outdoors to Photography. Private depth for
// the city; no persistent simulation or history buffers. Every frame can
// be sampled in isolation, including the entire length of the light trails.
import { VERTEX } from './glsl/index.js';
import { printSources, galleryLayout } from '../mountain-print.js';
import { IRIS_VS, IRIS_FS } from './glsl/afterimage-iris.js';
import { CURRENT_VS, CURRENT_FS, ARC_COUNT, ARC_STEPS } from './glsl/afterimage-current.js';
import { SILVER_VS, SILVER_FS } from './glsl/afterimage-film.js';
import { REEL_VS, REEL_FS, REEL_STEPS } from './glsl/afterimage-reel.js';
import { PRINT_VS, PRINT_FS, PAPER_X, PAPER_Y } from './glsl/afterimage-print.js';
import { vaultMesh, STRIDE, screenRects } from './afterimage-vault.js';
import { VAULT_VS, VAULT_FS } from './glsl/afterimage-vault.js';
import { TRAFFIC_VS, TRAFFIC_FS, TRAFFIC_COUNT, TRAFFIC_VERTICES } from './glsl/afterimage-traffic.js';
import { CITY_VS, CITY_FS, CITY_COUNT, PACKAGES } from './glsl/afterimage-city.js';
import { NIGHT, EXPOSURE, LIGHT_VS, LIGHT_FS, RAIN_VS, RAIN_FS, BLOOM, FINISH } from './glsl/afterimage.js';
import { SAMPLES, LIFT, BOARD_END, SUNRISE, SHUTTER, circuit, lightPaths, macroView, flightTime, releaseAt, printOpacity } from './afterimage-plan.js';

export const AFTERIMAGE_JOBS=[
  {name:'nightSky',vs:VERTEX,fs:NIGHT},
  {name:'towers',vs:CITY_VS,fs:CITY_FS},
  {name:'aircars',vs:TRAFFIC_VS,fs:TRAFFIC_FS},
  {name:'exposure',vs:VERTEX,fs:EXPOSURE},
  {name:'current',vs:CURRENT_VS,fs:CURRENT_FS},
  {name:'filaments',vs:LIGHT_VS,fs:LIGHT_FS},
  {name:'silver',vs:SILVER_VS,fs:SILVER_FS},
  {name:'filmReel',vs:REEL_VS,fs:REEL_FS},
  {name:'vault',vs:VAULT_VS,fs:VAULT_FS},
  {name:'vaultIris',vs:IRIS_VS,fs:IRIS_FS},
  {name:'rain',vs:RAIN_VS,fs:RAIN_FS},
  {name:'halation',vs:VERTEX,fs:BLOOM},
  {name:'afterimage',vs:VERTEX,fs:FINISH},
  {name:'exposePrints',vs:PRINT_VS,fs:PRINT_FS},
];

// Same twelve URLs as the prints and ink. Decode independently of
// lazy DOM visibility. Store the whole negative so the crop can open as it lifts.
// Transparent frames are unexposed stock, including on a failed load.
function contactSheet(){
  const canvas=document.createElement('canvas');
  const width=480,height=320;
  canvas.width=4*width; canvas.height=3*height;
  const ctx=canvas.getContext('2d');
  const sheet={canvas,version:0,aspects:new Float32Array(12).fill(1.5)};
  const prints=printSources(document.querySelector('[data-reel]'));
  if(ctx)prints?.forEach((print,i)=>{
    sheet.aspects[i]=+print.getAttribute("width") / +print.getAttribute("height");
    const image=new Image();
    image.decoding='async';
    image.onload=()=>{
      ctx.drawImage(image,i%4*width,Math.floor(i/4)*height,width,height);
      sheet.version++;
    };
    image.src=print.src;
    if(i===SUNRISE){
      // Preserve the full 4:3 negative for the dawn. The smaller atlas
      // exposure stays usable if this additional image fails to decode.
      const full=new Image();
      full.decoding='async';
      full.onload=()=>{sheet.dawn=full;};
      full.src=print.src.replace('p55-960.webp','p55-2000.webp');
    }
  });
  return sheet;
}

export function createAfterimage(gl,programs,renderPane,coarse) {
  const ready=()=>!failed && AFTERIMAGE_JOBS.every(j=>programs[j.name]);
  let failed=false,warmed=false,used=0;
  const tracks=new Float32Array(60);
  let sheet,prints,dawn,printed=-1;
  let city,film,glow,glass,paths,data,aspect;
  let vault,paper;
  function printTargets(w,h){
    if(paper && paper.w===w && paper.h===h)return paper;
    const targets=galleryLayout(w,h,sheet.aspects);
    const skews=new Float32Array(targets.length);
    paper={w,h,from:Float32Array.from(screenRects(w,h,skews).flat()),
      to:Float32Array.from(targets.flatMap(p=>p.rect)),
      pose:Float32Array.from(targets.flatMap((p,i)=>[p.tilt,p.lane,skews[i]]))};
    return paper;
  }
  function prepareVault(tall){
    const vao=gl.createVertexArray(), buffer=gl.createBuffer();
    if(!vao||!buffer){
      gl.deleteBuffer(buffer);gl.deleteVertexArray(vao);
      throw Error('No archive geometry');
    }
    const {vertices,tunnelEnd}=vaultMesh(tall);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
    for(const [i,size,offset] of [[0,3,0],[1,2,3],[2,3,5]]){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,size,gl.FLOAT,false,4*STRIDE,4*offset);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,null);
    gl.bindVertexArray(null);
    return {vao,buffer,tall,tunnelEnd,count:vertices.length/STRIDE};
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
  function free(layer){
    if(!layer)return;
    if(layer.depth)gl.deleteRenderbuffer(layer.depth);
    gl.deleteFramebuffer(layer.fb);
    gl.deleteTexture(layer.texture);
  }
  function dispose(){
    if(vault){
      gl.deleteVertexArray(vault.vao);
      gl.deleteBuffer(vault.buffer);
      vault=null;
    }
    releaseLayers();
  }
  function releaseLayers(){
    free(city); free(film); free(glass); free(glow);
    if(paths)gl.deleteTexture(paths);
    if(prints)gl.deleteTexture(prints);
    if(dawn)gl.deleteTexture(dawn);
    prints=dawn=null;printed=-1;
    city=film=glow=glass=paths=data=aspect=null;
  }
  function target(w,h,depth=false,mips=false){
    const texture=gl.createTexture(), fb=gl.createFramebuffer();
    const layer={texture,fb,w,h};
    bind(0,texture);
    gl.texStorage2D(gl.TEXTURE_2D,mips?1+Math.floor(Math.log2(Math.max(w,h))):1,gl.RGBA8,w,h);
    setFilters(mips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR,gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    if(depth){
      layer.depth=gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER,layer.depth);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,layer.depth);
      gl.bindRenderbuffer(gl.RENDERBUFFER,null);
    }
    if(!fb||!texture||(depth&&!layer.depth)||gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
      free(layer);
      throw Error('Afterimage drawing surface unavailable');
    }
    bind(0,null);
    return layer;
  }
  function draw(s,f,P,warm=false){
    if(!ready())return false;
    const {vpW:w,vpH:h}=f;
    const t=flightTime(P), {eye,basis,focus,heading}=macroView(t,w,h);
    const release=releaseAt(P);
    const phone=coarse||w<700;
    const cw=warm?w:gl.drawingBufferWidth, ch=warm?h:gl.drawingBufferHeight;
    // Paint the industrial sequence on a coarser field. The stained glass,
    // developing paper and text keep their native output resolution.
    const scale=Math.min(1,Math.sqrt((phone?224000:438000)/(cw*ch)));
    const W=Math.max(1,Math.round(cw*scale)), H=Math.max(1,Math.round(ch*scale));
    used=f.now;
    function use(name,layer){
      const {p,U}=programs[name];
      gl.bindFramebuffer(gl.FRAMEBUFFER,layer?.fb??null);
      const width=layer?.w??cw, height=layer?.h??ch;
      gl.viewport(0,0,width,height);
      gl.useProgram(p);
      if(U.uPixels)gl.uniform2f(U.uPixels,width,height);
      if(U.t)gl.uniform1f(U.t,t);
      if(U.uRelease)gl.uniform1f(U.uRelease,release);
      if(U.uAspects)gl.uniform1fv(U.uAspects,sheet.aspects);
      if(U.uTime)gl.uniform1f(U.uTime,f.time);
      if(U.uEye)gl.uniform4fv(U.uEye,eye);
      if(U.uBasis)gl.uniform4fv(U.uBasis,basis);
      if(U.uFocus)gl.uniform4fv(U.uFocus,focus);
      if(U.uHeading)gl.uniform2fv(U.uHeading,heading);
      return U;
    }
    const fill=()=>gl.drawArrays(gl.TRIANGLES,0,3);
    function drawPrints(){
      const bounds=printTargets(w,h);
      const page=use('exposePrints',warm?glass:null);
      gl.uniform2f(page.uViewport,w,h);
      gl.uniform1f(page.uPrinted,printOpacity(P));
      gl.uniform4fv(page.uFrom,bounds.from);
      gl.uniform4fv(page.uTo,bounds.to);
      gl.uniform3fv(page.uPose,bounds.pose);
      const solo=!warm&&release<=0;
      gl.uniform1i(page.uSolo,solo);
      bind(3,warm?city.texture:prints);
      gl.uniform1i(page.uPrints,3);
      bind(1,dawn||(warm?city.texture:prints));
      gl.uniform1i(page.uSunrise,1);
      gl.uniform1i(page.uFullSize,!!dawn);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(PAPER_X+1),(solo?1:12)*PAPER_Y);
    }
    try{
      if(!city||W!==city.w||H!==city.h||cw!==glass.w||ch!==glass.h){
        releaseLayers();
        city=target(W,H,true);
        film=target(W,H);
        glass=target(cw,ch);
        glow=target(Math.ceil(W/4),Math.ceil(H/4),false,true);
      }
      if(!paths||aspect!==w/h){
        const lines=circuit(w,h);
        data=lightPaths(w,h,lines);
        lines.forEach(({corners,distance},j)=>{
          let d=0;
          for(let i=0;i<10;i++){
            const [x,y]=corners[i]||corners.at(-1);
            if(i && i<corners.length)d+=Math.hypot(x-corners[i-1][0],y-corners[i-1][1]);
            tracks.set([x,y,d/distance],3*(10*j+i));
          }
        });
        aspect=w/h;
        paths??=gl.createTexture();
        if(!paths)throw Error('No path texture');
        bind(0,paths);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,SAMPLES,1,0,gl.RGBA,gl.FLOAT,data);
        setFilters(gl.NEAREST);
        bind(0,null);
      }
      if(!warm){
        sheet??=contactSheet();
        // New photographs can finish decoding during the flight.
        if(!prints || printed!==sheet.version){
          prints??=gl.createTexture();
          bind(0,prints);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sheet.canvas);
          gl.generateMipmap(gl.TEXTURE_2D);
          setFilters(gl.LINEAR_MIPMAP_LINEAR,gl.LINEAR);
          printed=sheet.version;
          bind(0,null);
        }
      }
      // Upload before reaching the shutter. After the last blade closes
      // the sunrise covers every pixel, so skip the industrial passes.
      if(!warm&&t>.28&&!dawn&&sheet.dawn){
        dawn=gl.createTexture();
        if(dawn){
          bind(0,dawn);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sheet.dawn);
          gl.generateMipmap(gl.TEXTURE_2D);
          setFilters(gl.LINEAR_MIPMAP_LINEAR,gl.LINEAR);
          bind(0,null);
        }
      }
      if(!warm&&t>=SHUTTER.cover){
        gl.disable(gl.SCISSOR_TEST);
        drawPrints();
        return true;
      }
      if(!warm && t<BOARD_END){
        renderPane({...s,clip:null,a:4,mode:10,h:0,e:0,vel:0},glass.fb,cw,ch);
      }
      gl.disable(gl.SCISSOR_TEST);
      use('nightSky',city);
      fill();
      if(warm || t>.069){
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.clearDepth(1);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        if(warm || t<.495){
          const towers=use('towers',city);
          bind(2,paths);gl.uniform1i(towers.uPaths,2);
          bind(1,warm?glass.texture:prints);
          gl.uniform1i(towers.uPrints,1);
          gl.drawArraysInstanced(gl.TRIANGLES,0,36,t<.16&&!warm?PACKAGES:CITY_COUNT);
          if(warm || (t>.225&&t<.48)){
            use('aircars',city);
            gl.drawArraysInstanced(gl.TRIANGLES,0,TRAFFIC_VERTICES,TRAFFIC_COUNT);
          }
        }
        if(warm || t>.225){
          if(vault && vault.tall!==focus[2]){
            gl.deleteVertexArray(vault.vao);
            gl.deleteBuffer(vault.buffer);
            vault=null;
          }
          vault??=prepareVault(focus[2]);
          use('vault',city);
          gl.bindVertexArray(vault.vao);
          const start=eye[2]>121?vault.tunnelEnd:0;
          // From the canal the bend hides the entire cavern.
          const end=eye[2]<70&&!warm?vault.tunnelEnd:vault.count;
          gl.drawArrays(gl.TRIANGLES,start,end-start);
          gl.bindVertexArray(null);
          if(warm||eye[2]>=70){
            const iris=use('vaultIris',city);
            bind(2,paths);
            gl.uniform1i(iris.uPaths,2);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,3);
          }
          if(warm||(eye[2]>50&&eye[2]<153)){
            const reel=use('filmReel',city);
            bind(1,warm?glass.texture:prints);
            gl.uniform1i(reel.uPrints,1);
            gl.enable(gl.BLEND);
            gl.depthMask(false);
            // Keep the water flag in the destination alpha channel.
            gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(REEL_STEPS+1),2);
            gl.depthMask(true);
            gl.disable(gl.BLEND);
          }
        }
        gl.disable(gl.DEPTH_TEST);
      }
      const e=use('exposure',film);
      bind(0,city.texture); gl.uniform1i(e.uCity,0);
      bind(1,glass.texture); gl.uniform1i(e.uPlateRoom,1);
      gl.uniform4fv(e.uBeacons,data,0,4);
      gl.uniform3fv(e.uTracks,tracks);
      fill();
      {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE,gl.ONE);
        bind(0,paths);
        if(t>.212){
          use('silver',film);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,phone?102:165);
        }
        if(t>.216){
          const u=use('filaments',film);
          const steps=phone?144:228;
          gl.uniform1i(u.uPaths,0); gl.uniform1f(u.uSteps,steps);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(steps+1),phone?8:12);
        }
        if(warm||(t>.03&&t<LIFT+.021)){
          const u=use('current',film);
          gl.uniform1i(u.uPaths,0);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(ARC_STEPS+1),ARC_COUNT);
        }
        const r=use('rain',film);
        gl.uniform1i(r.uPaths,0);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,phone?942:1130);
        gl.disable(gl.BLEND);
      }
      const g=use('halation',glow);
      bind(0,film.texture); gl.uniform1i(g.uFilm,0);
      fill();
      const u=use('afterimage',warm?glass:null);
      bind(1,glow.texture);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(u.uFilm,0); gl.uniform1i(u.uGlow,1);
      bind(2,paths); gl.uniform1i(u.uPaths,2);
      bind(3,warm?film.texture:glass.texture); gl.uniform1i(u.uWindow,3);
      fill();
      if(warm||t>SHUTTER.start)drawPrints();
      return true;
    }catch(error){
      failed=true;
      console.warn('Using the photographic lens fallback.',error);
      dispose();
      return false;
    }finally{
      gl.bindVertexArray(null);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      bind(3,null); bind(2,null); bind(1,null); bind(0,null);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.enable(gl.SCISSOR_TEST);
    }
  }
  return {
    ready,draw,dispose,
    warm(){
      if(warmed||!ready())return;
      warmed=true;
      sheet??=contactSheet();
      draw(null,{vpW:48,vpH:32,now:0,time:0},.34,true);
      releaseLayers();
    },
    sweep(now){if(city && now-used>4000)dispose();},
  };
}
