import assert from 'node:assert/strict';
import test from 'node:test';
import {PLUMES, CLEAR} from '../../../static/site/scene/ink-tank.js';
import {frameCamera,project} from '../../../static/site/scene/staunton.js';
import {INK_ASSEMBLY,inkLens,inkScreenPoint,inkAssemblyBox,rankTravel} from '../../../static/site/scene/ink-assembly.js';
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

// Exercise the actual instance upload and board-cache path, including direct
// entry from a played position and reverse seeks. A context records the packed
// inputs; the browser check separately compiles and draws the mesh.
test('direct, reverse and resized draws source the empty board and keep wafer ownership to its exact dock',()=>{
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
  const board={texture:{},camera,render(_box,position){views++;assert.ok(position.slots.every(s=>s===null));return true;}};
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
  assert.deepEqual(seek(.86),first);assert.equal(views,2);
  box[2]+=1;seek(.86);assert.equal(views,3);
  assert.deepEqual(uniforms.get('basis'),[camera.up[1],camera.up[2],camera.fwd[1],camera.fwd[2]]);
  scene.dispose();
});

test('every suspended pair shares the moving plinth through contact and the lens clears before landing',()=>{
  for(const [w,h,box] of [[1440,900,[755,242,548,457]],[390,844,[24,405,342,282]],[2180,900,[1170,222,588,490]]]){
    const sites=materialSites(w/h),camera=frameCamera(box[2]/box[3]);
    const groups=INK_ASSEMBLY.pieces,meta={sites};
    const poseAt=(P,i)=>materialPoses(meta,P,w,h,box,camera)[i];
    for(const [id,site] of sites.entries()){
      const piece=site.piece,group=groups[site.slot];
      const timing=TILE_SCHEDULES[group.square];
      for(let i=0;i<=24;i++){
        const P=site.depart+(timing.contact-site.depart)*i/24;
        const pose=poseAt(P,id),foot=footingFrame(pose);
        const {flight}=tileFormation(P,timing);
        const target=project(camera,[piece.x,pose.tall*.5,piece.z]);
        const screenX=box[0]+(.5+.5*target[0])*box[2];
        const screenY=h-box[1]-(.5-.5*target[1])*box[3];
        const lift=Math.min(w,h,Math.hypot(screenX-site.x*w,screenY-site.y*h));
        const cross=rankTravel(P,timing.depart,timing.contact);
        near(pose.x,(1-cross)*site.x*w+cross*screenX+site.arc*4*cross*(1-cross)*lift,1e-8);
        near(pose.elev,.28+(camera.elev-.28)*flight,1e-8);
        assert.ok(foot.y<pose.y);
        assert.ok(Math.abs(foot.x-pose.x)<.17*pose.pixels,'the plinth is under the base');
        if(i===24){
          const [x,y]=project(camera,[piece.x,0,piece.z]);
          near(foot.x,box[0]+(.5+.5*x)*box[2],.2);
          near(foot.y,h-box[1]-(.5-.5*y)*box[3],pose.pixels*.06);
          assert.equal(inkLens(P)[2],1);
        }
      }
      const suspended=poseAt(site.depart,id);
      poseAt(site.land,id);
      assert.deepEqual(poseAt(site.depart,id),suspended);
      for(const t of [.35,.55,.80]){
        const P=site.formStart+(site.formEnd-site.formStart)*t;
        const [x,y]=inkScreenPoint(P,w,h,suspended.x,suspended.y);
        assert.ok(x>=0 && x<=w && y>=0 && y<=h,'all receivers remain in frame');
      }
    }
  }
});

test('the four facing ranks keep a clear lane for every file, including on ultrawide screens',()=>{
  for(const [w,h,box] of [
    [1440,900,[559,182,562,469]], [390,844,[20,396,350,292]],
    [1024,900,[481,266,500,416]], [2180,900,[1160,222,588,490]], [844,390,[377,57,346,288]],
  ]){
    const sites=materialSites(w/h),camera=frameCamera(box[2]/box[3]);
    const at=P=>materialPoses({sites},P,w,h,inkAssemblyBox(P,w,h,box),camera).sort((a,b)=>a.slot-b.slot);
    // Check the entire plinth at peak magnification, including the
    // outer rooks. A visible centre alone can still leave a clipped foot.
    for(const pose of at(.736)){
      const x=inkScreenPoint(.736,w,h,pose.x,pose.y)[0];
      const half=inkLens(.736)[2]*pose.pixels*.55;
      assert.ok(Math.min(x,w-x)>half+(w<h?.04:.02)*w,'margin beside the suspended plinth');
    }
    const faces=at(.85);
    for(let file=0;file<8;file++){
      const [back,black,white,front]=[0,8,16,24].map(i=>faces[file+i]);
      assert.ok(back.y>black.y&&black.y>white.y&&white.y>front.y);
      assert.ok(black.y-white.y>.5*(black.pixels+white.pixels),'clear water between the armies');
    }
    for(let step=850;step<=1100;step++){
      const poses=at(step/1000);
      for(let i=1;i<poses.length;i++)if(i%8){
        const a=poses[i-1],b=poses[i];
        assert.ok(b.x-a.x>.40*(a.pixels+b.pixels),`file crowding at ${w}x${h}, step ${step}, slot ${i}`);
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
  assert.ok(TILE_LAST_DOCK<1.10,'the front rim is complete before the waterline reaches it');
});
