#!/usr/bin/env node
// One plume in an otherwise empty tank, on the real compiled solver (no scene): released by the real drive at its
// impact, then stepped for --secs seconds of the water's own time. Reports, each half second, the head (the deepest
// 30 % of the drop's ink): its depth below release, speed and width; the stem (the share of rows between the release
// and the head with ink in them); the peak concentration; and the ambient water's speed. Writes a side-view sheet
// (the ink summed through the depth, as the camera sees it) every second.
//   node tools/site/ink_plume_probe.mjs [--drops 0,1] [--secs 12] [--out DIR] [--mobile]
import fs from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {launch} from './cdp.mjs';
const {values:o}=parseArgs({options:{base:{type:'string',default:'http://127.0.0.1:8100'},drops:{type:'string',default:'0,1,8'},
 secs:{type:'string',default:'12'},out:{type:'string',default:'scene-shots/ink-plume-probe'},mobile:{type:'boolean',default:false}}});
fs.mkdirSync(o.out,{recursive:true});
const browser=await launch({preset:'gpu'});
try{
 const page=await browser.newPage({width:800,height:800,timeout:300000});
 await page.goto(o.base+'/static/site/scene/ink-sim.js');
 const report=[];
 for(const id of o.drops.split(',').map(Number)){
  const r=await page.eval(async(id,secs,mobile)=>{
   const {createInkSim}=await import('/static/site/scene/ink-sim.js');
   const {INK_SIM_PROGRAMS}=await import('/static/site/scene/glsl/ink-sim.js');
   const {createInkDrive,dropPacket}=await import('/static/site/scene/ink-fluid.js');
   const {PRECIPITATION}=await import('/static/site/scene/ink-tank.js');
   const {birthSites}=await import('/static/site/scene/living-ink-plan.js');
   const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl2');
   const vertex='#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0,1);}';
   const compile=(name,fs)=>{
    const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(name+': '+gl.getShaderInfoLog(s));return s;};
    const p=gl.createProgram(),v=shader(gl.VERTEX_SHADER,vertex),f=shader(gl.FRAGMENT_SHADER,fs);
    gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(name+': '+gl.getProgramInfoLog(p));
    const U={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const n=gl.getActiveUniform(p,i).name.replace(/\[0\]$/,'');U[n]=gl.getUniformLocation(p,n);}
    return {p,U};
   };
   const programs={};for(const {name,fs}of INK_SIM_PROGRAMS)programs[name]=compile(name,fs);
   const W=mobile?390:1440,H=mobile?844:900,aspect=W/H;
   const sim=createInkSim(gl,mobile,programs);sim.resize(W,H);
   if(!sim.usable||!sim.ready())return {error:'float targets unavailable'};
   const {nx,ny,dx,dy,layers:L}=sim.size,drop=PRECIPITATION[id],sites=birthSites(aspect),c=drop.white?1:0;
   sim.seed({progress:drop.hit});
   const drive=createInkDrive(19711,L,{only:new Set([id])});
   const series=[],sheets=[];let start=null;
   let peakAt=null;const field=layers=>{const f=new Float32Array(dx*dy);let peak=0;for(let z=0;z<L;z++)for(let i=0;i<dx*dy;i++){const a=layers[4*(z*dx*dy+i)+c];f[i]+=a;if(a>peak){peak=a;peakAt=[+((i%dx+.5)/dx).toFixed(3),+((Math.floor(i/dx)+.5)/dy).toFixed(3),z];}}return {f,peak};};
   function measure(t){
    const d=sim.inspect(true),{f,peak}=field(d.layers);
    let total=0;const rows=new Float64Array(dy);for(let y=0;y<dy;y++)for(let x=0;x<dx;x++){const a=f[x+dx*y];rows[y]+=a;total+=a;}
    // The head: the deepest 30 % of the ink (rows from the bottom up).
    let acc=0,cut=0;for(let y=0;y<dy;y++){acc+=rows[y];if(acc>=.3*total){cut=y;break;}}
    let m=0,my=0,mx=0,mxx=0;
    for(let y=0;y<=cut;y++)for(let x=0;x<dx;x++){const a=f[x+dx*y],X=(x+.5)/dx*aspect,Y=(y+.5)/dy;m+=a;my+=a*Y;mx+=a*X;mxx+=a*X*X;}
    const headY=my/Math.max(m,1e-9),headX=mx/Math.max(m,1e-9),width=2.355*Math.sqrt(Math.max(0,mxx/Math.max(m,1e-9)-headX*headX));
    start??={y:headY,total};
    // The stem: rows between the release and the head that carry ink near the axis.
    const top=Math.min(dy-1,Math.round(start.y*dy)),bottom=Math.round(headY*dy)+Math.round(.5*width*dy);
    let rowsInked=0,rowsAll=0;
    for(let y=bottom;y<=top;y++){rowsAll++;let best=0;for(let x=Math.max(0,Math.round((headX-.6*width)/aspect*dx));x<Math.min(dx,Math.round((headX+.6*width)/aspect*dx));x++)best=Math.max(best,f[x+dx*y]);if(best>.05)rowsInked++;}
    // Ambient water speed (sh/s) where there is no ink.
    let s2=0,n=0;const v=d.velocity;
    for(let z=0;z<L;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
     const fx=Math.min(dx-1,Math.floor((x+.5)/nx*dx)),fy=Math.min(dy-1,Math.floor((y+.5)/ny*dy));if(f[fx+dx*fy]>.03)continue;
     const k=4*(x+nx*(y+ny*z));s2+=(v[k]**2+v[k+1]**2)/(ny*ny);n++;
    }
    series.push({t:+t.toFixed(2),travel:+(start.y-headY).toFixed(4),width:+width.toFixed(4),stem:rowsAll?+(rowsInked/rowsAll).toFixed(3):1,
     peak:+peak.toFixed(3),peakAt,mass:+(total/start.total).toFixed(4),ambient:+Math.sqrt(s2/Math.max(1,n)).toFixed(4)});
    return f;
   }
   function sheet(f){
    const cv=document.createElement('canvas');cv.width=dx;cv.height=dy;const x=cv.getContext('2d'),img=x.createImageData(dx,dy);
    for(let y=0;y<dy;y++)for(let i=0;i<dx;i++){const a=f[i+dx*y],T=Math.exp(-1.6*a),g=Math.round(255*(c?1-.75*(1-T):T)),k=4*(i+dx*(dy-1-y));img.data[k]=img.data[k+1]=img.data[k+2]=c?Math.round(60+195*(1-T)):g;img.data[k+3]=255;}
    x.putImageData(img,0,0);return cv.toDataURL('image/png');
   }
   const dt=1/60;let t=0;
   let state=drive.step(drop.hit,dt,W,H,sites,[]);sim.splat(state.packets,{aspect});sim.step(dt,state);t+=dt;
   sheets.push(sheet(measure(0)));
   for(let k=1;k<=secs*2;k++){
    for(let i=0;i<30;i++){state=drive.step(drop.hit,dt,W,H,sites,[]);if(state.packets.length)sim.splat(state.packets,{aspect});sim.step(dt,state);t+=dt;}
    const f=measure(t);if(k%2===0)sheets.push(sheet(f));
   }
   const level=sites[drop.parent];
   return {id,white:drop.white,radius:drop.radius,plunge:drop.plunge,size:sim.size,series,sheets,
    packet:dropPacket(drop,aspect,L,0,level)};
  },id,Number(o.secs),o.mobile);
  if(r.error)throw Error(r.error);
  const dir=path.join(o.out,`drop${id}`);fs.mkdirSync(dir,{recursive:true});
  r.sheets.forEach((u,i)=>fs.writeFileSync(path.join(dir,`t${String(i).padStart(2,'0')}.png`),Buffer.from(u.split(',')[1],'base64')));
  delete r.sheets;report.push(r);
  console.log(`drop ${id} (${r.white?'ivory':'black'}, radius ${r.radius.toFixed(3)}, plunge ${r.plunge.toFixed(2)}): packet R ${r.packet.radius.toFixed(3)} level ${r.packet.level.toFixed(2)}`);
  for(const s of r.series)if(Math.round(s.t*2)%2===0)console.log(`  t ${s.t.toFixed(1).padStart(4)}  travel ${s.travel.toFixed(3)}  width ${s.width.toFixed(3)}  stem ${s.stem.toFixed(2)}  peak ${s.peak.toFixed(2)} at ${JSON.stringify(s.peakAt)}  mass ${s.mass.toFixed(3)}  ambient ${s.ambient.toFixed(3)}`);
 }
 fs.writeFileSync(path.join(o.out,'probe.json'),JSON.stringify(report,null,1));
 const problems=page.problems();if(problems.exceptions.length||problems.consoleErrors.length)console.log('problems',JSON.stringify(problems).slice(0,800));
}finally{await browser.close();}
