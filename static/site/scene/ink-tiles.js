import {INK_ASSEMBLY} from './ink-assembly.js';
import {PLUMES,tankCamera,projectTank,smooth,mix} from './ink-tank.js';
import {project,startSlots} from './staunton.js';
import {sampleInkMaterial} from './ink-material-sampling.js';
import {SCULPTURE_PERIOD} from './ink-material-clock.js';
import {TILE_SCHEDULES, TILE_FIRST_RELEASE, TILE_LAST_DOCK, TILE_RESERVE, TILE_SEGMENTS, tilePoolSection, tileFormation, tileTransfer, plumeTileFraction} from './ink-tiles-plan.js';

// Project the foot before the square's charge detaches from it.
export const TILE_INSTANCE_STRIDE = 24;
export function footingFrame(pose,footing=true){
  const {roll,elev,tall,distance,pixels,slopeX,slopeY}=pose;
  const y=-.5*tall-(footing?.008:.039);
  const dx=y*Math.sin(roll),dy=y*Math.cos(roll);
  const depth=-dy*Math.sin(elev);
  const scale=pixels*distance/(distance+depth);
  return {x:pose.x+scale*(dx-slopeX*depth),y:pose.y+scale*(dy*Math.cos(elev)-slopeY*depth),
    scale,z:pose.z-.021*depth-(footing?.004:.019)};
}
const STRIDE = TILE_INSTANCE_STRIDE;
export const TILE_INSTANCE_BYTES = 64 * STRIDE * Float32Array.BYTES_PER_ELEMENT;
const home = startSlots();
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const pigmentOfSquare = i => ((i % 8 + (i >> 3)) & 1) === 0 ? 1 : 0;

// A rotating control point bends the flight away from the chord to the
// landing. The shader interpolates from here to the actual board, so the
// displacement is proportional to 4t(1-t) and disappears at both ends.
function bankPool(frame,t,seed,footing,target,w,h,box){
  const dx=box[0]+(.5+.5*target[0])*box[2]-frame.x;
  const dy=h-box[1]-(.5-.5*target[1])*box[3]-frame.y;
  const hand=Math.sin(seed*3.71)<0?-1:1;
  const phase=seed+hand*t*(1.7+.67*Math.cos(2.4*seed));
  const arc=Math.min(Math.min(w,h)*.14,.46*frame.scale+.23*Math.hypot(dx,dy));
  const sweep=4*t*arc*(footing?.63:1.);
  const edgeX=smooth(0,arc*1.4,Math.min(frame.x,w-frame.x));
  const edgeY=smooth(0,arc*1.4,Math.min(frame.y,h-frame.y));
  frame.x+=edgeX*sweep*Math.cos(phase);
  frame.y+=edgeY*sweep*(.77*Math.sin(phase)+.18*Math.cos(2*phase+seed));
}

