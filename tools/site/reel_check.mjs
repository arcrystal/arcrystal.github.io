#!/usr/bin/env node
// Probe the real opening and darkroom shaders on the GPU. Read back the
// plotted rules before rasterization and project the selected sky cores
// back into the source photograph. Needs tools/site/serve.mjs.
import {writeFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {launch} from './cdp.mjs';
import {CLOCK,openHome,sleep,decode,frameDiff} from './lens-common.mjs';

const {values:{base,'write-roll':writeRoll}}=parseArgs({options:{
  base:{type:'string',default:'http://127.0.0.1:8100'},'write-roll':{type:'boolean',default:false},
}});
async function check(browser){
  const page=await browser.newPage({width:1440,height:900});
  const url=new URL('/reel-check',base).href;
  await page.intercept(url,()=>({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><canvas></canvas>'}));
  await page.goto(url);
  const result=await page.eval(async writeRoll=>{
    const scene='/static/site/scene/';
    const [{PLOT_VS,FOLD_VS},{BASE},{readStars},{siderealMotion},{plate,descent},{columns,rows,facades,foldPose,foldTime,ballAt,ballRadius,ballRotation,takeoff}]=await Promise.all([
      'glsl/fold.js','glsl/sidereal.js','star-field.js','sidereal-motion.js','fit-plan.js','fold-plan.js',
    ].map(src=>import(scene+src)));
    const photo=new Image();
    photo.src=scene+'data/atacama.jpg';
    await photo.decode();
    const points=readStars(photo);
    const gl=document.querySelector('canvas').getContext('webgl2');
    function feedbackProgram(src,varyings){
      const p=gl.createProgram();
      for(const [type,text] of [[gl.VERTEX_SHADER,src],[gl.FRAGMENT_SHADER,
        '#version 300 es\nprecision highp float;out vec4 c;void main(){c=vec4(0.);}']]){
        const sh=gl.createShader(type);
        gl.shaderSource(sh,text);gl.compileShader(sh);
        if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
        gl.attachShader(p,sh);
        gl.deleteShader(sh);
      }
      gl.transformFeedbackVaryings(p,varyings,gl.INTERLEAVED_ATTRIBS);
      gl.linkProgram(p);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
      return p;
    }
    // Read geometry before perspective division, with rasterization off.
    // Reuse each testPoint program for all frames of the roll. Keep the
    // facade and shadow passes separate as they have different uniforms.
    const pointPrograms=new Map();
    function probe(src,count,uniforms={},instances=1,facade=null,projected=false,first=0){
      const varyings=projected?['gl_Position']:facade?['world','uv']:['testPoint'];
      const cache=!facade && !projected;
      const p=(cache && pointPrograms.get(src)) || feedbackProgram(src,varyings);
      if(cache)pointPrograms.set(src,p);
      gl.useProgram(p);
      for(const [key,x] of Object.entries(uniforms)){
        const location=gl.getUniformLocation(p,key);
        if(typeof x==='number')gl.uniform1f(location,x);
        else gl['uniform'+x.length+'fv'](location,x);
      }
      const out=new Float32Array(count*instances*(varyings.length===2?5:4));
      const buffer=gl.createBuffer();
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,buffer);
      gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,out.byteLength,gl.STREAM_READ);
      let vertices;
      if(facade){
        vertices=gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
        gl.bufferData(gl.ARRAY_BUFFER,facade,gl.STATIC_DRAW);
        for(let i=0;i<2;i++){
          gl.enableVertexAttribArray(i);
          gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16);
          gl.vertexAttribDivisor(i,0);
        }
      }
      gl.enable(gl.RASTERIZER_DISCARD);
      gl.beginTransformFeedback(gl.POINTS);
      gl.drawArraysInstanced(gl.POINTS,first,count,instances);
      gl.endTransformFeedback();
      gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,out);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);
      gl.deleteBuffer(buffer);
      if(vertices){
        for(let i=0;i<2;i++)gl.disableVertexAttribArray(i);
        gl.deleteBuffer(vertices);
      }
      if(!cache)gl.deleteProgram(p);
      if(gl.getError()||!out.every(Number.isFinite))throw Error('Invalid geometry');
      if(facade)return out;
      return Array.from({length:count*instances},(_,i)=>out.subarray(4*i,4*i+4));
    }

    // Measure only the bead's motion *relative* to the moving grid.
    // Freeze the fold at mid-step, then resolve both endpoints in its
    // tangent frame. Do the GPU readback here, never on a scroll event.
    const travel=PLOT_VS.replace('void main()', 'void plotVertex()')+`
      uniform vec4 endpoints;
      out vec4 testPoint;
      void main(){
        vec3 base,tangent,lift;
        footing(base,tangent,lift);
        vec3 d=graph(.5+.5*endpoints.zw)-graph(.5+.5*endpoints.xy);
        testPoint=vec4(dot(d,tangent),dot(d,cross(lift,tangent)),dot(tangent,lift),length(lift));
        gl_Position=vec4(0.,0.,0.,1.);
      }`;
    const hz=60,steps=[],portrait=[];
    for(const phone of [0,1]){
      // Only the shell and fan change scale for the portrait camera.
      for(let i=phone?9*hz:0;i<takeoff*hz;i++){
        if(!writeRoll && i%13)continue;
        const t=i/hz,end=(i+1)/hz,seconds=(t+end)/2;
        const pose=foldPose(seconds,phone ? .46 : 1.6);
        const [dx,dy,orthogonal,unit]=probe(travel,1,{
          ...pose,seconds,endpoints:[...ballAt(t),...ballAt(end)],
        })[0];
        if(Math.abs(orthogonal)>.001 || Math.abs(1-unit)>.001)throw Error('Invalid tangent frame at '+t);
        if(writeRoll){
          (phone?portrait:steps).push(Math.round(dx*1e5),Math.round(dy*1e5));
        }else{
          const a=ballRotation(t,phone),b=ballRotation(end,phone);
          const cosine=Math.min(1,a.reduce((sum,x,j)=>sum+x*b[j],0));
          if(Math.abs(2*ballRadius*Math.acos(cosine)-Math.hypot(dx,dy))>.0001)
            throw Error('Bead slipped at '+t+'s. Refresh with --write-roll');
        }
      }
    }
    if(writeRoll)return {hz,steps,portrait};

    const data=facades(), folds=[], stride=2*columns*5;
    if(data.length!==2*columns*8)throw Error('Incomplete facade attributes');
    const project=(size,seconds,frame=[0,0,180,120])=>probe(FOLD_VS,2*columns,
      {...foldPose(seconds,size[0]/size[1]),size,seconds,frame},rows,data,true);
    // Recover the printed line centres. The trace has 33 samples, resampled
    // in the saddle's parameter space before the camera projects it.
    const plot=PLOT_VS.replace('void main()', 'void plotVertex()')+`
      out vec4 testPoint;
      void main(){
        plotVertex();
        vec2 px=(.5+vec2(.5,-.5)*gl_Position.xy)*size;
        testPoint=vec4(px,float(gl_InstanceID),float(gl_VertexID/2));
      }`;
    const trace=descent().filter((_,i)=>i%8===0);
    const sample=j=>{
      const a=j*32/36, index=Math.floor(a);
      return trace[index].map((v,k)=>v+(trace[Math.min(32,index+1)][k]-v)*(a-index));
    };
    let plateError=0, gridError=0, samples=0;
    const tiles=[[1440,900,[535,142,182,182*2/3]],[390,844,[19,113,112,112*2/3]],[900,390,[279,97,120,80]]];
    for(const [w,h,frame] of tiles){
      for(const seconds of [0,1.03]){
        const size=[w,h], mesh=project(size,seconds,frame);
        const vertices=probe(plot,74,{...foldPose(seconds,w/h),size,seconds,frame},40);
        for(let i=0;i<vertices.length;i+=2){
          const [left,top,id,j]=vertices[i], [right,bottom]=vertices[i+1];
          // Instance 39 is a disk. The middle pair straddles the bead.
          if(id===39 && j!==18)continue;
          const x=(left+right)/2, y=(top+bottom)/2;
          const k=id%19-9, u=j/18-1;
          if(!seconds){
            const [a,b]=id>=38 ? plate(...sample(id===39?0:j)) : id<19 ?
              plate(k*.125-.38,u*.9) : plate(1.125*u-.38,k*.1);
            plateError=Math.max(plateError,Math.hypot(x-frame[0]-a*frame[2]/180,y-frame[1]-b*frame[3]/120));
          }
          if(id<38){
            // Every half division of the print coincides with a vertex
            // of the full sheet, even while the yellow frame is growing.
            const col=(id<19?2*id:j)*(columns-1)/36, row=(id<19?j:2*(id-19))*rows/36;
            const n=8*(Math.min(row,rows-1)*columns+col)+(row===rows?4:0);
            const px=w*.5*(1+mesh[n]/mesh[n+3]), py=h*.5*(1-mesh[n+1]/mesh[n+3]);
            gridError=Math.max(gridError,Math.hypot(x-px,y-py));
          }
          samples++;
        }
      }
    }
    if(!(plateError<.001 && gridError<.001))
      throw Error('Plot registration error '+JSON.stringify({plateError,gridError}));

    // Read the four-corner draw used after the wire drawing recedes.
    // The ball has to fit on a phone even at the outside of the turn.
    // Both discs must coincide before the buildings rise in front.
    const bead=PLOT_VS.replace('void main()', 'void plotVertex()')+`
      out vec4 testPoint;
      void main(){
        plotVertex();
        vec2 centre=(.5+vec2(.5,-.5)*gl_Position.xy)*size-offset;
        float error=distance(field(centre/size),sunrise())*size.y+abs(weight-solarRadius()*size.y);
        testPoint=vec4(centre,weight,marker>0.?error:-1.);
      }`;
    // The bottom of the well passes closest to the growing aperture.
    // Compare the projected ball with the clip used by the cover.
    const {openingPose,cuePhase,cueTime,duration}=await import(scene+'opening-plan.js');
    for(const [w,h,frame] of tiles){
      for(const seconds of [.88,1,1.13,1.24,1.3,1.38,1.5]){
        const params={...foldPose(seconds,w/h),size:[w,h],seconds,frame};
        const [x,y,r]=probe(bead,4,params,2,null,false,74)[4];
        const k=openingPose(cuePhase(seconds),0,h).cover;
        const right=(frame[0]+frame[2])*k+w*(1-k), bottom=(frame[1]+frame[3])*k+h*(1-k);
        if(Math.min(x-frame[0]*k,right-x,y-frame[1]*k,bottom-y)<r+2)
          throw Error('Tile clipped the bead at '+[w,h,seconds]);
      }
    }
    // Smooth material coordinates alone cannot detect a jolt from a moving
    // fold. Bound the screen velocity and its change on the real camera.
    for(const [w,h,frame] of tiles.slice(0,2)){
      let last,velocity,turn=0;
      const route=[];
      for(let i=0;i<=duration*cuePhase(14.1)*60;i++){
        const seconds=foldTime(cueTime(i/(60*duration)));
        const params={...foldPose(seconds,w/h),size:[w,h],seconds,frame};
        const [x,y,r]=probe(bead,4,params,2,null,false,74)[4];
        if(last){
          const dx=(x-last[0])/h,dy=(y-last[1])/h;
          if(seconds>2 && seconds<takeoff && Math.hypot(dx,dy)<.001)
            throw Error('Roll stalled on '+[w,h,seconds]);
          if(Math.hypot(dx,dy)>.011 || (velocity && Math.hypot(dx-velocity[0],dy-velocity[1])>.0008))
            throw Error('Abrupt roll on '+[w,h,seconds,dx,dy]);
          // Signed angle around the camera axis. A straight traverse
          // could match both extrema without ever following the coil.
          if(seconds>9.4 && seconds<12){
            const a=last[0]-w/2,b=last[1]-h/2,c=x-w/2,d=y-h/2;
            turn+=Math.atan2(a*d-b*c,a*c+b*d);
          }
          velocity=[dx,dy];
        }
        last=[x,y];
        route.push({seconds,x,y,r});
      }
      const at=t=>route.find(sample=>sample.seconds>=t);
      const near=at(3.8),far=at(4.75),crest=at(7.49),face=at(8.4),trough=at(9);
      // Check the visible course as well as spin. The earlier route
      // circled the centre while the rotating sheet did most of the work.
      if(at(4.95).x-at(3.56).x<.34*w || at(7.52).x-at(8.65).x<.21*w ||
         at(12.89).x-at(11.11).x<.19*w)
        throw Error('Lost the bank, diagonal descent or run up the ridge on '+[w,h]);
      if(route.some(({x,y,r})=>Math.min(x,w-x,y,h-y)<r))
        throw Error('Clipped the roll on '+[w,h]);
      if(near.x>=w/2 || far.x<=w/2 || near.r<far.r*2)
        throw Error('Lost depth through the flip on '+[w,h]);
      if(face.r<1.25*crest.r || trough.y-crest.y<.38*h || turn>-5)
        throw Error('Lost the wave or spiral on '+[w,h,turn]);
    }
    // After the printed well, moving just the bead must leave the
    // undented sheet intact, including the slope under the footprint.
    const patch=PLOT_VS.replace('void main()', 'void plotVertex()')+`
      uniform vec2 probeUV;
      out vec4 testPoint;
      void main(){
        vec2 p=probeUV+.08*(vec2(gl_VertexID%3,gl_VertexID/3)-1.);
        testPoint=vec4(graph(.5+.5*p),1.);
        gl_Position=vec4(0.,0.,0.,1.);
      }`;
    for(const seconds of [2.66,3.85,5.3,7.49,9.6,10.8,11.64,12.76]){
      const pose=foldPose(seconds,1.6);
      const params={...pose,seconds,probeUV:pose.bead};
      const a=probe(patch,9,params), b=probe(patch,9,{...params,bead:[.81,.51]});
      if(a.some((p,i)=>p.some((x,k)=>Math.abs(x-b[i][k])>1e-6)))
        throw Error('The grid followed the ball at '+seconds);
    }
    // At a grid vertex the depressed sheet must be one radius from the
    // ball. Independently project the centre used for the cast shadow.
    const contact=FOLD_VS.replace('void main()', 'void foldVertex()')+`
      out vec4 testPoint;
      void main(){
        foldVertex();
        vec4 centre=camera(world+radiusBall*toBall);
        vec2 px=(.5+vec2(.5,-.5)*centre.xy/centre.w)*size;
        testPoint=vec4(px,length(toBall),world.y);
      }`;
    for(const [w,h] of [[1440,900],[390,844],[320,800]]){
      // The tip must physically rise and fall while the ball carries
      // the same upward velocity through release on both layouts.
      const launch=dt=>{
        const seconds=takeoff+dt;
        const params={...foldPose(seconds,w/h),seconds,size:[w,h],frame:[0,0,180,120]};
        const [x,y,r]=probe(bead,4,params,2,null,false,74)[4];
        const [u,v]=ballAt(takeoff);
        const col=Math.round((u+1)*(columns-1)/2),row=Math.round((v+1)*rows/2);
        const tip=probe(contact,1,params,row+1,null,false,2*col)[row][3];
        return {x:x/h,y:y/h,r:r/h,tip};
      };
      const [low,before,off,after,high]=[-.72,-.01,0,.01,.72].map(launch);
      const up=before.y-off.y,air=off.y-after.y;
      if(off.tip-low.tip<.14 || off.tip-high.tip<.10 || off.y-high.y<3*off.r)
        throw Error('Ridge did not launch the bead at '+[w,h]);
      if(up<.0018 || Math.abs(up-air)>.00022 ||
         Math.abs(before.x+after.x-2*off.x)>.0005 || Math.abs(after.r-before.r)>.0002)
        throw Error('Discontinuous takeoff at '+[w,h,up,air]);
      for(const t of [2.66,3.7,4.5,5.67,6.9,7.49,8.64,9.2,10.35,11.1,11.7,12.8,12.92,12.95,13.3,13.7,14.1]){
        const seconds=foldTime(t);
        const params={...foldPose(seconds,w/h),seconds,size:[w,h],frame:[0,0,180,120]};
        const pts=probe(bead,4,params,2,null,false,74);
        const [x,y,r,error]=pts[0];
        if(error<0 || r<4 || Math.min(x,w-x,y,h-y)<r)
          throw Error('Bead left the frame at '+[w,h,t,x,y,r]);
        if(seconds>=takeoff && error>.001)
          throw Error('Sun and bead diverged at '+[w,h,t,error]);
        if(seconds<takeoff){
          const col=Math.round((params.bead[0]+1)*(columns-1)/2);
          const row=Math.round((params.bead[1]+1)*rows/2);
          params.bead=[2*col/(columns-1)-1,2*row/rows-1];
          const [u,v,d]=probe(contact,1,params,row+1,null,false,2*col)[row];
          const [cx,cy]=probe(bead,4,params,2,null,false,74)[4];
          if(Math.abs(d-1)>.001 || Math.hypot(u-cx,v-cy)>.01)
            throw Error('Lost contact with grid at '+[w,h,t,d,u,v,cx,cy]);
        }
        samples+=pts.length;
      }
    }

    // Capture the production shader's world and UV outputs directly.
    // Drawing points retains strip order, including both copies of a seam.
    const profiles=[];
    for(const size of [[1440,900],[390,844]]){
      const frame=time=>{
        const seconds=foldTime(time);
        return probe(FOLD_VS,2*columns,{...foldPose(seconds,size[0]/size[1]),seconds,size},rows,data);
      };
      const history=[];
      for(const seconds of [1.9,3.6,5.7,7.49,8.5,8.988,9.4,9.9,11.45,12.55,13.8,15.5]){
        const mesh=frame(seconds), prev=history.at(-1)?.mesh;
        const label=size.join('x')+' at '+seconds+'s';
        let change=0;
        for(let r=0;r<rows;r++)for(let x=0;x<columns;x++){
          const i=r*stride+x*10;
          if(r>0)for(let k=0;k<5;k++){
            if(mesh[i+k]!==mesh[i-stride+5+k])throw Error('Open fold at '+[x,r]+' on '+label);
          }
          for(let side=0;side<2;side++){
            const j=i+5*side, u=x/(columns-1), v=(r+side)/rows;
            if(Math.abs(mesh[j+3]-u)>1e-5 || Math.abs(mesh[j+4]-v)>1e-5)
              throw Error('Grid registration failed at '+[x,r]+' on '+label);
          }
          if(prev)for(let k=0;k<3;k++)change+=(mesh[i+k]-prev[i+k])**2;
        }
        change=Math.sqrt(change/(columns*rows));
        if(prev && change<.05)throw Error('Stationary mesh on '+label);
        // A tilted plane also has depth range. Measure displacement out
        // of the plane through three interior vertices in world space.
        const point=(u,v)=>{
          const i=Math.round((columns-1)*u)*10+Math.round(rows*v)*stride;
          return mesh.subarray(i,i+3);
        };
        const a=point(.25,.25),b=point(.75,.25),c=point(.25,.75);
        const [x,y,z]=b.map((v,i)=>v-a[i]),[u,v,w]=c.map((v,i)=>v-a[i]);
        const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
        let variance=0;
        for(let i=0;i<mesh.length;i+=10)
          variance+=((mesh[i]-a[0])*nx+(mesh[i+1]-a[1])*ny+(mesh[i+2]-a[2])*nz)**2;
        const relief=Math.sqrt(variance/(columns*rows))/Math.hypot(nx,ny,nz);
        if(!(relief>.05))throw Error('Flat grid on '+label);
        const stats={size:size.join('x'),seconds,relief,change};
        if(seconds===7.49){
          // The crest rolls over physically. Look for triangles that face
          // back down towards the water, independent of the moving camera.
          let overturned=0;
          for(let i=0;i<mesh.length;i+=10){
            if(i%stride===stride-10)continue;
            const dx=mesh[i+10]-mesh[i], dz=mesh[i+12]-mesh[i+2];
            if(dx*(mesh[i+7]-mesh[i+2])>dz*(mesh[i+5]-mesh[i]))overturned++;
          }
          if(overturned<.001*columns*rows)throw Error('Lost the plunging crest on '+label);
          stats.overturned=overturned;
        }
        if(seconds===12.55){
          // Keep the fan intact until the launch. No roof should
          // break through the shell while the bead is still inside.
          const spire=(490+148)/2*10+(rows-1)*stride+6;
          const step=Math.abs(mesh[spire]-.5*(mesh[spire-10]+mesh[spire+10]));
          const lip=[.1,.3,.5,.7,.9].map(u=>point(u,.1)[1]);
          const depth=Math.max(...lip)-Math.min(...lip);
          if(step>.01 || depth<.15)throw Error('Broken fan on '+label+' '+[step,depth]);
        }
        if(seconds===15.5){
          // Recover the far roofline in the About print's coordinates.
          // Measure from the shoreline crease up to the very last row.
          const roofs=[[216,193],[322,155.5],[386,124],[456,103],[488,45],[490,19],[650,145],[706,176]];
          let error=0;
          for(const [x,y] of roofs){
            const j=(x+148)/2*10, roof=(rows-1)*stride+j+5, base=80*stride+j;
            const X=493+mesh[roof]/.00290, Y=328-(mesh[roof+1]-mesh[base+1])/.00292;
            error=Math.max(error,Math.hypot(x-X,y-Y));
          }
          if(!(error<.01))throw Error('Boston roof error '+error+' on '+label);
          stats.roofError=error;
          // All cast vertices should land on the river along parallel
          // rays from the rising sun, starting at those very same roofs.
          const shadow=probe(FOLD_VS,2*columns,
            {...foldPose(seconds,size[0]/size[1]),size,seconds,projectShadow:1},1,data);
          let direction;
          for(let j=0;j<stride;j+=10){
            const roof=(rows-1)*stride+j+5;
            const h=mesh[roof+1]+.243;
            const ray=[(shadow[j+5]-mesh[roof])/h,(shadow[j+7]-mesh[roof+2])/h];
            if(Math.abs(shadow[j+6]+.2427)>.0001 || ray[1]<1)
              throw Error('A ray missed the river at '+j);
            direction??=ray;
            if(Math.hypot(ray[0]-direction[0],ray[1]-direction[1])>.0001)
              throw Error('Shadow direction depends on roof position at '+j);
          }
        }
        folds.push(stats);
        history.push({seconds,mesh});
      }
      // Sample the projected surface on both sides of the 4D turn,
      // change of lens, ripple onset and breaker handoff.
      for(const seconds of [1.04,1.32,3.24,4.53,5.35,6.69,7.78,8.5,8.988,9.62,9.72]){
        const before=project(size,seconds-.0001), after=project(size,seconds+.0001);
        let jump=0, low=1, high=-1;
        for(let i=0;i<before.length;i+=4){
          const x=before[i]/before[i+3], y=before[i+1]/before[i+3];
          if(before[i+3]<=0 || Math.abs(x)>1 || Math.abs(y)>1)continue;
          const dx=(x-after[i]/after[i+3])*size[0]/2, dy=(y-after[i+1]/after[i+3])*size[1]/2;
          jump=Math.max(jump,Math.hypot(dx,dy));
          low=Math.min(low,y);
          high=Math.max(high,y);
        }
        const height=(high-low)/2;
        // The first ripple is still in the tile. At the start of the
        // rotation it has grown to about a sixth of a portrait viewport.
        const minHeight=seconds===1.04?.1:seconds===1.32?.14:.2;
        if(!(height>minHeight && jump<1))throw Error('Fold lost continuity '+JSON.stringify({size,seconds,height,jump}));
        profiles.push({size:size.join('x'),seconds,height,jump});
      }
      for(const {seconds,mesh} of history.reverse()){
        const repeat=frame(seconds);
        if(!repeat.every((v,i)=>v===mesh[i]))throw Error('Fold changed on reversal at '+seconds+'s');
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
    return {samples,plateError,gridError,folds,profiles,sourcePixels:mismatch,uvDrift:drift,pupilRadius:offset,rotation};
  },writeRoll);
  if(writeRoll){
    const format=a=>a.join(',').replace(/((?:-?\d+,){24})/g,'$1\n  ');
    const data=`// Generated by tools/site/reel_check.mjs --write-roll. Pairs of tangent
// distances in 1/100000 world units per step. Portrait replaces the tail.
export const hz=${result.hz};
export const steps=[
  ${format(result.steps)}
];
export const portrait=[
  ${format(result.portrait)}
];
`;
    writeFileSync(new URL('../../static/site/scene/roll-steps.js',import.meta.url),data);
    console.log('Updated roll-steps.js');
    return;
  }
  console.log(result);
  if(result.rotation>1e-5)throw Error('The sky turned during the exposure');
  if(result.sourcePixels>.3||result.uvDrift>1e-5||result.pupilRadius>.052)throw Error('Lost registration');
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
}
const browser=await launch({preset:'gpu'});
try{await check(browser);}finally{await browser.close();}
process.exit(0);
