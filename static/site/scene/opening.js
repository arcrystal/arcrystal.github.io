// Six views. The static print and live reel share their artwork and all
// six negatives. Only mount the moving version when both are available.
import { VERTEX } from './glsl/index.js';
import { PRINT } from './glsl/opening.js';
import { SILK_VS, SILK_FS, YARN_VS, YARN_FS, SOFT_FS, PROOF_FS, ROWS, COLUMNS } from './glsl/opening-silk.js';
import { TRACE_VS, TRACE_FS, LIGHT_VS, LIGHT_FS, STEPS } from './glsl/opening-threads.js';
import { TYPE_VS, TYPE_FS, FOIL_VS, FOIL_FS } from './glsl/opening-type.js';
import { measureOpeningType, sampleOpeningType, openingTypeRelief } from './opening-type.js';
import { signatureTexture } from './signature-plan.js';
import { ribbonCamera, reelView } from './opening-plan.js';

export const OPENING_JOBS = [
  { name:'pictureReel', vs:VERTEX, fs:PRINT },
  { name:'silk', vs:SILK_VS, fs:SILK_FS },
  { name:'yarn', vs:YARN_VS, fs:YARN_FS },
  { name:'defocus', vs:VERTEX, fs:SOFT_FS },
  { name:'trace', vs:TRACE_VS, fs:TRACE_FS },
  { name:'glints', vs:LIGHT_VS, fs:LIGHT_FS },
  { name:'letterpress', vs:TYPE_VS, fs:TYPE_FS },
  { name:'giltType', vs:FOIL_VS, fs:FOIL_FS },
  { name:'proof', vs:VERTEX, fs:PROOF_FS },
];

async function loadPrint(art) {
  return Promise.all([...art.querySelectorAll('image')].map(async source => {
    const photo = new Image();
    photo.src = source.getAttribute('href');
    await photo.decode();
    return photo;
  }));
}

