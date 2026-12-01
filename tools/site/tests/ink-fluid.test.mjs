import test from 'node:test';
import assert from 'node:assert/strict';
import { createInkDrive, INK_FLUID, fluidMix,liquidFraction,reversedPast,stageAt,dropPacket,plumeHead,PLUME } from '../../../static/site/scene/ink-fluid.js';
import { bodyWindow } from '../../../static/site/scene/ink-bodies.js';
import { PRECIPITATION,DROPS,carrierPoint,carrierDepth } from '../../../static/site/scene/ink-tank.js';
import { birthSites } from '../../../static/site/scene/living-ink-plan.js';

const sites=birthSites(16/10),poses=sites.map(s=>({x:s.x*1280,y:s.y*800,pixels:s.size*800/1.1,tall:1.1}));
const arrays=state=>['sources','sourceMotion','bodies','modes','vortices'].map(k=>Array.from(state[k]));

test('one underwater carrier stays present while its material fraction changes',()=>{
  assert.equal(fluidMix(.12),0,'no underwater carrier before the first visible plume');
  for(const P of [.14,.54,.63,.66,.70,.74,.85,.99,1.10])assert.equal(fluidMix(P),1,'the material never hands off through image opacity');
  assert.equal(fluidMix(1.2),0);
  assert.equal(liquidFraction(.63),0);
  assert.ok(liquidFraction(.70)>0&&liquidFraction(.70)<.5,'smoky structure remains around the first wet cores');
  assert.ok(liquidFraction(.78)>.5&&liquidFraction(.78)<1);
  assert.equal(liquidFraction(.83),1);
  let previous=0;
  for(let P=.5;P<.9;P+=.0005){const f=liquidFraction(P);assert.ok(f>=previous&&f>=0&&f<=1);previous=f;}
});

test('the tank is quiet: no stirring dipoles or jets, only broad slow currents',()=>{
  const drive=createInkDrive(),first=Array.from(drive.step(.74,1/60,1280,800,sites,poses).modes);
  for(let i=0;i<240;i++)drive.step(.74,1/60,1280,800,sites,poses);
  const state=drive.step(.74,1/60,1280,800,sites,poses);
  assert.equal(state.vortexCount,0,'no counter-rotating dipoles');
  assert.notDeepEqual(first,Array.from(state.modes),'the broad currents keep wandering with fixed scroll');
  for(let i=0;i<INK_FLUID.modes;i++){
    const amp=state.modes[4*i+3];
    if(i<2)assert.equal(amp,0,'the short modes that tore heads into haze are off');
    else assert.ok(amp>0&&amp<=.0135,`mode ${i} stays gentle: ${amp}`);
  }
  assert.equal(state.energyTarget,.004);
  assert.equal(createInkDrive().step(.5,1/60,1280,800,sites,poses).energyTarget,.0025);
});

test('a small reverse inside formation keeps the water: only far or drop-crossing reverses rebuild',()=>{
  assert.ok(!('reverseKeys' in INK_FLUID),'no phase checkpoints rebuild the water (they would melt the seeds)');
  assert.equal(reversedPast(.86,.85),false);assert.equal(reversedPast(.995,.985),false);
  assert.equal(reversedPast(.86,.79),true,'far');assert.equal(reversedPast(null,.62),false);
  assert.equal(reversedPast(.70,.71),false,'forward flow stays uninterrupted');
});

test('a drop\'s jet drives its head down and travels with it, then ends',()=>{
  const id=0,drive=createInkDrive(19711,8,{only:new Set([id])}),P=PRECIPITATION[id].hit;
  const first=drive.step(P,1/60,1440,900,sites,[]);
  assert.equal(first.packets.length,1);assert.equal(first.sourceCount,1);
  const y0=first.sources[1],vy=first.sourceMotion[1],w0=first.sources[3];
  assert.ok(vy< -.2,'the jet pushes down');
  for(let i=0;i<30;i++)drive.step(P,1/60,1440,900,sites,[]);
  const later=drive.step(P,1/60,1440,900,sites,[]);
  assert.ok(later.sources[1]<y0-.05,'it moves down with the head, never pulling at the surface');
  assert.ok(later.sources[3]<w0,'and weakens');
  for(let i=0;i<120;i++)drive.step(P,1/60,1440,900,sites,[]);
  assert.equal(drive.step(P,1/60,1440,900,sites,[]).sourceCount,0,'then ends');
});

