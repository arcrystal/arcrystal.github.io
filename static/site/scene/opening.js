// The palace and its reflection share a depth buffer. Resolve the ripples
// from that image before adding the moving brass scales and the page.
import { VERTEX } from './glsl/index.js';
import { SKY, ARCADE_VS, ARCADE_FS } from './glsl/palace.js';
import { GROUND, FINISH } from './glsl/opening.js';
import { RULE_VS, RULE_FS, MARK_VS, MARK_FS } from './glsl/calendar.js';
import { PETAL_VS, PETAL_FS, HALO_VS, HALO_FS } from './glsl/rose.js';
import { palaceView } from './opening-plan.js';
import { palaceMesh } from './palace-mesh.js';

export const OPENING_JOBS = [
  { name: 'dusk', vs: VERTEX, fs: SKY },
  { name: 'arcade', vs: ARCADE_VS, fs: ARCADE_FS },
  { name: 'petal', vs: PETAL_VS, fs: PETAL_FS },
  { name: 'lantern', vs: HALO_VS, fs: HALO_FS },
  { name: 'palace', vs: VERTEX, fs: GROUND },
  { name: 'rule', vs: RULE_VS, fs: RULE_FS },
  { name: 'calendar', vs: MARK_VS, fs: MARK_FS },
  { name: 'palaceResolve', vs: VERTEX, fs: FINISH },
];

