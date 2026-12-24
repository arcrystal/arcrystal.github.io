import { clamp, random, ease } from './passage.js';
import { vs, fs } from './light.js';

// The liquid squares retain equal-area droplets. The shuffled prefix
// also covers all six faces when a distant square uses fewer samples.
export function shellSamples({vertices: v, indices: ix}, count, seed) {
  const rand = random(seed), areas = new Float64Array(ix.length/3);
  let sum = 0;
  for (let i=0; i<ix.length; i+=3) {
    const a=6*ix[i], b=6*ix[i+1], c=6*ix[i+2];
    const x=v[b]-v[a], y=v[b+1]-v[a+1], z=v[b+2]-v[a+2];
    const u=v[c]-v[a], w=v[c+1]-v[a+1], r=v[c+2]-v[a+2];
    sum += Math.hypot(y*r-z*w,z*u-x*r,x*w-y*u);
    areas[i/3]=sum;
  }
  const out = new Float32Array(6*count);
  for (let i=0, j=0; i<count; i++) {
    const s=sum*(i+rand())/count;
    while (areas[j]<s) j++;
    const a=6*ix[j*3], b=6*ix[j*3+1], c=6*ix[j*3+2];
    const u=Math.sqrt(rand()), w=u*rand();
    const k=Math.floor(rand()*(i+1))*6;
    for (let m=0; m<6; m++) {
      out[6*i+m]=out[k+m];
      out[k+m]=(1-u)*v[a+m]+(u-w)*v[b+m]+w*v[c+m];
    }
  }
  return out;
}

// These are scene times, like start and land. The liquid keeps folding
// after the feeder runs out. The last two pours stay wet on the rise
// into the ranks. pose().g still drives the uninterrupted flight.
const setBy = { e2: 5.86, g1: 7.24, h8: 8.71, f1: 10.08, d8: 10.84, c7: 11.02, c8: 12.94, e1: 13.7 };

export function formation(o, t, g) {
  if (o.tile || !o.star) return g;
  const end = o.start + o.span;
  const finish = Math.min(o.land, setBy[o.id]);
  // Match the derivative at the end of the pull, then brake gently.
  const u = clamp((t - end) / (finish - end));
  const close = o.kind === 'B' || o.kind === 'R' ? .765 : .73;
  const slope = close * (finish - end) / ((1 - close) * o.span);
  return u === 1 ? 1 : close * g + (1 - close) * (ease(0, 1, u) + slope * u * (1 - u) ** 2);
}

// A fixed point on the carving receives three crossing streams. The
// valleys in one stream are filled by the two later arrivals. Never
// advect these coordinates with the moving ink, even on a reverse seek.
const streams = [[.43, .55, .91], [.34, .57, .96], [.23, .69, 1]];
const spread = .115, firstSet = .56, sealed = .992;
export function setFraction(progress, crossing) {
  const mass = streams.reduce((total, [weight, start, end], i) =>
    total + weight * ease(start, end, progress + spread * (1 - crossing[i])), 0);
  return ease(firstSet, sealed, mass);
}

// No draw call for a surface before even the densest crossing can set.
const crest = [-1, -1, -1];
export const maySet = g => setFraction(g, crest) > 0;
export const maySeal = g => setFraction(g, crest) >= .999;

export const front = `
float coat(vec3 p,float seed){
  float v=2.*max(abs(p.x),abs(p.z));
  float theta=atan(p.z,p.x+.00001);
  return .16*v+.036*sin(theta+6.*v+seed)+.018*cos(3.*theta-9.*v+seed);
}
vec3 currents(vec3 p,float seed){
  float bend=1.6*sin(6.*p.y+3.*p.x+seed)+sin(12.*p.z-4.*p.y);
  vec3 q=p*vec3(11.,9.,12.);
  vec3 crossing=q.yzx+q.zxy*1.14-q*1.5+vec3(seed,bend,-seed)+bend;
  return sin(crossing+.48*sin(q*2.8+seed)+.26*sin(q.zxy*5.1));
}
float deposit(vec3 stream,float g){
  vec3 delay=${spread}*(stream-1.);
  // Every parcel arrives by g=1, including the deepest hollow.
  return ${streams.map(([w, start, end], i) =>
    w+'*smoothstep('+start+', '+end.toFixed(3)+',g-delay['+i+'])').join('+')};
}
float setFraction(float d){return smoothstep(${firstSet},${sealed},d);}
`;

