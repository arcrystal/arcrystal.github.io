// Afterimage. The scroll clock has different slopes through the hold. Measure
// the choreography in distance so a steady scroll gives one continuous dolly.
import { darkroomRaw, PRINT_CLEAR } from '../lerp.js';
import { GLASS, REDS } from './glsl/folio.js';
import { HIKED, TERRAIN } from './terrain-plan.js';

const clamp = x => Math.min(1, Math.max(0, x));
const ramp = (a,b,t) => { const x=clamp((t-a)/(b-a)); return x*x*(3-2*x); };
const begin = darkroomRaw(-.13), end = darkroomRaw(.92);
const progress = P => (darkroomRaw(P)-begin)/(end-begin);
export const filmTime = P => clamp(progress(P));
export const PLATE_END = .093;
export const CONTACT = .737;
export const LIFT = .223;
export const SAMPLES = 1024;

// Bank and prints share one distance clock. The camera loses its last
// bit of speed before the circuits unlock, while the light keeps moving.
export const EXPOSE = [.925, PRINT_CLEAR[1]];
const unlock=darkroomRaw(EXPOSE[0]), settle=darkroomRaw(EXPOSE[1]);
export const releaseAt = P => clamp((darkroomRaw(P)-unlock)/(settle-unlock));
export const printOpacity = P => ramp(.902,1,releaseAt(P));
export function flightTime(P) {
  const d=clamp(progress(P)*.795);
  return 1.245*d-.245*ramp(.285,.885,d);
}

export const MOUTH=87, EXIT=119, SCREEN=186, DOCK=161.5;
export const boreY=z=>3.8-.55*(z-MOUTH);
const roundCorner=x=>x<=-6?0:x>=6?x:(x+6)**2/24;

// The whole machine is on axis. Its side sockets fold onto the
// vertical bus in portrait to keep all twelve images in the frame.
export function dock(w,h){
  const aspect=w/h, tall=aspect<1.12;
  return {tall,focal:tall?Math.min(.78,1.03*aspect):Math.min(.87,.625*aspect),x:0,y:0};
}

// Look ahead into the incline. The centre line turns before the floodgate
// and levels out under the cavern roof, without a cut at either end.
export function framing(t,w,h) {
  const m=Math.min(w/h,1), tilt=ramp(.166,.353,t);
  const approach=.49+.37*m-.095*ramp(.42,.505,t)*(1-ramp(.58,.708,t))
    -.156*(1-m)*ramp(.526,.591,t)*(1-ramp(.622,.698,t));
  const port=dock(w,h), lock=ramp(.615,CONTACT,t);
  const f=approach+(port.focal-approach)*lock;
  // Match the value and slope of the bridge dolly at its inflection.
  const u=clamp((t-.43)/.287);
  const z=t<=.43 ? 122*ramp(.19,.67,t)
    : 61+(DOCK-61)*u*u*(3-2*u)+381.25*.287*u*(1-u)**2;
  const dive=ramp(71,91,z)*(1-ramp(106,128,z));
  const pitch=-Math.PI/2*(1-tilt)+tilt*(-.061+.123*ramp(.34,.451,t))*(1-ramp(62,85,z))
    -.506*dive+.113*ramp(113,143,z)*(1-ramp(141,DOCK,z));
  const walk=ramp(.213,.331,t)*(1-ramp(62,92,z));
  const bank=Math.sin(.124*(z-96))*ramp(68,93,z)*(1-ramp(126,DOCK,z));
  const roll=.07*Math.sin(21*t-1.63)*ramp(.016,.145,t)*(1-ramp(.18,.285,t))
      +.129*Math.cos(32*t+.36)*walk+.174*bank;
  const yaw=.128*Math.cos(29*t-2.46)*walk+.054*bank;
  const x=2.48*Math.sin(29*t-2.46)*walk-.64*bank
    -2.55*Math.sin(.111*(z-119))*ramp(111,132,z)*(1-ramp(141,DOCK,z));
  const dolly=40*f*(1-.16*ramp(.032,.203,t));
  const level=3.8-.55*(roundCorner(z-MOUTH)-roundCorner(z-EXIT));
  const y=dolly*(1-tilt)+tilt*(level+(.68+.79*Math.cos(23*t-.37))*(1-ramp(67,82,z))
    -2.56*ramp(115,139,z)*(1-ramp(140,DOCK,z)));

  return {
    eye:[x,y,z,f], basis:[Math.cos(pitch),Math.sin(pitch),Math.cos(roll),Math.sin(roll)],
    heading:[Math.cos(yaw),Math.sin(yaw)],
    focus:[port.x*lock,port.y*lock,Number(port.tall),lock],
  };
}

// Start on the actual red panes of the first and last traverses. When the
// frame is narrow, pick the outermost pane that still fits on that side.
export function beacons(w,h) {
  const span=Math.min(GLASS.top,GLASS.focal*TERRAIN.size*Math.min(1,h/w)*.97)/GLASS.focal;
  return ['Lafayette','Washington'].map((name,j)=>{
    const panel=REDS.find(r=>r.order===HIKED.indexOf(name));
    const point=r=>r.c.map(c=>(c-TERRAIN.size/2)/span);
    const visible=r=>Math.abs(point(r)[0])<.33*w/h && Math.abs(point(r)[1])<.365;
    if(visible(panel))return point(panel);
    const other=REDS.filter(visible).sort((a,b)=>(1-2*j)*(a.c[0]-b.c[0]));
    return point(other[0]||panel);
  });
}

