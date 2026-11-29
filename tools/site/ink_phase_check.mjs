#!/usr/bin/env node
// Frozen material: changing constitutive phase must preserve support and
// optical depth. Its color response must be continuous and independent of P.
import {launch} from './cdp.mjs';
const browser=await launch({preset:'gpu'});
try{
 const page=await browser.newPage({width:640,height:480});await page.goto('http://127.0.0.1:8100/static/site/scene/glsl/ink-fluid-material.js');
 const r=await page.eval(async()=>{
  const {INK_FLUID_MATERIAL}=await import('/static/site/scene/glsl/ink-fluid-material.js');
  const gl=document.createElement('canvas').getContext('webgl2');if(!gl?.getExtension('EXT_color_buffer_float'))return {error:'No float target'};
  const vs='#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0,1);}';
  const fs='#version 300 es\nprecision highp float;uniform highp sampler2DArray uD,uA;uniform float uP;out vec4 o;\n'+INK_FLUID_MATERIAL+'\nvoid main(){o=inkLayersLight(uD,uA,gl_FragCoord.xy/64.,6,uP);}';
  const shader=(k,s)=>{const a=gl.createShader(k);gl.shaderSource(a,s);gl.compileShader(a);if(!gl.getShaderParameter(a,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(a));return a;};
  const p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,vs));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const N=64,L=6,d=new Float32Array(N*N*L*2),a=new Float32Array(N*N*L*4);
  for(let z=0;z<L;z++)for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const i=x+N*(y+N*z),X=x/N,Y=y/N;
   d[2*i]=Math.exp(-((X-.38)**2+(Y-.52)**2)/.017)*(z===1||z===4?1.1:.03);
   d[2*i+1]=Math.exp(-((X-.65)**2+(Y-.43)**2)/.009)*(z===2||z===5?.7:.01);
   a.set([X,Y,(z+.5)/L,0],4*i);
  }
  function array(unit,fmt,channels,data){const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D_ARRAY,t);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,fmt,N,N,L);gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,0,N,N,L,channels,gl.FLOAT,data);for(const [p,v]of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D_ARRAY,p,v);return t;}
  array(0,gl.RG16F,gl.RG,d);const attrs=array(1,gl.RGBA16F,gl.RGBA,a);
  const out=gl.createTexture();gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,out);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,N,N);const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,out,0);gl.viewport(0,0,N,N);gl.useProgram(p);gl.uniform1i(gl.getUniformLocation(p,'uD'),0);gl.uniform1i(gl.getUniformLocation(p,'uA'),1);
  const uP=gl.getUniformLocation(p,'uP');
  function draw(P=.75){gl.uniform1f(uP,P);gl.drawArrays(gl.TRIANGLES,0,3);const r=new Float32Array(N*N*4);gl.readPixels(0,0,N,N,gl.RGBA,gl.FLOAT,r);return r;}
  const first=draw(),samples=[];let last=first,maxAlphaError=0,maxColorStep=0,supportMismatch=0;
  for(let j=1;j<=40;j++){
   for(let i=3;i<a.length;i+=4)a[i]=j/40;
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D_ARRAY,attrs);gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,0,N,N,L,gl.RGBA,gl.FLOAT,a);
   const r=draw();let alpha=0;
   for(let i=0;i<r.length;i+=4){maxAlphaError=Math.max(maxAlphaError,Math.abs(r[i+3]-first[i+3]));supportMismatch+=Number((r[i+3]>.01)!=(first[i+3]>.01));alpha+=r[i+3];for(let c=0;c<3;c++)maxColorStep=Math.max(maxColorStep,Math.abs(r[i+c]-last[i+c]));}
   samples.push({phase:j/40,alpha});last=r;
  }
  const q=draw(.13),s=draw(1.14);let clockError=0;for(let i=0;i<q.length;i++)clockError=Math.max(clockError,Math.abs(q[i]-s[i]));
  return {phases:samples.length,maxAlphaError,supportMismatch,maxColorStep,clockError,glError:gl.getError()};
 });
 console.log(JSON.stringify(r,null,2));if(r.error||r.glError||r.maxAlphaError>1e-5||r.supportMismatch||r.maxColorStep>.03||r.clockError>1e-6)process.exitCode=1;
}finally{await browser.close();}
process.exit(process.exitCode??0);
