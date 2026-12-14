// The sun in the Presidential Traverse negative is the optical centre of
// the camera. Hold its position as the last glint resolves into the photo.
import { SUNRISE, SUN, SHUTTER, SENSOR_Z } from '../afterimage-plan.js';

export const SUNRISE_POSE=/* glsl */`
const int dawnIndex=${SUNRISE};
const vec2 sun=vec2(${SUN});
`;

// The distant sensor and full-screen macro share the same tangent
// construction, including the angular position of every overlap.
export const LEAVES=/* glsl */`
const float turn=2.*PI/9.;
float leafAt(float angle,float r,float radius){
  float pivot=asin(min(.999,radius/max(radius,r)));
  return (angle-.26-pivot+.59*(r-radius))/turn;
}
float aperture(float angle,float r){
  return r*cos(mod(angle,turn)-.5*turn);
}
`;

export const DAWN=SUNRISE_POSE+LEAVES+/* glsl */`
uniform sampler2D uSunrise;
uniform bool uFullSize;

vec3 sunrise(vec2 uv,float bias){
  if(uFullSize)return texture(uSunrise,uv,bias).rgb;
  return texture(uPrints,printCell(float(dawnIndex),uv),bias).rgb;
}

float lobe(float d,float width){return 1./(1.+sq(d/width));}

// Each of nine leaves has a tangent edge, an overlapping curved edge,
// a thin bevel and a brushed face. The light rakes across each face at a
// different angle as the aperture stops down.
vec3 shutter(vec2 q,float radius,float close,float grain){
  float r=length(q);
  float angle=atan(q.y,q.x+1e-7)+.56*close;
  float a=leafAt(angle,r,radius);
  float blade=floor(a);
  float phase=fract(a);
  float seam=phase*r*turn;
  float back=(1.-phase)*r*turn;
  float shine=.5+.5*cos(blade*turn-.6-close*1.37);
  float cut=.28+.72*phase;
  float d=r-radius;
  float turnMark=d+.23*r*phase;
  float brush=hash(vec2(floor(turnMark*990.),blade));
  float spec=pow(max(0.,sin(angle*2.+1.34*phase+.88)),6.);
  vec3 steel=mix(vec3(.071,.074,.136),vec3(.317,.347,.517),shine*cut);
  // The brushed arcs move with the leaves. Each face catches a broken
  // reflection of the orange horizon just before it overlaps the next.
  float rake=sin(blade*turn+.82-1.6*close);
  float bounce=phase-.51+.41*rake+.65*d;
  float scratch=.5+.5*sin(730.*turnMark);
  float polish=lobe(bounce,.114)+.48*lobe(bounce-.19,.026);
  steel*=.76+.19*grain+.15*brush+.086*scratch;
  steel+=ice*spec*(.066+.116*polish)+vec3(.37,.43,.69)*polish*.25*shine;
  vec2 mirror=vec2(.5+rake*.21+.32*q.x,.31+.49*bounce+.24*q.y);
  vec3 sky=sunrise(clamp(mirror,.018,.98),2.);
  steel+=sky*sky*(.11+.226*polish)*(.32+.68*close);
  steel*=1.-.85*exp(-seam*43.);
  steel+=vec3(.62,.74,1.)*(.086+.367*shine)*lobe(back-.0014,.0011);
  steel+=vec3(.468,.176,.139)*(.31+.75*shine)*lobe(seam-.003,.0016);
  steel+=vec3(.219,.071,.063)*exp(-max(0.,d)*11.)*cut;
  return steel;
}

// A small reflection follows the sun through focus. Keep its size
// stable as the aperture closes, then let the photograph take over.
vec3 sunSpot(float r){
  return vec3(1.,.429,.245)*(.565*lobe(r,.0079)+.164*lobe(r,.027));
}

// The same light grows sideways into the real horizon. Let the sky
// print through the overlapping leaves first, then lift the shadows.
// The lower ridges are already visible in the thin initial exposure.
vec3 develop(vec3 photo,vec2 uv,float density,float grain){
  float light=dot(photo,vec3(.28,.61,.11));
  vec2 delta=abs(uv-sun)*vec2(4./3.,1.);
  float depth=.13*delta.x+.52*delta.y+.19*(uv.y-sun.y);
  float air=smoothstep(-.26,.43,density-.12-depth+.17*light);
  float silver=smoothstep(.0,.81,density-.35*depth);
  vec3 glow=vec3(1.,.423,.164)*exp(-delta.x*1.7-delta.y*9.);
  vec3 proof=photo*vec3(1.06,.841,.77)+glow*.124+(grain-.5)*.019;
  vec3 field=mix(vec3(.039,.03,.072)+photo*.224,proof,air);
  return mix(field,photo,silver);
}

vec4 darkSlide(vec3 photo,vec2 uv){
  vec2 q=(gl_FragCoord.xy-.5*uPixels)/uPixels.y;
  float m=min(1.,uPixels.x/uPixels.y);
  q/=sqrt(m);
  float grain=hash(floor(gl_FragCoord.xy));
  float focus=smoothstep(${SHUTTER.start},${SHUTTER.cover},t);
  float close=smoothstep(${SHUTTER.cover}-.008,${SHUTTER.stop},t);
  float exposure=smoothstep(${SHUTTER.stop}-.019,${SHUTTER.stop}+.029,t);
  float day=smoothstep(${SHUTTER.stop}-.009,${SHUTTER.developed},t);
  if(day>.84)return vec4(develop(photo,uv,day,grain),1.);
  float r=length(q);
  float phase=atan(q.y,q.x+.00001)+.56*close;
  float pupil=2.*uEye.w/(sqrt(m)*(${SENSOR_Z}.-uEye.z));
  float radius=mix(pupil,.009,close);
  float d=aperture(phase,r)-radius;
  float width=1.4/(uPixels.y*sqrt(m));
  float scale=.215/pupil;
  vec3 metal=shutter(q*scale,radius*scale,close,grain);
  // The illuminated lip and the preceding metal iris have the same
  // projected radius. Let their reflection narrow as the blades close.
  float edge=smoothstep(.008,.074,radius);
  metal+=vec3(.91,.393,.242)*(.56*lobe(d,.0026)+.19*lobe(d,.018)*(1.-close))*edge;
  vec3 glass=vec3(.024,.019,.057)+.184*rose*exp(-abs(d)*51.)*edge;
  vec2 reflection=q+vec2(.022,-.035);
  glass+=ice*lobe(length(reflection)-radius*.83,.014)*.205*smoothstep(.016,.14,q.y)*edge;
  vec3 col=mix(glass,metal,smoothstep(-width,width,d));
  col*=1.-.86*smoothstep(.29,.79,r);
  col=mix(col,develop(photo,uv,day,grain),exposure);
  col+=sunSpot(r)*(1.-smoothstep(.02,.53,day));
  // Blend the two sets of blades in place. A soft falloff across the
  // field keeps the focal point clear through the change of scale.
  float nearer=1.-smoothstep(.94,2.4,r/pupil);
  float mask=smoothstep(.0,1.,focus+(nearer-.56)*1.41*focus*(1.-focus));
  return vec4(col*mask,mask);
}
`;
