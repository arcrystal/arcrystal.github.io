import assert from 'node:assert/strict';
import test from 'node:test';
import {PLUMES, CLEAR} from '../../../static/site/scene/ink-tank.js';
import {FRONT, waterPlane} from '../../../static/site/scene/ink-drain.js';
import {frameCamera,project} from '../../../static/site/scene/staunton.js';
import {INK_ASSEMBLY,inkLens,inkScreenPoint,inkAssemblyBox} from '../../../static/site/scene/ink-assembly.js';
import {materialSites,materialPoses,sampleInkMaterial} from '../../../static/site/scene/ink-material-plan.js';
import {footingFrame,createInkTiles, TILE_INSTANCE_BYTES, TILE_INSTANCE_STRIDE as stride} from '../../../static/site/scene/ink-tiles.js';
import {
  TILE_SEGMENTS, TILE_TRANSIT, TILE_FLOW_SPAN, TILE_SCHEDULES, TILE_LAST_DOCK,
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

test('each pool stays round in suspension and spreads into its corners on contact',()=>{
  const section=(flight,spread)=>tilePoolSection(1,1,flight,spread,1);
  const area=pool=>(pool.areaScale/tileAreaScale(pool.shape,1))**2;
  const gathered=section(0,0),contact=section(1,0);
  assert.ok(gathered.shape<.1 && area(gathered)<.7);
  assert.ok(contact.shape<.5 && area(contact)<.85);
  let previous=contact;
  for(let i=1;i<=40;i++){
    const pool=section(1,i/40);
    assert.ok(pool.shape>=previous.shape && area(pool)>=area(previous));
    previous=pool;
  }
  near(previous.shape,1,1e-9);
  near(area(previous),1,1e-9);
});

test('squares leave in different currents and open their edges throughout contact',()=>{
  for(const event of ['depart','outline','dock']){
    const times=TILE_SCHEDULES.map(t=>t[event]).sort((a,b)=>a-b);
    assert.ok(times.at(-1)-times[0]>.19);
    for(let i=0;i+10<times.length;i++)assert.ok(times[i+10]-times[i]>.015,'avoid synchronized batches');
  }
  const halfway=TILE_SCHEDULES.map(t=>tileFormation((t.depart+t.contact)/2,t).flight);
  assert.ok(Math.min(...halfway)<.42&&Math.max(...halfway)>.58);
  for(const timing of TILE_SCHEDULES){
    const shape=f=>{
      const time=timing.contact+f*(timing.outline-timing.contact);
      return tileShape(1,1,tileFormation(time,timing).spread);
    };
    assert.ok(shape(0)<.1);
    assert.ok(shape(.25)>.16&&shape(.75)<.9,'corners must not snap open midway');
    assert.equal(shape(1),1);
    assert.equal(inkLens(timing.outline)[2],1,'the perspective of each wet cell matches its cured image');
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
  const plan={meta:{tileMass,tileDonors,nodeData,times:[0,1.2],boundsMin:[0,0,0],boundsMax:[1,1,1],tangentScale:64},
    records:[new Uint16Array(64*8).fill(14000),new Uint16Array(64*8).fill(28000)]};
  const bodyTimes=Float32Array.from({length:32},(_,i)=>.89+i*.0002);
  for(let i=0;i<64;i++)nodeData[16*i+2]=i%32;
  for(const record of plan.records)for(let i=0;i<64;i++)record.fill(0,8*i+3,8*i+6);
  const box=[100,170,523,417],screen={w:1280,h:800,box};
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
  // Start at the actual foot. Each pool must then separate on a
  // reversible arc and wet the paper before the piece touches down.
  const sites=materialSites(screen.w/screen.h);
  const sample=(P,square)=>{
    const poses=materialPoses({sites},P,screen.w,screen.h,box,camera);
    scene.prepare(P,P,screen.w,screen.h,box,board,plan,bodyTimes);
    scene.draw({...screen,poses},board);
    return {center:scene.stats(true).centers[square],poses};
  };
  sample(.681,0);
  for(let i=0;i<64;i++)assert.equal(Math.abs(upload[stride*i+15]),0,'no visible discs in a parked plume');
  let banked=0;
  for(const [id,timing] of TILE_SCHEDULES.entries()){
    const {depart,contact,dock,slot,footing}=timing;
    const launch=sample(depart,id);
    if(footing){
      const base=footingFrame(launch.poses.find(p=>p.slot===slot));
      near(launch.center.x,base.x,1e-4);
      near(launch.center.y,screen.h-base.y,1e-4);
      assert.ok(dock<INK_ASSEMBLY.pieces[slot].land);
    }
    const mid=(depart+contact)/2,at=sample(mid,id).center;
    const end=sample(contact,id).center;
    assert.deepEqual(sample(mid,id).center,at);
    const [x,y]=project(camera,[id%8-3.5,.053,(id>>3)-3.5]);
    near(end.x,box[0]+(.5+.5*x)*box[2],1e-5);
    near(end.y,box[1]+(.5-.5*y)*box[3],1e-5);
    const dx=end.x-launch.center.x,dy=end.y-launch.center.y;
    const cross=dx*(at.y-launch.center.y)-dy*(at.x-launch.center.x);
    if(Math.abs(cross)>5*Math.hypot(dx,dy))banked++;
  }
  assert.ok(banked>=48,'most charges have a visible lateral bank');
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
    // Even as the first islands of the board arrive there are no ordered
    // files. Each future rank still spans a wide depth of water.
    const early=at(.876);
    for(let i=0;i<32;i+=8){
      const rank=early.slice(i,i+8),heights=rank.map(p=>p.y);
      assert.ok(Math.max(...heights)-Math.min(...heights)>.25*h,'a row is already visible');
      assert.ok(rank.some((p,k)=>k&&p.x<rank[k-1].x),'a whole rank is already in file order');
    }
    assert.ok(early.some(p=>p.black&&p.y<.40*h)&&early.some(p=>!p.black&&p.y>.60*h),'both pigments cross the centre');
    const closePasses=new Map();
    for(let step=730;step<=1120;step+=2){
      const P=step/1000,poses=at(P);
      // Once the stain has an appreciable silhouette it must have clear
      // water around its centre. Check against every other growing body,
      // including the opposite colour and pieces from the other ranks.
      const visible=poses.filter((pose,i)=>P>.5*(sites[i].formStart+sites[i].formEnd));
      for(let i=1;i<visible.length;i++)for(let j=0;j<i;j++){
        const a=visible[i],b=visible[j];
        const dx=(a.x-b.x)/(.4*(a.pixels+b.pixels));
        const dy=(a.y-b.y)/(.48*(a.pixels*a.tall+b.pixels*b.tall));
        const gap=Math.hypot(dx,dy);
        if(!a.flight&&!b.flight){
          assert.ok(gap>.55,`${w}×${h} at ${P}, slots ${a.slot} and ${b.slot}`);
        }else if(gap<.50&&(a.flight<1||b.flight<1)){
          // A travelling piece can pass in front of another, but no pair
          // should track together and obscure one another through a turn.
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
    for(const [id,site] of sites.entries()){
      const piece=site.piece,group=groups[site.slot];
      const timing=TILE_SCHEDULES[group.square];
      const suspended=poseAt(site.depart,id);
      near(suspended.x,site.x*w,1e-8);near(suspended.y,site.y*h,1e-8);
      let elevation=.28;
      for(let i=0;i<=24;i++){
        const P=site.depart+(timing.contact-site.depart)*i/24;
        const pose=poseAt(P,id),foot=footingFrame(pose);
        assert.ok(pose.elev>=elevation&&pose.elev<=camera.elev,'perspective opens continuously');
        elevation=pose.elev;
        assert.ok(foot.y<pose.y);
        assert.ok(Math.abs(foot.x-pose.x)<.17*pose.pixels,'the plinth is under the base');
        if(i===24){
          near(pose.elev,camera.elev,1e-10);
          const [x,y]=project(camera,[piece.x,0,piece.z]);
          near(foot.x,box[0]+(.5+.5*x)*box[2],.2);
          near(foot.y,h-box[1]-(.5-.5*y)*box[3],pose.pixels*.06);
          assert.equal(inkLens(P)[2],1);
        }
      }
      poseAt(site.land,id);
      assert.deepEqual(poseAt(site.depart,id),suspended);
      for(const t of [.35,.55,.80]){
        const P=site.formStart+(site.formEnd-site.formStart)*t;
        const pose=poseAt(P,id);
        const [x,y]=inkScreenPoint(P,w,h,pose.x,pose.y);
        assert.ok(x>=0 && x<=w && y>=0 && y<=h,'all receivers remain in frame');
      }
    }
  }
});

test('the full sculpture stays inside the lens during the turn, flight and landing',()=>{
  for(const [w,h,box] of [
    [1440,900,[559,182,562,469]], [390,844,[20,396,350,292]],
    [1024,900,[481,266,500,416]], [2180,900,[1160,222,588,490]], [844,390,[377,57,346,288]],
  ]){
    const sites=materialSites(w/h),camera=frameCamera(box[2]/box[3]);
    for(let step=720;step<=1120;step+=2){
      const P=step/1000,zoom=inkLens(P)[2];
      const poses=materialPoses({sites},P,w,h,inkAssemblyBox(P,w,h,box),camera);
      for(const [i,pose] of poses.entries()){
        if(P!==.736&&P<sites[i].formStart+.05)continue;
        const [x,y]=inkScreenPoint(P,w,h,pose.x,pose.y);
        const half=zoom*pose.pixels*.55;
        const margin=P===.736&&w<h?.04:.02;
        assert.ok(Math.min(x,w-x)>half+margin*w,'margin beside the suspended plinth');
        assert.ok(Math.min(y,h-y)>half*pose.tall,'the crown and foot both fit');
      }
    }
  }
});

test('tracking the approaching set retains perspective and returns to the live box before the drain',()=>{
  const box=[755,242,548,457],frame=P=>inkAssemblyBox(P,1440,900,box);
  const centre=frame(.895);
  near(centre[0]+centre[2]/2,720,1e-9);
  near(centre[1]+centre[3]/2,450,1e-9);
  const sweep=Array.from({length:161},(_,i)=>frame(.89+i*.001));
  for(let i=1;i<sweep.length;i++){
    assert.ok(sweep[i][0]>=sweep[i-1][0]);
    assert.deepEqual(sweep[i].slice(2),box.slice(2));
  }
  assert.deepEqual(frame(CLEAR[0]),box);
  for(let i=sweep.length-1;i>=0;i--)assert.deepEqual(frame(.89+i*.001),sweep[i]);
  for(const [W,H,rect] of [[1440,900,box],[390,844,[20,396,350,292]],[844,390,[377,57,346,288]]]){
    for(const [square,{dock}] of TILE_SCHEDULES.entries()){
      if(dock<=CLEAR[0])continue;
      const {h,s}=waterPlane(dock,rect,W,H);
      assert.ok(h+s*((square>>3)-4-FRONT)>0,'cell opens before the surface passes over its far edge');
    }
  }
});
