import assert from 'node:assert/strict';
import test from 'node:test';
import {HOLD,holdFor,inkRaw,inkEase,transitP} from '../../../static/site/lerp.js';
import {swimCamera,swimPoint,swimPoses,swimInverse,eyeSpace} from '../../../static/site/scene/ink-swim.js';
import {fromOverlook,waterDepth} from '../../../static/site/scene/ink-field.js';
import {PLUMES, CLEAR, CAMERA, projectTank, tankRayPoint} from '../../../static/site/scene/ink-tank.js';
import {clearanceAt} from '../../../static/site/scene/ink-seabed.js';
import {frameCamera,project} from '../../../static/site/scene/staunton.js';
import {INK_ASSEMBLY,KNIGHT_SHOT,inkLens,inkScreenPoint,inkAssemblyBox,swimTrack} from '../../../static/site/scene/ink-assembly.js';
import {materialSites,materialPoses,sampleInkMaterial} from '../../../static/site/scene/ink-material-plan.js';
import {footingFrame,tileOrigin,createInkTiles, TILE_INSTANCE_BYTES, TILE_INSTANCE_STRIDE as stride} from '../../../static/site/scene/ink-tiles.js';
import {
  TILE_SEGMENTS, TILE_TRANSIT, TILE_FLOW_SPAN, TILE_SCHEDULES, TILE_FIRST_OUTLINE, TILE_LAST_DOCK,
  TILE_THICKNESS, tileShape, tileFormation, tileAreaScale, tilePoolSection, tileTransfer, plumeTileFraction,
} from '../../../static/site/scene/ink-tiles-plan.js';

const near=(a,b,tolerance)=>assert.ok(Math.abs(a-b)<=tolerance,`${a} != ${b}`);

test('the incoming pigment settles into the pool over a finite transit',()=>{
  // Integrate the portion of gathered pigment which is still thickening the lens.
  const slices=512;
  for(const [square,{release,join,full,depart,contact,outline,absorb,dock}] of TILE_SCHEDULES.entries()){
    assert.ok(release<join&&join<full&&full<depart&&depart<dock&&depart<contact&&contact<outline&&outline<absorb&&absorb<dock&&dock<CLEAR[1]);
    for(let i=-1;i<=41;i++){
      const p=release+(TILE_FLOW_SPAN+TILE_TRANSIT)*i/40;
      let carried=0;
      for(let j=0;j<slices;j++){
        const age=(j+.5)*TILE_TRANSIT/slices;
        const x=(p-release-age)/TILE_FLOW_SPAN;
        if(x>0&&x<1)carried+=30*x*x*(1-x)**2*TILE_TRANSIT/(slices*TILE_FLOW_SPAN);
      }
      const {withdrawn,deposited,flowing}=tileTransfer(p,square);
      near(carried,flowing,6e-7);
      near(1-withdrawn+carried+deposited,1,6e-7);
    }
    near(tileTransfer(dock-.008,square).deposited,1,1e-14);

  }
  for(const p of [.75,.785,.832,.875,.922,.99]){
    for(const plume of PLUMES){
      const squares=Array.from({length:64},(_,square)=>square).filter(square=>
        square%8===plume.file&&Number((plume.file+(square>>3))%2===0)===plume.white);
      assert.equal(squares.length,4);
      const removed=squares.reduce((sum,square)=>sum+tileTransfer(p,square).withdrawn,0);
      near(plumeTileFraction(p,plume.id,plume.file,plume.white),removed/4,1e-14);
    }
  }
});

test('the wet cross section retains the deposited area all the way into the square corners',()=>{
  for(let j=0;j<=100;j++){
    const mass=j/100;
    const u=Math.max(0,Math.min(1,(mass-.075)/(.94-.075))),shape=u*u*(3-2*u);
    const scale=tileAreaScale(shape,mass);
    const vertices=Array.from({length:TILE_SEGMENTS},(_,i)=>{
      const a=2*Math.PI*i/TILE_SEGMENTS,c=Math.cos(a),s=Math.sin(a);
      const r=.5*scale*(1-shape+shape/Math.max(Math.abs(c),Math.abs(s)));
      return [r*c+r*s*.27*(1-shape)*Math.sin(1.37+4*mass),r*s];
    });
    const area=.5*vertices.reduce((sum,v,i)=>{
      const next=vertices[(i+1)%vertices.length];
      return sum+v[0]*next[1]-v[1]*next[0];
    },0);
    near(area,mass,6e-6);
    if(mass===1){
      for(const [x,y] of vertices)near(Math.max(Math.abs(x),Math.abs(y)),.5,1e-7);
      for(const i of [4,12,20,28])near(Math.hypot(...vertices[i]),Math.SQRT1_2,1e-7);
    }
  }
});

test('a porous sheet retains its volume as the contact mound spreads into the square',()=>{
  for(const [square,timing] of TILE_SCHEDULES.entries()){
    for(let i=0;i<=100;i++){
      const p=timing.release+(timing.dock-timing.release)*i/100;
      const {withdrawn,deposited}=tileTransfer(p,square);
      const {unfurl,flight,spread}=tileFormation(p,timing);
      const {areaScale,thickness}=tilePoolSection(withdrawn,deposited,flight,spread,unfurl);
      const shape=tileShape(deposited,flight,spread,unfurl);
      const area=(areaScale/tileAreaScale(shape,1))**2;
      const concentration=.18+.82*Math.sqrt(withdrawn);
      near(area*thickness*concentration,withdrawn*TILE_THICKNESS,1e-9);
      if(p>timing.release&&p<timing.join)assert.ok(thickness<.06,'fresh smoke stays in a thin sheet');
      if(p>=timing.outline){
        assert.equal(flight,1);
        near(areaScale,1,1e-7);
        near(thickness,TILE_THICKNESS,1e-9);
      }
    }
  }
});