// A C1 Hermite path through each pair of marks. The two moving points
// and every strand behind them use the same table, including on reverse.
function spline(keys,t,velocity) {
  let i=0;
  while (i<keys.length-2 && keys[i+1][0]<t) i++;
  const [a,b,c,d]=[keys[i-1]||keys[i],keys[i],keys[i+1],keys[i+2]||keys[i+1]];
  const dt=c[0]-b[0], u=clamp((t-b[0])/dt);
  return b.slice(1).map((v,k)=>{
    const j=k+1;
    const start=i===0?velocity[k]:(c[j]-a[j])/(c[0]-a[0]);
    const end=i===keys.length-2?0:(d[j]-v)/(d[0]-b[0]);
    return v+(c[j]-v)*u*u*(3-2*u)+dt*u*(1-u)*((1-u)*start-u*end);
  });
}

// The two traces run on opposite sides of the processor. Chamfered
// 45-degree turns are measured along the copper, not across the screen.
// Keep a little extra clearance for the upper bank of pads on portrait.
export function circuit(w,h) {
  const span=Math.min(.57,.351*w/h), m=Math.min(1,w/h);
  return beacons(w,h).map(([x,y],i)=>{
    const side=i?1:-1;
    const start=Math.abs(x);
    const outer=Math.max(span,start+.016*m);
    const inner=.144*m, gate=.088*m, k=i?-.208:.182;
    const pts=[[start,y]];
    const go=(a,b)=>pts.push([a,b]);
    // A fan-out, a long straight by the terminals and a dogleg in to the die.
    const bevel=Math.min(.089*m,outer-start,Math.abs(y-k)*.5);
    go(outer-bevel,y);
    go(outer,y+Math.sign(k-y)*bevel);
    const turn=Math.min(.11*m,(outer-inner)*.36,Math.abs(y-k)*.5);
    go(outer,k-Math.sign(k-y)*turn);
    go(outer-turn,k);
    if(!i){
      go(inner+.034*m,k);
      go(inner,k+.034*m);
    }else{
      go(inner+.073*m,k);
      go(inner,k+.073*m);
    }
    go(inner,.272-(inner-gate));
    go(gate,.272);
    go(gate,.305);
    const corners=pts.filter(([a,b],j)=>!j||Math.hypot(a-pts[j-1][0],b-pts[j-1][1])>1e-6)
      .map(([a,b])=>[side*a,b]);
    let distance=0;
    const lengths=corners.map(([a,b],j)=>j?distance+=Math.hypot(a-corners[j-1][0],b-corners[j-1][1]):0);
    const at=u=>{
      const d=clamp(u)*distance;
      let j=1;
      while(j<lengths.length-1 && lengths[j]<d)j++;
      const a=corners[j-1],b=corners[j],f=(d-lengths[j-1])/(lengths[j]-lengths[j-1]);
      return [a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])];
    };
    return {at,corners,distance};
  });
}

// Board and the pin lights share the same inverse pair of projections
// as project() and viewRay() in afterimage-city.js.
export function projectPad([x,y],{eye:[ex,ey,ez,f],basis:[c,s,u,v],heading:[a,b]}) {
  const dx=40*x-ex,dz=40*y-ez;
  const X=a*dx-b*dz,Z=b*dx+a*dz,Y=-ey*c-Z*s;
  const d=f/(Z*c-ey*s);
  return [(X*u-Y*v)*d,(X*v+Y*u)*d];
}

export const POWER=.03;
export function lightPaths(w,h,tracks=circuit(w,h)) {
  const m=Math.min(1,w/h), X=Math.min(.63,w/h*.39);
  const pad=t=>tracks.flatMap(p=>projectPad(p.at((t-POWER)/(LIFT-POWER)),framing(t,w,h)));
  // A lead sample just before lift supplies the slope of the last copper run.
  const departure=pad(LIFT), prior=pad(LIFT-.0001);
  const velocity=departure.map((x,i)=>(x-prior[i])/.0001);
  const port=dock(w,h);
  const keys=[
    [LIFT,...departure],
    [.26,-X*.32,-.152,X*.29,-.14],
    [.305,-X*.68,-.065,X*.64,-.224],
    [.349,-X*.29,-.236,X*.31,.048],
    [.406,X*.50,-.055,-X*.44,-.194],
    [.44,X*.34,.034,-X*.34,.083],
    // Slip under the lintel, chase the two service rails, then part
    // around the suspended archive before joining on the lower bezel of the central exposure.
    [.472,-.045*m,-.18*m,.063*m,.013*m],
    [.505,-.247*m,.021*m,.245*m,-.127*m],
    [.537,.014*m,.211*m,-.019*m,-.206*m],
    [.574,X*.48,-.042*m,-X*.47,.095*m],
    [.606,.028*m,-.224*m,-.029*m,.241*m],
    [.642,-X*.544,-.112*m,X*.54,.122*m],
    [.666,-.34*m,.153*m,.339*m,-.124*m],
    [.691,-.165*m,.19*m,.205*m,-.204*m],
    [.718,-.177*port.focal,-.09*port.focal,.114*port.focal,-.137*port.focal],
    [CONTACT,0,-.123*port.focal,0,-.123*port.focal],
  ];
  const data=new Float32Array(SAMPLES*4);
  for(let i=0;i<SAMPLES;i++){
    const t=i/(SAMPLES-1);
    const value=t<=LIFT?pad(t):spline(keys,t,velocity);
    const lock=ramp(.615,CONTACT,t);
    for(let j=0;j<4;j++)data[4*i+j]=value[j]+lock*(j%2?port.y:port.x);
  }
  return data;
}
