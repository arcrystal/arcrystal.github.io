import test from 'node:test';
import assert from 'node:assert/strict';
import { knightHalfThickness,sculptedHeadField,HEAD } from '../../../static/site/scene/staunton.js';

test('knight density destinations and board section share the same smooth anatomy',()=>{
  const field=sculptedHeadField();let worstSlope=0;
  for(let y=.02;y<1.07;y+=.013)for(let x=-.44;x<.44;x+=.013){
    const h=knightHalfThickness(x,y);
    assert.ok(h>=.036&&h<.20&&Number.isFinite(h));
    const dx=(knightHalfThickness(x+.001,y)-knightHalfThickness(x-.001,y))/.002;
    const dy=(knightHalfThickness(x,y+.001)-knightHalfThickness(x,y-.001))/.002;
    worstSlope=Math.max(worstSlope,Math.hypot(dx,dy));
    const i=Math.round((x-HEAD.x0)/HEAD.cell-.5),j=Math.round((y-HEAD.y0)/HEAD.cell-.5);
    const modelX=HEAD.x0+(i+.5)*HEAD.cell,modelY=HEAD.y0+(j+.5)*HEAD.cell;
    assert.ok(Math.abs(field[2*(j*HEAD.w+i)+1]-knightHalfThickness(modelX,modelY))<1e-7);
  }
  assert.ok(worstSlope<.7,`surface slope ${worstSlope} must permit conservative sphere tracing`);
  assert.ok(knightHalfThickness(-.105,.405)>.12,'substantial lower neck');
  assert.ok(knightHalfThickness(.075,.755)>.12,'a broad cheek instead of a flat extrusion');
  assert.ok(knightHalfThickness(.300,.625)>.08,'muzzle retains volume');
  assert.ok(knightHalfThickness(.1,1.04)<knightHalfThickness(.075,.755),'ears stay finer than the cheek');
});