test('a round pool carries liquid folds in flight and opens its corners on contact',()=>{
  const section=(flight,spread,unfurl=1)=>tilePoolSection(1,1,flight,spread,unfurl);
  const area=pool=>(pool.areaScale/tileAreaScale(pool.shape,1))**2;
  const gathered=section(0,0,0),suspended=section(0,0,.55),turned=section(0,0),contact=section(1,0);
  assert.ok(gathered.shape<.1 && area(gathered)<.7);
  assert.ok(suspended.shape>.50 && suspended.shape<.60 && area(suspended)>area(gathered));
  assert.ok(turned.shape>suspended.shape+.20 && area(turned)>area(suspended));
  assert.ok(contact.shape>turned.shape && contact.shape<.9 && area(contact)<.85);
  let held=turned.shape;
  for(let i=1;i<=40;i++){
    const approaching=section(i/40,0);
    assert.ok(approaching.shape>=held && approaching.shape-held<.025,'folds ease open on approach');
    held=approaching.shape;
  }
  let previous=contact;
  for(let i=1;i<=40;i++){
    const pool=section(1,i/40);
    assert.ok(pool.shape>=previous.shape && area(pool)>=area(previous));
    previous=pool;
  }
  near(previous.shape,1,1e-9);
  near(area(previous),1,1e-9);
});

test('the four corners develop beside their sculptures and travel through the turn',()=>{
  const count=(P,threshold)=>TILE_SCHEDULES.filter((t,i)=>{
    const {flight,spread,unfurl}=tileFormation(P,t);
    return flight<1 && tileShape(tileTransfer(P,i).deposited,flight,spread,unfurl)>threshold;
  }).length;
  const {out,wide}=KNIGHT_SHOT;
  assert.equal(count(.70,.1),0,'the knight begins gathering before the first corners open');
  // A handful of cells precede the close shot. Leave other charges
  // curled up until the eye passes the knight and banks into the field.
  for(const [p,min,max] of [[.75,4,9],[.78,10,17],[out,24,31],[.835,40,55],[.85,55,64]]){
    const open=count(p,.45);
    assert.ok(open>=min && open<=max,`${open} sheets have distinct corners at ${p}`);
  }
  assert.equal(count(wide,.6),64,'all 64 are wet, legible sheets on the return');
  for(const [square,t] of TILE_SCHEDULES.entries()){
    const {flight,spread,unfurl}=tileFormation(wide,t);
    const shape=tileShape(tileTransfer(wide,square).deposited,flight,spread,unfurl);
    assert.ok(flight>0 && flight<1 && shape<.9,'no parked square or fully straight edge in open water');
    assert.ok(Math.abs(t.depart-INK_ASSEMBLY.pieces[t.slot].launch)<.011,'each pair leaves with its piece');
    for(const pin of [HOLD.pin,HOLD.pinTouch]){
      const h=holdFor('ink',pin);
      const seconds=(a,b)=>(inkRaw(b,pin)-inkRaw(a,pin))*(h.pin*pin+h.leadIn)/.6;
      assert.ok(seconds(t.peel,t.outline)>(pin===HOLD.pin?7:4),'each charge rolls for several seconds before its outline sets');
      assert.ok(seconds(t.contact,t.dock)>(pin===HOLD.pin?.28:.16),'contact and absorption stay separate');
    }
  }
  assert.ok(TILE_SCHEDULES.every(t=>t.corners<wide && t.full<t.depart && t.contact>wide));
  assert.ok(wide<TILE_FIRST_OUTLINE && count(TILE_FIRST_OUTLINE,.7)>40);
  assert.equal(count(TILE_LAST_DOCK,.1),0);
});

test('squares leave together on the turn and spread in succession at the board',()=>{
  for(const event of ['depart','contact','outline','dock']){
    const times=TILE_SCHEDULES.map(t=>t[event]).sort((a,b)=>a-b);
    const launch=event==='depart';
    assert.ok(times.at(-1)-times[0]>(launch?.022:.15));
    const span=launch?.001:.015;
    for(let i=0;i+10<times.length;i++)assert.ok(times[i+10]-times[i]>span,'avoid synchronized batches');
  }
  const halfway=TILE_SCHEDULES.map(t=>{
    const p=transitP(inkEase((inkRaw(t.depart)+inkRaw(t.contact))/2));
    return tileFormation(p,t).flight;
  });
  assert.ok(Math.min(...halfway)<.46 && Math.max(...halfway)>.54);
  for(const timing of TILE_SCHEDULES){
    const shape=f=>{
      const time=timing.contact+f*(timing.outline-timing.contact);
      const {spread,unfurl}=tileFormation(time,timing);
      return tileShape(1,1,spread,unfurl);
    };
    assert.ok(timing.peel<timing.contact && timing.corners<timing.outline);
    assert.ok(shape(0)<.85);
    assert.ok(shape(.25)>shape(0)+.01 && shape(.75)<.98,'every pool continues to spread');
    let last=shape(0);
    for(let i=1;i<=50;i++){
      const next=shape(i/50);
      assert.ok(next>=last && next-last<.12,'corners must not snap open midway');
      last=next;
    }
    assert.equal(shape(1),1);
    const [u,v,k]=inkLens(timing.outline);
    assert.deepEqual([u,v],[.5,.5],'no bank while the square meets its image');
    const [x,y]=inkScreenPoint(timing.outline,1,1,.32,.67);
    near(u+(x-u)/k,.32,1e-10);near(v+(y-v)/k,.67,1e-10);
  }
});

