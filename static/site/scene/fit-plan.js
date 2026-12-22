// World units. x and y lie in the cloth, z is elevation. Bend the transverse
// valley slightly and cancel the derivative of the well at the starting saddle.
export const S = .34, CRITICAL = S * Math.sqrt(Math.E), DEPTH = 1.04;
export const slope = DEPTH*1.25/(S*S)*Math.exp(-.625/(S*S));
export const clamp = x => Math.max(0,Math.min(1,x));
export const step = (a,b,x) => { const t=clamp((x-a)/(b-a)); return t*t*(3-2*t); };
export function params(p) {
  const turn=step(.54,.634,p);
  return [1-turn, DEPTH*(1-step(.7,.805,p)), turn];
}
export function height(x,y,[k=1,a=DEPTH,t=0]=[]) {
  const q=x+1, v=y-.68*q+.44*q*q;
  return k*(.44*v*v-.235*q*q+slope*q)-a*Math.exp(-.5*(1.25*x*x+y*y)/(S*S))+t*y;
}
export function gradient(x,y,[k=1,a=DEPTH,t=0]=[]) {
  const q=x+1,v=y-.68*q+.44*q*q;
  const g=a*Math.exp(-.5*(1.25*x*x+y*y)/(S*S))/(S*S);
  return [k*(.88*v*(.88*q-.68)-.47*q+slope)+1.25*x*g,k*.88*v+y*g+t];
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

export const PERIOD=.048, THREADS=[16,23,30,41,50];
export function ridgePairs(compact=false) {
  let seed=3467;
  const unit=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  return Array.from({length:compact?7:12},(_,i)=>{
    const angle=i*2.39996, r=.19+unit()*.48;
    return [Math.cos(angle)*r*.85,Math.sin(angle)*r-.12,.025+.064*unit(),.032*(unit()-.5)];
  });
}
export const cancellation=p=>1-step(.708,.749,p);
export function levelY(x,c,a) {
  let y=c+.5*a,lo=c,hi=c+a;
  for(let i=0;i<12;i++) {
    const g=a*Math.exp(-.5*(1.25*x*x+y*y)/(S*S)),f=y-g-c;
    if(Math.abs(f)<1e-9) break;
    if(f>0) hi=y; else lo=y;
    const next=y-f/(1+y*g/(S*S));
    y=next>=lo && next<=hi?next:(lo+hi)*.5;
  }
  return y;
}
const mix=(a,b,t)=>a+(b-a)*t;
const path=descent();
export function beadAt(p) {
  const f=step(.023,.546,p)**1.55*256, i=Math.min(255,Math.floor(f));
  let [x,y]=path[i].map((v,j)=>mix(v,path[i+1][j],f-i));
  // Track the moving minimum as the quadratic saddle relaxes.
  const c=params(Math.min(.752,p));
  if (p>.54) {
    for(let i=0;i<14;i++) {
      const [dx,dy]=gradient(x,y,c);
      x-=dx*.083; y-=dy*.083;
    }
  }
  return [x,y,height(x,y,c)];
}
export function lens(p,w,h,source){
  const [x,y,z]=beadAt(p);
  const side=Math.min(h,w);
  const tilt=step(.157,.318,p), skim=step(.27,.446,p), back=step(.49,.631,p);
  const ease=step(.05,.17,p), pan=step(.115,.325,p);
  const near=step(.298,.458,p);
  const medium=Math.min(w*.365,h*.455);
  const printed=source[2]*58/180;
  const angle=.6435011+.67*tilt+.16*Math.sin(6.28*skim)*(1-back);
  const pitch=.5235988+.34*tilt+.37*skim+(.94-.5235988)*Math.sin(3.14159*skim);
  const roll=-.15*Math.sin(6.28*step(.18,.55,p));
  const scale=mix(mix(printed,medium,step(.05,.254,p)),1.65*side,near);
  return {
    bead:[x,y,z],
    center:[mix(-.38,x,pan),mix(0,y,pan),z*pan,scale],
    view:[angle,pitch,roll,back],
    lens:[mix(source[0]+source[2]*.5,w*.5,ease),mix(source[1]+source[3]*56/120,h*(.5+.088*pan),ease),tilt*(1-back)*.59,near],
  };
}
