import test from 'node:test';
import assert from 'node:assert/strict';
import { createInkDrive, INK_FLUID, fluidMix,liquidFraction,reverseCheckpoint,stageAt,dropPacket } from '../../../static/site/scene/ink-fluid.js';
import { PRECIPITATION,DROPS,carrierPoint } from '../../../static/site/scene/ink-tank.js';
import { birthSites } from '../../../static/site/scene/living-ink-plan.js';

const sites=birthSites(16/10),poses=sites.map(s=>({x:s.x*1280,y:s.y*800,pixels:s.size*800/1.1,tall:1.1}));
const arrays=state=>['sources','sourceMotion','sinks','sinkMotion','modes','vortices'].map(k=>Array.from(state[k]));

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

test('the dance has two broad balanced vortex dipoles with living axes',()=>{
  const drive=createInkDrive(),first=Array.from(drive.step(.74,1/60,1280,800,sites,poses).vortices);
  for(let i=0;i<240;i++)drive.step(.74,1/60,1280,800,sites,poses);
  const state=drive.step(.74,1/60,1280,800,sites,poses);
  assert.equal(state.vortexCount,4);
  assert.notDeepEqual(first,Array.from(state.vortices),'the roll axes keep wandering with fixed scroll');
  for(let i=0;i<2;i++){
    const k=8*i;
    assert.ok(state.vortices[k+2]>.04&&state.vortices[k+2]<.06);
    assert.ok(Math.abs(state.vortices[k+3])>.08);
    assert.ok(Math.abs(state.vortices[k+3]+state.vortices[k+7])<1e-7,'opposite cores have no net circulation');
  }
  assert.equal(Math.abs(createInkDrive().step(.60,1/60,1280,800,sites,poses).vortices[3]),0);
  assert.equal(Math.abs(createInkDrive().step(.95,1/60,1280,800,sites,poses).vortices[3]),0);
});

test('a slow reverse reconstructs pigment after leaving the collected finale',()=>{
  let previous=1.14,count=0;
  for(let P=1.139;P>=.55;P-=.001){if(reverseCheckpoint(previous,P))count++;previous=P;}
  assert.equal(count,INK_FLUID.reverseKeys.length,'replenish optical state at material phase crossings, even with tiny reverse steps');
  assert.equal(reverseCheckpoint(.70,.71),false,'forward flow stays uninterrupted');
  assert.equal(reverseCheckpoint(.65,.649),false,'a small backward stir within the dance stays live');
  assert.equal(reverseCheckpoint(null,.62),false);
});

test('fixed scroll keeps live jets and curling forces moving on the clock',()=>{
  const drive=createInkDrive(),first=arrays(drive.step(.65,1/60,1280,800,sites,poses));
  for(let i=0;i<180;i++)drive.step(.65,1/60,1280,800,sites,poses);
  const later=arrays(drive.step(.65,1/60,1280,800,sites,poses));
  assert.notDeepEqual(first[1],later[1],'the issuing heads turn');
  assert.notDeepEqual(first[4],later[4],'the curl forcing evolves');
  assert.ok(drive.jetCount>=2,'independent cross jets continue while the scroll is stopped');
});

test('seeded fluid forcing is deterministic at identical elapsed times and scroll states',()=>{
  const a=createInkDrive(1987),b=createInkDrive(1987);
  for(let i=0;i<480;i++){
    const P=.56+.25*i/480,dt=1/60,velocity=(i%90)/90;
    const sa=a.step(P,dt,1280,800,sites,poses,velocity),sb=b.step(P,dt,1280,800,sites,poses,velocity);
    assert.deepEqual(arrays(sa),arrays(sb));
    assert.equal(sa.sourceCount,sb.sourceCount);assert.equal(sa.sinkCount,sb.sinkCount);
  }
});

test('cross jets have bounded independent .5–1.2 second release intervals',()=>{
  const drive=createInkDrive(),events=[];let was=0;
  for(let i=0;i<2400;i++){
    drive.step(.64,1/60,1280,800,sites,poses);
    if(drive.jetCount!==was){events.push(drive.elapsed);was=drive.jetCount;}
  }
  assert.ok(events.length>30);
  for(let i=1;i<events.length;i++)assert.ok(events[i]-events[i-1]>=.5-1/60-1e-8&&events[i]-events[i-1]<=1.2+1/60+1e-8);
});

test('all 32 families independently gather their own colour at their actual projected piece',()=>{
  const visited=new Set();
  for(let i=0;i<sites.length;i++){
    const s=sites[i],P=s.formStart+.04,drive=createInkDrive();
    const state=drive.step(P,1/60,1280,800,[s],[poses[i]]);
    assert.equal(state.sinkCount,1,`family ${i} has an independent sink`);
    assert.ok(Math.abs(state.sinks[0]-s.x)<1e-6&&Math.abs(state.sinks[1]-s.y)<1e-6);
    assert.equal(state.sinkMotion[1],Number(s.piece.black));
    assert.equal(state.sinkMotion[2],Number(!s.piece.black));
    assert.ok(state.sinks[2]>0&&state.sinks[3]>0);
    visited.add(s.slot);
  }
  assert.equal(visited.size,32);
  const late=createInkDrive();late.rebuild(1.13,1280/800,sites);
  const state=late.step(1.13,1/60,1280,800,sites,poses);
  assert.equal(state.packets.length,0,'no new dye after the material has collected');
  assert.equal(state.sourceCount,0,'no impact momentum long after the drops');
  assert.equal(state.sinkCount,0,'no detached sink after the final touchdown');
});

test('driver outputs remain finite and bounded under mobile aspect and rapid scrolling',()=>{
  const phone=birthSites(390/844),pp=phone.map(s=>({x:s.x*390,y:s.y*844,pixels:s.size*390/1.1,tall:1.1}));
  const drive=createInkDrive();
  for(let i=0;i<1200;i++){
    const P=.55+.58*(i%120)/120,state=drive.step(P,1/60,390,844,phone,pp,Math.sin(i)*100);
    for(const array of arrays(state))for(const x of array)assert.ok(Number.isFinite(x));
    assert.ok(state.sourceCount<=INK_FLUID.sources&&state.sinkCount<=INK_FLUID.sinks);
    for(let j=0;j<state.sourceCount;j++)assert.ok(Math.hypot(state.sourceMotion[4*j],state.sourceMotion[4*j+1])<1.1);
    assert.ok(state.stir>=0&&state.stir<=1);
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
  const early=dropPacket(DROPS[0],1.6,6,0),aged=dropPacket(DROPS[0],1.6,6,.3);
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

test('the material stage runs plume, smoke, liquid with progress',()=>{
  let previous=-1;
  for(let P=.1;P<1.2;P+=.005){const s=stageAt(P);assert.ok(s>=previous-1e-12&&s>=0&&s<=2);previous=s;}
  assert.equal(stageAt(.5),0,'heads are plumes until the skirts begin to roll');
  assert.ok(stageAt(.68)>.3&&stageAt(.68)<1,'smoke sheets form .61–.75');
  assert.ok(stageAt(.78)>1&&stageAt(.78)<2,'dense cores turn liquid .71–.83');
  assert.equal(stageAt(.9),2);
});
