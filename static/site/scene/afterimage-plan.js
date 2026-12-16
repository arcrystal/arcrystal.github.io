// Afterimage. The scroll clock has different slopes through the hold. Measure
// the choreography in distance so a steady scroll gives one continuous dolly.
import { darkroomRaw, lensRaw, PRINT_CLEAR } from '../lerp.js';
import { GLASS, REDS } from './glsl/folio.js';
import { HIKED, TERRAIN } from './terrain-plan.js';

const clamp = x => Math.min(1, Math.max(0, x));
const ramp = (a,b,t) => { const x=clamp((t-a)/(b-a)); return x*x*(3-2*x); };
// Physical distance includes the etching pass. Camera and lamp keyframes
// stay on the original clock so there is no catch-up after the etch.
const begin = lensRaw(-.13), end = lensRaw(.92);
const progress = P => (lensRaw(P)-begin)/(end-begin);
export function filmTime(P,pin){
  const start=darkroomRaw(-.13,pin);
  return clamp((darkroomRaw(P,pin)-start)/(darkroomRaw(.92,pin)-start));
}
export const PLATE_END = .15;
export const BOARD_END = .23;
// Frame 06, Presidential Traverse. Pixel centre (1034,626) in the
// 2000 by 1500 exposure. Keep this separate from the Chess ink source.
export const SUNRISE=5;
export const SUN=[.517,.417];
export const SHUTTER=Object.freeze({start:.614,cover:.656,stop:.686,developed:.769});
// The little sensor tracks the lights until the macro lens fills the view.
export const IRIS = Object.freeze({wake:.561,open:.589,snap:.638});
export const CONTACT = .737;
export const LIFT = .223;
export const SAMPLES = 1024;

// Use the same release clock for the curling paper and the live links.
export const EXPOSE = [.925, PRINT_CLEAR[1]];
const unlock=darkroomRaw(EXPOSE[0]), settle=darkroomRaw(EXPOSE[1]);
export const releaseAt = P => clamp((darkroomRaw(P)-unlock)/(settle-unlock));
export const printOpacity = P => ramp(.902,1,releaseAt(P));
// Integrate the smooth velocity changes directly. Both acceleration and
// velocity are continuous, and seeking needs no previous frame or inertia.
function run(a,b,t){
  const u=clamp((t-a)/(b-a));
  return (b-a)*u*u*u*(1-.5*u)+Math.max(0,t-b);
}
// Short eases around a constant-speed middle keep long turns from
// whipping through their midpoint. The end is the mirror of the start.
function glide(a,b,t){
  const x=clamp((t-a)/(b-a)),d=run(0,.32,Math.min(x,1-x))/.68;
  return x<.5?d:1-d;
}
// Rates relative to scroll distance. Let the currents run on the flat
// board, ease off before rising into the street, then hold a steady
// pace through the gate and the eye's turn towards the viewer.
function distance(d){
  return .94*d+.185*run(0,.075,d)-.42*run(.075,.25,d)
    -.115*run(.25,.58,d)-.081*run(.58,.79,d)+.151*run(.91,1,d);
}
const contactAt=progress(.913), clockScale=CONTACT/distance(1);
const endAt=progress(1.2)/contactAt, remaining=1-distance(endAt)*clockScale;
export function flightTime(P) {
  const d=Math.max(0,progress(P)/contactAt);
  if(d>=endAt)return 1;
  // Continue at the contact velocity as the ink moves onto the paper.
  return distance(d)*clockScale+remaining*glide(1,endAt,d);
}

export const MOUTH=87, EXIT=119, SCREEN=186, DOCK=161.5;
export const boreY=z=>3.8-.55*(z-MOUTH);
const roundCorner=x=>run(-8,8,x);

// The whole machine is on axis. Its side sockets fold onto the
// vertical bus in portrait to keep all twelve images in the frame.
export function dock(w,h){
  const aspect=w/h, tall=aspect<1.12;
  return {tall,focal:tall?Math.min(.78,1.03*aspect):Math.min(.87,.625*aspect),x:0,y:0};
}

