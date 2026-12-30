// The turning pieces shear the water beside their feet. Give each a
// short memory of its own path, including the return of a distant knight.
// Sample the authored motion, never the previous rendered frames.
import { vs, fs } from './light.js';
import { pose, ease, tide } from './passage.js';
import { localPoint } from './currents.js';
import { focusedLight } from './shallows.js';

export const WAKE_START = 10.62;
export const WAKE_STRIDE = 24;

export function traceWake(out, { o, height }, now, t, camera) {
  if (o.tile || t <= WAKE_START || t >= o.land + .14) return;
  const moving = ease(WAKE_START, 11.38, t) * ease(o.land + .14, o.land - .35, t);
  const span = Math.min(t - WAKE_START, .288 + .181 * height + .036 * Math.sin(o.seed));
  const at = [0, .28 * height, 0];
  for (let i = 0; i <= 4; i++) {
    const time = t - span * i / 4;
    const p = i ? pose(o, time, camera) : now;
    const point = localPoint(at, p);
    // Once the board itself starts to fall it carries the boundary
    // layer with it. Only relative motion can still excite the water.
    point[1] -= tide(time) - tide(t);
    out.push(...point, Math.min(p.size, 1.84));
  }
  out.push(o.seed, +o.black, moving, height);
}

// A rolled sheet shed by the base, with faster creases on the inside
// and a slower outward curl. The energy and direction come from the
// tangent of the continuous path through the five samples above.
export const wakeV =
  vs +
  `
layout(location=6) in vec4 tail;
layout(location=7) in vec4 state;
out vec3 flow;
out vec3 world;
flat out vec2 tint;
void main(){
  float u=a.x,v=a.y;
  vec4 a1=mix(center,angles,u);
  vec4 b1=mix(angles,data,u);
  vec4 c1=mix(data,extra,u);
  vec4 d1=mix(extra,tail,u);
  vec4 a2=mix(a1,b1,u);
  vec4 b2=mix(b1,c1,u);
  vec4 c2=mix(c1,d1,u);
  vec4 near=mix(a2,b2,u),far=mix(b2,c2,u);
  vec4 at=mix(near,far,u);
  vec3 tangent=4.*(far.xyz-near.xyz);
  float speed=length(tangent);
  float s=state.x, hand=1.-2.*state.y;
  float phase=2.*s-3.27*t+7.31*u;
  float curl=11.*u-2.5*t+.85*sin(phase);
  float turn=6.2831853*v+hand*(s+2.45*u+.61*sin(phase));
  float reach=sin(3.14159*u);
  float lobe=sin(3.*turn+curl)+.52*sin(8.*turn-2.*phase);
  float r=(.114+.17*reach+.061*state.w)*at.w*(1.+.195*lobe);
  // Transport the two lips of the roll as the foot sweeps past.
  vec3 p=vec3(cos(turn),.91*sin(turn+.73)+.37*sin(2.*turn+curl),sin(turn));
  p+=.36*reach*vec3(sin(curl),cos(phase),sin(phase+1.3));
  world=at.xyz+r*p;
  float strength=state.z*smoothstep(.083,.93,speed)*(1.-smoothstep(.19,1.,u));
  flow=vec3(u,strength,turn);
  tint=state.xy;
  gl_Position=project(world);
}`;

export const wakeF =
  fs +
  focusedLight +
  `
in vec3 flow;
in vec3 world;
flat in vec2 tint;
void main(){
  float s=tint.x, black=tint.y;
  float u=flow.x,x=flow.z;
  float bend=sin(2.*x+8.5*u+s-2.27*t);
  float crest=cos(3.*x-4.62*u+1.63*bend+.88*t);
  float edge=abs(sin(2.*x+1.58*u+.31*crest+.3*bend));
  float thin=1.-smoothstep(.036,.183+fwidth(edge),edge);
  float thread=cos(13.*x+.54*crest+2.*bend-4.*u);
  float glint=thin*(.48+.47*thread);
  float flare=sunlight(world,1.12);
  vec3 pearl=vec3(.994,.962,1.);
  vec3 dark=mix(vec3(.067,.029,.139),vec3(.268,.174,.425),.28*windowLight+.62*flare);
  vec3 c=mix(pearl,dark,black);
  c+=vec3(.58,.579,.91)*glint*(.62+.38*crest+.36*flare);
  float fresnel=1.-smoothstep(.018,.30,abs(dot(normalize(cross(dFdx(world),dFdy(world))),normalize(eye-world))));
  float density=(.116+.074*crest+.24*thin+.046*thread+.135*fresnel)*flow.y;
  outColor=vec4(fog(c,range),clamp(density,0.,.76));
}`;
