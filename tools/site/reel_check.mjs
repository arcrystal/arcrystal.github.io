#!/usr/bin/env node
// Probe the real opening and darkroom shaders on the GPU. Read back the
// six shared hems before rasterization and project the selected sky cores
// back into the source photograph. Needs tools/site/serve.mjs.
import {parseArgs} from 'node:util';
import {launch} from './cdp.mjs';
import {CLOCK,openHome,sleep,decode,frameDiff} from './lens-common.mjs';

const {values:{base}}=parseArgs({options:{base:{type:'string',default:'http://127.0.0.1:8100'}}});
const browser=await launch({preset:'gpu'});
try{
  const page=await browser.newPage({width:1440,height:900});
  const url=new URL('/reel-check',base).href;
  await page.intercept(url,()=>({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><canvas></canvas>'}));
  await page.goto(url);
  const result=await page.eval(async()=>{
    const scene='/static/site/scene/';
    const [{STUDIO},{BASE},{readStars},{siderealMotion},{ribbonCamera},{COLUMNS}]=await Promise.all([
      'glsl/opening-flight.js','glsl/sidereal.js','star-field.js','sidereal-motion.js',
      'opening-plan.js','glsl/opening-silk.js',
    ].map(src=>import(scene+src)));
    const photo=new Image();
    photo.src=scene+'data/atacama.jpg';
    await photo.decode();
    const points=readStars(photo);
    const gl=document.querySelector('canvas').getContext('webgl2');
    // Read geometry before perspective division, with rasterization off.
    function probe(src,count,uniforms={}){
      const p=gl.createProgram();
      for(const [type,text] of [[gl.VERTEX_SHADER,src],[gl.FRAGMENT_SHADER,
        '#version 300 es\nprecision highp float;out vec4 c;void main(){c=vec4(0.);}']]){
        const sh=gl.createShader(type);
        gl.shaderSource(sh,text);gl.compileShader(sh);
        if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
        gl.attachShader(p,sh);
      }
      gl.transformFeedbackVaryings(p,['testPoint'],gl.INTERLEAVED_ATTRIBS);
      gl.linkProgram(p);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
      gl.useProgram(p);
      for(const [key,x] of Object.entries(uniforms))gl['uniform'+x.length+'fv'](gl.getUniformLocation(p,key),x);
      const out=new Float32Array(count*4);
      const buffer=gl.createBuffer();
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,buffer);
      gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,out.byteLength,gl.STREAM_READ);
      gl.enable(gl.RASTERIZER_DISCARD);
      gl.beginTransformFeedback(gl.POINTS);gl.drawArrays(gl.POINTS,0,count);gl.endTransformFeedback();
      gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,out);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(p);
      if(gl.getError()||!out.every(Number.isFinite))throw Error('Invalid geometry');
      return Array.from({length:count},(_,i)=>out.subarray(4*i,4*i+4));
    }

    // Each pair of hems arrives at its own time. Measure in the pen's
    // local frame so a moving nib cannot mask a slip around the shaft.
    const silk=probe(STUDIO.replace('uniform float P;','float P;')+`
      out vec4 testPoint;
      // Calibrate against the current projection, including the move
      // from the perspective camera into the writing plane. In this
      // straight-on test view depth depends only on z. At fixed depth
      // the section is affine in y, even part way through the handoff.
      vec3 station(float x,float y,float z){
        return handoff(camera(vec3(x,y,z)),shaftPosition(x),vec2(y,z));
      }
      vec3 local(float x,vec3 v){
        float z0=station(x,0.,0.).z;
        float z=(v.z-z0)/(station(x,0.,1.).z-z0);
        vec3 base=station(x,0.,z),dy=station(x,1.,z)-base;
        float y=dot(v-base,dy)/dot(dy,dy);
        return vec3(distance(v,base+y*dy),y,z);
      }
      void main(){
        int i=gl_VertexID;
        float x=float(i/6)/60.-3.;
        float k=float(i%6);
        float time=contact(x);
        vec2 air=vec2(.14,-.08);
        P=time;
        vec3 a=silkSurface(x,k,.5,air);
        vec3 b=silkSurface(x,mod(k+1.,6.),-.5,-air);
        vec3 lock=local(x,a);
        P=time+.024;
        vec3 still=local(x,silkSurface(x,k,.5,air));
        P=time-.0001;
        vec3 incoming=local(x,silkSurface(x,k,.5,air));
        testPoint=vec4(time,distance(a,b),distance(lock,still),distance(incoming,lock));
        gl_Position=vec4(0.,0.,0.,1.);
      }`,361*6,{uLens:[2.3,4.5,1,0],uFrame:[0,0,1,0],uPen:[-.36,.14,0,0]});
    const peak=j=>Math.max(...silk.map(a=>a[j]));
    if(silk.some(([time],i)=>i>=6&&time<=silk[i-6][0]))throw Error('Contact stalled or reversed');

    // The camera travels through the gap between gold and ivory.
    // Probe the actual lips in eye space on the way in and out. Undo
    // the bank to check the eye stays between the two edges.
    let clearance=Infinity;
    for(const [w,h] of [[390,844],[1440,900]])for(const phase of [.191,.197,.202,.211,.24,.26,.271,.276,.281,.284]){
      const {lens,aim,frame}=ribbonCamera(phase,w,h,[.5*w,.24*h,200]);
      const lips=probe(STUDIO+`
        out vec4 testPoint;
        void main(){
          float x=float(gl_VertexID)*6./${COLUMNS}.-3.;
          vec3 gold=silkSurface(x,2.,.5,vec2(0.));
          vec3 ivory=silkSurface(x,3.,-.5,vec2(0.));
          testPoint=vec4(length(gold),length(ivory),
            (rot(-uAim.w)*gold.xy).y,(rot(-uAim.w)*ivory.xy).y);
          gl_Position=vec4(0.,0.,0.,1.);
        }`,COLUMNS+1,{P:[phase],uLens:lens,uAim:aim,uFrame:frame,uView:[w,h]});
      for (const k of [0,1]) {
        const closest=lips.reduce((a,b)=>a[k]<b[k]?a:b);
        clearance=Math.min(clearance,closest[k]);
        if(closest[k]<.09 || (k===0?closest[2]>=0:closest[3]<=0))
          throw Error('Silk hit the camera at '+w+'×'+h+' phase '+phase+' edge '+k);
      }
    }

    // Compare against an independent decode of the real image, and
    // check each light still fits within the closing aperture at .355.
    const {RIBBON_VS}=await import(scene+'glsl/reel.js');
    const {ROOM}=await import(scene+'glsl/reflex.js');
    const stock=RIBBON_VS.slice(0,RIBBON_VS.indexOf('void main()'));
    let mismatch=0,drift=0,offset=0,rotation=0;
    for(const size of [[390,844],[1440,900],[900,390]]){
      // The iris turns but the sky should never turn with it. Follow
      // the long diagonal of the group throughout the change of focus.
      for(const phase of [.19,.225,.252,.276,.291,.313,.335,.355]){
        const frame=siderealMotion(phase,size[0]/size[1]);
        const [a,b]=probe(BASE+`
          out vec4 testPoint;
          void main(){
            vec2 uv=guide[gl_VertexID+1];
            vec2 q=starPosition(uv)+skyCenter();
            testPoint=vec4(q,uv*vec2(1.,-.75));
            gl_Position=vec4(0.,0.,0.,1.);
          }`,2,{clock:[phase],uPixels:size,uSky:frame.sky});
        const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
        const reference=Math.atan2(b[3]-a[3],b[2]-a[2]);
        rotation=Math.max(rotation,Math.abs(angle-reference));
      }
      const x=.355,{sky,lens}=siderealMotion(x,size[0]/size[1]);
      const stars=probe(BASE+`
        out vec4 testPoint;
        void main(){
          vec2 uv=guide[gl_VertexID];
          vec2 q=starPosition(uv)+skyCenter();
          testPoint=vec4(uv,distance(uv,skyUV(q)),length(q)/uLens.x);
          gl_Position=vec4(0.,0.,0.,1.);
        }`,4,{clock:[x],uPixels:size,uSky:sky,uLens:lens});
      const used=new Set();
      for(const [u,v,err,r] of stars){
        let d=Infinity,peakIndex;
        for(let i=0;i<points.length;i+=3){
          const dist=Math.hypot((u-points[i])*photo.naturalWidth,(v-points[i+1])*photo.naturalHeight);
          if(dist<d){d=dist;peakIndex=i;}
        }
        if(used.has(peakIndex))throw Error('Two guides target the same star');
        used.add(peakIndex);
        mismatch=Math.max(mismatch,d);drift=Math.max(drift,err);offset=Math.max(offset,r);
      }

      // Follow the same material points through the new shot. The
      // silver exposure must develop real depth, keep the leading star
      // in sight and join the moving reel without a positional cut.
      for(const phase of [.38,.416,.443,.464,.49,.518,.542,.566,.594]){
        const frame=siderealMotion(phase,size[0]/size[1]);
        const samples=probe(stock+`
          out vec4 testPoint;
          void main(){
            vec2 uv=gl_VertexID==0?guide[0]:vec2(float(gl_VertexID-1)/8.,.5);
            float s=firstPitch()*(.5+hand(0.)*(uv.x-.5)*.939);
            float v=(.5-uv.y)*.634*hand(0.);
            vec3 end=stock(s,v);
            vec3 p=throughGate(s,v,end);
            testPoint=vec4(p.xy/screen(),p.z,distance(p,end));
            gl_Position=vec4(0.,0.,0.,1.);
          }`,10,{clock:[phase],uPixels:size,uSky:frame.sky,uLens:frame.lens,uGate:frame.gate});
        const [[x,y],...row]=samples;
        if(Math.max(Math.abs(x),Math.abs(y))>.5)throw Error('Tracked star left the frame at '+phase);
        if(phase===.49 && row[4][2]-Math.max(row[0][2],row[8][2])<.05)throw Error('Flat negative');
        if(phase===.594 && samples.some(p=>p[3]>1e-6))throw Error('Film slipped on return');
      }

      // The upper frames lift first, the final strip stays in shade
      // until the return reaches it. Probe the moving row centers.
      const rows=size[0]<size[1]?3:2;
      for(const phase of [.78,.85,.94]){
        const frame=siderealMotion(phase,size[0]/size[1]);
        const coverage=probe(ROOM+`
          out vec4 testPoint;
          void main(){
            vec2 q=lane(float(gl_VertexID),.5).xy;
            testPoint=vec4(roomCoverage(q),q,1.);
            gl_Position=vec4(0.,0.,0.,1.);
          }`,rows,{clock:[phase],uPixels:size,uSky:frame.sky,uPeel:[frame.peel]});
        if(phase===.78 && coverage.some(p=>p[0]<.999))throw Error('Gallery visible through unpeeled stock');
        if(phase===.85 && coverage[rows-1][0]-coverage[0][0]<.45)throw Error('Room revealed globally');
        if(phase===.94 && coverage.some(p=>p[0]>.001))throw Error('Studio still visible under prints');
      }
    }
    return {seams:silk.length,clearance,maxSeam:peak(1),maxSlip:peak(2),beforeContact:peak(3),sourcePixels:mismatch,uvDrift:drift,pupilRadius:offset,rotation};
  });
  console.log(result);
  if(result.rotation>1e-5)throw Error('The sky turned during the exposure');
  if(result.maxSeam>1e-5||result.maxSlip>1e-5||result.beforeContact>5e-5||
     result.sourcePixels>.3||result.uvDrift>1e-5||result.pupilRadius>.052)throw Error('Lost registration');
  await page.close();

  // Resizing as the glass lifts can leave a desktop exposure inside
  // the portrait view. Pass through the lens (which reuses that surface)
  // and come back to compare it with a freshly exposed window.
  const home=await browser.newPage({width:1200,height:750,deviceScaleFactor:1,isolate:true,
    init:[CLOCK,"localStorage.setItem('ac-motion','playing')"]});
  await openHome(home,base);
  await home.eval(()=>__seek(-.2,'darkroom'));
  await sleep(1800);
  await home.eval(()=>__clock.freeze());
  const at=async phase=>{
    await home.eval(async u=>{
      const a=__seekTop(-.13,'darkroom'),b=__seekTop(1.2,'darkroom');
      scrollTo({top:a+u*(b-a),behavior:'instant'});
      for(let i=0;i<6;i++)await new Promise(requestAnimationFrame);
    },phase);
  };
  const frame=async()=>decode((await home.screenshot()).buffer);
  await at(.032);
  for(const [width,height] of [[390,844],[1460,616]]){
    await home.setViewport({width,height,deviceScaleFactor:1});
    await sleep(1200);
    await at(.032);
    const first=await frame();
    await at(.42);
    await at(.032);
    const {mean}=frameDiff(first,await frame(),0,width,[84,height-84],3);
    console.log(width,height,'glass reversal',mean);
    if(mean>=1)throw Error('Glass changed scale after resize');
  }
}finally{await browser.close();}
process.exit(0);
