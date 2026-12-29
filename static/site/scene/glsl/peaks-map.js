// Field notes on the painted range. The line follows the simplified trail,
// not straight segments between the peaks. Each brass mark has two addresses,
// the surveyed summit and its individual seat in the resting window.
import { HIKED } from '../terrain-plan.js';
import { flightPeaks, pemiLoop } from '../white-mountains.js';
import { SUMMIT_CELLS } from './folio.js';

const f = x => Number(x).toFixed(4);
const pemi = [];
for (const [x, z] of pemiLoop) {
  const prev = pemi.at(-1);
  pemi.push([x, z, prev ? prev[2] + Math.hypot(x - prev[0], z - prev[1]) : 0]);
}
const bounds = fn => [0, 1].map(i => f(fn(...pemi.map(v => v[i])))).join(', ');

// Project a summit onto the nearest leg, including the out-and-back spurs.
// Measure once, in km along the path, rather than looking for the closest
// trail vertex in the shader on every frame.
function alongTrail([x, z]) {
  let best = Infinity, km = 0;
  for (let i = 1; i < pemi.length; i++) {
    const [a, b, start] = pemi[i - 1];
    const dx = pemi[i][0] - a, dz = pemi[i][1] - b, length = pemi[i][2] - start;
    const t = Math.min(1, Math.max(0, ((x-a)*dx + (z-b)*dz) / (length*length)));
    const gap = Math.hypot(x-a-dx*t, z-b-dz*t);
    if (gap < best) { km = start + t*length; best = gap; }
  }
  return km;
}

export const summitMarks = HIKED.map((name, order) => {
  const { p, ft } = flightPeaks.find(peak => peak.name === name);
  return { name, p, ft, pane: SUMMIT_CELLS.get(name), km: order < 10 ? alongTrail(p) : -1 };
});

