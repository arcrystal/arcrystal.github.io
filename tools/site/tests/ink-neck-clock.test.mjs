import test from 'node:test';
import assert from 'node:assert/strict';
import {MATERIAL,materialGather} from '../../../static/site/scene/ink-material-plan.js';
import {INK_MATERIAL_SPLAT_VS} from '../../../static/site/scene/glsl/ink-material.js';

// Read the actual compiled GLSL constants, rather than assuming the source
// taper still shares the planner's duration after a choreography adjustment.
const approaches=Array.from(INK_MATERIAL_SPLAT_VS.matchAll(/(?:event|previousEvent|nextEvent)\.y-([\d.]+)/g),m=>Number(m[1]));
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*x*(10+x*(-15+6*x));};

test('every ribbon endpoint preserves its full source reach until the real curved approach begins',()=>{
 assert.equal(approaches.length,3);approaches.forEach(a=>assert.equal(a,MATERIAL.approach));
 for(const hit of [.127,.3,.54])for(const capture of [hit+.15,hit+.285,hit+.48]){
  const duration=Math.min(MATERIAL.approach,capture-hit-.125),start=capture-duration;
  for(const shaderDuration of approaches){
   const shaderStart=Math.max(hit+.125,capture-shaderDuration);
   assert.ok(Math.abs(shaderStart-start)<1e-15);
   for(const t of [start-.055,start-1e-6,start])assert.equal(ease((t-shaderStart)/(capture-shaderStart)),0);
   for(const fraction of [.05,.25,.5,.75,.95])assert.ok(Math.abs(ease(fraction)-materialGather(fraction))<1e-12);
   const before=ease((start-1e-6-shaderStart)/(capture-shaderStart)),sourceReach=.22,receiverReach=.075;
   assert.equal(sourceReach+(receiverReach-sourceReach)*before,sourceReach);
  }
 }
});