// Exercise the actual instance upload and board-cache path, including direct
// entry from a played position and reverse seeks. A context records the packed
// inputs; the browser check separately compiles and draws the mesh.
test('direct, reverse and resized draws track landed silhouettes and own each wet tile to its exact dock',()=>{
  let upload;
  let views=0;
  const draws=[];
  const uniforms=new Map();
  const calls={
    createBuffer:()=>({}),createVertexArray:()=>({}),
    drawArraysInstanced:(...args)=>draws.push(args),
    bufferSubData:(_target,_offset,array)=>{upload=array.slice();},
    uniform4f:(name,...value)=>uniforms.set(name,value),
  };
  const gl=new Proxy(calls,{get:(target,key)=>target[key]??(/^[A-Z_]+$/.test(key)?key:()=>{})});
  const camera=frameCamera(523/417);
  let visible;
  const board={texture:{},geometry:{},camera,render(_box,position){views++;visible=position.slots.map(Boolean);return true;}};
  const program={p:{},U:{uBox:'box',uBoardBasis:'basis'}};
  const scene=createInkTiles(gl,{inkTile:program});
  const tileMass=Float64Array.from({length:64},(_,i)=>.7+.6*i/63);
  const tileDonors=Uint16Array.from({length:64},(_,i)=>i);
  const nodeData=new Float32Array(64*16);
  const box=[100,170,523,417],screen={w:1280,h:800,box};
  const plan={meta:{sites:materialSites(screen.w/screen.h),tileMass,tileDonors,nodeData,times:[0,1.2],boundsMin:[0,0,0],boundsMax:[1,1,1],tangentScale:64},
    records:[new Uint16Array(64*8).fill(14000),new Uint16Array(64*8).fill(28000)]};
  const bodyTimes=Float32Array.from({length:32},(_,i)=>.89+i*.0002);
  for(let i=0;i<64;i++)nodeData[16*i+2]=i%32;
  for(const record of plan.records)for(let i=0;i<64;i++)record.fill(0,8*i+3,8*i+6);
  function seek(p,q=p){
    scene.prepare(p,q,screen.w,screen.h,box,board,plan,bodyTimes);
    scene.draw(screen,board);
    if(scene.active)assert.deepEqual(visible,INK_ASSEMBLY.pieces.map(s=>p>=s.land));
    return upload;
  }
  const first=seek(.86);assert.equal(views,1);assert.equal(first.byteLength,TILE_INSTANCE_BYTES);
  const mean=tileMass.reduce((a,b)=>a+b,0)/64;
  // The entire collection uses one folded mesh pass. No additional line or
  // strip connects a figure with a suspended square.
  assert.deepEqual(draws,[['TRIANGLES',0,48*TILE_SEGMENTS,64]]);
  for(let i=0;i<64;i++){
    const width=first[stride*i+3];
    near((width/.089)**3,tileMass[i]/mean,3e-7);
    const {withdrawn,deposited}=tileTransfer(.86,i);
    const section=tilePoolSection(withdrawn,deposited,first[stride*i+6],first[stride*i+12],tileFormation(.86,TILE_SCHEDULES[i]).unfurl);
    near(first[stride*i+4],section.areaScale,1e-7);
    near(first[stride*i+5],section.thickness,3e-8);
    near(first[stride*i+8],deposited,3e-8);
  }
  const firstSquare=12, timing=TILE_SCHEDULES[firstSquare];
  const budding=seek(timing.release+.01),root=sampleInkMaterial(plan,TILE_SCHEDULES[firstSquare].join+.018,firstSquare);
  for(let axis=0;axis<3;axis++)near(budding[stride*firstSquare+axis],root[axis],3e-8);
  const liveTip=sampleInkMaterial(plan,bodyTimes[firstSquare],firstSquare);
  for(let axis=0;axis<3;axis++)near(budding[stride*firstSquare+9+axis],liveTip[axis],3e-8);
  assert.ok(budding[stride*firstSquare+4]>0&&budding[stride*firstSquare+5]>0,'gathered pigment has area and thickness before surface spreading');
  near(budding[stride*firstSquare+8],0,0);
  const square=12,{contact,outline,absorb,dock}=TILE_SCHEDULES[square];
  assert.equal(seek(contact)[stride*square+6],1);
  assert.equal(seek(contact)[stride*square+12],0);
  const outlined=seek(outline);
  near(outlined[stride*square+4],1,1e-7);
  assert.equal(outlined[stride*square+12],1);
  assert.equal(outlined[stride*square+13],0,'a full aligned square remains wet in place');
  assert.equal(seek(absorb)[stride*square+13],0);
  assert.ok(scene.stats().wet>0);
  assert.deepEqual(seek(outline),outlined,'the wet square recovers its material chart on reverse');
  assert.ok(seek(dock-1e-9)[stride*square+13]<1);
  assert.equal(seek(dock)[stride*square+13],1);
  const track=scene.stats(true).centers[square],finish=project(camera,[square%8-3.5,0,(square>>3)-3.5]);
  near(track.x,box[0]+(.5+.5*finish[0])*box[2],1e-6);
  near(track.y,box[1]+(.5-.5*finish[1])*box[3],1e-6);
  seek(TILE_LAST_DOCK+.01);
  assert.equal(scene.stats().docked,64);
  const previous=views;
  assert.deepEqual(seek(.86),first);assert.equal(views,previous+1);
  box[2]+=1;seek(.86);assert.equal(views,previous+2);
  assert.deepEqual(uniforms.get('basis'),[camera.up[1],camera.up[2],camera.fwd[1],camera.fwd[2]]);
  // Exercise the full flight projection as well as the local plinth
  // coordinates that supply each occupied pool.
  const {sites}=plan.meta;
  const sample=(P,square,projected=true)=>{
    const poses=materialPoses({sites},P,screen.w,screen.h,box,camera);
    const swim=projected?swimCamera(P,screen.w/screen.h):null;
    scene.prepare(P,P,screen.w,screen.h,box,board,plan,bodyTimes);
    scene.draw({...screen,poses,swim,lens:inkLens(P)},board);
    return {center:scene.stats(true).centers[square],poses};
  };
  sample(.681,0);
  for(let i=0;i<64;i++)assert.equal(Math.abs(upload[stride*i+15]),0,'no visible discs in a parked plume');
  const visibilityAt=P=>{
    sample(P,0);
    return TILE_SCHEDULES.map((_,i)=>Math.abs(upload[stride*i+15]));
  };
  const portrait=visibilityAt(.768);
  assert.ok(portrait.filter(x=>x>.5).length>=8 && portrait.filter(x=>x===0).length>=40,
    'the first sheets emerge while the later ones are still in their donors');
  const escape=visibilityAt(.801);
  assert.ok(escape.some(x=>x>.18 && x<.8) && escape.some(x=>x===0),'the first pools emerge before the later ones');
  // The returning eye finds the same pocket in motion. Track both
  // pigments in the viewport, including charges at different depths.
  const inView=P=>{
    const {w,h}=screen;
    const visibility=visibilityAt(P);
    return scene.stats(true).centers.filter(({x,y,square})=>{
      const [u,v]=inkScreenPoint(P,w,h,x,h-y);
      return visibility[square]>.1 && u>0 && u<w && v>0 && v<h;
    });
  };
  // A scheduled peel alone can leave every sheet outside the crop.
  // Use the actual projected centres, coverage and uploaded corner shape.
  for(const [p,min] of [[.752,4],[.768,6],[.79,8],[KNIGHT_SHOT.out,8]]){
    const visible=inView(p).filter(({square})=>{
      const j=square*stride;
      return Math.abs(upload[j+15])>.4 && upload[j+14]>.45;
    });
    assert.ok(visible.length>=min,`only ${visible.length} open sheets in view at ${p}`);
    assert.equal(new Set(visible.map(t=>t.white)).size,2,'both pigments emerge beside the knight');
  }
  for(const p of [.828,.837,.855]){
    assert.ok(inView(p).length>=3,'the dive passes nearby sheets');
  }
  // Inspect what the lens actually meets. A late peel can be quite round
  // even while the larger group is drawing closer to its square outline.
  for(const [p,low,high] of [[.768,.36,.56],[.814,.56,.69],[.837,.69,.79],[.855,.79,.83]]){
    const shapes=inView(p).filter(t=>Math.abs(upload[stride*t.square+15])>.4)
      .map(t=>upload[stride*t.square+14]).sort((a,b)=>a-b);
    const median=shapes[Math.floor(shapes.length/2)];
    assert.ok(median>low && median<high,`visible median corner shape ${median} at ${p}`);
  }
  const {wide}=KNIGHT_SHOT;
  const seen=inView(wide);
  for(const white of [0,1])assert.ok(seen.filter(t=>t.white===white).length>=24,'many inks of each colour return with the camera');
  const wideUpload=upload;
  const widths=[];
  for(const {square} of seen){
    const j=square*stride;
    near(Math.hypot(upload[j+22],upload[j+23]),1,1e-7);
    widths.push(upload[j+18]);
  }
  assert.ok(Math.max(...widths)>1.4*Math.min(...widths),'the eye sees distinct depths');
  assert.ok(visibilityAt(.97).every(alpha=>alpha===1),'all sheets are past the near plane');
  sample(wide,0);
  assert.deepEqual(upload,wideUpload,'a reverse seek restores every moving sheet');
  assert.deepEqual(visibilityAt(.768),portrait,'rewinding restores the first group of open sheets');
  assert.ok(visibilityAt(.70).every(alpha=>alpha===0),'no stale film before the first peel');
  const priorBox=box.slice();
  box.splice(0,4,...inkAssemblyBox(wide,screen.w,screen.h,[510,143,560,468]));
  const u=inView(wide).map(({x,y})=>inkScreenPoint(wide,screen.w,screen.h,x,screen.h-y)[0]/screen.w);
  assert.ok(u.filter(x=>x<.25).length>=3 && u.filter(x=>x>.75).length>=3,'both outer quarters carry approaching sheets');
  assert.ok(u.filter(x=>x>.38 && x<.62).length>=12,'the leading sheets still converge at the board');
  box.splice(0,4,...priorBox);
  for(const [id,timing] of TILE_SCHEDULES.entries()){
    const {depart,contact,dock,slot,footing}=timing;
    const launch=sample(depart,id);
    near(launch.center.flight,0,0);
    const pose=launch.poses.find(p=>p.slot===slot);
    const {origin,scale}=pose.field;
    const start=tileOrigin(origin,scale,pose.tall,footing,upload[stride*id+7]);
    const [x0,y0,z0]=eyeSpace(swimCamera(depart,screen.w/screen.h),start);
    // Some plumes have passed behind the eye by launch. Their world
    // locations still project consistently, even when wholly clipped.
    const k=screen.h/Math.max(.08,z0);
    near(launch.center.x,screen.w*.5+k*x0,.02);
    near(launch.center.y,screen.h*.5-k*y0,.02);
    const before=sample(depart-1e-6,id).center,after=sample(depart+1e-6,id).center;
    for(const axis of ['x','y'])near(.5*(before[axis]+after[axis]),launch.center[axis],.02);
    if(footing)assert.ok(dock<INK_ASSEMBLY.pieces[slot].land);
    const mid=(depart+contact)/2,at=sample(mid,id).center;
    const end=sample(contact,id).center;
    assert.equal(Math.abs(upload[stride*id+15]),1,'a sheet must fully emerge before reaching the board');
    for(const p of [contact-.00001,contact+.00001]){
      const edge=sample(p,id).center;
      near(edge.x,end.x,.001);
      near(edge.y,end.y,.001);
    }
    assert.deepEqual(sample(mid,id).center,at);
    const [x,y]=project(camera,[id%8-3.5,.053,(id>>3)-3.5]);
    near(end.x,box[0]+(.5+.5*x)*box[2],1e-5);
    near(end.y,box[1]+(.5-.5*y)*box[3],1e-5);
  }
  scene.dispose();
});

