import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoardPieceState, packBoardPieceState, landingLightSlots, packLandingReceiver } from '../../../static/site/scene/board-piece-state.js';
import { startSlots, frameCamera, TALL, TYPES } from '../../../static/site/scene/staunton.js';
import { materialSites, materialPoses } from '../../../static/site/scene/ink-material-plan.js';

const near=(a,b,e=1e-10)=>assert.ok(Math.abs(a-b)<=e,`${a} != ${b}`);
const compare=(a,b)=>{for(const key of ['P','Q','occ','loose'])assert.deepEqual(a[key],b[key],key);assert.equal(a.nLoose,b.nLoose);};
const sitesOf=slots=>slots.map((piece,slot)=>({piece,slot}));

test('each receiver gets the current arrived neighbours and itself, without future or stale casters',()=>{
  const slots=startSlots(),sites=sitesOf(slots),snapshot=structuredClone(slots),out=Array(32),state=createBoardPieceState();
  const poses=slots.map((_,slot)=>({slot,flight:slot%3===0?1:.9}));
  landingLightSlots({slots},poses,sites,out);
  for(let receiver=0;receiver<32;receiver++){
    const expected=slots.map((s,i)=>i===receiver||poses[i].flight===1?s:null);
    packLandingReceiver(out,receiver,slots[receiver],state);
    compare(state,packBoardPieceState(expected,createBoardPieceState()));
    assert.equal(out[receiver],poses[receiver].flight===1?slots[receiver]:null);
  }
  landingLightSlots({slots},poses.map(p=>({...p,flight:0})),sites,out);
  packLandingReceiver(out,7,slots[7],state);
  assert.equal(Array.from(state.P).filter((_,i)=>i%4===2&&state.P[i]>=0).length,1,'reverse cannot retain previous landed casters');
  assert.deepEqual(slots,snapshot);
});

test('the final lighting state matches board packing, including loose and melted pieces',()=>{
  const slots=startSlots();slots[4]={...slots[4],x:.23,z:1.14,lift:.21,spin:.6};slots[13]={...slots[13],melt:2};slots[19]=null;
  const sites=sitesOf(slots),poses=slots.map((_,slot)=>({slot,flight:1})),out=Array(32),state=createBoardPieceState();
  landingLightSlots({slots},poses,sites,out);
  const refs={P:state.P,Q:state.Q,occ:state.occ,loose:state.loose};
  packLandingReceiver(out,5,slots[5],state);
  compare(state,packBoardPieceState(slots,createBoardPieceState()));
  assert.equal(state.nLoose,1);assert.equal(state.loose[0],4);assert.equal(state.P[13*4+2],-1);
  for(const key of Object.keys(refs))assert.equal(state[key],refs[key],'uniform arrays are reused');
});

test('light state fallback respects site slots rather than relying on owner order',()=>{
  const slots=startSlots(),sites=sitesOf(slots).reverse(),out=Array(32);
  landingLightSlots(undefined,sites.map(s=>({slot:s.slot,flight:1})),sites,out);
  assert.deepEqual(out,slots);
  const current=slots.slice();current[0]=null;
  landingLightSlots({slots:current},[],sites,out);
  assert.equal(out[0],null,'explicit missing current slots stay missing');
});

test('landing rays and the destination piece frame agree with the board camera',()=>{
  const normalize=v=>{const n=Math.hypot(...v);return v.map(x=>x/n);};
  for(const [W,H]of [[1440,900],[900,900],[390,844]]){
    const sites=materialSites(W/H),box=[W*.17,H*.24,W*.66,W*.66*.68],camera=frameCamera(box[2]/box[3]);
    const poses=materialPoses({sites},1.2,W,H,box,camera);
    for(let i=0;i<sites.length;i++){
      const s=sites[i],p=poses[i],tall=TALL[TYPES[s.piece.type]],center=[s.piece.x,tall*.5,s.piece.z];
      assert.equal(p.flight,1);near(p.roll,0);near(p.spin,s.piece.spin);
      const cr=camera.fwd.map((f,c)=>f+p.slopeX*camera.right[c]+p.slopeY*camera.up[c]);
      const eye=cr.map((v,c)=>center[c]-p.distance*v);
      eye.forEach((v,c)=>near(v,camera.eye[c],1e-9));
      for(const offset of [[0,0],[.17,-.11],[-.25,.23]]){
        const materialRay=normalize(cr.map((v,c)=>v+(offset[0]*camera.right[c]+offset[1]*camera.up[c])/p.distance));
        const x=p.x+offset[0]*p.pixels,y=p.y+offset[1]*p.pixels;
        const u=(x-box[0])/box[2]*2-1,v=(y-(H-box[1]-box[3]))/box[3]*2-1;
        const boardRay=normalize(camera.fwd.map((f,c)=>f+u*camera.tanY*camera.aspect*camera.right[c]+v*camera.tanY*camera.up[c]));
        materialRay.forEach((v,c)=>near(v,boardRay[c],1e-10));
      }
      // A local point/view transported through the destination yaw returns
      // to the same frame used by board pieceColour's material coordinates.
      const c=Math.cos(p.spin),sn=Math.sin(p.spin),q=[.12,.37,-.19],world=[c*q[0]+sn*q[2],q[1],-sn*q[0]+c*q[2]];
      near(c*world[0]-sn*world[2],q[0]);near(sn*world[0]+c*world[2],q[2]);
    }
  }
});
