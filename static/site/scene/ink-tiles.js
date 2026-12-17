import {INK_ASSEMBLY} from './ink-assembly.js';
import {PLUMES,tankCamera,projectTank,smooth,mix} from './ink-tank.js';
import {project,startSlots} from './staunton.js';
import {sampleInkMaterial} from './ink-material-sampling.js';
import {SCULPTURE_PERIOD} from './ink-material-clock.js';
import {eyeSpace,nearFilm,swimCamera} from './ink-swim.js';
import {sweepToBoard,waterDepth} from './ink-field.js';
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

// Each wisp releases two folds in the bath. The plinth fold peels off
// underneath the piece. The free one rolls off one side of its shoulder.
// Their offsets live in the same world units as the parent sculpture.
export function tileOrigin(origin,scale,tall,footing,phase){
  const hand=Math.sin(phase*2.13)<0?-1:1;
  const dx=footing?.47*Math.cos(phase):hand*(.76+.25*Math.cos(phase));
  const dy=footing?-.45*tall-.24-.13*Math.cos(phase*2.4):.70*Math.sin(phase*1.48);
  const dz=footing?.32*Math.sin(phase):.66*Math.cos(phase+.57);
  return [origin[0]+scale*dx,origin[1]+scale*dy,origin[2]+scale*dz];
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
      const {join,slot,footing}=TILE_SCHEDULES[square];
      const root=sampleInkMaterial(plan,join+.018,donor);
      const extent = Math.min(1,aspect), reach = .032 + .012*(branch%3);
      const x = clamp(root[0] + reach*Math.cos(phase)*extent/aspect,.074,.926);
      const d = clamp(root[1] + (.024 + reach*Math.sin(phase))*extent,.14,.86);
      const z = clamp(root[2] + .048*Math.sin(phase+.62),.055,.94);
      // Scaling all three dimensions makes the wet volume proportional to its share.
      const relativeMass=tileMass[square]/meanMass;
      const volumeScale=Math.cbrt(relativeMass);
      // Follow the current carrying this sculpture. The foot stays
      // close, while the spare fold leaves on a wider tangent.
      const site=plan.meta.sites?.find(s=>s.slot===slot);
      const arcX=site?.arcX??0,arcY=site?.arcY??0;
      const width=footing?.044:.217+.038*Math.cos(4.8*phase);
      const sweepX=(footing?.84:.30)*arcX+width*Math.sin(2.7*phase);
      const sweepY=(footing?.83:.27)*arcY+width*Math.cos(1.6*phase)-(footing?.033:0);
      return {x,d,z,root,width:extent*.089*volumeScale,phase,donor,owner,volumeScale,sweepX,sweepY};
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
      // A backwards seek can precede the creation of the 3D pocket.
      // Clear its last projected coordinates and visibility in that case.
      if(P<timing.peel)data.fill(0,j+15,j+STRIDE);
    }
  }
  function draw({w,h,box,lens,swim,foldTexture,sculptureSeconds=0,poses},board) {
    if(!active || !cam || !board.texture)return;
    const view=tankCamera(lastP),phase=2*Math.PI*sculptureSeconds/SCULPTURE_PERIOD;
    const aspect=w/h;
    const camera=swim??swimCamera(lastP,aspect);
    if(poses)for(const pose of poses){
      if(!pose.field)continue;
      const {origin,scale}=pose.field;
      const group=INK_ASSEMBLY.pieces[pose.slot];
      for(const square of [group.square,group.inside]){
        const j=square*STRIDE;
        const {footing,peel,bias}=TILE_SCHEDULES[square];
        const seed=seeds[square],flight=data[j+6],turn=seed.phase;
        const start=tileOrigin(origin,scale,pose.tall,footing,turn);
        const [u,v,d]=project(cam,[square%8-3.5,.053*(1-data[j+13]),(square>>3)-3.5]);
        const target=[(box[0]+(.5+.5*u)*box[2])/w,1-(box[1]+(.5-.5*v)*box[3])/h];
        // Aim at the actual projection of the cell. The same moving eye
        // sees the piece and its two charges through the turn.
        const world=sweepToBoard(start,target,flight,aspect,seed.sweepX,seed.sweepY,.62*Math.sin(turn));
        const [x,y,z]=eyeSpace(camera,world);
        const k=h/Math.max(.08,z);
        const size=scale*seed.volumeScale*((footing?.43:.52)+.07*Math.sin(turn));
        const seat=7.5*box[2]/(2*h*cam.tanY*cam.aspect*d);
        const unit=mix(size,seat,flight);
        const escape=smooth(peel-.003,peel+.025+.015*bias,lastP);
        const visible=nearFilm(z,Math.max(.10,1.04*unit),2.55*unit,aspect);
        // A plume rolls into depth as the lens skims over it. Only the
        // water-facing lip remains visible on the way past the near plane.
        const close=smooth(.14,.42,k*unit/h);
        const span=mix(k*unit,h*.195,.87*close);
        const retreat=smooth(.84,.89,lastP);
        // Remain in the donor until the local wisps begin to unroll.
        // Sign carries the origin and magnitude the near-plane coverage.
        data[j+15]=(footing?1:-1)*escape*visible*(1-.52*close);
        data[j+16]=w*.5+k*x;data[j+17]=h*.5+k*y;data[j+18]=span;
        data[j+19]=mix(waterDepth(z+.84*unit),.077,Math.max(close,retreat));
        // The folds turn about their own centres. Their trajectories
        // remain independent of idle motion and roll in the local chart.
        const lift=1.01+.35*Math.sin(turn+11*(lastP-peel)+.71*Math.sin(phase+.53*square));
        const elev=mix(lift,1.19,.77*close);
        const roll=(1-flight)*(.61*Math.sin(turn+14*lastP)+.42*Math.cos(square*2.4+phase));
        data[j+20]=Math.sin(elev);data[j+21]=Math.cos(elev);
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
      const x=flight>=1?landingX:mix(free[0]*viewportW,baseX,coupling)-spanY*eddy;
      const y=flight>=1?landingY:mix((1-free[1])*viewportH,viewportH-baseY,coupling)-spanX*eddy;
      return {square,plume:plume.id,donor:seeds[square]?.donor,white:plume.white,x,y,flight,spread,cure};
    });
  }
  return {prepare,draw,reserve,get active(){return active;},get bytes(){return TILE_INSTANCE_BYTES;},
    stats(track=false){return {plumes:PLUMES.length,moving,spreading,wet,docked,materialTime:time,deposited:Array.from(deposited),...(track?{centers:centers()}:{})};},
    dispose(){gl.deleteBuffer(buffer);gl.deleteVertexArray(vao);}};
}