test('the collecting pieces remain scattered and keep clear of neighbouring silhouettes',()=>{
  for(const [w,h,box] of [
    [390,844,[20,396,350,292]],[844,390,[377,57,346,288]],[1440,900,[755,242,548,457]],
    [1280,800,[510,143,560,468]],
    [2180,900,[1160,222,588,490]],[3840,1080,[2100,320,560,466]],
  ]){
    const sites=materialSites(w/h).sort((a,b)=>a.slot-b.slot),camera=frameCamera(box[2]/box[3]);
    const at=P=>materialPoses({sites},P,w,h,inkAssemblyBox(P,w,h,box),camera);
    // At the end of the turn the set still fills the water. Measure the
    // projected ranks from the new bearing, before the first contacts.
    const early=swimPoses(at(KNIGHT_SHOT.wide),swimCamera(KNIGHT_SHOT.wide,w/h),w,h);
    for(let i=0;i<32;i+=8){
      const rank=early.slice(i,i+8),heights=rank.map(p=>p.y);
      assert.ok(Math.max(...heights)-Math.min(...heights)>.5*h,'a row is already visible');
      assert.ok(rank.some((p,k)=>k&&p.x<rank[k-1].x),'a whole rank is already in file order');
    }
    assert.ok(early.some(p=>p.black&&p.y<.40*h)&&early.some(p=>!p.black&&p.y>.60*h),'both pigments cross the centre');
    const closePasses=new Map();
    for(let step=730;step<=1120;step+=2){
      const P=step/1000,poses=swimPoses(at(P),swimCamera(P,w/h),w,h);
      // Compare projected silhouettes. The same tank coordinates can now
      // correspond to points on opposite sides of the camera.
      const visible=poses.filter((pose,i)=>{
        if(pose.hidden||P<=.5*(sites[i].formStart+sites[i].formEnd))return false;
        const [x,y]=inkScreenPoint(P,w,h,pose.x,pose.y);
        return x>=0&&x<w&&y>=0&&y<h;
      });
      for(let i=1;i<visible.length;i++)for(let j=0;j<i;j++){
        const a=visible[i],b=visible[j];
        const dx=(a.x-b.x)/(.4*(a.pixels+b.pixels));
        const dy=(a.y-b.y)/(.48*(a.pixels*a.tall+b.pixels*b.tall));
        const gap=Math.hypot(dx,dy);
        // Track overlaps during both the swim and the individual flights.
        // A brief occlusion can sell depth. A sustained one hides a piece.
        if(gap<.50&&(a.flight<1||b.flight<1)){
          const key=a.slot*32+b.slot;
          closePasses.set(key,1+(closePasses.get(key)??0));
        }
      }
    }
    assert.ok(Math.max(0,...closePasses.values())<=5,'a close pass lasts too long');
  }
});