export const shellV = vs+front+`
uniform float height;
out vec4 cloud;
out vec2 shade;
void main(){
  // Two folds feed the same shell. Every parcel has a permanent address
  // on the carving, even on a direct seek from the end of the shot.
  float g=angles.w, seed=data.w;
  float id=float(gl_VertexID);
  vec3 r=fract((id+1.)*vec3(.754877666,.56984029,.41421356)+seed);
  float delay=coat(a,seed);
  float arrival=.208+.50*r.x+delay;
  float phase=smoothstep(arrival-.315,arrival,g);
  float loose=1.-phase;
  float arm=r.y<.74 ? 1. : -1.;
  float theta=seed+6.283185*r.z;
  float turnAngle=arm*loose*(2.64+.47*sin(theta+3.*g));
  vec3 from=extra.xyz*(arm>0. ? .78 : -.39);
  from+=vec3(.25*cos(theta),.16*sin(theta*2.),.23*sin(theta));
  vec3 p=mix(a,from,loose*loose);
  float wheel=loose*phase;
  p.xz=rot(turnAngle*phase)*p.xz;
  float az=theta*.35+seed+turnAngle-t*.74;
  p+=wheel*vec3(.76*cos(az),.54*sin(theta+turnAngle),.76*sin(az));
  // A thin skin rolls along the surface, then sinks into the carving.
  float age=g-delay;
  // Wrinkle the liquid square through its thickness before it flattens.
  float swell=1.-smoothstep(.38,.71,g);
  p.y+=swell*(.181*sin(p.x*8.+seed-t)+.13*sin(5.*p.z+1.6*t));
  p.xz*=1.+.32*swell*sin(p.zx*8.+t);
  float fix=smoothstep(.55,.808,age);
  float billow=sin(13.*a.y+11.*a.z-3.*t+seed)*cos(19.*a.x+2.*t);
  p+=n*phase*(.014+.021*billow+.032*(r.z-.5)-fix*.074);
  vec3 at=center.xyz+center.w*turn(p);
  gl_Position=project(at);
  bool nearCast=extra.w>.5;
  float size=mix(.081,.142,r.y)*(1.+.9*loose)*(1.-.38*fix);
  size*=nearCast ? 1. : 1.79;
  gl_PointSize=clamp(height*lens.y*center.w*size/max(.08,2.*range),1.,148.);
  float birth=smoothstep(.045,.26,g)*smoothstep(.0,.55,phase);
  float mass=birth*(1.-smoothstep(.57,.807,age))*(1.-.68*swell);
  mass*=smoothstep(.32,1.3,range)*(nearCast ? 1. : .84);
  float key=dot(turn(n),vec3(-.52,.72,.46));
  cloud=vec4(mass,theta+arm*loose*2.4+billow*.41,phase,r.x);
  shade=vec2(data.x,key);
}`;

export const shellF = fs+`
in vec4 cloud;
in vec2 shade;
uniform sampler2D wash;
void main(){
  vec2 d=gl_PointCoord-.5;
  float r2=dot(d,d);
  if(r2>.245 || cloud.x<.002)discard;
  float c=cos(cloud.y),s=sin(cloud.y);
  vec2 uv=mat2(c,s,-s,c)*d;
  uv.y*=1.+.46*(1.-cloud.z);
  vec2 cell=vec2(step(.5,cloud.w),step(.5,fract(cloud.w*2.)));
  vec3 dye=texture(wash,.5*(cell+clamp(uv+.5,.003,.997))).rgb;
  float density=(.062+.46*dye.r+.13*dye.b)*(1.-smoothstep(.006,.239,r2));
  float light=.5+.5*shade.y;
  float glow=.16*dye.g+.073*windowLight;
  vec3 pale=mix(vec3(.49,.584,.733),vec3(1.,.985,.951),light)+glow;
  vec3 dark=mix(vec3(.008,.011,.03),vec3(.094,.12,.193),light*light);
  dark+=vec3(.52,.61,.99)*(glow+.096*dye.g)*(1.-dye.r);
  vec3 color=mix(pale,dark,shade.x);
  outColor=vec4(fog(color,range),density*cloud.x*(.28+.47*cloud.z));
}`;

