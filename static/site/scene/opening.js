// One mesh from the printed graph to the Boston skyline.
import {PANEL_VS,PLOT_FS} from './glsl/critical-angle.js';
import {cueTime,cuePhase} from './opening-plan.js';
import {facades,columns,sheetStrips,foldPose,foldTime,ballRotation,ballTrace,rulesEnd,ballEnd} from './fold-plan.js';
import {PLOT_VS,SKY_FS,FOLD_VS,FOLD_FS} from './glsl/fold.js';
import {CHARLES_FS} from './glsl/charles.js';
import {compilePrograms} from './programs.js';
import {ink,rgb} from './plot-palette.js';

export const OPENING_JOBS = [
  {name:'dawn',vs:PANEL_VS,fs:SKY_FS},
  {name:'fold',vs:FOLD_VS,fs:FOLD_FS},
  {name:'plot',vs:PLOT_VS,fs:PLOT_FS},
  {name:'charles',vs:PANEL_VS,fs:CHARLES_FS},
];

export function openingPipelines(){
  return OPENING_JOBS.map(job=>({...job,depth:job.name==='charles'?0:24,
    blend:job.name==='plot'?'over':'opaque'}));
}

// The canvas is discardable between presentations. Even a one-pixel
// draw there can replace the entire frame while the scroll is at rest.
// Share this colour-only destination across the background pipelines.
export function createWarmupTarget(gl) {
  const buffer=gl.createFramebuffer(),color=gl.createRenderbuffer();
  function dispose(){
    if(color)gl.deleteRenderbuffer(color);
    if(buffer)gl.deleteFramebuffer(buffer);
  }
  if(!buffer||!color){dispose();return null;}
  gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
  gl.bindRenderbuffer(gl.RENDERBUFFER,color);
  gl.renderbufferStorage(gl.RENDERBUFFER,gl.RGBA8,1,1);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,color);
  const ready=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
  gl.bindRenderbuffer(gl.RENDERBUFFER,null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  if(!ready){dispose();return null;}
  return {buffer,dispose};
}

// The cover has no dependency on the scene shader or the later chapters.
// Keep the same renderer and its depth buffer after full scene startup.
export function prepareOpening(gl) {
  const programs = {};
  const opening = createOpening(gl, programs);
  const stop = compilePrograms(gl, OPENING_JOBS, (name, prog) => {
    programs[name] = prog;
    if (!prog || opening.ready()) {
      if (document.body.dataset.page === 'home') opening.warm();
      queueMicrotask(() => document.dispatchEvent(new Event('opening:ready')));
    }
  }, { urgent: true });
  return { ...opening, dispose() { stop(); opening.dispose(); } };
}

