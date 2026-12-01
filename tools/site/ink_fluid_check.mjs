#!/usr/bin/env node
// Numerical checks of the three-dimensional carrier on the real compiled shaders, independent of the scene.
// node tools/site/ink_fluid_check.mjs [--base http://127.0.0.1:8100] [--out file.json]
import fs from 'node:fs';
import {parseArgs} from 'node:util';
import {launch} from './cdp.mjs';
const {values:o}=parseArgs({options:{base:{type:'string',default:'http://127.0.0.1:8100'},out:{type:'string'}}});
const browser=await launch({preset:'gpu'});
try{
 const page=await browser.newPage({width:800,height:800});
 await page.goto(o.base+'/static/site/scene/ink-sim.js');
 const result=await page.eval(async()=>{
  const {createInkSim}=await import('/static/site/scene/ink-sim.js');
  const {INK_SIM_PROGRAMS}=await import('/static/site/scene/glsl/ink-sim.js');
  const {INK_FLUID_MATERIAL}=await import('/static/site/scene/glsl/ink-fluid-material.js');
  const {createInkDrive,dropPacket}=await import('/static/site/scene/ink-fluid.js');
  const {PRECIPITATION,carrierDepth}=await import('/static/site/scene/ink-tank.js');
  const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl2');
  if(!gl)return {error:'WebGL2 unavailable'};
  const vertex='#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0,1);}';
  const compile=(name,fs)=>{
   const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(name+': '+gl.getShaderInfoLog(s));return s;};
   const p=gl.createProgram(),v=shader(gl.VERTEX_SHADER,vertex),f=shader(gl.FRAGMENT_SHADER,fs);
   gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(name+': '+gl.getProgramInfoLog(p));
   const U={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const n=gl.getActiveUniform(p,i).name.replace(/\[0\]$/,'');U[n]=gl.getUniformLocation(p,n);}
   gl.deleteShader(v);gl.deleteShader(f);return {p,U};
  };
  const programs={};for(const {name,fs}of INK_SIM_PROGRAMS)programs[name]=compile(name,fs);
  const sim=createInkSim(gl,false,programs);sim.resize(1440,900);
  if(!sim.usable||!sim.ready())return {error:'Float fluid targets unavailable'};
  const {nx,ny,dx,dy,layers:L,slab}=sim.size;
  const at=(x,y,z)=>4*(x+nx*(y+ny*z));
  const mass=data=>{let black=0,ivory=0;for(let i=0;i<data.length;i+=4){black+=data[i];ivory+=data[i+1];}return {black,ivory};};
  const finite=data=>data.every(Number.isFinite);
  const R=sim.size.depthCell; // ink-sim.js CARRIER depthCell
  function divergence(v){
   let sum=0,max=0;
   for(let z=0;z<L;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const u=x<nx-1?v[at(x,y,z)]:0,ul=x>0?v[at(x-1,y,z)]:0,w=y<ny-1?v[at(x,y,z)+1]:0,wb=y>0?v[at(x,y-1,z)+1]:0;
    const f=z<L-1?v[at(x,y,z)+2]:0,fb=z>0?v[at(x,y,z-1)+2]:0,d=u-ul+w-wb+(f-fb)/R;
    sum+=d*d;max=Math.max(max,Math.abs(d));
   }
   return {rms:Math.sqrt(sum/(nx*ny*L)),max};
  }
  // 1. Projection: a rough three-dimensional field becomes divergence-free across depth.
  sim.seed({progress:.3});
  const rough=new Float32Array(nx*ny*L*4);
  for(let z=0;z<L;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
   rough[at(x,y,z)]=x===nx-1?0:30*Math.sin((x+1)*.41+z)*Math.cos(y*.23);
   rough[at(x,y,z)+1]=y===ny-1?0:24*Math.cos(x*.17)*Math.sin((y+1)*.29-z);
   rough[at(x,y,z)+2]=z===L-1?0:18*Math.sin(x*.31+y*.19)*Math.cos(z*1.3);
  }
  sim.setVelocity(rough);const before=divergence(sim.inspect(true).velocity);
  sim.step(1e-6,{pressureIterations:600,confinement:0,buoyancy:0,progress:.3});
  const projected=sim.inspect(true).velocity,after=divergence(projected);
  let depthFlow=0;for(let i=2;i<projected.length;i+=4)depthFlow=Math.max(depthFlow,Math.abs(projected[i]));
  // 2. Conservative transport of pigment by that water, across depth, for two seconds.
  const blob=new Float32Array(dx*dy*L*2);
  for(let z=0;z<L;z++)for(let y=0;y<dy;y++)for(let x=0;x<dx;x++){
   const X=(x+.5)/dx,Y=(y+.5)/dy,k=2*(x+dx*(y+dy*z));
   if(z===1)blob[k]=1.2*Math.exp(-((X-.42)**2+(Y-.55)**2)/.004);
   if(z===4)blob[k+1]=.9*Math.exp(-((X-.6)**2+(Y-.45)**2)/.003);
  }
  const layerTexture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D_ARRAY,layerTexture);
  gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RG16F,dx,dy,L,0,gl.RG,gl.FLOAT,blob);
  for(const [k,v]of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D_ARRAY,k,v);
  sim.seed({layers:layerTexture,progress:.3});sim.setVelocity(projected);
  const layerMass=data=>Array.from({length:L},(_,z)=>mass(data.subarray(z*dx*dy*4,(z+1)*dx*dy*4)));
  const start=sim.inspect(true),initial=mass(start.layers),split=layerMass(start.layers);
  for(let i=0;i<120;i++)sim.step(1/60,{confinement:0,buoyancy:0,progress:.3});
  const moved=sim.inspect(true),final=mass(moved.layers),spread=layerMass(moved.layers);
  const transport={seconds:2,initial,final,drift:{black:final.black/initial.black-1,ivory:final.ivory/initial.ivory-1},
   blackLayers:spread.map(m=>+m.black.toFixed(3)),ivoryLayers:spread.map(m=>+m.ivory.toFixed(3)),
   crossedDepth:spread.filter((m,z)=>z!==1&&m.black>.02*initial.black).length,finite:finite(moved.layers)&&finite(moved.velocity)};
  // 3. Separated depth lobes stay separate in still water.
  sim.seed({layers:layerTexture,progress:.3});
  for(let i=0;i<120;i++)sim.step(1/60,{confinement:0,buoyancy:0,progress:.3});
  const still=layerMass(sim.inspect(true).layers);
  const separated={layer1Black:still[1].black/split[1].black,layer4Ivory:still[4].ivory/split[4].ivory,leak:still[3].black+still[0].ivory};
  // 4. Finite drops: real packets, then held scroll adds no pigment; heads sink to their level.
  sim.seed({progress:.3});
  const drive=createInkDrive(19711,L),aspect=1440/900;
  let state=drive.step(.3,1/60,1440,900);sim.splat(state.packets,{aspect});sim.step(1/60,state);
  const released=state.packets.length,landed=sim.inspect(true);
  const centroid=data=>{let m=0,y=0;for(let z=0;z<L;z++)for(let j=0;j<dy;j++)for(let i=0;i<dx;i++){const k=4*(i+dx*(j+dy*z)),c=data[k]+data[k+1];m+=c;y+=c*(j+.5)/dy;}return y/Math.max(m,1e-9);};
  // The dense head alone (its trailing stem and skirt excluded).
  const core=data=>{let peak=0;for(let i=0;i<data.length;i+=4)peak=Math.max(peak,data[i]+data[i+1]);let m=0,y=0;for(let z=0;z<L;z++)for(let j=0;j<dy;j++)for(let i=0;i<dx;i++){const k=4*(i+dx*(j+dy*z)),c=data[k]+data[k+1];if(c<.35*peak)continue;m+=c;y+=c*(j+.5)/dy;}return y/Math.max(m,1e-9);};
  const heads=[{t:0,mass:mass(landed.layers),y:centroid(landed.layers)}];
  for(let s=1;s<=4;s++){for(let i=0;i<60;i++){state=drive.step(.3,1/60,1440,900);if(state.packets.length)throw Error('a landed drop released again');sim.step(1/60,state);}const d=sim.inspect(true);heads.push({t:s,mass:mass(d.layers),y:centroid(d.layers),finite:finite(d.layers)});}
  const total=m=>m.black+m.ivory;
  const finiteDrops={released,expected:PRECIPITATION.filter(d=>d.hit<=.3).length,heads,maxGain:Math.max(...heads.map(h=>total(h.mass)/total(heads[0].mass)-1)),
   descent:heads[0].y-heads.at(-1).y};
  // 5. A single packet in still water: it descends steadily and stops at its stratified level.
  sim.seed({progress:.3});
  const drop=PRECIPITATION[8],packet=dropPacket(drop,aspect,L);
  sim.splat([packet],{aspect});
  const track=[];
  const quiet={confinement:0,progress:.3,vortexCount:0,sourceCount:0};
  for(let s=0;s<=8;s++){
   if(s)for(let i=0;i<60;i++)sim.step(1/60,quiet);
   const d=sim.inspect(true),y=core(d.layers);track.push({t:s,y:+y.toFixed(4),depth:+carrierDepth(y,packet.z).toFixed(3)});
  }
  const single={level:packet.level,start:track[0].depth,track,settled:Math.abs(track.at(-1).depth-packet.level)};
  // 6. The optical stage changes light, never extinction or support.
  const opticalFS='#version 300 es\nprecision highp float;\nprecision highp sampler2DArray;\nuniform sampler2DArray uLayers,uAttrs;uniform vec2 uSize;uniform int uCount;out vec4 o;\n'+INK_FLUID_MATERIAL+'\nvoid main(){o=inkLayersLight(uLayers,uAttrs,gl_FragCoord.xy/uSize,uCount,.78);}';
  const optical=compile('optical',opticalFS);
  const attrs=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D_ARRAY,attrs);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,gl.RGBA16F,nx,ny,L);
  for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D_ARRAY,k,gl.LINEAR);
  const attrPixels=new Float32Array(nx*ny*L*4);
  const out=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,out);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,dx,dy);
  const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,out,0);
  sim.seed({layers:layerTexture,progress:.3});
  function drawStage(stage){
   for(let z=0;z<L;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)attrPixels.set([(x+.5)/nx,(y+.5)/ny,(z+.5)/L,stage],at(x,y,z));
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D_ARRAY,attrs);gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,0,nx,ny,L,gl.RGBA,gl.FLOAT,attrPixels);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D_ARRAY,sim.layers);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,dx,dy);gl.useProgram(optical.p);
   gl.uniform1i(optical.U.uLayers,0);gl.uniform1i(optical.U.uAttrs,1);gl.uniform1i(optical.U.uCount,L);gl.uniform2f(optical.U.uSize,dx,dy);
   gl.drawArrays(gl.TRIANGLES,0,3);const px=new Float32Array(dx*dy*4);gl.readPixels(0,0,dx,dy,gl.RGBA,gl.FLOAT,px);return px;
  }
  const plume=drawStage(0),smoke=drawStage(1),liquid=drawStage(2);let maxAlphaDifference=0,supportMismatch=0;
  for(let i=3;i<plume.length;i+=4){maxAlphaDifference=Math.max(maxAlphaDifference,Math.abs(plume[i]-smoke[i]),Math.abs(plume[i]-liquid[i]));supportMismatch+=Number((plume[i]>.001)!=(liquid[i]>.001));}
  // 7. Removal transactions take exactly the accepted fraction.
  const fraction=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,fraction);gl.texImage2D(gl.TEXTURE_2D,0,gl.RG16F,dx,dy,0,gl.RG,gl.FLOAT,Float32Array.from({length:dx*dy*2},()=>.2));
  for(const [k,v]of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  const removalBefore=mass(sim.inspect(true).layers);sim.applyRemoval(fraction,{fraction:true});const removalAfter=mass(sim.inspect(true).layers);
  const removal={before:removalBefore,after:removalAfter,error:Math.max(Math.abs(removalAfter.black/removalBefore.black-.8),Math.abs(removalAfter.ivory/removalBefore.ivory-.8))};
  // 8. Two seeds (ink-bodies.js records) gather their own colour from a cloud beside each: a curl-free pull,
  // and a swirl relaxed into the water inside the reach. Black turns its water one way, ivory the other;
  // nothing is pulled past a seed's bound or to a clamp, and the measured mass never leaves the ledger.
  const {packBody,BODY_TEXELS,MAX_BODIES}=await import('/static/site/scene/ink-bodies.js');
  const cloud=new Float32Array(dx*dy*L*2);
  for(let y=0;y<dy;y++)for(let x=0;x<dx;x++){
   const X=(x+.5)/dx,Y=(y+.5)/dy,k=y*dx+x;
   for(let z=2;z<4;z++){cloud[2*(k+dx*dy*z)]=.6*Math.exp(-((X-.135)**2+(Y-.53)**2)/.002);cloud[2*(k+dx*dy*z)+1]=.6*Math.exp(-((X-.865)**2+(Y-.53)**2)/.002);}
  }
  gl.bindTexture(gl.TEXTURE_2D_ARRAY,layerTexture);gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RG16F,dx,dy,L,0,gl.RG,gl.FLOAT,cloud);
  sim.seed({layers:layerTexture,progress:.9});
  const rc=.04,tilt=.6,seeds=[[.17,true,1],[.83,false,-1]].map(([cx,black,sense])=>({cx,cy:.53,zb:.375,bound:.158,black,sense,
   n:[0,Math.sin(tilt),Math.cos(tilt)],s:[0,Math.cos(tilt),-Math.sin(tilt)],gamma:sense*.5*4*Math.PI**2*rc*rc/3,kappa:1.6/3, // half a turn in 3 s
   Rs:.09,rc,Rd:.05,Hz:.06,Rb:.03,e:1.25,visc:1,mask:1,swirl:1}));
  const bodies=new Float32Array(4*BODY_TEXELS*MAX_BODIES);seeds.forEach((b,j)=>packBody(bodies,j,b));
  const seedDrive={bodies,bodyCount:2,progress:.9,confinement:0,buoyancy:0,bodyRelax:4,bodyAxial:.3,bodyCap:6,driftCap:.3,bodyViscosity:2.5,bodyMatte:1,bodyLevel:1};
  const {gx,gy}=sim.size,metricP=dx/dy,metricV=nx/ny;
  // Each colour's share inside its own seed's screen ellipse (Rd across, e·Rd along the spine: vertical here),
  // and ivory's share inside the black one.
  const inCore=(X,Y,b)=>((X-b.cx)*metricP/b.Rd)**2+((Y-b.cy)/(b.e*b.Rd))**2<1;
  function shares(data){
   const sum=[0,0],own=[0,0];let foreign=0;
   for(let z=0;z<L;z++)for(let y=0;y<dy;y++)for(let x=0;x<dx;x++){
    const X=(x+.5)/dx,Y=(y+.5)/dy,k=4*(x+dx*(y+dy*z));
    for(let c=0;c<2;c++){sum[c]+=data[k+c];if(inCore(X,Y,seeds[c]))own[c]+=data[k+c];}
    if(inCore(X,Y,seeds[0]))foreign+=data[k+1];
   }
   return {own:own.map((v,c)=>v/Math.max(1e-8,sum[c])),foreign:foreign/Math.max(1e-8,sum[1])};
  }
  // Clamps, the pre-balance mass, and any drift on the seeds' pull grid (half the collection grid, ink-sim.js
  // pullCells) past both bounds (exactly zero by construction).
  const px=Math.max(16,gx>>1),py=Math.max(16,gy>>1);
  const beyond=(x,y,z)=>seeds.every(b=>Math.hypot(((x+.5)/px-b.cx)*px/py,(y+.5)/py-b.cy,((z+.5)/L-b.zb)*slab)>b.bound*(1+1e-4));
  function seedRead(step,d){
   let peak=0,saturated=0,capped=0,outside=0;
   for(let i=0;i<d.layers.length;i+=4)for(let c=0;c<2;c++){peak=Math.max(peak,d.layers[i+c]);if(d.layers[i+c]>=7.99)saturated++;}
   for(let i=0;i<d.velocity.length;i+=4)if(Math.hypot(d.velocity[i],d.velocity[i+1],d.velocity[i+2])/ny>=.9985*.75)capped++;
   for(let z=0;z<L;z++)for(let y=0;y<py;y++)for(let x=0;x<px;x++){const k=4*(x+px*(y+py*z));if((d.drift[k]||d.drift[k+1]||d.drift[k+2]||d.drift[k+3]||d.driftV[k]||d.driftV[k+1])&&beyond(x,y,z))outside++;}
   return {step,mass:[0,1].map(c=>d.massBefore[c]/d.ledger[c]-1),peak,saturated,capped,outside,finite:[d.layers,d.velocity,d.drift,d.driftV,d.massBefore,d.ledger].every(finite)};
  }
  // The water's turn about each seed's axis (cell-centred, |h| ≤ Hz, sh/s): the signed mean over .5–1.5 rc, the
  // peak of the ring means (with the seed's sense) inside Rs, and the mean speed of the turn over 1.2–1.6 Rs.
  const faceAt=(v,x,y,z,ch)=>x<0||y<0||z<0||x>=nx||y>=ny||z>=L||(ch===0&&x===nx-1)||(ch===1&&y===ny-1)||(ch===2&&z===L-1)?0:v[at(x,y,z)+ch];
  function seedSwirl(v){
   return seeds.map(b=>{
    const C=[b.cx*metricV,b.cy,b.zb*slab],bin=1/ny,rings=new Float64Array(2*Math.ceil(b.Rs/bin));let core=0,coreN=0,outer=0,outerN=0;
    for(let z=0;z<L;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
     const r=[(x+.5)/nx*metricV-C[0],(y+.5)/ny-C[1],(z+.5)/L*slab-C[2]],h=r[0]*b.n[0]+r[1]*b.n[1]+r[2]*b.n[2];if(Math.abs(h)>b.Hz)continue;
     const p=r.map((q,k)=>q-h*b.n[k]),rho=Math.hypot(...p);if(rho<1e-6||rho>1.6*b.Rs)continue;
     const e=[b.n[1]*p[2]-b.n[2]*p[1],b.n[2]*p[0]-b.n[0]*p[2],b.n[0]*p[1]-b.n[1]*p[0]].map(q=>q/rho);
     const u=[0,1,2].map(ch=>.5*(faceAt(v,x,y,z,ch)+faceAt(v,x-(ch===0?1:0),y-(ch===1?1:0),z-(ch===2?1:0),ch)));
     const vt=(u[0]*e[0]+u[1]*e[1]+u[2]*e[2])/ny;
     if(rho>=.5*b.rc&&rho<=1.5*b.rc){core+=vt;coreN++;}
     if(rho<b.Rs){const k=2*Math.floor(rho/bin);rings[k]+=b.sense*vt;rings[k+1]++;}
     else if(rho>=1.2*b.Rs){outer+=Math.abs(vt);outerN++;}
    }
    let inner=-Infinity;for(let k=0;k<rings.length;k+=2)if(rings[k+1]>=3)inner=Math.max(inner,rings[k]/rings[k+1]);
    return {core:core/Math.max(1,coreN),inner,outer:outer/Math.max(1,outerN),cells:[coreN,outerN]};
   });
  }
  const seedsBefore=shares(sim.inspect(true).layers),seedReads=[];let seedsAfter=null,seedTurn=null;
  for(let i=1;i<=180;i++){
   sim.step(1/60,seedDrive);if(i%30)continue;
   const d=sim.inspect(true);seedReads.push(seedRead(i,d));
   if(i===90)seedTurn=seedSwirl(d.velocity);
   if(i===180)seedsAfter=shares(d.layers);
  }
  const gathering={before:seedsBefore,after:seedsAfter,reads:seedReads,swirl:seedTurn};
  // 9. A fat plume: one drop, its own jet, in quiet water. Its ink is conserved; its
  // head falls a long way, slowing, while its cap widens; nothing collapses towards
  // the concentration ceiling (hairs) or runs away.
  sim.seed({progress:PRECIPITATION[0].hit});
  const {birthSites}=await import('/static/site/scene/living-ink-plan.js');
  const plumeSites=birthSites(aspect),plumeDrive=createInkDrive(19711,L,{only:new Set([0])});
  const headOf=data=>{
   const f=new Float32Array(dx*dy);for(let z=0;z<L;z++)for(let i=0;i<dx*dy;i++)f[i]+=data[4*(z*dx*dy+i)];
   const rows=new Float64Array(dy);let all=0;for(let y=0;y<dy;y++)for(let x=0;x<dx;x++){rows[y]+=f[x+dx*y];all+=f[x+dx*y];}
   let acc=0,cut=0;for(let y=0;y<dy;y++){acc+=rows[y];if(acc>=.3*all){cut=y;break;}}
   let m=0,my=0,mx=0,mxx=0;for(let y=0;y<=cut;y++)for(let x=0;x<dx;x++){const c=f[x+dx*y],X=(x+.5)/dx*aspect;m+=c;my+=c*(y+.5)/dy;mx+=c*X;mxx+=c*X*X;}
   const cx=mx/m;return {y:my/m,width:2.355*Math.sqrt(Math.max(0,mxx/m-cx*cx)),all};
  };
  let plumeState=plumeDrive.step(PRECIPITATION[0].hit,1/60,1440,900,plumeSites,[]);sim.splat(plumeState.packets,{aspect});
  const plumeTrack=[];let plumePeak=0;
  for(let k=0;k<=12;k++){
   if(k)for(let i=0;i<30;i++){plumeState=plumeDrive.step(PRECIPITATION[0].hit,1/60,1440,900,plumeSites,[]);sim.step(1/60,plumeState);}
   const d=sim.inspect(true).layers,h=headOf(d);for(let i=0;i<d.length;i+=4)plumePeak=Math.max(plumePeak,d[i]);
   plumeTrack.push({t:k/2,y:+h.y.toFixed(4),width:+h.width.toFixed(4),mass:h.all,finite:finite(d)});
  }
  const fatPlume={track:plumeTrack,travel:plumeTrack[0].y-Math.min(...plumeTrack.map(t=>t.y)),
   early:plumeTrack[1].y>plumeTrack[0].y?0:plumeTrack[0].y-plumeTrack[2].y,late:plumeTrack[4].y-plumeTrack[8].y,
   widening:plumeTrack[8].width/plumeTrack[1].width,drift:plumeTrack.at(-1).mass/plumeTrack[0].mass-1,peak:plumePeak,finite:plumeTrack.every(t=>t.finite)};
  const error=gl.getError(),bytes=sim.bytes;sim.dispose();
  return {grid:sim.size??{nx,ny,dx,dy,layers:L,slab},bytes,projection:{iterations:600,before,after,reduction:after.rms/before.rms,depthFlow},transport,separated,finiteDrops,single,optical:{maxAlphaDifference,supportMismatch},removal,seeds:gathering,plume:fatPlume,glError:error};
 });
 console.log(JSON.stringify(result,null,1));
 if(o.out)fs.writeFileSync(o.out,JSON.stringify(result,null,2));
 const fail=m=>{console.error('FAIL',m);process.exitCode=1;};
 if(result.error||result.glError)fail(result.error||'gl error');
 else{
  if(!(result.projection.reduction<.02))fail('projection');
  if(!(result.projection.depthFlow>1))fail('the projected water moves across depth');
  if(!result.transport.finite||Math.max(Math.abs(result.transport.drift.black),Math.abs(result.transport.drift.ivory))>.005)fail('transport conservation');
  if(!(result.transport.crossedDepth>=1))fail('pigment crosses between slabs with the water');
  if(!(result.separated.layer1Black>.9&&result.separated.layer4Ivory>.9))fail('separated lobes in still water');
  if(!(result.finiteDrops.released===result.finiteDrops.expected&&result.finiteDrops.released>0))fail('every landed drop releases one packet');
  if(!(result.finiteDrops.maxGain<.003))fail('held scroll adds no pigment');
  if(!(result.finiteDrops.descent>.04))fail('heads descend');
  if(!(result.single.settled<.16&&result.single.track.every((t,i,a)=>!i||t.depth>=a[i-1].depth-.01)))fail('a head descends steadily towards its level');
  if(result.optical.maxAlphaDifference>1e-5||result.optical.supportMismatch)fail('stage changes extinction');
  if(!(result.removal.error<.002))fail('removal transaction');
  const S=result.seeds;
  if(!(S.reads.every(r=>r.finite)&&S.swirl.every(s=>[s.core,s.inner,s.outer].every(Number.isFinite))))fail('the seeds keep every value finite');
  if(S.after.own.some((v,c)=>!(v>=S.before.own[c]+.15)))fail('each seed gathers its own colour into its core');
  if(!(Math.abs(S.after.foreign-S.before.foreign)<=.02))fail('the black seed leaves the ivory where it is');
  if(!S.reads.every(r=>r.mass.every(e=>Math.abs(e)<=.002)))fail('the pre-balance mass holds under the pull');
  if(!S.reads.every(r=>r.peak<=6.3))fail('no layer is pulled past the cap');
  if(S.reads.some(r=>r.saturated))fail('no pigment at the clamp');
  if(S.reads.some(r=>r.capped))fail('no water at the speed cap');
  if(S.reads.some(r=>r.outside))fail('no drift past a seed\'s bound');
  if(!(S.swirl[0].core>0&&S.swirl[1].core<0))fail('each seed turns its water its own way');
  if(S.swirl.some(s=>!(s.outer<=.15*s.inner)))fail('no swirl past a seed\'s reach');
  const fat=result.plume;
  if(!(fat.finite&&Math.abs(fat.drift)<.005))fail('a plume conserves its ink');
  if(!(fat.travel>.3))fail('a fat plume falls a long way');
  if(!(fat.early>fat.late))fail('a plume slows as it falls');
  if(!(fat.widening>1.5))fail('its cap widens as it slows');
  if(!(fat.peak<4))fail('nothing collapses towards the concentration ceiling');
 }
}finally{await browser.close();}
process.exit(process.exitCode??0);
