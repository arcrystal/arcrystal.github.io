import {INK_ASSEMBLY} from './ink-assembly.js';
import {PLUMES,tankCamera,projectTank,smooth,mix} from './ink-tank.js';
import {project,startSlots,TYPES} from './staunton.js';
import {sampleInkMaterial} from './ink-material-sampling.js';
import {SCULPTURE_PERIOD} from './ink-material-clock.js';
import {eyeSpace,nearFilm} from './ink-swim.js';
import {fromOverlook,pocket,waterDepth} from './ink-field.js';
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

// Empty cells have no plinth to carry them. A vortex draws each out of
// its own current, across the loose sculpture field and back to its file.
// Interleaved irrational strides keep neighbouring rows at different
// elevations and distances without any frame-to-frame randomness.
function driftingPool(frame,seed,free,P,peel,w,h){
  const lift=smooth(peel-.022,peel+.024,P);
  const angle=seed.phase+17*(P-peel);
  const radius=.058*Math.min(w,h);
  const spread=l=>.5+(l-.5)*(1-.34*seed.near);
  const x=w*spread(seed.poolX)+radius*Math.sin(angle);
  const y=h*spread(seed.poolY)+radius*Math.cos(angle);
  frame.x=mix(free[0]*w,x,lift);
  frame.y=mix(free[1]*h,y,lift);
  frame.z=mix(free[2],.135+.292*seed.near,lift);
  frame.scale=seed.width*h*(.87+.19*seed.near);
}

// The occupied squares rise with a secondary fold. During a long
// suspension the fold describes a broad, unequal orbit about the base.
// Its last sweep finishes at the actual plinth with zero relative speed.
function plinthOrbit(frame,phase,P,peel,depart,w,h){
  if(P>=depart||depart-peel<=.005)return;
  const span=depart-peel,age=P-peel;
  const travel=smooth(peel-.005,depart,P);
  const hand=Math.sin(2.9*phase)<0?-1:1;
  const angle=phase+hand*age*(17+7*Math.cos(phase));
  const lift=smooth(.005,.062,span)*(1-travel);
  const radius=Math.min(frame.scale,.115*Math.min(w,h))*lift*(1.14+.40*Math.sin(phase*1.9));
  frame.x+=radius*Math.cos(angle);
  frame.y+=radius*(.96*Math.sin(angle)+.16);
  frame.z+=.068*lift*Math.cos(angle+.4);
}

// Scatter the floating sheets through the gaps between crowns. Choose
// once per layout from a low-discrepancy sequence. Stretch the exclusion
// region vertically at a tall piece, and leave room for the caption.
function scatterSheets(seeds,aspect){
  const sx=Math.max(1,aspect),sy=Math.max(1,1/aspect);
  const occupied=home.map((piece,i)=>{
    const [,,,,u,v]=pocket(i,aspect);
    return [u,v,TYPES[piece.type]==='P'?.69:.47];
  });
  for(const [i,seed] of seeds.entries()){
    let best=-1;
    for(let j=0;j<96;j++){
      const n=i*96+j;
      const u=.063+.874*((n*.754877666+.16)%1);
      const v=.108+.766*((n*.569840291+.38)%1);
      if(v<.15&&Math.abs(u-.5)<.16)continue;
      let gap=Infinity;
      for(const [x,y,height] of occupied){
        const dx=(u-x)*sx,dy=(v-y)*sy*height;
        gap=Math.min(gap,dx*dx+dy*dy);
        if(gap<=best)break;
      }
      if(gap>best){best=gap;seed.u=u;seed.v=v;}
    }
    occupied.push([seed.u,seed.v,1]);
  }
}