const vector = p => `vec${p.length}(${p.map(f).join(', ')})`;
export const MAP_GLSL = /* glsl */ `
const vec4 PK_48[48] = vec4[48](${summitMarks.map(m => vector([...m.p, m.ft, m.km])).join(', ')});
const vec2 PK_PANE[48] = vec2[48](${summitMarks.map(m => vector(m.pane)).join(', ')});
const vec3 PK_PEMI[${pemi.length}] = vec3[${pemi.length}](${pemi.map(vector).join(', ')});
const float PK_WEST = ${f(Math.min(...pemi.map(p => p[0])))};
const float PK_LOOP_KM = ${f(pemi.at(-1)[2])};

// Relief under the ink. Shade across the grain of the hills. The same
// height and light on either side of the overhead join keep every line fixed.
vec3 pkPaper(vec3 alb, vec3 n, vec4 tt) {
  float direct = max(dot(n,PK_SUN),0.);
  float height = smoothstep(.36,1.61,tt.r);
  float shoulder = smoothstep(.02,.71,direct);
  vec3 shade = mix(vec3(.029,.082,.094),vec3(.011,.037,.051),uNight);
  vec3 light = mix(vec3(.226,.398,.242),vec3(.103,.196,.133),uNight);
  vec3 stone = mix(vec3(.598,.494,.316),vec3(.37,.272,.141),uNight);
  vec3 ink = mix(light,stone,smoothstep(.61,1.,height));
  vec3 paper = shade*(.57+.42*n.y)+ink*shoulder*(.46+.40*height);
  paper *= .78+.22*n.y;
  paper += alb*(pkDay*direct+pkAmbient)*.32;
  float stream = smoothstep(.61,.98,tt.b);
  vec3 water = mix(vec3(.016,.146,.186),vec3(.005,.084,.142),uNight);
  paper = mix(paper,water+vec3(.084,.173,.154)*shoulder,stream*.47);
  return mix(paper,water,step(PK_WET,tt.g-tt.r));
}

// Every fifth line is engraved deeper. A narrow travelling highlight
// follows the growing edge. The 200-foot threads recede before they
// become too dense to separate on a steep face.
vec3 pkContours(vec3 col, vec2 xz, float ft, float P, float plan) {
  if (plan<=0. || P>1.129) return col;
  float c200 = abs(fract(ft / 200.0 + .5) - .5) * 200.0, c1000 = abs(fract(ft / 1000.0 + .5) - .5) * 1000.0;
  float w = clamp(length(vec2(dFdx(ft),dFdy(ft)))*uDpr,1.,194.);
  float aa = clamp(.66/uDpr,.36,.88);
  float index = 1.-smoothstep(.45-aa,.45+aa,c1000/w);
  float minor = (1.-smoothstep(.0,.67*aa+.369,c200/w))*(1.-smoothstep(21.,79.,w));
  float bevel = 1.-smoothstep(.36,1.46,abs((mod(ft+500.,1000.)-500.)/w+1.09));
  float lay = .72*xz.y+.49*xz.x;
  float front = (P-.823)*9.14 - .0051*(lay-32.);
  float drawn = front-ft/6040.;
  float ready = plan*smoothstep(-.051,.079,drawn);
  float fire = exp(-drawn*drawn*179.);
  float glint = .5+.5*sin(.89*xz.x+.49*xz.y);
  float fine = minor*(1.-smoothstep(.967,1.044,P));
  float ink = (.124*fine+.375*index)*(1.-smoothstep(1.,1.111,P));
  float stroke = fire*index*(.54+.46*glint);
  vec3 gold = mix(vec3(.606,.379,.132),vec3(.61,.335,.098),uNight);
  col *= 1.-.14*plan;
  col *= 1.-.32*bevel*ready*(1.-smoothstep(1.,1.092,P));
  col = mix(col,gold*(.77+.34*glint),ready*ink);
  return col+vec3(1.24,.749,.21)*stroke*plan*.63;
}

// Keep the tip separate from the nearest stretch of line. They diverge
// when the light travels back down one of the two summit spurs.
vec3 pkTrace(vec3 col, vec2 xz, float kpx, float km, float P, float plan) {
  if (km<=0. || P>=1.102 ||
      any(lessThan(xz,vec2(${bounds(Math.min)})-3.)) ||
      any(greaterThan(xz,vec2(${bounds(Math.max)})+3.))) return col;
  float nearest=1e6, along=.0;
  vec2 head=PK_PEMI[0].xy;
  for (int i=0; i+1<${pemi.length}; i++) {
    vec3 a=PK_PEMI[i], seg=PK_PEMI[i+1]-a;
    float end=min(1.,(km-a.z)/seg.z);
    if(end<=0.) break;
    head=a.xy+seg.xy*end;
    vec2 v=xz-a.xy;
    float u=clamp(dot(v,seg.xy)/dot(seg.xy,seg.xy),0.,end);
    vec2 d=v-seg.xy*u;
    float d2=dot(d,d);
    if(d2<=nearest) { nearest=d2; along=a.z+seg.z*u; }
    if(end<1.) break;
  }
  float d=sqrt(nearest)*kpx;
  float tip=length(head-xz)*kpx;
  float width=clamp(R.y/807.,.81,1.22);
  float progress=along/PK_LOOP_KM;
  float trace=plan*(1.-smoothstep(1.016,1.085,P-.017*progress));
  float ember=smoothstep(.88,.911,P)*(1.-smoothstep(1.01,1.053,P));
  float back=exp(-.54*abs(km-along))*ember;
  float dash=.69+.31*smoothstep(-.75,-.29,cos(along*9.74));
  vec3 vermilion=mix(vec3(.971,.117,.018),vec3(1.,.389,.032),back);
  col=mix(col,vec3(.028,.009,.004),trace*(1.-smoothstep(2.49,4.18,d/width))*.92);
  col=mix(col,vermilion*dash,trace*(1.-smoothstep(1.12,2.31,d/width)));
  col+=vec3(.86,.218,.026)*trace*exp(-d*.26)*(.22+.32*back);
  vec3 coal=vec3(1.,.495,.086)*exp(-tip*.149);
  vec3 spark=vec3(1.21,1.07,.736)*exp(-tip*tip*.052);
  return col+ember*(coal+spark);
}

// Brass survey marks turn into square rubies in climbing order. Draw on
// top of both materials, so a mountain can't lose its pin halfway through.
vec3 pkMarks(vec3 col, vec2 xz, float P, float kpx, float plan) {
  if(P<=.874 || P>=1.179) return col;
  float u=clamp((P-.879)/.14,0.,1.);
  float km=PK_LOOP_KM*mix(u,u*u*(3.-2.*u),.47);
  col=pkTrace(col,xz,kpx,km,P,plan);
  float unit=clamp(R.y/820.,.79,1.17);
  for(int k=0; k<48; k++){
    vec4 peak=PK_48[k];
    vec2 at=xz-peak.xy;
    if(dot(at,at)>26.) continue;
    float order=float(k)/47.;
    float stage=P-.079*order;
    float fold=smoothstep(1.011,1.088,stage);
    vec2 d=(xz-mix(peak.xy,PK_PANE[k],fold))*kpx;
    float r=length(d);
    if (r>35.) continue;
    float born;
    if (peak.w>=0.) {
      born=smoothstep(-.94,3.1,km-peak.w);
    } else {
      float front=.927+.00166*distance(peak.xy,vec2(28.49,30.6));
      born=smoothstep(front-.012,front+.023,P);
    }
    float mark=born*(1.-smoothstep(1.074,1.10,stage));
    if(mark<=0.) continue;
    float height=clamp((peak.z-4000.)/2300.,0.,1.);
    float hit=4.*born*(1.-born);
    float light=4.*fold*(1.-fold);
    float span=mix(unit*(4.79+2.9*height),(.214+.17*height)*kpx,fold);
    vec2 p=d+vec2(0.,(1.-born)*5.);
    span*=.51+.49*born+.13*hit;
    float tri=max(abs(p.x)*.866025+.5*p.y,-p.y)-span*.5;
    float box=max(abs(p.x),abs(p.y))-span;
    float sd=mix(tri,box,fold);
    float mask=1.-smoothstep(-.61,.66,sd);
    float edge=1.-smoothstep(-.72,.87,abs(sd)-.52);
    float plane=smoothstep(-.61,.61,p.y*.53-p.x);
    float bevel=smoothstep(-.41,.91,p.y+.47*p.x);
    vec3 gold=mix(vec3(.647,.338,.074),vec3(1.,.842,.408),plane);
    vec3 ruby=mix(vec3(.209,.006,.002),vec3(.9,.061,.009),bevel);
    vec3 gem=mix(gold,ruby,smoothstep(.18,.94,fold));
    gem+=vec3(.42,.291,.115)*bevel*(1.-fold);
    float flash=(.67*hit+.49*light)*mark;
    col+=vec3(.87,.385,.062)*(.14*mark+flash)*exp(-.124*r);
    col=mix(col,vec3(.018,.011,.004),mark*(1.-smoothstep(.77,2.12,sd)));
    col=mix(col,gem,mark*mask);
    col+=vec3(.98,.59,.162)*(mark*.26+flash)*edge;
  }
  return col;
}
`;