// Contract towards the axis of a turned piece, but through the cheek
// of a knight (along z) so the water under its muzzle stays open.
// extra = fold index, feed direction, role, foreground flag.
export const filmV = vs+front+`
out vec3 dyePoint;
out vec4 film;
out vec2 pigment;
void main(){
  float g=angles.w, h=data.z, seed=data.w;
  float i=extra.x;
  bool streamer=i>=3.;
  float k=seed+2.39996*i, phase=k+.96*t;
  float loose=1.-smoothstep(.22,.606,g);
  float tail=1.-smoothstep(.54,.92,g);
  vec3 p=a;
  float mass=1., roll=0.;
  vec3 stratum;
  if(streamer){
    // A fan of folded films trails the collecting lower lobe. The
    // knight draws the upper tips back from the poll along its mane.
    float u=a.x, v=a.y-.5, side=extra.y;
    bool mane=extra.z==4. && i<7.;
    float az=phase+4.1*u+.75*sin(7.*u+phase);
    float edge=sin(3.14159*u);
    float scroll=az+v*5.4+.74*sin(11.*u+3.6*v+phase);
    float width=(.29+.16*edge+.26*loose)*(1.+.34*sin(az))*tail;
    float reach=tail*(.78+.22*sin(k))*(1.07+.24*loose);
    vec3 across=vec3(.06*cos(az),cos(.46*az),sin(.46*az));
    vec3 fold=vec3(.16*sin(az),-across.z,across.y);
    p=vec3(side*(.03+reach*u),h*(.17+.53*loose)+.07*sin(k),.09*cos(k));
    p.yz+=tail*vec2((.22*sin(k)+.21)*u+.13*edge*sin(az),.23*sin(az*.73)-.26*u);
    if(mane){
      p=vec3(.086-reach*u,h*(.874-.078*(i-3.))-.11*u,.057*cos(k));
      p.yz+=tail*vec2(-.19*u*u+.089*edge*cos(az),-.23*u+.115*edge*sin(az));
    }
    p+=width*(across*(v+.12*sin(scroll)) + fold*(.17*cos(scroll)-.28*v*v));
    mass=(1.-smoothstep(.27,.50,abs(v)))*smoothstep(0.,.14,u)*(1.-smoothstep(.67,1.,u));
    mass*=tail*1.38;
    stratum=vec3(u,v,.087*sin(scroll));
    roll=sin(scroll);
  }else{
    float y=a.y/h;
    float cheek=extra.z==4. ? smoothstep(.27,.54,y) : 0.;
    float gather=smoothstep(.14,.64,g+.057*cos(k));
    float fraction=.55+.21*i;
    p.x*=mix(fraction,1.,cheek);
    p.z*=fraction;
    p.y=mix(h*.44,a.y,.63+.37*gather);
    // Adjacent folds bend together at large scales but change
    // direction independently in the creases.
    vec3 curl=sin(6.6*p.yzx-4.4*p.zxy+vec3(phase,-phase,phase*.8));
    vec3 pleat=sin(13.*p+curl.yzx*1.68+k+vec3(1.,-1.,1.)*t);
    float free=tail*(.023+.009*i+.242*loose)*(1.-.39*cheek)*mix(1.,.58,smoothstep(.54,.82,y));
    p+=free*(curl+.44*pleat+.14*sin(32.*p.zxy+pleat));
    p.xz=rot(loose*1.72*sin(6.*p.y+phase))*p.xz;
    p.y-=loose*.19;
    if(cheek>0.){
      // The outer current lifts over the poll, then runs down the nose.
      // Keep its loose folds behind the face and out of the jaw opening.
      float face=smoothstep(.58,.87,y+.7*a.x);
      p=mix(p,a,vec3(.74,.83,.19)*face*cheek*gather);
    }
    // The foot is the last part of a loose sheet to pull up into a ring.
    p.y+=tail*(1.-smoothstep(.04,.38,y))*.046*pleat.z;
    vec3 streams=currents(a,seed);
    float settled=setFraction(deposit(streams,g));
    mass=(1.-settled)*mix(.62,1.,gather)*(extra.w>.5 ? .85 : 1.65);
    stratum=mix(a,p,.44);
    roll=streams[int(i)];
  }
  dyePoint=stratum;
  gl_Position=project(center.xyz+center.w*turn(p));
  film=vec4(mass*smoothstep(.0,.21,g)*smoothstep(.19,.83,range),k,roll,i);
  pigment=vec2(data.x,g);
}`;

export const filmF = fs+`
uniform sampler2D wash;
in vec3 dyePoint;
in vec4 film;
in vec2 pigment;
void main(){
  if(film.x<.001) discard;
  float k=film.y, g=pigment.y;
  bool streamer=film.w>=3.;
  vec2 p=dyePoint.xy+vec2(.51,-.27)*dyePoint.z;
  vec2 q=streamer ? p-vec2(.5,0.) : p-vec2(0.,.48);
  float phase=k-.65*t;
  q.x+=.115*sin(5.*q.y+phase)+.038*cos(9.*q.y+4.*q.x+k);
  q.y+=.069*sin(6.*q.x+phase)+.032*film.z;
  float warp=fb(4.2*q+vec2(k,t*.26))-.5;
  q+=vec2(.103,.069)*warp;
  vec2 cell=vec2(mod(film.w,2.),mod(floor(film.w*.5),2.));
  vec3 dye=texture(wash,.5*(cell+clamp(.5+q*vec2(.73,.72),.004,.996))).rgb;
  // Optical depth adds at crossings. Quiet patches remain transparent.
  float fold=abs(film.z+.46*warp);
  float thread=1.-smoothstep(.011,.14,fold);
  float vein=9.*(q.x+.64*q.y+warp*.22)+1.93*sin(6.1*q.y+k)+.48*sin(19.*q.x+warp*4.);
  float filigree=abs(sin(vein+warp*.8));
  float line=1.-smoothstep(.004,.045+min(.14,fwidth(filigree)),filigree);
  float thick=.009+.46*dye.r+.052*dye.b+.105*thread+.14*warp+.17*line;
  if(!streamer) thick*=.40+.58*smoothstep(-.8,.73,film.z);
  thick*=.68+.54*smoothstep(.12,.74,g);
  float opacity=1.-exp(-max(0.,thick)*film.x);
  vec3 pearl=vec3(.61,.682,.911)+vec3(.36,.33,.14)*(.46*dye.g+.31*windowLight+.47*thread+.37*dye.r+.62*line);
  vec3 carbon=vec3(.017,.02,.072)+vec3(.106,.117,.174)*(.63*dye.g+.41*windowLight)*(1.-dye.r);
  vec3 c=mix(pearl,carbon,pigment.x);
  outColor=vec4(fog(c,.67*range),opacity);
}`;
