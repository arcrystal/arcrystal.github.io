// World units. x and y lie in the cloth, z is elevation. Bend the transverse
// valley slightly and cancel the derivative of the well at the starting saddle.
export const S = .34, DEPTH = 1.04;
export const slope = DEPTH*1.25/(S*S)*Math.exp(-.625/(S*S));
export const clamp = x => Math.max(0,Math.min(1,x));
export const step = (a,b,x) => { const t=clamp((x-a)/(b-a)); return t*t*(3-2*t); };
export function height(x,y) {
  const q=x+1, v=y-.68*q+.44*q*q;
  return .44*v*v-.235*q*q+slope*q-DEPTH*Math.exp(-.5*(1.25*x*x+y*y)/(S*S));
}
export function gradient(x,y) {
  const q=x+1,v=y-.68*q+.44*q*q;
  const g=DEPTH*Math.exp(-.5*(1.25*x*x+y*y)/(S*S))/(S*S);
  return [.88*v*(.88*q-.68)-.47*q+slope+1.25*x*g,.88*v+y*g];
}
export function descent() {
  const pts=[[-1,0,0]];
  let x=-.9999,y=0,d=0;
  for(let i=0;i<1500;i++) {
    const [gx,gy]=gradient(x,y),l=Math.hypot(gx,gy);
    if(l<1e-9) break;
    const h=Math.min(.06,.004/l);
    x-=gx*h; y-=gy*h;
    const [ax,ay]=pts.at(-1);
    d+=Math.hypot(x-ax,y-ay);
    pts.push([x,y,d]);
  }
  let j=1;
  return Array.from({length:257},(_,i)=>{
    const at=i*d/256;
    while(j<pts.length-1 && pts[j][2]<at) j++;
    const [u,v,b]=pts[j],[x,y,a]=pts[j-1],t=(at-a)/(b-a);
    return [x+(u-x)*t,y+(v-y)*t];
  });
}
// In the 180 by 120 printing frame. The live lens starts with this projection.
export function plate(x,y,z=height(x,y)) {
  return [90+58*(.8*(x+.38)-.6*y), 56+58*(-.3*(x+.38)-.4*y-.8660254*z)];
}