const stock=[rgb(ink.day),rgb(ink.night)];
export function createOpening(gl,programs) {
  let lastUse=0,failed=false,warmed=false,target,mesh,output=null;
  const ready=()=>!failed&&OPENING_JOBS.every(j=>programs[j.name]);
  const unavailable=()=>failed||OPENING_JOBS.some(j=>programs[j.name]===null);
  const fb=gl.FRAMEBUFFER,rb=gl.RENDERBUFFER,tex=gl.TEXTURE_2D;
  function dispose(){
    if(mesh){
      gl.deleteVertexArray(mesh.vao);
      gl.deleteBuffer(mesh.vertices);
      mesh=null;
    }
    releaseLayers();
  }
  function releaseLayers(){
    if(!target)return;
    gl.deleteTexture(target.color);
    gl.deleteRenderbuffer(target.depth);
    gl.deleteFramebuffer(target.buffer);
    target=null;
  }
  // Independent depth attachment. Leave the site's shared framebuffer
  // depth-free and give it the single closest reflection per pixel.
  function layers(w,h){
    if(target?.w===w&&target.h===h){gl.bindFramebuffer(fb,target.buffer);return;}
    releaseLayers();
    target={w,h,buffer:gl.createFramebuffer()};
    if(!target.buffer)throw Error('Opening framebuffer unavailable');
    gl.bindFramebuffer(fb,target.buffer);
    target.color=gl.createTexture();
    target.depth=gl.createRenderbuffer();
    if(!target.color||!target.depth)throw Error('Opening attachment unavailable');
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(tex,target.color);
    gl.texStorage2D(tex,1,gl.RGBA8,w,h);
    gl.texParameteri(tex,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(tex,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(tex,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(tex,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(fb,gl.COLOR_ATTACHMENT0,tex,target.color,0);
    gl.bindTexture(tex,null);
    gl.bindRenderbuffer(rb,target.depth);
    gl.renderbufferStorage(rb,gl.DEPTH_COMPONENT24,w,h);
    gl.framebufferRenderbuffer(fb,gl.DEPTH_ATTACHMENT,rb,target.depth);
    gl.bindRenderbuffer(rb,null);
    if(gl.checkFramebufferStatus(fb)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Opening depth unavailable');
  }
  function bindGrid(){
    if(mesh){gl.bindVertexArray(mesh.vao);return;}
    const data=facades();
    mesh={vao:gl.createVertexArray(),vertices:gl.createBuffer()};
    if(!mesh.vao||!mesh.vertices)throw Error('Opening geometry unavailable');
    gl.bindVertexArray(mesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.vertices);
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    for(let i=0;i<2;i++){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,null);
  }
  const trace=new Float32Array(12);
  function draw(state,f,warm=false){
    if(!ready())return false;
    const {vpW,vpH}=f, night=f.night||0;
    const {phase,frame,paper,box=[0,0,vpW,vpH],beam,lines,trainShift=0}=state.opening;
    const seconds=foldTime(cueTime(phase));
    const [,,w,h]=box, pose=foldPose(seconds,w/h);
    const W=gl.drawingBufferWidth,H=gl.drawingBufferHeight;
    lastUse=f.now;
    function use(name){
      const {p,U}=programs[name];
      gl.useProgram(p);
      gl.uniform2f(U.size,w,h);
      gl.uniform1f(U.seconds,seconds);
      gl.uniform1f(U.night,night);
      gl.uniform4fv(U.frame,frame);
      if(U.profile)gl.uniform4fv(U.profile,pose.profile);
      if(U.bendAxis)gl.uniform2fv(U.bendAxis,pose.bendAxis);
      if(U.bead)gl.uniform2fv(U.bead,pose.bead);
      for(const k of ['eye','forward','right','up'])gl.uniform3fv(U[k],pose[k]);
      for(const k of ['focal','phone','load','fan','ridge','bloom','shore','river','rise'])gl.uniform1f(U[k],pose[k]);
      return U;
    }
    try {
      gl.disable(gl.SCISSOR_TEST);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
      gl.viewport(0,0,warm?1:W,warm?1:H);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(tex,null);
      layers(warm?1:W,warm?1:H);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      use('dawn');
      gl.drawArrays(gl.TRIANGLES,0,3);
      const grid=use('fold');
      gl.uniform1f(grid.projectShadow,0);
      if(ballTrace(seconds,trace))gl.uniform4fv(grid.contacts,trace);
      bindGrid();
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LESS);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,warm?4:2*columns,warm?1:sheetStrips(seconds));
      if(warm||pose.shore===1){
        gl.uniform1f(grid.projectShadow,1);
        gl.colorMask(false,false,false,true);
        try { gl.drawArrays(gl.TRIANGLE_STRIP,0,warm?4:columns*2); }
        finally { gl.colorMask(true,true,true,true); }
      }
      gl.bindVertexArray(null);
      if(warm||seconds<ballEnd){
        gl.depthMask(false);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        const plot=use('plot');
        gl.uniform4fv(plot.attitude,ballRotation(seconds));
        if(seconds<rulesEnd)gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,74,40);
        else gl.drawArrays(gl.TRIANGLE_STRIP,74,4);
        gl.disable(gl.BLEND);
      }
      gl.disable(gl.DEPTH_TEST);
      if(!warm && seconds<8.5){
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,output);
        gl.blitFramebuffer(0,0,W,H,0,0,W,H,gl.COLOR_BUFFER_BIT,gl.NEAREST);
      }else{
        gl.bindFramebuffer(fb,output);
        const U=use('charles');
        gl.bindTexture(tex,target.color);
        gl.uniform1i(U.scene,0);
        gl.uniform1f(U.trainShift,trainShift);
        gl.uniform3fv(U.paper,paper||stock[+!!night]);
        gl.uniform4f(U.windowPx,box[0],box[1],vpW,vpH);
        gl.uniform4fv(U.beam,beam||[0,0,0,0]);
        if(lines)gl.uniform4fv(U.lines,lines);
        gl.drawArrays(gl.TRIANGLES,0,3);
        gl.bindTexture(tex,null);
      }
      return true;
    } catch(error) {
      if(!gl.isContextLost())console.warn('Opening unavailable',error);
      gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,null);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(tex,null);
      failed=true;dispose();
      queueMicrotask(()=>document.dispatchEvent(new Event('opening:ready')));
      return false;
    } finally {
      gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.depthMask(true);
      gl.bindFramebuffer(fb,null);gl.clearColor(0,0,0,0);
      gl.viewport(0,0,W,H);gl.enable(gl.SCISSOR_TEST);
    }
  }
  function warm(scratch){
    // A seek can win the race to first paint. Keep its full-size layers.
    if(warmed||target||!ready())return;
    const destination=scratch??createWarmupTarget(gl);
    if(!destination)return;
    output=destination.buffer;
    try {
      warmed=draw({opening:{phase:cuePhase(7.49),frame:[0,0,180,120]}},{now:performance.now(),vpW:32,vpH:24},true);
    } finally {
      output=null;
      if(!scratch)destination.dispose();
    }
  }
  return {ready,unavailable,warm,draw,dispose,sweep(now){if(target&&now-lastUse>4500)dispose();}};
}