test('the approach tracks each sculpture independently and meets the projected square at contact',()=>{
  for(const [w,h,box] of [[1440,900,[755,242,548,457]],[390,844,[24,405,342,282]],[2180,900,[1170,222,588,490]]]){
    const sites=materialSites(w/h),camera=frameCamera(box[2]/box[3]);
    const groups=INK_ASSEMBLY.pieces,meta={sites};
    const poseAt=(P,i)=>materialPoses(meta,P,w,h,box,camera)[i];
    const rises=[],arcs=[];
    for(const [id,site] of sites.entries()){
      const piece=site.piece,group=groups[site.slot];
      const timing=TILE_SCHEDULES[group.square];
      const {launch}=group,suspended=poseAt(launch,id);
      assert.deepEqual(suspended.field.center,suspended.field.origin);
      // Inherit the velocity of the eddy. Check the world coordinates,
      // including the point where the camera finishes its turn.
      for(const time of [launch,KNIGHT_SHOT.wide,timing.contact]){
        const left=poseAt(time-1e-6,id).field.center,right=poseAt(time+1e-6,id).field.center;
        const center=poseAt(time,id).field.center;
        for(let i=0;i<3;i++)near(.5*(left[i]+right[i]),center[i],2e-5);
      }
      // Measure the bowed path in one camera basis so the swimming
      // camera's own movement does not count towards the excursion.
      const bearing=swimCamera(KNIGHT_SHOT.wide,w/h);
      const projected=P=>swimPoses([poseAt(P,id)],bearing,w,h)[0];
      const halfway=transitP(inkEase(.5*(inkRaw(launch)+inkRaw(timing.contact))));
      const mid=poseAt(halfway,id).field;
      near(mid.spread,.5,1e-6);
      const start=eyeSpace(bearing,mid.origin),end=projected(timing.contact);
      const middle=projected(halfway);
      rises.push((end.y-middle.y)/h);
      arcs.push(middle.viewDepth-.5*(start[2]+end.viewDepth));
      let elevation=.28;
      for(let i=0;i<=24;i++){
        const P=launch+(timing.contact-launch)*i/24;
        const pose=poseAt(P,id),foot=footingFrame(pose);
        assert.ok(pose.elev>=elevation&&pose.elev<=camera.elev,'perspective opens continuously');
        elevation=pose.elev;
        assert.ok(foot.y<pose.y);
        // The sculpture still banks with the eddy until it sheds its
        // last fold. Its base must straighten for the final approach.
        if(P>=site.depart)assert.ok(Math.abs(foot.x-pose.x)<.1*pose.pixels,'the plinth is under the base');
        if(i===24){
          near(pose.elev,camera.elev,1e-10);
          const [x,y]=project(camera,[piece.x,0,piece.z]);
          near(foot.x,box[0]+(.5+.5*x)*box[2],.2);
          near(foot.y,h-box[1]-(.5-.5*y)*box[3],pose.pixels*.06);
          assert.equal(inkLens(site.land)[2],1);
        }
      }
      const landed=projected(site.land);
      near(landed.z,.095,1e-8);
      near(landed.viewDepth,7.5,1e-6);
      assert.deepEqual(poseAt(launch,id),suspended);
      for(const t of [.35,.55,.80]){
        const P=site.formStart+(site.formEnd-site.formStart)*t;
        const pose=poseAt(P,id);
        const [x,y]=inkScreenPoint(P,w,h,pose.x,pose.y);
        assert.ok(pose.x>=0 && pose.x<=w && pose.y>=0 && pose.y<=h,'all receivers remain in the tank');
        if(site.slot===1 || P>=KNIGHT_SHOT.wide){
          assert.ok(x>=0 && x<=w && y>=0 && y<=h,'the leading knight and the revealed ensemble remain in frame');
        }
      }
    }
    assert.ok(rises.filter(d=>d>.1).length>=6 && rises.filter(d=>d<-.1).length>=6);
    assert.ok(arcs.filter(d=>d>.5).length>=8 && arcs.filter(d=>d<-.5).length>=8);
  }
});

test('the swim flows into a continuous pullback as the first tiles set',()=>{
  const {in:start,near:peak,out,wide,settled}=KNIGHT_SHOT;
  assert.deepEqual(inkLens(start),[.5,.5,1]);
  assert.deepEqual(inkLens(settled),[.5,.5,1]);
  assert.ok(inkLens(wide)[2]>1.02,'leave room to pull back through the handoff');
  for(let t=.873;t<.91;t+=.001){
    assert.ok(inkLens(t)[2]-inkLens(t+.001)[2]>.00035,'no pause in the zoom as the first pieces leave');
  }
  assert.ok(inkLens(peak)[2]>2 && inkLens(out)[2]===inkLens(peak)[2]);
  assert.ok(wide<Math.min(...TILE_SCHEDULES.map(t=>t.outline)));
  const clocks=[HOLD.pin,HOLD.pinTouch].map(pin=>{
    const hold=holdFor('ink',pin);
    return p=>inkRaw(p,pin)*(hold.pin*pin+hold.leadIn)/.6;
  });
  let last=1,prior=start;
  for(let i=0;i<=1000;i++){
    const p=start+(settled-start)*i/1000,z=inkLens(p)[2];
    assert.ok(p<=out?z>=last:z<=last);
    if(i)for(const [device,seconds] of clocks.entries()){
      const rate=Math.abs(z-last)/(seconds(p)-seconds(prior));
      assert.ok(rate<(device===0?1.25:2),'bounded zoom speed in real playback time');
    }
    prior=p;
    for(const [u,v] of [[0,0],[1,1],[.3,.65]]){
      const [a,b,k]=inkLens(p);
      const x=a+(u-a)/k,y=b+(v-b)/k;
      assert.ok(x>=-1e-10 && x<=1+1e-10 && y>=-1e-10 && y<=1+1e-10,'no exposed edge');
      const [sx,sy]=inkScreenPoint(p,1,1,x,y);
      near(sx,u,1e-10);near(sy,v,1e-10);
    }
    last=z;
  }
});