// Each pool occupies a different eddy off its parent's shoulder. The
// broad white sheet at e4 crosses above the diving eye, with the dark
// one at a5 farther along its line of travel. No board exists yet.
function projectPool(frame,pose,square,seed,P,swim,w,h){
  if(!pose.field||!swim)return 1;
  const {phase,u,v,width}=seed;
  const {center,unit}=pose.field;
  const a=phase+13*P,hand=square%3===1?-1:1;
  const lobe=unit*(1.01+.64*Math.sin(1.45*phase));
  let at=[center[0]+lobe*Math.sin(a),center[1]+hand*unit*(.78+.52*Math.cos(a)),
    center[2]+.74*unit*Math.cos(a+.44)];
  const spread=smooth(.859,.884,P);
  if(square===36)at=[.382+.06*Math.sin(a),-.105,6.99];
  if(square===24)at=[1.25,-1.32,7.96];
  const {depart}=TILE_SCHEDULES[square];
  const float=1-smooth(.891,Math.max(.916,depart+.021),P);
  const ripple=.012*Math.min(w,h);
  frame.x=mix(frame.x,w*u+ripple*Math.sin(phase+33*P),float);
  frame.y=mix(frame.y,h*v+ripple*Math.cos(phase+29*P),float);
  frame.scale=mix(frame.scale,width*h*(.70+.073*Math.cos(phase)),float);
  const d=6.3+2.1*Math.sin(phase*1.71);
  const arrival=fromOverlook(frame.x/w,frame.y/h,d,w/h);
  const [x,y,z]=eyeSpace(swim,at.map((v,i)=>mix(v,arrival[i],spread)));
  const size=mix(square===36?.45:unit*(.41+.075*Math.sin(phase)),frame.scale*d/h,spread);
  const k=h/Math.max(.08,z);
  frame.x=w*.5+k*x;frame.y=h*.5+k*y;
  frame.z=waterDepth(z);frame.scale=k*size;
  return nearFilm(z,.60*size,1.44*size,w/h);
}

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
      const poolX=.09+.82*((square*.754877666+.38)%1);
      const poolY=.09+.82*((square*.569840291+.16)%1);
      const near=.5+.5*Math.sin(phase*3.24+1.41*square);
      return {x,d,z,root,width:extent*.089*Math.cbrt(relativeMass),phase,donor,owner,poolX,poolY,near};
    });
    scatterSheets(seeds,aspect);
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
  function draw({w,h,box,lens,swim,foldTexture,sculptureSeconds=0,poses},board) {
    if(!active || !cam || !board.texture)return;
    // Some pools slip from the foot, others split directly from a
    // nearby current. Interior cells keep their original donor in view
    // until launch, even when the associated piece has already landed.
    const view=tankCamera(lastP),phase=2*Math.PI*sculptureSeconds/SCULPTURE_PERIOD;

    if(poses)for(const pose of poses){
      const group=INK_ASSEMBLY.pieces[pose.slot];
      for(const square of [group.square,group.inside]){
        const j=square*STRIDE;
        const {footing,peel,bias,depart}=TILE_SCHEDULES[square];
        const frame=footingFrame(pose,footing);
        // Keep the square's charge in its donor current through the close
        // pass. Let the first sheets separate one at a time as the view
        // opens, reaching full coverage before the first wet outline.
        const escape=smooth(peel-.003,peel+.026+.015*bias,lastP);
        if(footing){
          plinthOrbit(frame,data[j+7],lastP,peel,depart,w,h);
          frame.scale*=.76+.12*Math.cos(3.1*data[j+7]);
        }else{
          const free=projectTank(data[j],data[j+1],data[j+2],view,w/h);
          driftingPool(frame,seeds[square],free,lastP,peel,w,h);
        }
        const visibility=projectPool(frame,pose,square,seeds[square],lastP,swim,w,h);
        const flight=data[j+6];
        if(flight>0&&flight<1){
          const target=project(cam,[square%8-3.5,0,(square>>3)-3.5]);
          bankPool(frame,flight,data[j+7],footing,target,w,h,box);
        }
        // Keep unseparated ink in the parent mist until its own eddy
        // stirs. Sign carries the origin and magnitude its visibility.
        data[j+15]=(footing?1:-1)*escape*visibility;
        data[j+16]=frame.x;data[j+17]=frame.y;data[j+18]=frame.scale;data[j+19]=frame.z;
        // Roll the free face towards the light while it stretches.
        // This keeps the jet's folds legible even in the shallow view.
        const tip=footing?.77*escape+.23*smooth(0,.45,flight):1;
        const skim=square===36?smooth(.84,.852,lastP)*(1-smooth(.860,.879,lastP)):0;
        const lift=1.04+.41*Math.sin(data[j+7]+11*(lastP-peel)+.71*Math.sin(phase+.53*square));
        const elev=mix(mix(pose.elev,lift,tip),.80,skim);
        data[j+20]=Math.sin(elev);data[j+21]=Math.cos(elev);
        const roll=mix(pose.roll+(1-flight)*(.86*Math.sin(data[j+7]+14*lastP)+.51*Math.cos(square*2.4+phase)),.57,skim);
        data[j+22]=Math.sin(roll);data[j+23]=Math.cos(roll);
      }
    }
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,data);gl.bindBuffer(gl.ARRAY_BUFFER,null);
    const {U,p}=programs.inkTile;
    gl.useProgram(p);
    gl.uniform3fv(U.uInkLens,lens);gl.uniform4fv(U.uCam,view);gl.uniform1f(U.uAspect,w/h);
    gl.uniform4fv(U.uBox,box);gl.uniform3fv(U.uEye,cam.eye);
    gl.uniform4f(U.uBoardBasis,cam.up[1],cam.up[2],cam.fwd[1],cam.fwd[2]);
    gl.uniform2f(U.uBoardTan,cam.tanY*cam.aspect,cam.tanY);gl.uniform2f(U.uScreen,w,h);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,board.texture);gl.uniform1i(U.uBoard,0);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,foldTexture);gl.uniform1i(U.uFolds,1);
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,board.geometry);gl.uniform1i(U.uGeometry,2);
    gl.uniform1f(U.uPhase,phase);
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
