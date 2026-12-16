#!/usr/bin/env node
// Direct renderer studies. No diagnostic branches ship in the homepage.
// node tools/site/ink_sculpture_study.mjs --base http://127.0.0.1:8100 --out /tmp/ink --study flight
// --study frozen holds the world at --phase .835 and flies the whole route.
// --study fixed holds the eye at --phase .56 through the plunge and formation.
// Both render real pigments, tiles and pieces against the same neutral water.
import fs from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {launch,parseSize} from './cdp.mjs';
const {values:o}=parseArgs({options:{
  base:{type:'string',default:'http://127.0.0.1:8100'},out:{type:'string'},
  study:{type:'string',default:'flight'},frames:{type:'string',default:'181'},
  size:{type:'string',default:'1440x900'},phase:{type:'string'},
}});
const count=Number(o.frames),phase=Number(o.phase??(o.study==='frozen'?.835:.56));
const modes=['ink','flight','material','frozen','fixed'];
if(!o.out||!modes.includes(o.study)||!Number.isInteger(count)||count<2)throw Error('Supply --out DIR, --study '+modes.join('|')+' and at least two frames');
if(o.phase!==undefined&&(!['frozen','fixed'].includes(o.study)||!(phase>=0&&phase<=1.2)))throw Error('--phase requires frozen or fixed and a value between 0 and 1.2');
const dir=path.resolve(o.out);
fs.mkdirSync(dir,{recursive:true});
const size=parseSize(o.size,{dpr:1}),browser=await launch({preset:'gpu'});
try{
 const page=await browser.newPage({...size,timeout:90000});
 await page.goto(o.base+'/static/site/scene/ink-material.js');
 await page.eval(async({width:W,height:H,mobile},study,phase)=>{
  const root='/static/site/scene/';
  const [materials,boards,assembly,sampling,clock,lerp,folds]=await Promise.all(
    ['ink-material','board3d','ink-assembly','ink-material-sampling','ink-material-clock','../lerp','glsl/ink-tendrils'].map(p=>import(root+p+'.js')));
  const canvas=document.createElement('canvas');
  canvas.width=Math.round(W*devicePixelRatio);canvas.height=Math.round(H*devicePixelRatio);
  const gl=canvas.getContext('webgl2',{preserveDrawingBuffer:true});
  if(!gl)throw Error('These studies require WebGL2');
  const ink=study==='ink',flight=study==='flight';
  const frozen=study==='frozen',fixed=study==='fixed',full=frozen||fixed;
  // Keep the front pair of plumes and every real parcel belonging to them.
  if(ink)window.Worker=class extends window.Worker{
   constructor(...args){super(...args);this.addEventListener('message',({data})=>{
    if(!data.meta)return;
    const n=data.meta.nodeData;
    for(let i=0;i<n.length;i+=16)if(n[i+3]%16>1)n[i]=0;
   });}
  };
  // The neutral pass keeps the exact occupied surface, projection and
  // normal. Replace only its light response in this isolated context.
  const shader=gl.shaderSource.bind(gl);
  if(flight)gl.shaderSource=(handle,source)=>{
   if(source.includes('uMassFraction')&&source.includes('bodyField(')){
    const pos=source.indexOf('vec3 q=rotateBody(p)+vec3(0,uModel.z*.5,0);');
    if(pos<0)throw Error('Update the diagnostic normal pass for the current shader');
    source=source.slice(0,pos)+`{
     float light=max(0.,dot(n,normalize(vec3(-.45,.82,.36))));
     float rim=pow(1.-clamp(dot(n,-rd),0.,1.),3.);
     o=vec4(vec3(.22+.55*light+.21*rim),1.);
     gl_FragDepth=1.-clamp(uModel.w+.021*dot(p,-fwd),.01,.98);return;
    }`+source.slice(pos);
   }
   shader(handle,source);
  };
  // Show just the measured plumes, with their membranes and no intake overlay.
  const instances=gl.drawArraysInstanced.bind(gl);
  if(!full)gl.drawArraysInstanced=(mode,start,n,total)=>{
   if(n!==folds.TENDRIL_VERTICES)instances(mode,start,n,total);
  };
  const board=boards.createBoard3D(gl,{coarse:mobile}),material=materials.createInkMaterial(gl,mobile);
  const deadline=performance.now()+70000;
  while(!material.ready()){
   if(material.failed()||performance.now()>deadline)throw Error('Material preparation failed');
   material.prepare(W,H,board);await new Promise(r=>setTimeout(r,24));
  }
  function program(vs,fs){
   const p=gl.createProgram(),U={};
   for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
    const s=gl.createShader(type);shader(s,src);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(p,s);gl.deleteShader(s);
   }
   gl.linkProgram(p);
   if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
   for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
    const name=gl.getActiveUniform(p,i).name.replace(/\[0\]$/,'');
    U[name]=gl.getUniformLocation(p,name);
   }
   return {p,U};
  }
  let tiles;
  if(full){
   const {createInkTiles}=await import(root+'ink-tiles.js');
   const {INK_TILE_VERTEX,INK_TILE_FRAGMENT}=await import(root+'glsl/ink-tiles.js');
   tiles=createInkTiles(gl,{inkTile:program(INK_TILE_VERTEX,INK_TILE_FRAGMENT)});
  }
  const {VERTEX}=await import(root+'glsl/index.js');
  const blit=program(VERTEX,`#version 300 es
    precision highp float;uniform sampler2D a,b,c;uniform vec2 size;uniform vec3 lens;out vec4 o;
    void main(){
     vec2 uv=gl_FragCoord.xy/size;
     float v=uv.y-.24*(uv.x-.5)*(uv.x-.5);
     vec3 bg=mix(vec3(.022,.082,.126),vec3(.118,.387,.438),v);
     if(${flight})bg=mix(vec3(.048),vec3(.16),v);
     // The figures are already projected at display resolution. The
     // pigment on each side of them is stored on the uncropped sensor.
     vec2 tank=lens.xy+(uv-lens.xy)/lens.z;
     vec4 x=texture(a,tank),y=texture(b,uv),z=texture(c,tank);
     if(${ink||full})bg=x.rgb+bg*(1.-x.a);
     bg=y.rgb+bg*(1.-y.a);
     if(${ink||full})bg=z.rgb+bg*(1.-z.a);
     o=vec4(bg,1.);
    }`);
  const {meta}=material,focus=[1,28,3,29,7,19];
  const scale=Math.min(H/900,W/640);
  const live=[W-685*scale,242*scale,548*scale,457*scale];
  const {inkRaw,inkEase,transitP}=lerp;
  const model=clock.createInkMaterialClock();
  // Capture every material clock and the unprojected poses together,
  // including the exact frame of each sheet while it peels from its donor.
  function worldAt(P,time){
   const {sculptureSeconds,flowSeconds,precipitation,material:q,bodyTimes}=
    model.sample(P,time,{input:true,sites:meta.sites,massCurves:material.massCurves});
   const box=assembly.inkAssemblyBox(P,W,H,live);
   tiles.prepare(P,q,W,H,box,board,material.tilePlan,bodyTimes);
   const poses=sampling.materialPoses(meta,precipitation,W,H,box,undefined,bodyTimes);
   return {box,precipitation,time,state:{poses,bodyTimes,sculptureSeconds,heldSeconds:flowSeconds,
    materialP:q,bloomP:P,tilesActive:tiles.active,tileReserve:tiles.reserve,drawTiles:ctx=>tiles.draw(ctx,board)}};
  }
  const still=frozen?worldAt(phase,0):null;
  function resolve(cameraP,cell){
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
   const {width:w,height:h}=canvas;
   gl.viewport(0,0,w,h);gl.useProgram(blit.p);gl.uniform2f(blit.U.size,w,h);
   gl.uniform3fv(blit.U.lens,assembly.inkLens(cameraP));
   for(const [i,key] of ['rear','figures','front'].entries()){
    gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,material.textures[key]);gl.uniform1i(blit.U['abc'[i]],i);
   }
   if(cell!==undefined){
    gl.enable(gl.SCISSOR_TEST);gl.scissor(cell%3*w/3,cell<3?h/2:0,w/3,h/2);
   }
   gl.drawArrays(gl.TRIANGLES,0,3);gl.disable(gl.SCISSOR_TEST);
  }
  // Keep the knight's surface shader in its portrait while holding
  // the projection still. Camera motion is tested in the flight pass.
  let portrait;
  // Identify the figure program directly at draw time.
  const draw=gl.drawArrays.bind(gl);
  if(study==='material')gl.drawArrays=(kind,first,n)=>{
   if(kind===gl.TRIANGLE_STRIP&&n===4){
    const u=gl.getUniformLocation(gl.getParameter(gl.CURRENT_PROGRAM),'uCameraP');
    if(u)gl.uniform1f(u,portrait);
   }
   draw(kind,first,n);
  };
  window.renderStudy=t=>{
   const {out,wide}=assembly.KNIGHT_SHOT;
   const [from,to]=frozen?[out,wide]:fixed?[.34,wide]:ink?[.34,.729]:flight?[.799,.93]:[.69,.85];
   // With a stationary eye, sample the material progression evenly
   // instead of devoting most of the study to the long camera bank.
   const P=fixed?from+t*(to-from):transitP(inkEase(inkRaw(from)+t*(inkRaw(to)-inkRaw(from))));
   if(full){
    const {precipitation,box,time,state}=still??worldAt(P,t*6);
    const cameraP=fixed?phase:P;
    if(!material.draw(precipitation,W,H,box,time,board,{...state,cameraP}))throw Error('Missing study draw');
    resolve(cameraP);
   }else legacyStudy(P,t);
   if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error during study');
   return canvas.toDataURL('image/jpeg',.975).split(',')[1];
  };
  function legacyStudy(P,t){
   const {sculptureSeconds,flowSeconds,precipitation}=model.sample(P,t*6,{input:true});
   const box=assembly.inkAssemblyBox(P,W,H,live);
   const times=meta.sites.map((s,i)=>{
    if(flight)return meta.end;
    if(ink)return precipitation;
    // All six studies show the same collected fraction. Let the last
    // liquid film continue to set while the camera remains stationary.
    const fraction=Math.min(1,.028+.972*t/.82);
    let a=s.formStart,b=s.formEnd;
    for(let k=0;k<16;k++){
     const m=(a+b)*.5;
     if(sampling.materialGrowth(meta,m,i)<fraction)a=m;else b=m;
    }
    return t<.82?(a+b)*.5:s.formEnd+(t-.82)*.25;
   });
   const poses=sampling.materialPoses(meta,P,W,H,box);
   if(!flight&&!ink)for(const p of poses){
    const cell=focus.indexOf(p.slot);
    Object.assign(p,{field:undefined,x:W*((cell%3+.5)/3),y:H*(cell<3?.746:.251),pixels:.371*H/p.tall,
     spin:meta.sites.find(s=>s.slot===p.slot).piece.spin,roll:0,elev:.27,distance:5,
     slopeX:0,slopeY:0,flight:cell<0?1:0});
   }
   // The four-key rolling cache is local to one progress value. Render
   // a fresh pass per collection time and resolve just the matching cell.
   const cells=ink||flight?1:focus.length;
   for(let j=0;j<cells;j++){
    const anchor=ink?precipitation:flight?P:times[meta.sites.findIndex(s=>s.slot===focus[j])];
    portrait=anchor;
    const local=ink||flight?times:new Array(32).fill(anchor);
    if(!material.draw(anchor,W,H,box,t*6,board,{poses,cameraP:flight?P:.56,materialP:anchor,bodyTimes:local,sculptureSeconds,heldSeconds:flowSeconds}))throw Error('Missing study draw');
    resolve(flight?P:.56,cells===1?undefined:j);
   }
  }
 },size,o.study,phase);
 for(let i=0;i<count;i++){
  const jpeg=await page.eval(t=>window.renderStudy(t),i/(count-1));
  fs.writeFileSync(path.join(dir,String(i).padStart(5,'0')+'.jpg'),Buffer.from(jpeg,'base64'));
 }
 const problems=page.problems();
 if(problems.consoleErrors.length||problems.exceptions.length)throw Error(JSON.stringify(problems));
 console.log(o.study,count,dir);
}finally{await browser.close();}
