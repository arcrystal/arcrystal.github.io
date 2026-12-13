import {INK_ASSEMBLY} from './ink-assembly.js';
import {PLUMES,tankCamera,projectTank,smooth,mix} from './ink-tank.js';
import {project} from './staunton.js';
import {sampleInkMaterial} from './ink-material-plan.js';
import {SCULPTURE_PERIOD} from './ink-material-clock.js';
import {TILE_SCHEDULES, TILE_FIRST_RELEASE, TILE_LAST_DOCK, TILE_RESERVE, TILE_SEGMENTS, tilePoolSection, tileFormation, tileTransfer, plumeTileFraction} from './ink-tiles-plan.js';

// The last two attributes are the moving tangent plane of the plinth.
// Its center is the perspective projection of the actual piece's foot.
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
const emptyBoard = {slots:Array(32).fill(null), marks:null};
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const pigmentOfSquare = i => ((i % 8 + (i >> 3)) & 1) === 0 ? 1 : 0;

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
    // Make the source for the wafers' cured surface the very same empty board
    // used for a landing. An initial direct seek can otherwise find a replay
    // position with men standing over the texels a suspended tile samples.
    if(needsInkBoard)needsInkBoard=!board.render(box,emptyBoard);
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
    // Draw both skins on the same moving plane until the inner one
    // peels away. A high piece and its file may use different dyes.
    if(poses)for(const pose of poses){
      const group=INK_ASSEMBLY.pieces[pose.slot];
      for(const square of [group.square,group.inside]){
        const j=square*STRIDE;
        const {footing}=TILE_SCHEDULES[square];
        const frame=footingFrame(pose,footing);
        data[j+15]=footing?1:-1;
        data[j+16]=frame.x;data[j+17]=frame.y;data[j+18]=frame.scale;data[j+19]=frame.z;
        data[j+20]=Math.sin(pose.elev);data[j+21]=Math.cos(pose.elev);
        data[j+22]=Math.sin(pose.roll);data[j+23]=Math.cos(pose.roll);
      }
    }
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,data);gl.bindBuffer(gl.ARRAY_BUFFER,null);
    const {U,p}=programs.inkTile;
    gl.useProgram(p);
    gl.uniform4fv(U.uCam,tankCamera(lastP));gl.uniform1f(U.uAspect,w/h);
    gl.uniform4fv(U.uBox,box);gl.uniform3fv(U.uEye,cam.eye);
    gl.uniform4f(U.uBoardBasis,cam.up[1],cam.up[2],cam.fwd[1],cam.fwd[2]);
    gl.uniform2f(U.uBoardTan,cam.tanY*cam.aspect,cam.tanY);gl.uniform2f(U.uScreen,w,h);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,board.texture);gl.uniform1i(U.uBoard,0);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,foldTexture);gl.uniform1i(U.uFolds,1);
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
      const mass=arrived?1:data[j+8],seed=data[j+7],scale=data[j+4],width=data[j+3];
      const flight=arrived?1:data[j+6],spread=arrived?1:data[j+12],cure=arrived?1:data[j+13];
      const shape=arrived?1:data[j+14],loose=1-shape;
      const pulse=4*spread*(1-spread),bend=seed-1.5*mass;
      const lx=scale*loose*(.21*Math.sin(bend)+.11*Math.sin(2*bend+.8*seed))*Math.exp(.20*pulse*Math.sin(seed+2.1*spread));
      const ly=.18*pulse*lx*Math.cos(1.6*seed);
      const h=scale*loose*(.15*Math.sin(bend)-.10*Math.sin(seed))+.48*loose*data[j+5]*mix(1.48,1,shape);
      const turn=.68*Math.sin(seed)+.32*Math.cos(2*seed),pitch=1.08+.28*Math.sin(3.17*seed)-.36*mass;
      const rx=lx*Math.cos(turn)-ly*Math.sin(turn),ry=lx*Math.sin(turn)+ly*Math.cos(turn);
      const depth=ry*Math.sin(pitch)-h*Math.cos(pitch),roll=.29*Math.sin(.7*seed);
      const free=projectTank(data[j]+width*(rx*Math.cos(roll)-depth*Math.sin(roll))/aspect,
        data[j+1]+width*(rx*Math.sin(roll)+depth*Math.cos(roll)),
        data[j+2]+width*(ry*Math.cos(pitch)+h*Math.sin(pitch))*1.32,view,aspect);
      const board=project(cam,[square%8-3.5+lx,h*(1-flight)+.053*(1-cure)*flight,(square>>3)-3.5+ly]);
      const landingX=boardBox[0]+(.5+.5*board[0])*boardBox[2],landingY=boardBox[1]+(.5-.5*board[1])*boardBox[3];
      const footing=data[j+15]>0;
      const coupling=Math.abs(data[j+15])*smooth(.018,.83,mass);
      const join=footing?smooth(.96,1,flight):flight;
      const plateScale=data[j+18]*(footing?1:.77),yLocal=h*data[j+23]-lx*data[j+22];
      const baseX=data[j+16]+plateScale*(lx*data[j+23]+h*data[j+22]);
      const baseY=data[j+17]+plateScale*(yLocal*data[j+21]-ly*data[j+20]);
      const spanX=free[0]*viewportW-baseX,spanY=free[1]*viewportH-baseY;
      const eddy=.19*Math.sin(seed+coupling*4.6)*4*coupling*(1-coupling)*data[j+18]/Math.max(1,Math.hypot(spanX,spanY));
      const x=mix(mix(free[0]*viewportW,baseX,coupling)-spanY*eddy,landingX,footing?join:smooth(.32,1,join));
      const y=mix(mix((1-free[1])*viewportH,viewportH-baseY,coupling)-spanX*eddy,landingY,join);
      return {square,plume:plume.id,donor:seeds[square]?.donor,white:plume.white,x,y,flight,spread,cure};
    });
  }
  return {prepare,draw,reserve,get active(){return active;},get bytes(){return TILE_INSTANCE_BYTES;},
    stats(track=false){return {plumes:PLUMES.length,moving,spreading,wet,docked,materialTime:time,deposited:Array.from(deposited),...(track?{centers:centers()}:{})};},
    dispose(){gl.deleteBuffer(buffer);gl.deleteVertexArray(vao);}};
}