test('seeded fluid forcing is deterministic at identical elapsed times and scroll states',()=>{
  const a=createInkDrive(1987),b=createInkDrive(1987);
  for(let i=0;i<480;i++){
    const P=.56+.25*i/480,dt=1/60;
    const sa=a.step(P,dt,1280,800,sites,poses,P),sb=b.step(P,dt,1280,800,sites,poses,P);
    assert.deepEqual(arrays(sa),arrays(sb));
    assert.equal(sa.sourceCount,sb.sourceCount);assert.equal(sa.bodyCount,sb.bodyCount);
  }
});

test('every plume is fat for its piece, released just under the surface; refills are leaner',()=>{
  for(const [id,site] of sites.entries()){
    const first=dropPacket(DROPS[id],1.6,8,0,site),Rh=plumeHead(site,1.6);
    assert.ok(Rh>=PLUME.head[0]&&Rh<=PLUME.head[1]);
    assert.ok(plumeHead(site,390/844)<.6*Rh,'a phone\'s narrow frame gets narrower heads');
    assert.ok(Math.abs(first.radius-PLUME.ball*Rh)<1e-9,'the released ball is a fixed share of the head it opens into');
    // Released just under the surface (or just under the top of the stored volume, where the surface is above it).
    const surface=carrierPoint(DROPS[id].x,0,DROPS[id].z,1.6)[1],depth=carrierDepth(first.y,first.z)-Math.max(0,(surface-.97)/.99);
    assert.ok(depth<.075,`family ${id} released ${depth.toFixed(3)} below the surface`);
  }
  const big=sites.reduce((a,b)=>a.size>b.size?a:b),small=sites.reduce((a,b)=>a.size<b.size?a:b);
  assert.ok(plumeHead(big)>=plumeHead(small),'a bigger piece gets a fatter plume');
  const refill=PRECIPITATION.find(d=>d.parent!==d.id),parent=DROPS[refill.parent],site=sites[refill.parent];
  const a=dropPacket(parent,1.6,8,0,site),b=dropPacket(refill,1.6,8,0,site);
  const ink=p=>(p.black+p.ivory)*p.radius**3;
  assert.ok(ink(b)<.5*ink(a),'a refill carries much less ink than its family\'s first drop');
});

test('all 32 seeds gather their own colour at their own site, from .72',()=>{
  const visited=new Set();
  for(const [i,s] of sites.entries()){
    const w=bodyWindow(s),drive=createInkDrive(19711,8);let state;
    for(let F=w.g-.01;F<=w.g+.06;F+=.0005)state=drive.step(F,1/60,1280,800,sites,poses,F);
    const row=Array.from({length:state.bodyCount},(_,k)=>state.bodies.subarray(24*k,24*k+24)).find(r=>Math.abs(r[0]-s.x)<1e-5&&Math.abs(r[1]-s.y)<1e-5);
    assert.ok(row,`seed ${i} active after its gather`);assert.equal(row[20],s.piece.black?0:1,'its own colour');
    assert.ok(row[11]>0,'it pulls');assert.ok(row[14]>0&&row[16]>0,'a pull reach and a body radius');
    assert.ok(row[3]>=row[12]-1e-9,'its bound covers its swirl');
    assert.ok(Math.abs(Math.hypot(row[4],row[5],row[6])-1)<1e-5,'a unit disk axis');
    visited.add(s.slot);
  }
  assert.equal(visited.size,32);
  assert.equal(createInkDrive().step(.715,1/60,1440,900,sites,poses,.715).bodyCount,0,'nothing gathers before .72');
  const late=createInkDrive();late.rebuild(1.13,1280/800,sites);
  const state=late.step(1.13,1/60,1280,800,sites,poses,1.13);
  assert.equal(state.packets.length,0,'no new dye after the material has collected');
  assert.equal(state.sourceCount,0,'no impact momentum long after the drops');
  assert.equal(state.bodyCount,0,'no seed after its window');
});

