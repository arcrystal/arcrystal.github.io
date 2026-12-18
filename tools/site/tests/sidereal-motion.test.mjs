import assert from 'node:assert/strict';
import test from 'node:test';
import {EXPOSURE,SKY_TURN,cameraTrack,filmPosition,siderealMotion,travel} from '../../../static/site/scene/sidereal-motion.js';

test('the eye moves toward the film before the camera is fully framed',()=>{
  for(const aspect of [.46,.75,1,1.33,16/9,21/9]){
    const x=.464;
    const [size,,cx]=cameraTrack(x,aspect);
    assert.ok(cx < -.32*aspect);
    assert.ok(Math.abs(cx+2.54*size)<.22*aspect, 'follow the slot when stock emerges');
    assert.ok(cameraTrack(x+.01,aspect)[2]<cx);
    assert.ok(cameraTrack(x+.01,aspect)[0]<size);
    assert.ok(siderealMotion(x,aspect).sky[3]<0);
  }
});

test('the sky turns independently as the ridge clears',()=>{
  const before=siderealMotion(.232,16/9);
  assert.equal(before.sky[0],0);
  assert.equal(Math.abs(before.sky[1]),0);
  const rotation=x=>siderealMotion(x,16/9).sky;
  const a=rotation(.324),b=rotation(.356);
  assert.ok(b[1]<a[1]);
  assert.equal(b[0],a[0]);
});

test('Atacama settles upright and the foreground ridge remains level',()=>{
  for(let step=0;step<=500;step++){
    const phase=step/1000;
    const [ridge,sky]=siderealMotion(phase,1.6).sky;
    assert.equal(ridge,0);
    assert.ok(Math.abs(sky)<13*Math.PI/180);
    if(phase>=.38)assert.ok(Math.abs(sky+SKY_TURN)<1e-12);
  }
});

test('only frame 01 is exposed while the Atacama sky develops',()=>{
  for(const aspect of [.375,.46,.75,.95,1,1.33,16/9,21/9]){
    const tall=aspect<1;
    const first=tall?EXPOSURE.tall:EXPOSURE.wide;
    const w=Math.min(1.95,aspect);
    const radius=(tall?Math.min(.59*w,.48):w*.286)*425/3200;
    assert.ok(siderealMotion(.52,aspect).sky[3]<first);
    for(const phase of [.563,.58,.594,.61]){
      const {sky,lens:[r,angle,x,y]}=siderealMotion(phase,aspect);
      assert.ok(Math.abs(sky[3]-first)<1e-6);
      // Midpoint of the first opening in the gate, in film coordinates.
      const dx=w*(tall?.318-.672*first/8+.064:-.186+.554*first/12+.348);
      const dy=tall?-.194:-.0506*.286*w;
      const cx=x+(Math.cos(angle)*dx-Math.sin(angle)*dy)*r/radius;
      const cy=y+(Math.sin(angle)*dx+Math.cos(angle)*dy)*r/radius;
      assert.ok(Math.abs(cx)<.17*aspect && Math.abs(cy)<.1);
      if(phase<.59)assert.ok(r>4*radius,'the first exposure gets a close-up');
    }
    assert.ok(siderealMotion(.645,aspect).sky[3]>first+1);
  }
});

test('The integrated move holds its end positions and its pace through the middle',()=>{
  const f=t=>travel(t,.21,.32,.53,.64);
  const slope=t=>(f(t+1e-6)-f(t-1e-6))/.000002;
  assert.equal(f(.204),0);
  assert.ok(1-f(.644)<1e-12);
  for(const t of [.21,.32,.53,.64]) assert.ok(Math.abs(slope(t+.00001)-slope(t-.00001))<1e-6);
  assert.ok(Math.abs(slope(.33)-slope(.50))<1e-8);
});

for(const aspect of [390/844,768/1024,1,16/9,21/9]){
  test('Single continuous pullback and forward film feed at aspect '+aspect,()=>{
    let radius=Infinity,feed=-Infinity,peel=-Infinity;
    for(let step=0;step<=1800;step++){
      const phase=step/1800;
      const expected=siderealMotion(phase,aspect);
      const {lens,sky,shutter}=expected;
      assert.ok(lens.every(Number.isFinite));
      assert.ok(sky.every(Number.isFinite));
      assert.ok(shutter.every(Number.isFinite));
      assert.ok(shutter[0]>=-1e-10&&shutter[0]<.018);
      assert.ok(lens[0]<=radius+1e-10);
      assert.ok(sky[3]>=feed-1e-10);
      assert.ok(expected.peel>=peel-1e-10);
      radius=lens[0];feed=sky[3];peel=expected.peel;
      if(step%120===0){
        siderealMotion(1-phase,aspect);
        assert.deepEqual(expected,siderealMotion(phase,aspect));
      }
    }
    assert.ok(Math.abs(cameraTrack(.781,aspect)[0]-radius)<1e-10);
    assert.equal(filmPosition(1,aspect),(aspect<1?14:13)+.278);
    assert.ok(filmPosition(1,aspect,true)>feed);
    assert.ok(siderealMotion(.78,aspect).sky[3]>=(aspect<1?14:13)+.27799);
    assert.ok(siderealMotion(.78,aspect).peel<0);
  });
}

test('the long trails have collapsed before the nine blades close',()=>{
  for(const aspect of [.46,1.6]){
    let previous=1;
    const wind=x=>siderealMotion(x,aspect).sky[2];
    assert.ok(wind(.295)>.99);
    for(let i=302;i<=356;i++){
      const angle=wind(i/1000);
      assert.ok(angle<=previous && angle>=0);
      previous=angle;
    }
    assert.ok(wind(.356)<1e-12);
  }
});

test('at the optical crossing the blades and camera are both outside the frame',()=>{
  for(const aspect of [.375,.46,.75,1,1.6,21/9]){
    const view=x=>siderealMotion(x,aspect);
    const [r,,x,y]=view(.442999).gate;
    assert.ok(Math.hypot(.5*aspect+Math.abs(x),.5+Math.abs(y))<.664*r);
    const [scale,,left]=view(.443).gate;
    assert.ok(left+4.4*scale<-.5*aspect);
    for(const clock of [.31,.37,.553,.615,.799,.93]){
      const {gate,lens}=view(clock);
      assert.deepEqual(gate,lens);
    }
    for(const clock of [.389,.402,.442,.443,.482,.52,.541]){
      const a=view(clock).gate;
      assert.ok(a.every(Number.isFinite));
      view(.98);
      assert.deepEqual(a,view(clock).gate);
    }
  }
});
