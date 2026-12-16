import assert from 'node:assert/strict';
import test from 'node:test';
import { penPose, signatureOutline, signaturePlan } from '../../../static/site/scene/signature-plan.js';

const plan=signaturePlan();
const strokes=[
  [.435,.476,0,33],
  [.486,.620,34,149],
  [.630,.667,150,182],
  [.680,.744,223,183],
];
const anchor=i=>[plan[4*i],plan[4*i+1],i,0];

test('the pen writes hello in order, then returns right to left under the word',()=>{
  assert.deepEqual(penPose(0),anchor(0));
  assert.deepEqual(penPose(1),anchor(183));
  for (const [start,end,first,last] of strokes) {
    assert.deepEqual(penPose(start,plan),anchor(first));
    assert.deepEqual(penPose(end,plan),anchor(last));
    let prev=first;
    for (let j=1;j<500;j++) {
      const [,,index,lift]=penPose(start+(end-start)*j/500,plan);
      assert.equal(lift,0);
      assert.ok((index-prev)*(last-first)>0);
      prev=index;
    }
  }
});

test('the pen arcs through each gap without exposing the next stroke',()=>{
  for (let i=1;i<strokes.length;i++) {
    const [,end,,last]=strokes[i-1], [start,,first]=strokes[i];
    const [ax,ay]=anchor(last), [bx,by]=anchor(first);
    for (let j=1;j<100;j++) {
      const [x,y,index,lift]=penPose(end+(start-end)*j/100,plan);
      assert.equal(index,last);
      assert.ok(lift>0 && lift<=1);
      if (j===50) {
        assert.ok(Math.abs(1-lift)<1e-10);
        assert.ok(Math.abs((x-ax)*(by-ay)-(y-ay)*(bx-ax))>.001);
      }
    }
  }
});

test('the tip retraces a continuous path and slows on tight turns',()=>{
  for (const count of [112,224,448]) {
    const samples=signaturePlan(count);
    const trace=Array.from({length:3201},(_,i)=>penPose(.43+i/10000,samples));
    const bends=[], straights=[];
    for (let i=trace.length-1;i>0;i--) {
      const [x,y,index,lift]=trace[i], [px,py]=trace[i-1];
      assert.deepEqual(penPose(.43+i/10000,samples),trace[i]);
      const speed=Math.hypot(x-px,y-py)*10000;
      assert.ok(speed<30);
      if (i<650 || i>1800 || lift) continue;
      const k=4*Math.floor(index);
      const turn=Math.abs(Math.sin(samples[k+6]-samples[k+2]))*count;
      if (turn>80) bends.push(speed);
      if (turn<10) straights.push(speed);
    }
    const mean=values=>values.reduce((a,b)=>a+b,0)/values.length;
    assert.ok(mean(bends)<.9*mean(straights));
  }
});

test('the SVG follows the pen texture at its original widths with consistent winding',()=>{
  const outlines=[...signatureOutline(plan).matchAll(/M([^Z]+)Z/g)];
  assert.equal(outlines.length,4);
  let winding;
  for (const [s,[,path]] of outlines.entries()) {
    const points=path.split(' ').map(pair=>pair.split(',').map(Number));
    const area=points.reduce((sum,[x,y],i)=>sum+x*points.at(i-1)[1]-y*points.at(i-1)[0],0);
    assert.ok(Math.abs(area)>1000);
    winding??=Math.sign(area);
    assert.equal(Math.sign(area),winding);
    const [first,last]=strokes[s].slice(2).sort((a,b)=>a-b);
    const step=points.length/(2*(last-first));
    for (let i=first;i<=last;i++) {
      const j=(i-first)*step;
      const [x,y]=points[j], [a,b]=points.at(-j);
      assert.ok(Math.abs(.5*(x+a)-500-1000*plan[4*i])<.01);
      assert.ok(Math.abs(.5*(y+b)-250-1000*plan[4*i+1])<.01);
      assert.ok(Math.abs(.5*Math.hypot(x-a,y-b)-9*plan[4*i+3])<.01);
    }
  }
});