test('the shorter flight keeps the crest, dive and return on the original bearings',()=>{
  const {out,wide}=KNIGHT_SHOT;
  // Compare at equal fractions of playback time. Check the eye, roll,
  // yaw, pitch and lens together so a corrective pan can't hide drift.
  for(const [pin,shots] of [
    [HOLD.pin,[
      [.375,3.933,.656,1.171, .010,-.066,.157,1.533],
      [.625,7.217,.515,-.787, .128, .531,-.419,1.323],
      [.875,8.871,4.677,.051,-.103,-1.173,.025,1.105],
    ]],
    [HOLD.pinTouch,[
      [.375,3.911,.654,1.169, .015,-.061,.162,1.535],
      [.625,7.210,.509,-.782, .128, .529,-.421,1.323],
      [.875,8.871,4.682,.051,-.102,-1.176,.025,1.105],
    ]],
  ]){
    const start=inkRaw(out,pin),span=inkRaw(wide,pin)-start;
    for(const [time,...expected] of shots){
      const P=transitP(inkEase(start+time*span,pin));
      const [,,zoom,...pose]=swimTrack(P);
      [...pose,zoom].forEach((value,i)=>near(value,expected[i],.001));
    }
  }
});

test('the advancing portrait joins the bank continuously and coasts into the wide shot',()=>{
  const {out,wide}=KNIGHT_SHOT;
  for(const pin of [HOLD.pin,HOLD.pinTouch]){
    // Sample at equal playback intervals. Inverting the scroll clock is
    // essential because a fixed step in P spans very different durations.
    const hold=holdFor('ink',pin),start=inkRaw(out,pin),span=inkRaw(wide,pin)-start;
    const n=512,dt=span*(hold.pin*pin+hold.leadIn)/(.6*n);
    const track=Array.from({length:n+5},(_,i)=>{
      const P=transitP(inkEase(start+span*(i-2)/n,pin));
      const [,,,z,x,y,roll,yaw=0,pitch=0]=swimTrack(P);
      return [x,y,z,roll,yaw,pitch];
    });
    const derivative=list=>list.slice(1).map((v,i)=>v.map((x,j)=>(x-list[i][j])/dt));
    const speed=derivative(track),acceleration=derivative(speed);
    const distance=v=>Math.hypot(v[0],v[1],v[2]);
    const turn=v=>Math.hypot(v[3],v[4],v[5]);
    assert.ok(speed[1][2]>0 && speed[2][2]>0,'forward travel continues through the knight');
    // The entire path takes 82% of the original time. Speed,
    // acceleration and jerk scale with successive powers of tempo.
    const rate=(pin===HOLD.pin?1:1.7)/.82;
    assert.ok(speed.reduce((sum,v)=>sum+distance(v)*dt,0)>13,'the weave adds substantial distance');
    for(const v of speed.slice(52,-52))assert.ok(distance(v)>.9*rate,'carry momentum through the banks');
    // Preserve the original turn and exclude corrective pans.
    const total=axis=>speed.reduce((sum,v)=>sum+Math.abs(v[axis])*dt,0);
    assert.ok(total(3)<1.4 && total(4)<4 && total(5)<1.95,'limit cumulative roll, yaw and pitch');
    for(const v of speed)assert.ok(distance(v)<2.25*rate && turn(v)<1.10*rate);
    for(const a of acceleration)assert.ok(distance(a)<2.85*rate**2 && turn(a)<1.6*rate**2);
    for(const delta of derivative(acceleration)){
      assert.ok(distance(delta)<6.2*rate**3 && turn(delta)<4.6*rate**3,'no acceleration jump across a knot');
    }
    for(const a of [acceleration[1],acceleration.at(-2)])assert.ok(Math.hypot(...a)<.03*rate**2);
  }
});

test('the eye advances six times the prior distance and turns back onto the board bearing',()=>{
  const {out,wide}=KNIGHT_SHOT;
  for(const aspect of [.46,1,1.6,2.42]){
    const finish=swimCamera(wide,aspect);
    let last=0;
    for(let i=1;i<=500;i++){
      const m=swimCamera(out+(wide-out)*i/500,aspect);
      assert.ok(m[11]>=last,'never retreat through the previous opening');
      last=m[11];
      // Invert a ray at known signed depth with the transpose of the
      // three axes. This works even while looking across or behind +z.
      for(const [x,y,z] of [[.28*aspect,.37,.35],[-aspect,-.36,9],[.1,-.2,-2]]){
        const world=[0,1,2].map(j=>m[4*j+3]+m[j]*x+m[4+j]*y+m[8+j]*z);
        const eye=eyeSpace(m,world);
        near(eye[0],x,1e-6);near(eye[1],y,1e-6);near(eye[2],z,1e-6);
      }
    }
    near(last,6*1.48,1e-6);
    assert.ok(finish[3]>5 && finish[8]<-.9 && finish[10]<-.25,'look back towards the traversed field');
    near(Math.atan2(finish[8],finish[10]),-1.84,1e-6);
    near(finish[9],0,1e-7);near(finish[15],0,1e-7);
    for(const p of [.9,KNIGHT_SHOT.settled,1,TILE_LAST_DOCK]){
      assert.deepEqual(swimCamera(p,aspect),finish,'the eye stays put as the set lands');
    }
    let prior=1;
    for(const d of [.35,1,3,5,9,16]){
      assert.ok(waterDepth(d)<prior && waterDepth(d)>.095,'preserve near-to-far depth ahead of the board');
      prior=waterDepth(d);
      for(const [u,v] of [[.05,.93],[.5,.5],[.86,.18]]){
        const [x,y,z]=eyeSpace(finish,fromOverlook(u,v,d,aspect));
        near(z,d,2e-6);
        near(.5+x/(aspect*z),u,1e-6);near(.5+y/z,v,1e-6);
      }
    }
  }
});

