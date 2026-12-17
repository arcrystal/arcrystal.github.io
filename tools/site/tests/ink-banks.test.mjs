import test from 'node:test';
import assert from 'node:assert/strict';
import { BANK_COUNT, DYE_VECTORS, createBanks } from '../../../static/site/scene/ink-banks.js';
import { inkLens } from '../../../static/site/scene/ink-assembly.js';
import { pocket } from '../../../static/site/scene/ink-field.js';
import { materialSites } from '../../../static/site/scene/ink-material-plan.js';
import { swimCamera } from '../../../static/site/scene/ink-swim.js';

function bath(aspect,pass=createBanks()){
  const sites=materialSites(aspect),folds=new Float32Array(4*sites.length);
  const poses=sites.map(({slot})=>{
    const [x,y,z,unit]=pocket(slot,aspect);
    return {field:{center:[x,y,z],unit},tall:1,flight:0};
  });
  return (P,turn=0)=>{
    const eye=swimCamera(P,aspect),[cx,cy,k]=inkLens(P);
    const n=pass.collect(poses,sites,folds,P,turn,eye);
    assert.ok(n<=BANK_COUNT);
    return Array.from({length:n},(_,i)=>{
      const [x,y,z,r]=pass.volumes.subarray(4*i,4*i+4);
      const [seed,dye,profile]=pass.dyes.subarray(3*i,3*i+3);
      const u=.5+x*k/(aspect*z)+(.5-cx)*(k-1),v=.5+y*k/z+(.5-cy)*(k-1);
      const world=[0,1,2].map(j=>eye[j*4+3]+x*eye[j]+y*eye[j+4]+z*eye[j+8]);
      return {x,y,z,r,u,v,world,seed,dye,profile};
    });
  };
}
const outer=p=>p.profile< -1;

test('the moving ink fits the WebGL 2 vertex budget and retains all four original fold profiles',()=>{
  assert.ok(BANK_COUNT+DYE_VECTORS+2<=256,'volume and dye arrays, aspect and lens');
  assert.ok(4*DYE_VECTORS>=3*BANK_COUNT);
  for(const aspect of [.46,1.6,2.4]){
    const draw=bath(aspect);
    const profiles=new Set();
    for(let i=0;i<=110;i++){
      const layer=draw(.60+i*.004,Math.sin(i*.17));
      for(const [j,p] of layer.entries()){
        assert.ok(p.r>0&&Number.isFinite(p.seed)&&Math.abs(p.dye)>0);
        assert.ok(!j||layer[j-1].z>=p.z,'composite far to near');
        if(!outer(p))profiles.add(p.profile);
      }
    }
    assert.deepEqual(profiles,new Set([1,0,Math.fround(-.64),-1]));
    assert.equal(draw(1.022).length,0);
  }
});

test('carbon and ivory enter the periphery at different distances and withdraw before landing',()=>{
  for(const aspect of [390/844,1.6]){
    const draw=bath(aspect);
    assert.equal(draw(.44).length,0);
    const early=draw(.455);
    assert.ok(early.length&&early.every(p=>outer(p)&&Math.abs(p.dye)<.22));
    const open=draw(.69).filter(p=>outer(p)&&Math.abs(p.dye)>.3);
    assert.ok(open.some(p=>p.dye>0)&&open.some(p=>p.dye<0));
    assert.ok(open.some(p=>p.u<.25)&&open.some(p=>p.u>.75));
    assert.ok(open.every(p=>Math.hypot(p.u-.5,p.v-.5)>.22));
    assert.ok(open[0].z-open.at(-1).z>1.5);
    assert.ok(draw(.85).some(outer));
    assert.ok(!draw(.93).some(outer));
  }
});

test('fixed rolls stay in the bath as the eye passes, including on rewind and resize',()=>{
  const pass=createBanks();
  for(const aspect of [1.6,.46]){
    const draw=bath(aspect,pass),first=draw(.69).filter(outer);
    const next=draw(.751).filter(outer);
    const tracks=first.map(p=>[p,next.find(q=>q.seed===p.seed)]).filter(([,q])=>q);
    assert.ok(tracks.length>=3);
    for(const [p,q] of tracks){
      assert.ok(Math.abs(p.z-q.z)>.03,'eye moves while the roll stays in world space');
      assert.ok(p.world.every((x,j)=>Math.abs(x-q.world[j])<1e-5));
    }
    bath(aspect===1.6?.46:1.6,pass)(.87,2.1);
    assert.deepEqual(draw(.69).filter(outer),first);
  }
});
