// Best Fit. All five passes read one measured pane, camera and phase. Only
// the woven surface needs depth, so it owns a small temporary render target.
import { GROUND_VS, GROUND_FS, WIRE_VS, WIRE_FS, ROWS, RUN, WARP } from './glsl/fit-weave.js';
import { PANEL_VS, PRINT_FS, CITY_VS, CITY_FS, BEAD_VS, BEAD_FS } from './glsl/fit-print.js';
import { lens, params, cancellation, ridgePairs, descent, step } from './fit-plan.js';
import { bostonLines } from './boston-profile.js';
import {ink,plots,rgb} from './plot-palette.js';

export const OPENING_JOBS = [
  {name:'fitGround',vs:GROUND_VS,fs:GROUND_FS},
  {name:'fitWire',vs:WIRE_VS,fs:WIRE_FS},
  {name:'fitPrint',vs:PANEL_VS,fs:PRINT_FS},
  {name:'fitCity',vs:CITY_VS,fs:CITY_FS},
  {name:'fitBead',vs:BEAD_VS,fs:BEAD_FS},
];
const defects=[false,true].map(v=>new Float32Array(ridgePairs(v).flat()));
export function createOpening(gl,programs) {
  let lastUse=0,failed=false,warmed=false,route,skyline,target;
  const ready=()=>!failed&&OPENING_JOBS.every(j=>programs[j.name]);
  const unavailable=()=>failed||OPENING_JOBS.some(j=>programs[j.name]===null);
  const tex=gl.TEXTURE_2D,fb=gl.FRAMEBUFFER,rb=gl.RENDERBUFFER;
  function upload(unit,format,w,h,layout,data){
    const map=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(tex,map);
    gl.texImage2D(tex,0,format,w,h,0,layout,gl.FLOAT,new Float32Array(data));
    gl.texParameteri(tex,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(tex,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    return map;
  }
  function release(){
    if(!target)return;
    gl.deleteRenderbuffer(target.color);
    gl.deleteRenderbuffer(target.depth);
    gl.deleteFramebuffer(target.buffer);
    target=null;
  }
  function layers(w,h){
    if(target?.w===w&&target.h===h){ gl.bindFramebuffer(fb,target.buffer);return; }
    release();
    target={w,h,buffer:gl.createFramebuffer()};
    gl.bindFramebuffer(fb,target.buffer);
    for(const [name,format,slot] of [['color',gl.RGBA8,gl.COLOR_ATTACHMENT0],['depth',gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT]]){
      target[name]=gl.createRenderbuffer();
      gl.bindRenderbuffer(rb,target[name]);
      gl.renderbufferStorage(rb,format,w,h);
      gl.framebufferRenderbuffer(fb,slot,rb,target[name]);
    }
    gl.bindRenderbuffer(rb,null);
    if(!target.buffer||gl.checkFramebufferStatus(fb)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Opening depth unavailable');
  }
  function dispose(){
    release();
    if(route)gl.deleteTexture(route);
    if(skyline)gl.deleteTexture(skyline);
    route=skyline=null;
  }
  function draw(state,f,warm=false){
    if(!ready())return false;
    const {vpW:w,vpH:h}=f, {phase:t,rail,frame}=state.opening;
    const W=gl.drawingBufferWidth,H=gl.drawingBufferHeight,night=f.night||0;
    const camera=lens(t,w,h,frame),c=params(t),pairs=defects[+(w<700)];
    lastUse=f.now;
    const use=(name,layer=0)=>{
      const {p,U}=programs[name];
      gl.useProgram(p);
      gl.uniform2f(U.size,w,h);
      gl.uniform4fv(U.frame,frame);gl.uniform4fv(U.rail,rail);
      gl.uniform1f(U.t,t); gl.uniform1f(U.night,night);
      gl.uniform4fv(U.center,camera.center);gl.uniform4fv(U.lens,camera.lens);
      gl.uniform4fv(U.view,camera.view);gl.uniform3fv(U.bead,camera.bead);gl.uniform3fv(U.coeff,c);
      gl.uniform1i(U.layer,layer);
      gl.uniform1i(U.route,0);gl.uniform1i(U.skyline,1);
      if(U.pairs) {
        gl.uniform4fv(U.pairs,pairs);gl.uniform1i(U.count,pairs.length/4);
        gl.uniform1f(U.fork,cancellation(t));gl.uniform2f(U.units,w/W,h/H);
      }
    };
    try {
      if(!route){
        route=upload(0,gl.RG32F,257,1,gl.RG,descent().flat());
        skyline=upload(1,gl.R32F,501,61,gl.RED,bostonLines().flat());
      }
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(tex,route);
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(tex,skyline);
      gl.disable(gl.SCISSOR_TEST);gl.disable(gl.BLEND);
      gl.viewport(0,0,warm?1:W,warm?1:H);
      gl.bindFramebuffer(fb,null);
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      if(t<.63){
        layers(W,H);
        const dye=step(.059,.165,t);
        const bg=rgb(night?ink.deep:ink.teal);
        gl.clearColor(...rgb(plots.about[3]).map((x,i)=>x+(bg[i]-x)*dye),1);
        gl.enable(gl.DEPTH_TEST);gl.depthMask(true);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        for(let i=0;i<=(t>.39&&t<.52?1:0);i++){
          use('fitGround',i);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,(ROWS+1)*2,ROWS);
          if(t<.6){
            gl.enable(gl.BLEND);gl.depthMask(false);
            use('fitWire',i);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,(RUN+1)*2,WARP*2+1);
            if(t>.156&&t<.359) {
              gl.uniform1i(programs.fitWire.U.pins,1);
              gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,13);
              gl.uniform1i(programs.fitWire.U.pins,0);
            }
          }
        }
        gl.disable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
        if(!warm)gl.blitFramebuffer(0,0,W,H,0,0,W,H,gl.COLOR_BUFFER_BIT,gl.NEAREST);
        gl.bindFramebuffer(fb,null);
      }
      if(t>=.63||warm){
        use('fitPrint');gl.drawArrays(gl.TRIANGLES,0,3);
        if(t>.758&&t<.912||warm){
          gl.enable(gl.BLEND);use('fitCity');
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,1002,61);
        }
      }
      gl.enable(gl.BLEND);use('fitBead');gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      return true;
    } catch(error) {
      if(!gl.isContextLost())console.warn('Opening unavailable',error);
      failed=true;dispose();
      queueMicrotask(()=>document.dispatchEvent(new Event('opening:ready')));
      return false;
    } finally {
      gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.depthMask(true);
      gl.bindFramebuffer(fb,null);gl.clearColor(0,0,0,0);
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(tex,null);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(tex,null);
      gl.viewport(0,0,W,H);gl.enable(gl.SCISSOR_TEST);
    }
  }
  function warm(){
    if(ready()&&!warmed)warmed=draw({opening:{phase:.45,frame:[0,0,180,120],rail:[0,0,32,24]}},{now:performance.now(),vpW:32,vpH:24},true);
  }
  return {ready,unavailable,prepare(){},warm,draw,dispose,sweep(now){ if(route&&now-lastUse>4500)dispose(); }};
}