test('the injection projection inverts at every visible optical depth before the last plumes disperse',()=>{
  const {out}=KNIGHT_SHOT;
  for(const aspect of [.46,1,1.6,2.42]){
    for(let i=1;i<=100;i++){
      const m=swimCamera(out+(.828-out)*i/100,aspect);
      for(const depth of [.067,.095,.15,.4,.51,.72,.88]){
        const u=.43,v=.58,inv=swimInverse(depth);
        const [x,y,k,divisor]=swimPoint(m,u,v,depth);
        if(divisor<=.075)continue;
        const dir=j=>m[j]*(x-.5)*aspect+m[j+4]*(y-.5)+m[j+8];
        const travel=(1-inv*m[11])/dir(2);
        near(.5+(inv*m[3]+dir(0)*travel)/aspect,u,3e-7);
        near(.5+inv*m[7]+dir(1)*travel,v,3e-7);
        near(1/k,travel,4e-7);
      }
    }
  }
});

test('inverse swimming rays recover a tank parcel at its own depth',()=>{
  // The transformed optical depth depends on the height of the parcel.
  // Recover it as the gathering volume shader does, independently of
  // the plume centre, through the end of the free injection.
  for(const aspect of [.46,1.6,2.42]){
    for(const p of [.812,.818,.821,.822,.824,.826,.827]){
      const m=swimCamera(p,aspect);
      for(const z of [.13,.46,.82,.97]){
        const point=[.46,.32,z],world=projectTank(...point,CAMERA.below,aspect);
        const [u,v,,divisor]=swimPoint(m,...world);
        if(divisor<=.075)continue;
        const dir=j=>m[j]*(u-.5)*aspect+m[j+4]*(v-.5)+m[j+8];
        const x=dir(0)/dir(2),y=dir(1)/dir(2);
        const base=[.5+x/aspect,.5+y],offset=[(m[3]-x*m[11])/aspect,m[7]-y*m[11]];
        const ray=tankRayPoint(base,z,CAMERA.below,aspect);
        const shifted=tankRayPoint(base.map((c,i)=>c+offset[i]),z,CAMERA.below,aspect);
        const depth=.22+.60*z-.13*ray[1],shear=.13*(shifted[1]-ray[1]);
        const slope=depth>.4+shear*.1525?3.15:.5;
        const inv=Math.max(0,(.1525+slope*(depth-.4))/(1+slope*shear));
        for(let i=0;i<2;i++)near(ray[i]+(shifted[i]-ray[i])*inv,point[i],2e-7);
      }
    }
  }
});

test('the swim advances between the first pair before rising, then banks left through the dive',()=>{
  for(const aspect of [.46,1,1.6,2.42]){
    const sites=materialSites(aspect);
    const at=p=>{
      const poses=materialPoses({sites},p,aspect,1,[0,0,aspect,1]);
      const m=swimCamera(p,aspect),view=swimPoses(poses,m,aspect,1);
      return slot=>{
        const pose=view.find(s=>s.slot===slot);
        assert.ok(!pose.hidden && pose.visibility>.5,`slot ${slot} is in front of the eye at ${p}`);
        const [x,y]=inkScreenPoint(p,1,1,pose.x/aspect,pose.y);
        return {x,y,height:pose.pixels*pose.tall*inkLens(p)[2]};
      };
    };
    const start=at(.816),approach=at(.821);
    assert.ok(approach(1).x<.22&&approach(16).x>.75,'knight and ivory pawn flank the opening');
    for(const slot of [1,16]){
      assert.ok(approach(slot).height>1.4*start(slot).height,'both sides approach while the lens widens');
      assert.ok(Math.abs(approach(slot).y-start(slot).y)<.16,'travel forward before turning up');
    }
    assert.ok(start(1).height<.4,'leave the route visible around the first knight');
    const low=swimCamera(.822,aspect),high=swimCamera(.843,aspect);
    const bank=swimCamera(.847,aspect),left=swimCamera(.853,aspect),trough=swimCamera(.864,aspect);
    assert.ok(low[11]>.4 && low[7]<.03);
    assert.ok(high[3]>low[3]+.65 && high[7]>low[7]+1.1 && high[11]>4,'climb diagonally right');
    assert.ok(swimCamera(.836,aspect)[15]>.1 && bank[15]<-.13 && bank[15]>-.21);
    assert.ok(left[3]<high[3]-.7 && left[7]<.7 && left[11]>5.8,'bank around the summit');
    assert.ok(trough[11]-high[11]>3.8 && high[7]-trough[7]>2,'carry through the descent');
    assert.ok(swimCamera(.856,aspect)[9]<-.45 && swimCamera(.868,aspect)[9]>.05,'pitch into the dive then pull up');
    assert.ok(Math.atan2(trough[8],trough[10])>.5,'turn right before sweeping back to the set');
    assert.ok(at(.824)(3).y>.45 && at(.832)(3).y<.12,'the queen slips below the eye');
    assert.ok(at(.841)(19).x<0 && at(.841)(4).x>.9,'crest between pawn and king');
    assert.ok(at(.8555)(11).x<.2 && at(.8555)(12).x>.8,'thread the gap between the pawns');
    assert.ok(at(.8575)(12).height>at(.854)(12).height*1.65);
  }
});

test('the camera alone gives the frozen field parallax on the approach, rise and dive',()=>{
  for(const a of [.46,1,1.6,2.42]){
    const sites=materialSites(a);
    const world=materialPoses({sites},.835,a,1,[0,0,a,1]);
    const at=p=>{
      const view=swimPoses(world,swimCamera(p,a),a,1);
      return slot=>{
        const s=view.find(p=>p.slot===slot);
        const [x,y]=inkScreenPoint(p,a,1,s.x,s.y);
        const half=.5*s.pixels*inkLens(p)[2];
        assert.ok(!s.hidden && s.visibility>.25 && x+half>0 && x-half<a && y+half*s.tall>0 && y-half*s.tall<1,
          `slot ${slot} must still be in the shot at ${p}`);
        return 2*half*s.tall;
      };
    };
    // Comparing two objects divides out the lens change. A pan or
    // zoom across a static arrangement would measure exactly one.
    for(const [from,to,near,far,min] of [
      [.811,.8215,1,9,2.4], [.825,.832,3,21,2.4], [.824,.837,19,21,1.78],
      [.8315,.846,27,5,1.65], [.849,.852,9,5,1.4], [.865,.870,25,15,1.3],
    ]){
      const start=at(from),end=at(to);
      const approach=slot=>end(slot)/start(slot);
      assert.ok(approach(near)/approach(far)>min,`parallax at ${from}–${to} for aspect ${a}`);
    }
  }
});

