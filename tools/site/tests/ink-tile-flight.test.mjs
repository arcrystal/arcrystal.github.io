import assert from 'node:assert/strict';
import test from 'node:test';
import {INK_ASSEMBLY,KNIGHT_SHOT} from '../../../static/site/scene/ink-assembly.js';
import {pocket} from '../../../static/site/scene/ink-field.js';
import {TILE_SCHEDULES,tileFormation,tileTransfer} from '../../../static/site/scene/ink-tiles-plan.js';
import {tileOrigin} from '../../../static/site/scene/ink-tiles.js';
import {startSlots,TALL,TYPES} from '../../../static/site/scene/staunton.js';

test('each sculpture releases its plinth and a second sheet from the same pocket',()=>{
  for(const aspect of [.46,1,1.6,2.4]){
    for(const [slot,piece] of startSlots().entries()){
      const origin=pocket(slot,aspect),scale=origin[3],tall=TALL[TYPES[piece.type]];
      for(let i=0;i<32;i++){
        const phase=i*Math.PI/16;
        const foot=tileOrigin(origin,scale,tall,true,phase);
        const free=tileOrigin(origin,scale,tall,false,phase);
        assert.ok(foot[1]<origin[1]-.45*tall*scale);
        assert.ok(Math.abs(free[0]-origin[0])>.5*scale);
        for(const at of [foot,free]){
          const distance=Math.hypot(...at.map((x,k)=>x-origin[k]));
          assert.ok(distance<1.6*scale,'the sheet belongs to the local plume');
        }
      }
    }
  }
});

test('both charges travel through the camera turn without a stop or a second launch',()=>{
  for(const {square,inside,launch} of INK_ASSEMBLY.pieces){
    for(const id of [square,inside]){
      const t=TILE_SCHEDULES[id];
      assert.equal(tileTransfer(t.depart,id).deposited,1);
      assert.ok(Math.abs(launch-t.depart)<.011);
      assert.ok(t.depart<KNIGHT_SHOT.wide && t.contact>KNIGHT_SHOT.wide);
      let previous=tileFormation(t.depart,t).flight;
      assert.equal(previous,0);
      for(let i=1;i<=128;i++){
        const p=t.depart+(t.contact-t.depart)*i/128;
        const {flight}=tileFormation(p,t);
        assert.ok(flight>previous && flight<=1,'every charge keeps advancing');
        previous=flight;
      }
      assert.equal(previous,1);
    }
  }
});
