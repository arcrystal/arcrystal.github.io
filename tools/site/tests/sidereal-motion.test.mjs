import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {spanOf} from '../../../static/site/scene/glsl/folio.js';
import {sample} from '../../../static/site/scene/terrain-plan.js';
import {decodeMountains} from '../../../static/site/scene/white-mountains.js';
import {EXPOSURE,cameraTrack,filmPosition,ridgeFlight,siderealMotion,travel} from '../../../static/site/scene/sidereal-motion.js';

test('the plate starts at the scale of the live glass and tilts continuously into the sky',()=>{
  for(const aspect of [390/844,1,1.6,21/9]){
    const start=ridgeFlight(0,aspect);
    assert.equal(start.eye[3],0);
    assert.equal(start.view[2],0);
    assert.ok(Math.abs(start.eye[2]/start.view[3]-spanOf(aspect,1))<1e-8);
    let pitch=Math.PI/2;
    for(let i=10;i<=273;i++){
      const frame=ridgeFlight(i/1000,aspect);
      const angle=Math.atan2(frame.view[1],frame.view[0]);
      assert.ok(angle<pitch && pitch-angle<.016,'smooth lift through '+i);
      assert.deepEqual(ridgeFlight(i/1000,aspect),frame);
      pitch=angle;
    }
  }
});

for(const [n,aspect] of [[1024,390/844],[1536,1.6]]){
  test('the sun disappears behind the measured ridge, '+n+' terrain',async()=>{
    const file=new URL(`../../../static/site/scene/data/whites-v1-${n}.bin`,import.meta.url);
    const terrain=await decodeMountains(readFileSync(file),n);
    let occulted=false;
    for(let i=0;i<=273;i++){
      const {eye:[x,z,y,lift],sun:[u,v,az,up]}=ridgeFlight(i/1000,aspect);
      assert.ok(y-lift*sample(terrain,x,z)>.5,'eye clears the nearest slope');
      if(i<130||i>171)continue;
      assert.ok(Math.abs(u)<aspect*.46 && Math.abs(v)<.44);
      // Follow a ray from the eye, independently of material and flare.
      let d=.025;
      while(d<35 && lift*sample(terrain,x+d*Math.sin(az),z+d*Math.cos(az))<y+d*up)d+=.025;
      if(!occulted && d<35){
        assert.ok(i>=150&&i<=161,'last light reaches the summit');
        assert.ok(d>2&&d<4,'the nearby ridge casts the shadow');
        occulted=true;
      }
      if(occulted)assert.ok(d<35,'the sun does not reappear');
    }
    assert.ok(occulted);
  });
}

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

test('the wind rises after the eclipse and reaches focus before the iris closes',()=>{
  for(const aspect of [.4,.74,1.6,21/9]){
    let prior=[0,0,0];
    for(let step=0;step<=400;step++){
      const x=step/1000;
      const [gust,blade,focus]=siderealMotion(x,aspect).sky;
      assert.ok(gust>=prior[0]-1e-12 && gust<=1);
      assert.ok(blade<=prior[1]+1e-12 && blade>=-.214);
      assert.ok(focus>=prior[2]-1e-12 && focus<=gust+1e-12);
      if(x<=.157)assert.equal(gust,0);
      if(x<=.235)assert.equal(focus,0);
      if(x>=.325)assert.ok(focus>1-1e-12);
      if(x>=.378)assert.ok(Math.abs(blade+.214)<1e-12);
      prior=[gust,blade,focus];
    }
  }
});

test('the sunlit summit stays inside the phone as grains leave its surface',()=>{
  const aspect=390/844;
  for(let i=155;i<=226;i++){
    const {eye:[x,z,y],view:[c,s,yaw,f]}=ridgeFlight(i/1000,aspect);
    const dx=24.26-x,dz=31-z,up=3.45-y;
    const north=dx*Math.sin(yaw)+dz*Math.cos(yaw);
    const depth=c*north-s*up;
    const east=dx*Math.cos(yaw)-dz*Math.sin(yaw);
    assert.ok(depth>1);
    assert.ok(Math.abs(f*east/depth)<.36*aspect);
    assert.ok(Math.abs(f*(up*c+north*s)/depth)<.26);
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
