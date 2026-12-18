import { signal, TAU } from '../../../static/site/scene/pulsar-model.js';

// Arrival times are in turns. The same observation is used both unwrapped and
// folded. Increasing the integration time extends the sequence, never resamples it.
export function arrivals(angle, tilt, turns) {
  let state=7703;
  const random=()=>((state=Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
  const events=[];
  for (let k=0;k<turns;k++) {
    for (let j=0;j<132;j++) {
      const x=random(), y=random();
      if (random()<.052+.93*signal(TAU*(x-.5),angle,tilt))
        events.push({turn:k, fraction:x, y});
    }
  }
  return events;
}

// In a local tangent plane a residual is a projection onto a source
// direction. Units are kilometres. The clock and integer pulse counts
// are assumed known. Each coefficient below is a fixed noise realization.
export const TARGET = [21,-13];
const stations = [[-.91, .83],[.42,-.56],[2.74,.45],[1.89,.71]];
export function positionFix(count, minutes) {
  const sigma = 24/Math.sqrt(minutes);
  let xx=0, xy=0, yy=0, bx=0, by=0;
  const bands=stations.slice(0,count).map(([angle,error])=>{
    const x=Math.cos(angle), y=Math.sin(angle);
    const offset=x*TARGET[0]+y*TARGET[1]+error*sigma;
    xx+=x*x; xy+=x*y; yy+=y*y; bx+=x*offset; by+=y*offset;
    return {x,y,offset,angle};
  });
  const det=xx*yy-xy*xy;
  if(det<1e-8)return {bands,sigma};
  const spread=Math.hypot(xx-yy,2*xy);
  return {
    bands, sigma, x:(yy*bx-xy*by)/det, y:(xx*by-xy*bx)/det,
    rotation:.5*Math.atan2(2*xy,xx-yy),
    minor:sigma/Math.sqrt((xx+yy+spread)/2),
    major:sigma/Math.sqrt((xx+yy-spread)/2),
  };
}
