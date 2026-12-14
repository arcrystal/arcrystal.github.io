// Six views. The static print and live reel share their artwork and all
// six negatives. Only mount the moving version when both are available.
import { VERTEX } from './glsl/index.js';
import { PRINT } from './glsl/opening.js';
import { ALPINE } from './glsl/opening-lake.js';
import { RIDGE_VS, RIDGE_FS, SPRAY_VS, SPRAY_FS } from './glsl/opening-ridges.js';
import { fingerprintPlan } from './fingerprint-plan.js';
import { lakeCamera, reelView } from './opening-plan.js';

const STEPS=64;
export const OPENING_JOBS = [
  { name:'pictureReel', vs:VERTEX, fs:PRINT },
  { name:'alpine', vs:VERTEX, fs:ALPINE },
  { name:'ridges', vs:RIDGE_VS, fs:RIDGE_FS },
  { name:'spray', vs:SPRAY_VS, fs:SPRAY_FS },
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
  let stock, photos, dates, marks, preview, previewFB, paths, plan, hills;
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
  function dispose() {
    for (const tex of [stock, photos, dates, preview, paths, hills]) if (tex) gl.deleteTexture(tex);
    if (previewFB) gl.deleteFramebuffer(previewFB);
    stock = photos = dates = marks = preview = previewFB = paths = hills = null;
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
  function upload() {
    stock=allocate(0);
    gl.texImage2D(tex,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,print[0]);
    gl.generateMipmap(tex);
    // Keep the six slide borders separate even at the smallest mip level.
    photos=allocate(1,array);
    const w=960,h=720, c=document.createElement('canvas');
    c.width=w; c.height=h;
    const g=c.getContext('2d',{alpha:false});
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
    const width=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),4096);
    hills=allocate(5,tex,gl.LINEAR);
    gl.texStorage2D(tex,1,gl.RGBA8,width,1);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,tex,hills,0);
    if (!previewFB || gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
      throw Error('No mountain profile surface');
    gl.disable(gl.SCISSOR_TEST);
    gl.viewport(0,0,width,1);
    gl.useProgram(programs.alpine.p);
    gl.uniform1f(programs.alpine.U.uWidth,width);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.enable(gl.SCISSOR_TEST);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,tex,preview,0);
    if (!previewFB || gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
      throw Error('No reel preview surface');
    dates=allocate(3,tex,gl.NEAREST);
    paths=allocate(4,tex,gl.NEAREST);
  }
  function draw(s, f, warm=false) {
    if (!ready()) return false;
    lastUse=f.now;
    const {vpW:w,vpH:h}=f;
    const {dial,strip,marks:points,phase:p}=s.opening;
    const fill=p<.095 && s.hover>=0 ? s.e : 0;
    try {
      if (!stock) upload();
      if (points!==marks) {
        const count=points.length/4;
        if (!plan || plan.length!==points.length*(STEPS+1)) plan=fingerprintPlan(count,STEPS);
        if (marks?.length!==points.length) {
          bind(4,paths);
          gl.texImage2D(tex,0,gl.RGBA32F,STEPS+1,count,0,gl.RGBA,gl.FLOAT,plan);
        }
        bind(3,dates);
        gl.texImage2D(tex,0,gl.RGBA32F,count,1,0,gl.RGBA,gl.FLOAT,points);
        marks=points;
      }
      if (fill>.001) {
        renderPane({region:[0,0,320,320],mode:7,crystal:[160,160,160],hover:s.hover,e:fill},previewFB,320,320);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.disable(gl.SCISSOR_TEST);
      gl.viewport(0,0,warm?1:gl.drawingBufferWidth,warm?1:gl.drawingBufferHeight);
      bind(0,stock); bind(1,photos,array); bind(2,preview); bind(3,dates); bind(4,paths);
      bind(5,hills);
      const {lens,aim}=lakeCamera(p,w,h);
      const use = name => {
        const {p:shader,U}=programs[name];
        gl.useProgram(shader);
        gl.uniform1f(U.P,p);
        gl.uniform2f(U.uView,w,h);
        gl.uniform4fv(U.uLens,lens);
        gl.uniform4fv(U.uAim,aim);
        gl.uniform2f(U.uPixels,gl.drawingBufferWidth,gl.drawingBufferHeight);
        return U;
      };
      const U=use('pictureReel');
      gl.uniform1i(U.uFilm,1);
      gl.uniform4fv(U.uReel,reelView(p,w,h,dial));
      gl.uniform2f(U.uChoice,s.hover ?? -1,fill);
      gl.uniform1i(U.uStock,0);
      gl.uniform1i(U.uWindow,2);
      gl.uniform1i(U.uHills,5);
      gl.drawArrays(gl.TRIANGLES,0,3);
      if (p>.408 && p<.999) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        const V=use('ridges');
        gl.uniform1i(V.uMarks,3);
        gl.uniform1i(V.uPaths,4);
        gl.uniform4fv(V.uStrip,strip);
        if (p<.94) {
          gl.uniform1f(V.uHalo,1);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(STEPS+1),points.length/4);
        }
        gl.uniform1f(V.uHalo,0);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(STEPS+1),points.length/4);
        if (p<.738) {
          use('spray');
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,w<700?1800:3600);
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
      bind(5,null); bind(4,null); bind(3,null); bind(2,null); bind(1,null,array); bind(0,null);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.enable(gl.SCISSOR_TEST);
    }
  }
  function warm() {
    if (stock || !ready()) return;
    const f={vpW:32,vpH:24,now:performance.now()};
    draw({opening:{phase:.6,dial:[16,12,5],strip:[1,1,30,2],marks:new Float32Array(224*4)}},f,true);
  }
  return {ready, prepare, warm, draw, dispose, sweep(now) { if (stock && now-lastUse>4500) dispose(); }};
}
