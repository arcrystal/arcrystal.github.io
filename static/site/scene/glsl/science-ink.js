import { NOVAE } from '../dew-config.js';
import { STELLAR_FLOW, SN_GRAVITY } from './remnants.js';

// Before a front arrives each quad is one sample of the original ink.
// Then the same quad becomes a short, luminous grain. In the wake it
// rides the same material coordinates as the gas behind it.
export const INK_VS = STELLAR_FLOW + SN_GRAVITY + /* glsl */ `
uniform float uPitch, uNight;
uniform vec2 uPulsar;
flat out vec4 vInk;
out vec2 vLocal;

void main() {
  int id=gl_InstanceID;
  vec4 sampleInk=texelFetch(uTexB,ivec2(id%1024,id/1024),0);
  vec2 p=sampleInk.xy, wh=uRegion.zw;
  float P=transitP(uH);
  vec2 seed=hash2(p+.57), mist=hash2(p+31.7);
  float pitch=uPitch;
  float span=min(wh.y,wh.x*1.44);
  vec2 scale=acData(0).xy/wh;
  vec4 events=acData(25);
  // The early light reaches the margins first. Each later explosion
  // sends a pressure front out through the type, even on a narrow sky
  // where the second star is below the last line of the paragraph.
  float diagonal=length(wh);
  vec2 delta=p-uPulsar;
  float first=acData(int(events.y)).z;
  float echo=P-first-.032*length(delta)/diagonal;
  float hit=first+.32*length(delta)/span;
  for(int i=1;i<7;i++) {
    if(i>=int(events.x)) break;
    vec3 event=acData(int(events.y)+5*i).xyz;
    vec2 d=p-event.xy/scale;
    float arrival=event.z+length(d)*(i==2 ? .186/diagonal : .246/span);
    if(arrival<hit) { hit=arrival; delta=d; }
  }
  // Cohesive flakes along the crest, with fine spray breaking loose
  // ahead of their neighbours. A second, finer octave tears the edges.
  float fold=noise(p*.039+1.3);
  float frost=noise(p*.156+fold*2.3);
  hit+=.026*(fold-.47)+.016*(frost-.45)+.012*(seed.x-.22);
  hit=min(hit,.132);
  float age=P-hit;
  float lift=smoothstep(-.003,.013,age);
  float heat=smoothstep(-.023,.003,age);
  vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)-.5;
  int rgb=int(sampleInk.z);
  vec3 ink=vec3(rgb>>16,rgb>>8&255,rgb&255)/255.;
  // Light from the pulsar skims the lettering ahead of the shocks.
  // In daylight, carry the printed strokes from blue to ice as it passes.
  vec3 lit=mix(vec3(.81,.92,1.),vec3(.026,.042,.066),smoothstep(.46,.86,ink.g));
  ink=mix(ink,lit,(1.-uNight)*smoothstep(.002,.011,echo));
  ink+=vec3(.21,.32,.4)*exp(-pow(abs(echo-.011)/.006,2.));
  vec3 spark=mix(vec3(.64,.83,1.),vec3(1.,.812,.55),smoothstep(.27,.80,fold+.38*(mist.x-.5)));
  ink=mix(ink,spark*1.42,heat);
  vec2 point=p, dir=vec2(1.,0.);
  float width=pitch, stretch=1.;
  // Match the thin antialiased edges of live text at the transfer.
  float alpha=pow(sampleInk.w,1.+.86*pitch*(1.-heat));
  if(age>0.) {
    float a=age*age/(.005+age);
    vec2 away=delta/max(1.,length(delta));
    float eddy=fold+.45*frost-.725;
    float turn=eddy*1.72+.49*(mist.y-.5);
    float swift=.56+fold+.5*(seed.x-.5)+.91*mist.x*mist.x;
    // Integrate an outward impulse which bends with the leading wall.
    // Drag arrests the expansion as the large-scale shear takes over.
    float travel=1.-exp(-a*10.3);
    float arc=(.27+.89*frost)*travel;
    vec2 radial=snOrbit(away,turn-arc);
    vec2 blown=p+span*.225*swift*travel*radial;
    vec3 star=snGravity(acData(0).xy,P);
    vec2 motion=snMotion(P);
    // A late stroke can still be on the page as the sky begins to
    // turn. Count only the shear since it detached. Every stroke
    // leaves before the plane starts compressing at P=.142.
    if(hit>SN_DRIFT) motion.y-=snMotion(hit).y;
    vec2 source=(blown*scale-star.xy)/star.z;
    point=(star.xy+star.z*snCarried(source,motion))/scale;
    dir=snOrbit(radial,-atan(arc));
    if(motion.y>0.) {
      vec2 flow=vec2(source.y,-source.x);
      dir=snOrbit(normalize(dir+flow*travel*3.*smoothstep(.0,.04,motion.y)+.0001),-snShear(length(source),motion.y));
    }
    // The opaque clusters split into points with a bright core and a
    // softer wake. Keep energy per letter stable across pixel densities.
    float glint=pow(seed.y,6.);
    width=mix(pitch,2.14+1.87*glint,lift);
    stretch=1.+lift*swift*(.3+.84*(1.-travel));
    float thin=1.-smoothstep(.096,${NOVAE.spent},P);
    float light=(.23+.68*glint)*exp(-a*(6.+6.*mist.x))*thin;
    ink=mix(ink,spark*light*pitch*pitch,lift);
    if(P>=.096) alpha*=thin;
  }
  vLocal=2.*lift*q;
  vInk=vec4(ink*alpha,alpha*(1.-lift));
  point+=width*(dir*q.x*stretch+vec2(-dir.y,dir.x)*q.y);
  gl_Position=project(vec3(point,0.));
}
`;
export const INK_FS = /* glsl */ `
in vec2 vLocal;
flat in vec4 vInk;
void main() {
  float r=dot(vLocal,vLocal);
  o=vInk*(.88*exp(-6.*r)+.12*exp(-2.1*r));
}
`;