export function createOpening(gl, programs, renderPane) {
  let stage, court, mesh, rooms, dates, marks, failed = false, warmed = false, lastUse = 0;
  const ready = () => !failed && OPENING_JOBS.every(j => programs[j.name]);
  const bind = (unit, tex) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
  };
  function release(layer) {
    if (!layer) return;
    gl.deleteFramebuffer(layer.fb);
    gl.deleteTexture(layer.tex);
    if (layer.depth) gl.deleteRenderbuffer(layer.depth);
  }
  function build() {
    const {vertices,bay,sides,courtyard}=palaceMesh();
    const buffer=gl.createBuffer(), vao=gl.createVertexArray();
    if (!buffer || !vao) {
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(vao);
      throw Error('Unable to allocate the palace geometry');
    }
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
    for(let i=0;i<3;i++){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,null);
    gl.bindVertexArray(null);
    return {buffer,vao,bay,sides,courtyard};
  }
  function releaseTargets() {
    release(court);
    release(stage);
    release(rooms);
    if (dates) gl.deleteTexture(dates);
    court = stage = rooms = dates = marks = null;
  }
  function dispose() {
    if (mesh) { gl.deleteVertexArray(mesh.vao); gl.deleteBuffer(mesh.buffer); }
    mesh = null;
    releaseTargets();
  }
  function target(w, h, depth) {
    const fb = gl.createFramebuffer(), tex = gl.createTexture();
    const buffer = depth ? gl.createRenderbuffer() : null;
    const layer = { w, h, fb, tex, depth:buffer };
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    bind(0,tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
    if (buffer) {
      gl.bindRenderbuffer(gl.RENDERBUFFER,buffer);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,buffer);
      gl.bindRenderbuffer(gl.RENDERBUFFER,null);
    }
    if (!tex || !fb || (depth && !buffer) || gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      release(layer);
      throw Error('No drawing surface for the cover');
    }
    return layer;
  }
  function draw(s, f, warm = false) {
    if (!ready()) return false;
    lastUse = f.now;
    const {vpW:w,vpH:h,ptr} = f;
    const {dial,strip,marks:points,phase:p} = s.opening;
    const fill = p < .16 && s.hover >= 0 ? s.e : 0;
    const {eye,lens,radius} = palaceView(p,w,h);
    const d = Math.min(1.75,Math.sqrt(1790000 / (w*h))) * Math.max(.67,f.scale);
    const W = Math.max(1,Math.round(w*d)), H = Math.max(1,Math.round(h*d));
    function use(name) {
      const {p:shader,U} = programs[name];
      gl.useProgram(shader);
      if (U.uEye) gl.uniform4fv(U.uEye,eye);
      if (U.uLens) gl.uniform4fv(U.uLens,lens);
      if (U.uSun) gl.uniform1f(U.uSun,radius);
      if (U.uView) gl.uniform2f(U.uView,w,h);
      if (U.uPixels) gl.uniform2f(U.uPixels,W,H);
      if (U.uTime) gl.uniform1f(U.uTime,f.time);
      if (U.P) gl.uniform1f(U.P,p);
      if (U.uMarks) gl.uniform1i(U.uMarks,1);
      if (U.uStrip) gl.uniform4fv(U.uStrip,strip);
      return U;
    }
    try {
      if (!stage || stage.w !== W || stage.h !== H) {
        release(stage);
        release(court);
        stage = target(W,H,false);
        court = target(W,H,true);
      }
      if (!rooms) rooms = target(480,480,false);
      if (points !== marks) {
        if (!dates) dates = gl.createTexture();
        bind(1,dates);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,points.length / 4,1,0,gl.RGBA,gl.FLOAT,points);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
        marks = points;
      }
      if (fill > .001) {
        const r = Math.max(1,Math.min(dial[2],w*.49,h*.49));
        renderPane({region:[0,0,2*r,2*r],mode:7,crystal:[r,r,r],hover:s.hover,e:fill},rooms.fb,rooms.w,rooms.h);
      }
      gl.disable(gl.SCISSOR_TEST);
      gl.viewport(0,0,W,H);
      if(p>.302 && p<.893){
        if(!mesh)mesh=build();
        gl.bindFramebuffer(gl.FRAMEBUFFER,court.fb);
        use('dusk');
        gl.drawArrays(gl.TRIANGLES,0,3);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.clearDepth(1);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.bindVertexArray(mesh.vao);
        const A=use('arcade');
        gl.uniform1f(A.uBay,6.4);
        if(eye[2]<22.5)gl.drawArraysInstanced(gl.TRIANGLES,0,mesh.bay,8);
        if(eye[2]<20.2)gl.drawArraysInstanced(gl.TRIANGLES,mesh.bay,mesh.sides,6);
        gl.uniform1f(A.uBay,0);
        gl.drawArraysInstanced(gl.TRIANGLES,mesh.bay+mesh.sides,mesh.courtyard,2);
        gl.bindVertexArray(null);
        use('petal');
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,100,628);
        gl.depthMask(false);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE,gl.ONE);
        use('lantern');
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,1472);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,stage.fb);
      bind(0,rooms.tex);
      bind(1,dates);
      bind(2,court.tex);
      const U = use('palace');
      if(U.uDial) gl.uniform3fv(U.uDial,dial);
      if(U.uCursor) gl.uniform3f(U.uCursor,ptr.x,ptr.y,ptr.on);
      if(U.uFill) gl.uniform1f(U.uFill,fill);
      if(U.uRooms) gl.uniform1i(U.uRooms,0);
      gl.uniform1i(U.uCourt,2);
      gl.drawArrays(gl.TRIANGLES,0,3);
      if(p>.597 && p<.999){
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        use('rule');
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,962,2);
        use('calendar');
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,points.length/4);
        gl.disable(gl.BLEND);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,warm?1:gl.drawingBufferWidth,warm?1:gl.drawingBufferHeight);
      bind(0,stage.tex);
      const R=use('palaceResolve');
      gl.uniform2f(R.uCanvas,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.uniform1i(R.uLayer,0);
      gl.drawArrays(gl.TRIANGLES,0,3);
      return true;
    } catch(error) {
      failed = true;
      console.warn('Falling back to the still cover.',error);
      dispose();
      queueMicrotask(() => document.dispatchEvent(new Event('opening:ready')));
      return false;
    } finally {
      gl.bindVertexArray(null);
      bind(2,null); bind(1,null); bind(0,null);
      gl.depthMask(true);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.enable(gl.SCISSOR_TEST);
    }
  }
  function warm() {
    if (warmed || !ready()) return;
    warmed = true;
    const f = {vpW:32,vpH:24,ptr:{x:0,y:0,on:0},time:0,now:performance.now(),scale:1};
    draw({opening:{phase:.68,dial:[16,12,5],strip:[1,1,30,2],marks:new Float32Array(224*4)}},f,true);
    // Retain the uploaded stonework for first passage. Rebuilding it
    // precisely when the screen opens would cost a frame.
    releaseTargets();
  }
  return { ready, warm, draw, dispose, sweep(now){ if (stage && now-lastUse>4500) dispose(); } };
}