test('the lens passes through the first curls without losing a whole layer in one frame',()=>{
  for(const [aspect,pin] of [[390/844,HOLD.pinTouch],[1.6,HOLD.pin]]){
    const sites=materialSites(aspect),hold=holdFor('ink',pin);
    const frame=.6/(30*(hold.pin*pin+hold.leadIn));
    const before=[1,1],fading=[0,0];
    for(let t=inkRaw(.817,pin);t<inkRaw(.826,pin);t+=frame){
      const p=transitP(inkEase(t,pin));
      const poses=materialPoses({sites},p,aspect,1,[0,0,aspect,1]);
      const view=swimPoses(poses,swimCamera(p,aspect),aspect,1);
      for(const [i,slot] of [1,16].entries()){
        const s=view.find(q=>q.slot===slot),weight=s.hidden?0:s.visibility;
        if(weight>0&&weight<1)fading[i]++;
        assert.ok(Math.abs(weight-before[i])<.33,`slot ${slot} lost its film at ${p}`);
        before[i]=weight;
      }
    }
    assert.ok(fading.every(n=>n>=5));
    assert.deepEqual(before,[0,0]);
  }
});

test('foreground sculptures leave the frame before passing behind the eye in sequence',()=>{
  for(const [w,h] of [[320,568],[390,844],[844,390],[1024,900],[1440,900],[2180,900]]){
    const sites=materialSites(w/h);
    const passed=new Set(),seen=new Set(),lastVisible=new Map(),returned=new Set();
    const pin=HOLD.pinTouch,hold=holdFor('ink',pin);
    const seconds=p=>inkRaw(p,pin)*(hold.pin*pin+hold.leadIn)/.6;
    for(let i=8110;i<=8890;i++){
      const p=i/10000,base=materialPoses({sites},p,w,h,[0,0,w,h]);
      for(const s of swimPoses(base,swimCamera(p,w/h),w,h)){
        if(s.viewDepth<=0){
          assert.ok(s.hidden&&s.pixels===0,'behind-eye geometry cannot shade the frame');
          if(!passed.has(s.slot)&&lastVisible.has(s.slot)){
            const last=lastVisible.get(s.slot);
            assert.ok(seconds(p)-seconds(last)>.03,`${w} slot ${s.slot} crosses at ${p} after ${last}`);
          }
          passed.add(s.slot);
        }
        if(s.hidden)continue;
        const [x,y]=inkScreenPoint(p,w,h,s.x,s.y);
        const radius=.38*s.pixels*inkLens(p)[2];
        if(x> -radius&&x<w+radius&&y> -radius&&y<h+radius){
          if(!passed.has(s.slot))seen.add(s.slot);
          if(p===KNIGHT_SHOT.wide)returned.add(s.slot);
          lastVisible.set(s.slot,p);
        }
      }
    }
    // Some outlying pieces first enter the frame on the return. Track
    // only the featured encounters in order across the different crops.
    const featured=[1,16,0,3,4,27,11,12,13];
    assert.deepEqual([...passed].filter(slot=>featured.includes(slot)),featured);
    assert.ok(featured.every(slot=>seen.has(slot)));
    assert.ok([...passed].filter(slot=>seen.has(slot)).length>=25);
    assert.equal(returned.size,32,'the turn brings the entire field back into view');
  }
});

test('the opening frames the knight and the widened lens contains every landing',()=>{
  for(const [w,h,box] of [
    [1440,900,[559,182,562,469]], [390,844,[20,396,350,292]],
    [1024,900,[481,266,500,416]], [2180,900,[1160,222,588,490]], [844,390,[377,57,346,288]],
  ]){
    const sites=materialSites(w/h),camera=frameCamera(box[2]/box[3]);
    for(let step=690;step<=1132;step++){
      const P=step/1000,zoom=inkLens(P)[2];
      const poses=materialPoses({sites},P,w,h,inkAssemblyBox(P,w,h,box),camera);
      const view=swimPoses(poses,swimCamera(P,w/h),w,h);
      for(let i=0;i<poses.length;i++){
        // The camera is inside the field until the lens has fully
        // opened. The glint, full reveal and landings must all fit.
        const pose=view[i];
        if(P<KNIGHT_SHOT.wide && (P>KNIGHT_SHOT.out || pose.slot!==1))continue;
        assert.ok(!pose.hidden);
        const [x,y]=inkScreenPoint(P,w,h,pose.x,pose.y);
        const half=zoom*pose.pixels*.55;
        if(pose.slot===1 && P>=KNIGHT_SHOT.near && P<=KNIGHT_SHOT.out){
          assert.ok(x/w>.34 && x/w<.62 && y/h>.4 && y/h<.65,'the poll occupies the central light');
          assert.ok(half*pose.tall>.115*Math.min(w,h),'large enough to read the jaw');
        }
        const margin=P>=KNIGHT_SHOT.wide&&P<KNIGHT_SHOT.settled?0:.02;
        assert.ok(Math.min(x,w-x)>half+margin*w,'margin beside the suspended plinth');
        assert.ok(Math.min(y,h-y)>half*pose.tall,'the crown and foot both fit');
      }
    }
  }
});

test('tracking the approaching set retains perspective and returns to the live box before the sand comes into view',()=>{
  const box=[755,242,548,457],frame=P=>inkAssemblyBox(P,1440,900,box);
  const centre=frame(.868);
  near(centre[0]+centre[2]/2,720,1e-9);
  near(centre[1]+centre[3]/2,450,1e-9);
  assert.ok(frame(.881)[0]>centre[0]+8,'already tracking the board during the pan');
  assert.ok(frame(.894)[0]>frame(.887)[0]+4,'no pause at the return');
  const sweep=Array.from({length:183},(_,i)=>frame(.868+i*.001));
  for(let i=1;i<sweep.length;i++){
    assert.ok(sweep[i][0]>=sweep[i-1][0]);
    assert.deepEqual(sweep[i].slice(2),box.slice(2));
  }
  assert.deepEqual(frame(CLEAR[0]),box);
  for(let i=sweep.length-1;i>=0;i--)assert.deepEqual(frame(.868+i*.001),sweep[i]);
  for (const {dock} of TILE_SCHEDULES) {
    assert.ok(clearanceAt(dock)>0, 'the square docks while the frame is still suspended');
  }
});