// Each instance carries its moving pool center, scale, material state and roll.
export function createInkTiles(gl, programs) {
  const buffer = gl.createBuffer(), vao = gl.createVertexArray();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, TILE_INSTANCE_BYTES, gl.DYNAMIC_DRAW);
  for (let field = 0; field < 6; field++) {
    gl.enableVertexAttribArray(field);
    gl.vertexAttribPointer(field, 4, gl.FLOAT, false, STRIDE*4, field*16);
    gl.vertexAttribDivisor(field, 1);
  }
  gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER,null);
  const data = new Float32Array(64 * STRIDE), reserve = new Float32Array(PLUMES.length);
  const ids = Array.from({length:64}, (_, i) => PLUMES.find(p=>p.file === i%8 && Number(p.white) === pigmentOfSquare(i)));
  let seeds = [], siteAspect = 0, sourceMass = null, cam = null, boardWidth = 0, boardHeight = 0, needsInkBoard = true;
  const arrived={slots:Array(32).fill(null),marks:null};
  let active = false, deposited = new Float32Array(64), moving = 0, wet = 0, spreading = 0, docked = 0, lastP = 0, time = 0;
  let viewportW=0,viewportH=0,boardBox=null;

  function rebuild(aspect,plan) {
    const {tileMass,tileDonors,nodeData}=plan.meta;
    siteAspect = aspect;
    sourceMass = tileMass;
    const meanMass=tileMass.reduce((sum,mass)=>sum+mass,0)/64;
    seeds = ids.map((plume, square) => {
      const branch = (square >> 4), phase = plume.seed + branch*2.399963 + (square%8)*.73;
      const donor=tileDonors[square],owner=nodeData[16*donor+2];
      const join=TILE_SCHEDULES[square].join;
      const root=sampleInkMaterial(plan,join+.018,donor);
      const extent = Math.min(1,aspect), reach = .032 + .012*(branch%3);
      const x = clamp(root[0] + reach*Math.cos(phase)*extent/aspect,.074,.926);
      const d = clamp(root[1] + (.024 + reach*Math.sin(phase))*extent,.14,.86);
      const z = clamp(root[2] + .048*Math.sin(phase+.62),.055,.94);
      // Scaling all three dimensions makes the wet volume proportional to its share.
      const relativeMass=tileMass[square]/meanMass;
      return {x,d,z,root,width:extent*.089*Math.cbrt(relativeMass),phase,donor,owner};
    });
  }
  function prepare(P,q,w,h,box,board,plan,bodyTimes) {
    active = Math.max(P,q) > TILE_FIRST_RELEASE && P < TILE_LAST_DOCK;
    reserve.forEach((_,i)=>{const plume=PLUMES[i];reserve[i]=TILE_RESERVE*(1-plumeTileFraction(q,plume.id,plume.file,plume.white));});
    lastP = P; time = q;
    viewportW=w;viewportH=h;boardBox=box;
    if (!active) {
      deposited.fill(P >= TILE_LAST_DOCK ? 1 : 0); docked=P>=TILE_LAST_DOCK?64:0; moving=wet=spreading=0;needsInkBoard=true;
      return;
    }
    const aspect=w/h;
    if (aspect!==siteAspect || plan.meta.tileMass!==sourceMass) rebuild(aspect,plan);
    if(box[2]!==boardWidth||box[3]!==boardHeight){boardWidth=box[2];boardHeight=box[3];needsInkBoard=true;}
    // A new pool must spread behind the silhouette of any piece already
    // seated in front of it. Refresh that geometry on each crossing in
    // either direction, before the tile draw samples the shared board.
    for(let slot=0;slot<32;slot++){
      const piece=P>=INK_ASSEMBLY.pieces[slot].land?home[slot]:null;
      if(arrived.slots[slot]!==piece){arrived.slots[slot]=piece;needsInkBoard=true;}
    }
    if(needsInkBoard)needsInkBoard=!board.render(box,arrived);
    cam=board.camera;
    docked=moving=wet=spreading=0;
    for(let i=0;i<64;i++){
      const seed=seeds[i], timing=TILE_SCHEDULES[i];
      const {withdrawn,deposited:mass}=tileTransfer(q,i);
      // The mesh stays owned until the actual dock crossing. Rounding a value
      // just shy of one to Float32 must not retire it a frame early.
      const {unfurl,flight,spread,cure}=tileFormation(P,timing);
      deposited[i]=mass;
      if(P>=timing.dock)docked++;
      else if(P>=timing.outline)wet++;
      else if(P>=timing.contact)spreading++;
      else if(flight>0)moving++;
      const j=i*STRIDE;
      data[j]=seed.x;data[j+1]=seed.d;data[j+2]=seed.z;data[j+3]=seed.width;
      // A strip is entrained in the donor at first. Its supply point slows
      // to rest in the water as the leading edge begins its trip to the board.
      if (withdrawn > 0 && mass < 1) {
        const coreTime=bodyTimes?.[seed.owner]??q;
        const t=clamp((coreTime-timing.join)/.036,0,1);
        const sourceTime=coreTime<timing.join?coreTime:timing.join+.036*(t-t*t*t*(1-.5*t));
        sampleInkMaterial(plan,sourceTime,seed.donor,data,j,true);
        data[j]+=(seed.x-seed.root[0])*mass;
        data[j+1]+=(seed.d-seed.root[1])*mass;
        data[j+2]+=(seed.z-seed.root[2])*mass;
        // The trailing edge still feeds from the real donor as the other
        // end peels off. Its attachment reaches zero at full transfer.
        sampleInkMaterial(plan,coreTime,seed.donor,data,j+9,true);
      }else{
        data[j+9]=seed.x;data[j+10]=seed.d;data[j+11]=seed.z;
      }
      const {areaScale,thickness,shape}=tilePoolSection(withdrawn,mass,flight,spread,unfurl);
      data[j+4]=areaScale;
      data[j+5]=thickness;
      data[j+6]=flight;
      data[j+7]=seed.phase;
      data[j+8]=mass;
      data[j+12]=spread;
      data[j+13]=P>=timing.dock?1:Math.min(1-2**-24,cure);
      data[j+14]=shape;
    }
  }
  function draw({w,h,box,foldTexture,sculptureSeconds=0,poses},board) {
    if(!active || !cam || !board.texture)return;
    // Some pools slip from the foot, others split directly from a
    // nearby current. Interior cells keep their original donor in view
    // until launch, even when the associated piece has already landed.
    const view=tankCamera(lastP);
    if(poses)for(const pose of poses){
      const group=INK_ASSEMBLY.pieces[pose.slot];
      for(const square of [group.square,group.inside]){
        const j=square*STRIDE;
        const {footing,depart,bias}=TILE_SCHEDULES[square];
        const frame=footingFrame(pose,footing);
        if(!footing){
          const free=projectTank(data[j],data[j+1],data[j+2],view,w/h);
          frame.x=mix(frame.x,w*free[0],.74);
          frame.y=mix(frame.y,h*free[1],.74);
        }
        const flight=data[j+6];
        if(flight>0&&flight<1){
          const target=project(cam,[square%8-3.5,0,(square>>3)-3.5]);
          bankPool(frame,flight,data[j+7],footing,target,w,h,box);
        }
        // Keep unseparated ink in the parent mist until its own eddy
        // stirs. Sign carries the origin and magnitude its visibility.
        const start=depart-(footing?.052:.031)*(1+bias);
        data[j+15]=(footing?1:-1)*smooth(start,depart+.027,lastP);
        data[j+16]=frame.x;data[j+17]=frame.y;data[j+18]=frame.scale;data[j+19]=frame.z;
        // Roll the free face towards the light while it stretches.
        // This keeps the jet's folds legible even in the shallow view.
        const tip=footing?smooth(0,.45,flight):1;
        const elev=mix(pose.elev,.84+.24*Math.sin(data[j+7]),tip);
        data[j+20]=Math.sin(elev);data[j+21]=Math.cos(elev);
        data[j+22]=Math.sin(pose.roll);data[j+23]=Math.cos(pose.roll);
      }
    }
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,data);gl.bindBuffer(gl.ARRAY_BUFFER,null);
    const {U,p}=programs.inkTile;
    gl.useProgram(p);
    gl.uniform4fv(U.uCam,view);gl.uniform1f(U.uAspect,w/h);
    gl.uniform4fv(U.uBox,box);gl.uniform3fv(U.uEye,cam.eye);
    gl.uniform4f(U.uBoardBasis,cam.up[1],cam.up[2],cam.fwd[1],cam.fwd[2]);
    gl.uniform2f(U.uBoardTan,cam.tanY*cam.aspect,cam.tanY);gl.uniform2f(U.uScreen,w,h);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,board.texture);gl.uniform1i(U.uBoard,0);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,foldTexture);gl.uniform1i(U.uFolds,1);
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,board.geometry);gl.uniform1i(U.uGeometry,2);
    gl.uniform1f(U.uPhase,2*Math.PI*sculptureSeconds/SCULPTURE_PERIOD);
    gl.drawArraysInstanced(gl.TRIANGLES,0,48*TILE_SEGMENTS,64);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(null);
  }
  // The center vertex of the visible face in top-left CSS coordinates. Only
  // film diagnostics request it; normal frames do no extra projections.
  function centers(){
    if(!cam||!boardBox)return [];
    const aspect=viewportW/viewportH,view=tankCamera(lastP);
    return ids.map((plume,square)=>{
      if(time<=TILE_SCHEDULES[square].release)return null;
      const j=square*STRIDE,arrived=lastP>=TILE_SCHEDULES[square].dock;
      const mass=arrived?1:data[j+8],seed=data[j+7];
      const flight=arrived?1:data[j+6],spread=arrived?1:data[j+12],cure=arrived?1:data[j+13];
      // Curl, bank and rim motion all vanish at the material origin.
      const free=projectTank(data[j],data[j+1],data[j+2],view,aspect);
      const board=project(cam,[square%8-3.5,.053*(1-cure)*flight,(square>>3)-3.5]);
      const landingX=boardBox[0]+(.5+.5*board[0])*boardBox[2],landingY=boardBox[1]+(.5-.5*board[1])*boardBox[3];
      const coupling=smooth(.018,.83,mass);
      const baseX=data[j+16],baseY=data[j+17];
      const spanX=free[0]*viewportW-baseX,spanY=free[1]*viewportH-baseY;
      const eddy=.19*Math.sin(seed+coupling*4.6)*4*coupling*(1-coupling)*data[j+18]/Math.max(1,Math.hypot(spanX,spanY));
      const x=mix(mix(free[0]*viewportW,baseX,coupling)-spanY*eddy,landingX,flight);
      const y=mix(mix((1-free[1])*viewportH,viewportH-baseY,coupling)-spanX*eddy,landingY,flight);
      return {square,plume:plume.id,donor:seeds[square]?.donor,white:plume.white,x,y,flight,spread,cure};
    });
  }
  return {prepare,draw,reserve,get active(){return active;},get bytes(){return TILE_INSTANCE_BYTES;},
    stats(track=false){return {plumes:PLUMES.length,moving,spreading,wet,docked,materialTime:time,deposited:Array.from(deposited),...(track?{centers:centers()}:{})};},
    dispose(){gl.deleteBuffer(buffer);gl.deleteVertexArray(vao);}};
}
