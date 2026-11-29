#!/usr/bin/env node
// Empty cavities stay empty. These GPU fixtures draw actual partial occupied
// volumes using the production piece profiles and material, then compare only
// the fully supplied/cured endpoint with the resting piece.
import fs from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {launch} from './cdp.mjs';
const {values:o}=parseArgs({options:{out:{type:'string'},base:{type:'string',default:'http://127.0.0.1:8100'}}});
const browser=await launch({preset:'gpu'});
try{
 const page=await browser.newPage({width:800,height:800});
 await page.goto(o.base+'/static/site/scene/glsl/living-ink.js');
 const result=await page.eval(async()=>{
  const [{INK_PIECE},{createBoard3D},{TALL,TYPES},{nucleiOf,fillRadius},{buildInkRegistration},{occupancyLayout}]=await Promise.all([
   import('/static/site/scene/glsl/living-ink.js'),import('/static/site/scene/board3d.js'),
   import('/static/site/scene/staunton.js'),import('/static/site/scene/living-ink-plan.js'),
   import('/static/site/scene/ink-registration.js'),import('/static/site/scene/ink-occupancy.js')]);
  const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl2');
  if(!gl||!gl.getExtension('EXT_color_buffer_float'))return {error:'Float WebGL2 targets unavailable'};
  const board=createBoard3D(gl),start=performance.now();
  while(!board.ready()){
   if(performance.now()-start>30000)return {error:'Piece profiles timed out'};
   await new Promise(r=>setTimeout(r,30));
  }
  const vertex='#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0,1);}';
  function program(fs){
   const compile=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
   const p=gl.createProgram(),v=compile(gl.VERTEX_SHADER,vertex),f=compile(gl.FRAGMENT_SHADER,fs);
   gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
   const U={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const name=gl.getActiveUniform(p,i).name.replace(/\[0\]$/,'');U[name]=gl.getUniformLocation(p,name);}
   gl.deleteShader(v);gl.deleteShader(f);return {p,U};
  }
  const piece=program(INK_PIECE),W=192,H=240,fb=gl.createFramebuffer(),output=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,output);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,W,H);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,output,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)return {error:'Incomplete check target'};
  function texture(unit,fmt,w,h,data,format=gl.RGBA,filter=gl.LINEAR){
   const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);
   gl.texImage2D(gl.TEXTURE_2D,0,fmt,w,h,0,format,gl.FLOAT,data);
   for(const [key,value]of [[gl.TEXTURE_MIN_FILTER,filter],[gl.TEXTURE_MAG_FILTER,filter],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,key,value);
   return t;
  }
  const table=buildInkRegistration();texture(3,gl.RGBA16F,table.width,table.height,table.data);
  // Constant optical studies isolate geometry and occupied material from the
  // photographed reference's exposure. The actual carved profiles are used.
  texture(4,gl.R16F,1,1,new Float32Array([.5]),gl.RED);texture(5,gl.R16F,1,1,new Float32Array([.5]),gl.RED);
  texture(6,gl.RG16F,1,1,new Float32Array([0,0]),gl.RG);texture(7,gl.RG16F,1,1,new Float32Array([0,0]),gl.RG);
  texture(13,gl.RGBA16F,1,1,new Float32Array([1,.1,1,0]));
  const layout=occupancyLayout(1,false,0),slot=layout.slots[0],N=slot.n;
  const packedData=new Float32Array(layout.width*layout.height),packedBits=new Uint32Array(packedData.buffer),halfValues=new Float16Array(2),halfBits=new Uint16Array(halfValues.buffer);
  const massData=new Float32Array(layout.width*layout.height*2),capacityData=new Float32Array(layout.width*layout.height*4);
  for(let k=0;k<slot.count;k++)capacityData.set([1,0,1,0],4*(slot.offset+k));
  const packedTexture=texture(2,gl.R32F,layout.width,layout.height,packedData,gl.RED,gl.NEAREST);
  const occupancy=texture(8,gl.RG16F,layout.width,layout.height,massData,gl.RG,gl.NEAREST);
  texture(9,gl.RGBA16F,layout.width,layout.height,capacityData,gl.RGBA,gl.NEAREST);
  function segmentDistance(p,a,b){let along=0,length=0;for(let k=0;k<3;k++){along+=(p[k]-a[k])*(b[k]-a[k]);length+=(b[k]-a[k])**2;}const t=Math.max(0,Math.min(1,along/length));return Math.sqrt(p.reduce((r,v,k)=>r+(v-a[k]-t*(b[k]-a[k]))**2,0));}
  let fullyOccupied=false;
  function setState(kind,concentration=1,age=20){
   fullyOccupied=kind==='full'&&concentration===1&&age>.8;
   massData.fill(0);
   for(let z=0;z<N;z++)for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const X=(x+.5)/N*1.1-.55,Y=(y+.5)/N,Z=(z+.5)/N*1.1-.55;
    const occupied=kind==='full'||kind==='right'&&X>.025;
    let m=occupied?concentration:0;
    if(kind==='filament'){
     const trunk=Math.hypot(X+.025-.035*Math.sin(Y*8),Z-.025*Math.cos(Y*5));
     let density=Y>.11&&Y<.91?Math.exp(-((trunk/.043)**2)):0;
     for(const [a,b,r]of [[[-.03,.67,0],[.31,.65,.015],.042],[[-.03,.67,0],[-.12,.91,.025],.032],[[-.03,.40,0],[.15,.15,.015],.048],[[-.03,.40,0],[-.16,.16,-.025],.038]])density=Math.max(density,Math.exp(-((segmentDistance([X,Y,Z],a,b)/r)**2)));
     m=concentration*density;
    }
    const k=2*(slot.offset+x+N*(y+N*z));massData[k]=m;massData[k+1]=m*age;halfValues[0]=m;halfValues[1]=Math.max(.0001,age);packedBits[k/2]=halfBits[0]|(halfBits[1]<<16);
   }
   gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,packedTexture);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,layout.width,layout.height,gl.RED,gl.FLOAT,packedData);
   gl.activeTexture(gl.TEXTURE8);gl.bindTexture(gl.TEXTURE_2D,occupancy);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,layout.width,layout.height,gl.RG,gl.FLOAT,massData);
  }
  function draw({type=3,black=true,guide=false,entry=false,supplied=false,fill=0,growth=1,set=1,occ=true,packed=false,yaw=.35,elev=.28,P=.99}={}){
   const {p,U}=piece,tall=TALL[TYPES[type]];
   gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,W,H);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.SCISSOR_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
   gl.useProgram(p);board.bindPieceProfiles(U);
   gl.uniform1i(U.uRegistration,3);gl.uniform1i(U.uKnightPigment,4);gl.uniform1i(U.uFigurePigment,5);gl.uniform1i(U.uLiveDye,6);gl.uniform1i(U.uLiveDeposit,7);gl.uniform1f(U.uStudies,0);
   gl.uniform4f(U.uPose,W*.5,H*.5,126,5);gl.uniform4f(U.uTurn,yaw,-.06,elev,growth);gl.uniform4f(U.uModel,type,Number(black),tall,.54);
   gl.uniform2f(U.uSlope,.018,-.015);gl.uniform3fv(U.uNuclei,nucleiOf(type).flat());gl.uniform1f(U.uSeed,7);
   gl.uniform2f(U.uInkOrientation,0,.35);gl.uniform2f(U.uCure,fillRadius(type,growth),set);
   gl.uniform1i(U.uGuideMode,guide?1:0);gl.uniform1i(U.uEntryGuideMode,Number(entry));gl.uniform1f(U.uOccFill,fill);gl.uniform1f(U.uOccInletWidth,.085);gl.uniform2f(U.uFigureSize,W,H);gl.uniform4f(U.uGather,.7,set,1,0);gl.uniform1f(U.uProgress,P);
   gl.uniform1i(U.uOccEnabled,occ?1:0);gl.uniform1i(U.uOccFull,Number(fullyOccupied));gl.uniform1i(U.uHasOccStats,Number(supplied));gl.uniform1i(U.uOccStats,13);gl.uniform1i(U.uOccRenderTexture,2);gl.uniform1i(U.uUsePackedVolume,Number(packed));gl.uniform1i(U.uOccupancy,8);gl.uniform1i(U.uOccCapacity,9);gl.uniform4f(U.uOccFrame,slot.offset,N,layout.width,0);gl.uniform1i(U.uPieceId,1);
   gl.drawArrays(gl.TRIANGLES,0,3);const data=new Float32Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.FLOAT,data);return data;
  }
  function metrics(data){let alpha=0,visible=0,opaque=0;for(let i=3;i<data.length;i+=4){alpha+=data[i];visible+=Number(data[i]>.01);opaque+=Number(data[i]>.95);}return {alpha,visible,opaque};}
  const images=[];
  function image(label,data){
   const c=document.createElement('canvas');c.width=W;c.height=H;const ctx=c.getContext('2d'),pixels=ctx.createImageData(W,H);
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const from=4*(x+W*y),to=4*(x+W*(H-1-y)),a=Math.min(1,Math.max(0,data[from+3]));
    for(let k=0;k<3;k++)pixels.data[to+k]=Math.round(255*Math.min(1,Math.max(0,data[from+k]+(1-a)*[.80,.78,.72][k])));pixels.data[to+3]=255;
   }
   ctx.putImageData(pixels,0,0);images.push({label,url:c.toDataURL('image/png')});
  }
  // A flow target must be exactly the same projected inlet that can accept
  // pigment; otherwise a filament can stop at a nonreceiving outer shell.
  const intakeAgreement=[];setState('empty');
  for(let type=0;type<6;type++)for(const fill of [0,.5,.98]){
   const guide=draw({type,guide:true,fill}),entry=draw({type,entry:true,fill});let mismatch=0,receiving=0;
   for(let i=3;i<entry.length;i+=4){const a=guide[i]>.001,b=entry[i]>.001;receiving+=Number(b);mismatch+=Number(a!==b);}
   intakeAgreement.push({type:TYPES[type],fill,mismatch,receiving});
  }
  setState('filament',.65,.18);
  const unpackedFractional=draw({set:0,growth:.3}),packedFractional=draw({set:0,growth:.3,packed:true});
  let fractionalPackedError=0;for(let i=0;i<unpackedFractional.length;i++)fractionalPackedError+=Math.abs(unpackedFractional[i]-packedFractional[i]);fractionalPackedError/=unpackedFractional.length;
  const suppliedGuide=metrics(draw({guide:true,supplied:true})),suppliedEntry=metrics(draw({entry:true,supplied:true}));
  const empty=[];setState('empty');
  for(const P of [.78,.9,1.04,1.19])empty.push({P,...metrics(draw({P,set:1,growth:1}))});
  image('empty-late',draw({P:1.19}));
  const guide=draw({guide:true,occ:false}),final=draw({occ:false});
  setState('filament',.65,0);const filament=draw({set:0,growth:.2});image('filament',filament);
  setState('right',1,0);const half=draw({set:0,growth:.5});image('one-sided',half);
  const angled=draw({set:0,growth:.5,yaw:1.05,elev:.55});image('one-sided-oblique',angled);
  let emptyBodyPixels=0,partialBodyPixels=0;
  for(let i=3;i<final.length;i+=4)if(final[i]>.5){if(half[i]<.01)emptyBodyPixels++;if(half[i]>.01)partialBodyPixels++;}
  const packedFilament=draw({set:0,growth:.5,packed:true,yaw:1.05,elev:.55});image('packed-one-sided-oblique',packedFilament);let packedError=0;for(let i=0;i<angled.length;i++)packedError+=Math.abs(packedFilament[i]-angled[i]);packedError/=angled.length;
  const partial={packedError,filament:metrics(filament),half:metrics(half),oblique:metrics(angled),final:metrics(final),emptyBodyPixels,partialBodyPixels};
  const supply=[];for(const density of [0,.1,.35,.7,1]){setState('right',density,0);supply.push({density,...metrics(draw({set:0,growth:.5}))});}
  const endpoints=[];
  setState('full',1,20);
  for(let type=0;type<6;type++)for(const black of [true,false]){
   const supplied=draw({type,black}),rest=draw({type,black,occ:false});let mismatch=0,colorError=0,channelError=0,count=0;
   for(let i=0;i<supplied.length;i+=4){
    if((supplied[i+3]>.5)!=(rest[i+3]>.5))mismatch++;
    for(let c=0;c<4;c++)channelError=Math.max(channelError,Math.abs(supplied[i+c]-rest[i+c]));
    if(rest[i+3]>.5){for(let c=0;c<3;c++)colorError+=Math.abs(supplied[i+c]-rest[i+c]);count++;}
   }
   endpoints.push({type:TYPES[type],black,mismatch,maxChannelError:channelError,meanColorError:colorError/Math.max(1,3*count),pixels:count});
  }
  image('filled-cured',draw());
  setState('right',1,0);const first=draw({set:0,growth:.5});
  const stopped=draw({set:1,growth:1,P:1.19});
  const stoppedSupply={before:metrics(first),after:metrics(stopped),maxGrowth:metrics(stopped).alpha-metrics(first).alpha};
  const error=gl.getError();board.dispose();
  return {atlas:{width:layout.width,height:layout.height,n:N},suppliedGuide,suppliedEntry,fractionalPackedError,intakeAgreement,empty,partial,supply,endpoints,stoppedSupply,images,glError:error};
 });
 const images=result.images??[];delete result.images;
 if(o.out){fs.mkdirSync(o.out,{recursive:true});for(const i of images)fs.writeFileSync(path.join(o.out,i.label+'.png'),Buffer.from(i.url.split(',')[1],'base64'));fs.writeFileSync(path.join(o.out,'report.json'),JSON.stringify(result,null,2)+'\n');}
 console.log(JSON.stringify(result,null,2));
 if(result.error||result.glError||result.suppliedGuide?.visible||result.suppliedEntry?.visible||result.fractionalPackedError>.005||result.intakeAgreement?.some(x=>x.mismatch||x.receiving<20)||result.empty?.some(s=>s.alpha>.001||s.visible)||!result.partial?.filament.visible||result.partial.packedError>.005||result.partial.emptyBodyPixels<20||result.partial.partialBodyPixels<20||result.endpoints?.some(s=>s.pixels<20||s.mismatch||s.meanColorError>1/255)||result.supply?.some((v,i,a)=>i>0&&v.alpha<a[i-1].alpha-.001)||Math.abs(result.stoppedSupply?.maxGrowth??1)>.01)process.exitCode=1;
}finally{await browser.close();}
process.exit(process.exitCode??0);