// Look ahead into the incline. The centre line turns before the floodgate
// and levels out under the cavern roof, without a cut at either end.
export function framing(t,w,h) {
  t=Math.min(t,CONTACT);
  const m=Math.min(w/h,1), tilt=glide(.107,.374,t);
  const port=dock(w,h), lock=glide(.605,CONTACT,t);
  // Keep the portrait lens wide through the gate. Pull focus just
  // once, as the dark mouth of the tunnel gives way to the archive.
  const street=.49+.37*m-.305*Math.min(.54,1-m)*glide(.184,.367,t);
  const tunnel=.777-.525*(1-m);
  const approach=street+(tunnel-street)*glide(.393,.533,t);
  const f=approach+(port.focal-approach)*glide(.535,CONTACT,t);
  // A single acceleration, cruise and brake. Match the integral of the
  // velocity to the dock so there is no second surge inside the tunnel.
  const start=.178, cruise=.342, brake=.599;
  const pace=2*DOCK/(CONTACT+brake-cruise-start);
  const z=pace*(run(start,cruise,t)-run(brake,CONTACT,t));
  const dive=glide(39,94,z)*(1-glide(95,144,z));
  const pitch=-Math.PI/2*(1-tilt)-.041*tilt*(1-glide(33,68,z))-.502*dive;
  // Trace one shallow arc along the water. As the two quays converge,
  // the camera looks straight through the gate and stays on that axis.
  const drift=glide(.187,.339,t)*(1-glide(33,84,z));
  const x=1.18*drift;
  const yaw=-.033*drift;
  const roll=.024*glide(.006,.145,t)*(1-glide(.148,.288,t))-.019*drift;
  const dolly=40*f*(1-.16*glide(.018,.205,t));
  const level=3.8-.55*(roundCorner(z-MOUTH)-roundCorner(z-EXIT));
  const y=dolly*(1-tilt)+tilt*(level+.76*(1-glide(31,79,z))
    -.38*glide(119,134,z)*(1-glide(134,DOCK,z)));

  return {
    eye:[x,y,z,f], basis:[Math.cos(pitch),Math.sin(pitch),Math.cos(roll),Math.sin(roll)],
    heading:[Math.cos(yaw),Math.sin(yaw)],
    focus:[port.x*lock,port.y*lock,Number(port.tall),lock],
  };
}

// Pull focus onto the real iris in the depth pass. Change the focal
// length before rasterization, so its metalwork stays sharp at 5x.
// Compensate for yaw, roll and pitch to keep the pupil on the sun.
export const SENSOR_Z=180;
// As the scroll clock slows for the shutter, feed in focal length to
// keep the projected image growing at a steady rate, then coast to rest.
const magnify=t=>run(.547,.573,t)+1.4*run(.574,.616,t)-2.4*run(.642,SHUTTER.cover,t);
const fullZoom=magnify(SHUTTER.cover);
export function macroView(t,w,h){
  const view=framing(t,w,h);
  if(t<=.516)return view;
  const {eye,focus,basis:[c,s,cr,sr],heading:[a,b]}=view;
  const x=-eye[0],y=boreY(EXIT)-eye[1],z=SENSOR_Z-eye[2];
  const lateral=a*x-b*z,forward=b*x+a*z;
  const depth=y*s+forward*c,up=y*c-forward*s;
  const aim=ramp(.516,.579,t);
  const scale=.215*Math.sqrt(Math.min(1,w/h))/2.;
  const zoom=t>=SHUTTER.cover?1:magnify(t)/fullZoom;
  eye[3]*=Math.pow(scale*depth/eye[3],zoom);
  focus[0]=-aim*(cr*lateral-sr*up)*eye[3]/depth;
  focus[1]=-aim*(sr*lateral+cr*up)*eye[3]/depth;
  return view;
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
  const keys=[
    [LIFT,...departure],
    [.273,-X*.28,-.152,X*.27,-.134],
    [.337,-X*.39,-.064,X*.35,-.14],
    [.411,-X*.22,.052,X*.26,-.027],
    [.484,-.146*m,-.046*m,.134*m,.032*m],
    // Let the two lights frame the pupil. The gaze follows the midpoint
    // of the pair from the vanishing point to the sun.
    [.551,-.185*m,.085*m,.175*m,-.04*m],
    [.591,-.152*m,.026*m,.152*m,-.026*m],
    [.615,-.099*m,-.025*m,.099*m,.025*m],
    [IRIS.snap,0,0,0,0],
  ];
  const data=new Float32Array(SAMPLES*4);
  for(let i=0;i<SAMPLES;i++){
    const t=i/(SAMPLES-1);
    const value=t<=LIFT?pad(t):spline(keys,t,velocity);
    data.set(value,4*i);
  }
  return data;
}

// The shot travels at a constant speed across the nonlinear section hold.
export function siderealTime(P,pin){
  const start=darkroomRaw(-.13,pin);
  return clamp((darkroomRaw(P,pin)-start)/(1-start));
}