test('driver outputs remain finite and bounded under mobile aspect and rapid scrolling',()=>{
  const phone=birthSites(390/844),pp=phone.map(s=>({x:s.x*390,y:s.y*844,pixels:s.size*390/1.1,tall:1.1}));
  const drive=createInkDrive();
  for(let i=0;i<1200;i++){
    const P=.55+.58*(i%120)/120,state=drive.step(P,1/60,390,844,phone,pp,P);
    for(const array of arrays(state))for(const x of array)assert.ok(Number.isFinite(x));
    assert.ok(state.sourceCount<=INK_FLUID.sources&&state.bodyCount<=INK_FLUID.bodies);
    for(let j=0;j<state.sourceCount;j++)assert.ok(Math.hypot(state.sourceMotion[4*j],state.sourceMotion[4*j+1])<1.1);
  }
});

test('every drop releases one finite packet as it lands, and never again',()=>{
  const drive=createInkDrive(),seen=new Set();
  const take=state=>{for(const p of state.packets){assert.ok(p.black+p.ivory>0);assert.ok(p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1,'inside the carrier');}return state.packets.length;};
  let count=0;
  for(let P=.12;P<=.70;P+=.002)count+=take(drive.step(P,1/60,1280,800,sites,poses));
  assert.equal(count,PRECIPITATION.filter(d=>d.hit<=.70).length,'one packet per landed drop');
  for(let i=0;i<600;i++)assert.equal(drive.step(.70,1/60,1280,800,sites,poses).packets.length,0,'holding the scroll adds no pigment');
  for(let P=.70;P>=.30;P-=.004)assert.equal(drive.step(P,1/60,1280,800,sites,poses).packets.length,0);
  for(let P=.30;P<=.70;P+=.004)assert.equal(drive.step(P,1/60,1280,800,sites,poses).packets.length,0,'scrolling back and forth releases nothing twice');
  assert.equal(drive.packetCount,count);
});

test('a seek rebuilds the landed drops as aged packets without a fresh impact',()=>{
  const drive=createInkDrive(),rebuilt=drive.rebuild(.6,1280/800,sites);
  assert.equal(rebuilt.length,PRECIPITATION.filter(d=>d.hit<=.6).length);
  assert.equal(drive.step(.6,1/60,1280,800,sites,poses).packets.length,0);
  const early=dropPacket(DROPS[0],1.6,8,0),aged=dropPacket(DROPS[0],1.6,8,.3);
  assert.ok(aged.radius>early.radius&&aged.black<early.black,'an aged head has spread and thinned');
  // Its ink is conserved: concentration times the head's volume.
  assert.ok(Math.abs(aged.black*aged.radius**3/(early.black*early.radius**3)-1)<1e-9,'a rebuilt head carries the ink a fresh one did');
  assert.ok(aged.impulse<.01&&early.impulse>.2,'only a fresh impact pushes the water');
  assert.ok(aged.age>early.age);
});

test('each family settles at the height of its own piece, in its own colour',()=>{
  for(const [id,site] of sites.entries()){
    const packet=dropPacket(DROPS[id],1.6,6,0,site);
    assert.equal(packet.black>0,site.piece.black,`family ${id} colour`);
    const y=carrierPoint(DROPS[id].x,packet.level,packet.z,1.6)[1];
    assert.ok(Math.abs(y-site.y)<.06||packet.level===.2||packet.level===.95,`family ${id} level ${y} vs ${site.y}`);
  }
});

test('the material stage rolls plume into smoke with age, and into liquid with the story',()=>{
  assert.equal(stageAt(.5,0),0,'a fresh head is a plume');
  assert.ok(stageAt(.5,4)<.01,'and stays one while it falls');
  assert.ok(stageAt(.5,13)>.3&&stageAt(.5,13)<.8,'it rolls into smoke over 8–18 s');
  assert.equal(stageAt(.6,20),1);
  assert.ok(stageAt(.78,20)>1&&stageAt(.78,20)<2,'dense ink turns liquid .71–.83');
  assert.equal(stageAt(.9,20),2);
  let previous=-1;
  for(let t=0;t<30;t+=.25){const v=stageAt(.65,t);assert.ok(v>=previous-1e-12);previous=v;}
});