export function createOpening(gl, programs, renderPane) {
  let print, preparing, failed = false, lastUse = 0;
  let stock, photos, markTexture, marks, preview, previewFB, paths, plan;
  let plate, soft;
  let lettering, die, fontKey, lastType, samples, relief, uploaded;
  // No mask readback on the scroll path. Warm the font used by About
  // during load, and retain its sample locations across texture eviction.
  function prepareType(type) {
    if (!type || type===lastType) return;
    lastType=type;
    const key=[type.text,type.font,type.letterSpacing,type.fontKerning,...type.box.slice(2)].join('|');
    if (key===fontKey) return;
    fontKey=key;
    samples=sampleOpeningType(type,type.box[2]<240 ? 12288 : 20480);
    relief=samples && openingTypeRelief(type);
    uploaded=false;
  }
  const notify = () => document.dispatchEvent(new Event('opening:ready'));
  function prepare() {
    const art = document.querySelector('[data-crystal] .crystal-still');
    if (art && !preparing) {
      preparing = loadPrint(art).then(images => {
        print = images;
        notify();
      }).catch(() => { failed = true; notify(); });
    }
    return preparing;
  }
  function ready() {
    if (!print && !failed) prepare();
    return !failed && !!print && OPENING_JOBS.every(job => programs[job.name]);
  }
  const unavailable = () => failed || OPENING_JOBS.some(job => programs[job.name] === null);
  function dispose() {
    for (const tex of [stock, photos, markTexture, preview, paths, lettering, die]) if (tex) gl.deleteTexture(tex);
    if (previewFB) gl.deleteFramebuffer(previewFB);
    release();
    stock = photos = markTexture = marks = preview = previewFB = paths = null;
    lettering=die=null;
    uploaded=false;
  }
  const tex = gl.TEXTURE_2D, array = gl.TEXTURE_2D_ARRAY;
  function bind(unit, texture, type=tex) {
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(type, texture);
  }
  function allocate(unit, type=tex, filter=gl.LINEAR_MIPMAP_LINEAR) {
    const texture=gl.createTexture();
    if (!texture) throw Error('Reel allocation failed');
    bind(unit,texture,type);
    gl.texParameteri(type,gl.TEXTURE_MIN_FILTER,filter);
    gl.texParameteri(type,gl.TEXTURE_MAG_FILTER,filter===gl.NEAREST ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(type,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(type,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return texture;
  }
  // The shared scene has no depth attachment. Keep the moving silk
  // and its out-of-focus image separate from the full resolution reel.
  function layer(w,h,depth=false) {
    const texture=allocate(5,tex,gl.LINEAR);
    gl.texStorage2D(tex,1,gl.RGBA8,w,h);
    const fb=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,tex,texture,0);
    let z;
    if(depth) {
      z=allocate(6,tex,gl.NEAREST);
      gl.texStorage2D(tex,1,gl.DEPTH_COMPONENT24,w,h);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,tex,z,0);
    }
    if (!fb || gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) {
      gl.deleteTexture(texture);
      if (z) gl.deleteTexture(z);
      if (fb) gl.deleteFramebuffer(fb);
      throw Error('No silk surface');
    }
    return {texture,fb,z,w,h};
  }
  function release() {
    for (const a of [plate,soft]) if (a) {
      gl.deleteTexture(a.texture);
      if (a.z) gl.deleteTexture(a.z);
      gl.deleteFramebuffer(a.fb);
    }
    plate=soft=null;
  }
  function upload() {
    // WebKit can reuse the inline SVG's 1000-unit viewport inside the
    // 1800px texture. Rasterize at the full size before uploading so the
    // printed windows line up with the film and the shadow.
    const c=document.createElement('canvas');
    c.width=print[0].naturalWidth;
    c.height=print[0].naturalHeight;
    const g=c.getContext('2d');
    g.drawImage(print[0],0,0,c.width,c.height);
    stock=allocate(0);
    gl.texImage2D(tex,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);
    gl.generateMipmap(tex);
    // Keep the six slide borders separate even at the smallest mip level.
    photos=allocate(1,array);
    const w=960,h=720;
    c.width=w; c.height=h;
    gl.texStorage3D(array,10,gl.RGBA8,w,h,print.length-1);
    for (const [index,photo] of print.slice(1).entries()) {
      const s=Math.max(w/photo.width,h/photo.height);
      g.drawImage(photo,(w-photo.width*s)/2,(h-photo.height*s)/2,photo.width*s,photo.height*s);
      gl.texSubImage3D(array,0,0,0,index,w,h,1,gl.RGBA,gl.UNSIGNED_BYTE,c);
    }
    gl.generateMipmap(array);
    preview=allocate(2,tex,gl.LINEAR);
    gl.texStorage2D(tex,1,gl.RGBA8,320,320);
    previewFB=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,previewFB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,tex,preview,0);
    if (!previewFB || gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
      throw Error('No reel preview surface');
    markTexture=allocate(3,tex,gl.NEAREST);
    paths=allocate(4,tex,gl.NEAREST);
    lettering=allocate(5,tex,gl.NEAREST);
    die=allocate(6,tex,gl.LINEAR);
  }
  function draw(s, f, warm=false) {
    if (!ready()) return false;
    lastUse=f.now;
    const {vpW:w,vpH:h}=f;
    const {dial,strip,marks:points,phase:p,type}=s.opening;
    const fill=p<.095 && s.hover>=0 ? s.e : 0;
    try {
      if (!stock) upload();
      prepareType(type);
      if (samples && !uploaded) {
        bind(5,lettering);
        gl.texImage2D(tex,0,gl.RGBA32F,256,samples.length/1024,0,gl.RGBA,gl.FLOAT,samples);
        if (relief) {
          bind(6,die);
          gl.texImage2D(tex,0,gl.R8,relief.width,relief.height,0,gl.RED,gl.UNSIGNED_BYTE,relief.data);
        }
        uploaded=true;
      }
      if (points!==marks) {
        const count=points.length/4;
        if (!plan || plan.length!==points.length*2) plan=signatureTexture(count);
        if (marks?.length!==points.length) {
          bind(4,paths);
          gl.texImage2D(tex,0,gl.RGBA32F,count,2,0,gl.RGBA,gl.FLOAT,plan);
        }
        bind(3,markTexture);
        gl.texImage2D(tex,0,gl.RGBA32F,count,1,0,gl.RGBA,gl.FLOAT,points);
        marks=points;
      }
      if (fill>.001) {
        renderPane({region:[0,0,320,320],mode:7,crystal:[160,160,160],hover:s.hover,e:fill},previewFB,320,320);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.disable(gl.SCISSOR_TEST);
      gl.viewport(0,0,warm?1:gl.drawingBufferWidth,warm?1:gl.drawingBufferHeight);
      bind(0,stock); bind(1,photos,array); bind(2,preview); bind(3,markTexture); bind(4,paths);
      const {lens,aim,frame}=ribbonCamera(p,w,h,dial);
      const use = name => {
        const {p:shader,U}=programs[name];
        gl.useProgram(shader);
        gl.uniform1f(U.P,p);
        gl.uniform2f(U.uView,w,h);
        gl.uniform4fv(U.uLens,lens);
        gl.uniform4fv(U.uAim,aim);
        gl.uniform4fv(U.uFrame,frame);
        gl.uniform2f(U.uPixels,gl.drawingBufferWidth,gl.drawingBufferHeight);
        return U;
      };
      const U=use('pictureReel');
      gl.uniform1i(U.uFilm,1);
      gl.uniform4fv(U.uReel,reelView(p,w,h,dial));
      gl.uniform2f(U.uChoice,s.hover ?? -1,fill);
      gl.uniform1i(U.uStock,0);
      gl.uniform1i(U.uWindow,2);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      if (warm || (p>.061 && p<.424)) {
        const W=warm?1:gl.drawingBufferWidth,H=warm?1:gl.drawingBufferHeight;
        if (!plate || plate.w!==W || plate.h!==H) {
          release();
          plate=layer(W,H,true);
          soft=layer(Math.ceil(W/5),Math.ceil(H/5));
        }
        gl.disable(gl.BLEND);
        gl.bindFramebuffer(gl.FRAMEBUFFER,plate.fb);
        gl.clearBufferfv(gl.COLOR,0,[0,0,0,0]);
        gl.clearBufferfv(gl.DEPTH,0,[1]);
        gl.enable(gl.DEPTH_TEST);
        use('silk');
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(COLUMNS+1),6*ROWS);
        if (warm || (p>.128 && p<.36)) {
          gl.enable(gl.BLEND);
          gl.depthMask(false);
          use('yarn');
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(COLUMNS+1),12*(w<700?4:7));
          gl.depthMask(true);
          gl.disable(gl.BLEND);
        }
        gl.disable(gl.DEPTH_TEST);
        gl.bindFramebuffer(gl.FRAMEBUFFER,soft.fb);
        gl.viewport(0,0,soft.w,soft.h);
        bind(5,plate.texture);
        const B=use('defocus');
        gl.uniform1i(B.uPlate,5);
        gl.uniform2f(B.uPixels,soft.w,soft.h);
        gl.drawArrays(gl.TRIANGLES,0,3);
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        gl.viewport(0,0,W,H);
        gl.enable(gl.BLEND);
        bind(6,plate.z);bind(7,soft.texture);
        const C=use('proof');
        gl.uniform1i(C.uPlate,5);
        gl.uniform1i(C.uDepth,6);
        gl.uniform1i(C.uSoft,7);
        gl.drawArrays(gl.TRIANGLES,0,3);
      }
      if (p>.247 && p<.999) {
        const A=use('trace');
        gl.uniform1i(A.uPaths,4);
        gl.uniform1i(A.uMarks,3);
        gl.uniform4fv(A.uStrip,strip);
        for (let halo=p<.976?1:0; halo>=0; halo--) {
          gl.uniform1f(A.uHalo,halo);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(STEPS+1),points.length/4);
        }
        if(p<.98){
          const L=use('glints');
          gl.uniform1i(L.uPaths,4);
          gl.uniform1i(L.uMarks,3);
          gl.uniform4fv(L.uStrip,strip);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,points.length/4*(w<700?10:18));
        }
        if (type && uploaded && (warm || (p>.757 && p<.964))) {
          const [x,y,width,height]=type.box;
          if (relief && (warm || p>.845)) {
            bind(6,die);
            const F=use('giltType');
            gl.uniform1i(F.uDie,6);
            gl.uniform4f(F.uHeading,x,y+strip[1],width,height);
            gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
          }
          if (warm || !relief || p<.895) {
            bind(5,lettering);
            const T=use('letterpress');
            gl.uniform1i(T.uType,5);
            gl.uniform1i(T.uPaths,4);
            gl.uniform1f(T.uRelief,relief ? 1 : 0);
            gl.uniform4f(T.uHeading,x,y+strip[1],width,height);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,samples.length/4);
          }
        }
      }
      return true;
    } catch (error) {
      failed=true;
      console.warn('Falling back to the still reel.',error);
      dispose();
      queueMicrotask(notify);
      return false;
    } finally {
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.disable(gl.DEPTH_TEST);
      bind(7,null); bind(6,null); bind(5,null); bind(4,null); bind(3,null); bind(2,null); bind(1,null,array); bind(0,null);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.enable(gl.SCISSOR_TEST);
    }
  }
  function warm() {
    if (stock || !ready()) return;
    const f={vpW:32,vpH:24,now:performance.now()};
    const type=measureOpeningType(document.querySelector('#band-about-title a'));
    draw({opening:{phase:.6,dial:[16,12,5],strip:[1,1,30,2],type,marks:new Float32Array(224*4)}},f,true);
  }
  return {ready, unavailable, prepare, warm, draw, dispose, sweep(now) { if (stock && now-lastUse>4500) dispose(); }};
}
