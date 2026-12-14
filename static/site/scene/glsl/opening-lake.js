import { NOISE } from './common.js';

// Draw these four one-dimensional profiles just once. Each colour channel
// belongs to a different distance. The reflected range reads the same cut.
export const ALPINE=/* glsl */ `#version 300 es
precision highp float;
${NOISE}
uniform float uWidth;
out vec4 color;
float hills(float x,float id) {
  vec2 p=vec2(x,37.1*id);
  float s=0., amp=.52;
  for(int i=0;i<6;i++){
    s+=amp*abs(2.*noise(p)-1.);
    p=p*2.09+vec2(15.,.93);
    amp*=.53;
  }
  return s;
}
void main() {
  float a=4.*gl_FragCoord.x/uWidth-2.;
  vec4 profiles;
  for(int i=0;i<4;i++) {
    float k=float(i);
    profiles[i]=hills((a+13.81*k)*3.3,k+2.);
  }
  color=profiles;
}
`;

export const LAKE = /* glsl */ `
uniform sampler2D uHills;
float sq(float x) { return x*x; }
float bell(float q) { return exp(-q*q); }
float spruce(vec2 p) {
  float i=floor(p.x);
  vec2 k=hash2(vec2(i,81.2));
  float f=fract(p.x)-.27-.46*k.y;
  float h=.34+.76*k.x;
  float y=p.y/h;
  float leaf=abs(f)+.67*y-.64+.14*fract(8.*y+k.y)+.11*noise(p*7.);
  return (1.-smoothstep(-.06,.06,min(leaf,abs(f)-.023)))*(1.-smoothstep(.95,1.,y));
}
// Two loose ranks, their wingtips catching up with the bend in the wing.
float flight(vec2 p) {
  float clock=smoothstep(.135,.481,P);
  vec2 group=p-vec2(.5-.842*clock,-.238-.027*sin(6.*clock));
  float id=floor(group.x/.053+.5);
  if(abs(id)>4.) return 0.;
  vec2 n=hash2(vec2(id,41.91));
  vec2 q=group-vec2(.053*id,.008*abs(id)+n.y*.04);
  float span=.009+.008*n.x;
  float wing=abs(q.x)/span;
  float flap=clock*36.+n.x*15.-.88*wing;
  float y=q.y+span*wing*(.42*sin(flap)+.66*(1.-wing));
  float thick=span*.12*(1.-.83*wing);
  return (1.-smoothstep(thick-.0006,thick+.0007,abs(y)))*(1.-smoothstep(.82,1.,wing));
}
vec3 panorama(vec2 p,vec3 sun,float push,float dawn) {
  vec2 st=p-vec2(sun.xy);
  float r=length(st)/sun.z;
  float x=p.x, y=p.y, h=-y;
  // Long, raking clouds and a small amount of ink still on the paper.
  vec2 wind=vec2(x*.97-.3*push,y*8.);
  float veil=fbm3(wind+vec2(9.,1.2));
  float cloud=fbm3(wind*vec2(2.2,3.7)+2.2*veil);
  float air=smoothstep(0.,.56,h);
  vec3 c=mix(vec3(1.,.67,.35),vec3(.84,.26,.21),smoothstep(.0,.31,h));
  c=mix(c,vec3(.055,.092,.186),air);
  c=mix(c,vec3(1.,.76,.42),.58*exp(-.73*r));
  c+=smoothstep(.44,.67,cloud*.67+veil*.5)*vec3(.54,.244,.103)*(.36+.64*air);
  c+=vec3(.85,.36,.086)*exp(-1.72*abs(r-1.))*.45;
  float halo=1.-smoothstep(.987,1.004,r);
  c=mix(c,mix(vec3(1.,.405,.103),vec3(1.,.989,.775),dawn+.27*st.y/sun.z),halo);
  c-=vec3(.035,.126,.22)*halo*smoothstep(.48,.67,cloud);
  c+=vec3(.48,.22,.067)*exp(-r*1.2)*dawn;

  // Each ridge moves a little faster than the one behind it. Preserve
  // the V of the reel's cutout between the lit and shadowed flanks.
  if(h<.39) for(int i=0;i<4;i++) {
    float k=float(i);
    float a=x/(1.+.104*(k+1.)*push)+(.08-.029*k)*push;
    float left=abs(a+.302+.074*k);
    float right=abs(a-.54-.088*k);
    float d=textureLod(uHills,vec2(.5+a*.25,.5),0.)[i];
    float ridge=.026+max(max(.22-left*.62,.17-right*.46)-.012*k,0.);
    ridge+=(d-.225)*(.128-.009*k)-k*.017;
    ridge+=.015*min(1.,abs(x));
    if(h>ridge+.0015) continue;
    float snow=fbm3(vec2(32.*a+17.*y,16.*y)+15.*d);
    float side=smoothstep(.4,.65,snow+.12*sin(42.*a+22.*y));
    vec3 rock=mix(vec3(.74,.254,.188),vec3(.035,.084,.117),smoothstep(-.55,3.45,k));
    float cover=smoothstep(.127,.16,h+.049*(snow-.6)-.01*k);
    rock+=vec3(.92,.59,.328)*(.13+.73*cover)*side*(1.-.19*k);
    rock+=vec3(1.,.427,.16)*(.29-.063*k)*exp(-44.*max(0.,ridge-h));
    float fog=exp(-h*23.)*(1.-.212*k);
    rock=mix(rock,vec3(.983,.56,.35),.79*fog);
    float layer=smoothstep(h-.0015,h+.0015,ridge);
    c=mix(c,rock,layer);
  }
  float flare=exp(-sq((x-sun.x)*3.2));
  float rays=noise(vec2(atan(st.x,max(.01,st.y))*23.,4.));
  c+=vec3(1.,.437,.133)*flare*(.27+.36*rays)*exp(-r*.52);
  if(h>.11 && h<.33) c=mix(c,vec3(.117,.069,.088),flight(p)*smoothstep(.133,.195,P));
  for(int i=0;i<2;i++) {
    float k=float(i);
    float u=x/(1.+push*(.77+.35*k))+.07*push;
    float b=(abs(u-.019)-.149-.16*k)*.31 + .039*(noise(vec2(17.*u,5.*k))-.52);
    float treeline=1.-smoothstep(-.001,.001,h-b);
    if(b>0. && abs(h-b)<.085) {
      float z=179.-93.*k;
      treeline=max(treeline,spruce(vec2(u*z,(h-b)*z*.35))*smoothstep(0.,.006,b));
    }
    c=mix(c,mix(vec3(.085,.154,.18),vec3(.026,.059,.087),k)
      +vec3(.4,.254,.116)*exp(-h*47.)*(1.-k),treeline);
  }
  return c;
}

float star(vec2 v,float a) {
  v=abs(rot(a)*v);
  float f=1./(.026+dot(v,v)*150.);
  return f*.026+exp(-15.*v.x-480.*v.y)*.85+exp(-20.*v.y-670.*v.x)*.66;
}
vec3 lake(vec2 px,float grain) {
  float side=min(uView.x,uView.y), aspect=uView.y/side;
  vec2 uv=(px-uView*.5)/side;
  vec2 q=rot(-uAim.w)*(uv-uAim.xy);
  float h=uLens.x*uLens.z/max(.001,uLens.w);
  float sy=q.y+h;
  float t=smoothstep(.107,.414,P);
  float dawn=smoothstep(.145,.336,P);
  float rise=smoothstep(.451,.611,P);
  float dim=smoothstep(.438,.59,P);
  float ax=.168-.35*t+.053*sin(6.*t);
  vec3 sun=vec3(ax,-.20+.036*t,.132-.058*dawn);
  float zoom=(.67+.45*t)*mix(1.,1.34,smoothstep(1.,2.3,aspect));
  vec2 world=footOfRay(q);
  float r=length(world);
  float front=(P-.413)*5.68;
  float dr=r-front;
  float hit=smoothstep(.405,.431,P);
  float wave=hit*exp(-max(0.,-dr)*4.)*smoothstep(-.04,.002,-dr);
  float ridge=sin(106.*dr+sin(6.*r))*wave;
  vec2 wobble=vec2(0.);
  float sparkle=0.;
  if(sy>0.) {
    vec2 m=world*vec2(10.,82.)+vec2(1.,P*8.);
    float a=fbm3(m), b=fbm3(vec2(m.x*2.1,m.y*.51)+a);
    wobble=vec2(b-.443,a-.432);
    wobble+=(world/max(.01,r))*(.24*ridge+.03*wave);
    sparkle=pow(max(.0,1.-abs(wobble.y)*3.7),8.);
    // The ripples are smaller than a pixel near the horizon.
    float visible=smoothstep(.01,.186,sy);
    wobble*=visible;
    sparkle=mix(.14,sparkle,visible);
  }
  vec2 reflection=wobble*vec2(.054,.18)*smoothstep(0.,.12,sy);
  vec2 st=(vec2(q.x,-abs(sy))+reflection)/zoom;
  vec3 c=vec3(0.);
  if(P<.612) {
    c=panorama(st,sun,t,dawn);
    if(sy>0.) {
      float fog=exp(-35.*sy);
      float ray=exp(-abs(st.x-ax+wobble.x*.31)*13.);
      c=mix(c*vec3(.74,.78,.82),vec3(.018,.068,.11),smoothstep(.01,.515,-st.y)*.89);
      c+=vec3(.33,.23,.16)*fog;
      c+=vec3(1.48,.87,.42)*ray*(.30+2.9*sparkle)*smoothstep(.0,.11,sy);
      c+=vec3(.32,.73,.9)*(.18+.24*sparkle)*abs(wobble.y);
    }
    // Atmospheric scattering around the low sun.
    c+=vec3(.37,.121,.039)*exp(-4.*length(st-sun.xy));
    c=mix(c,vec3(.01,.037,.062),dim);
  }
  vec2 v=uv/vec2(uView/side);
  vec3 deep=vec3(.012,.032,.05)+vec3(.044,.146,.18)*exp(-4.*length(v-vec2(.31,-.24)));
  deep+=vec3(.104,.043,.021)*exp(-4.*length(v+vec2(.28,-.06)));
  deep+=vec3(.025,.055,.065)*(.15+fbm3(world*5.+P*2.))+vec3(.14,.28,.32)*abs(wobble.y)*.35;
  c=mix(c,deep,rise);

  // The polished spindle comes free of the label, hangs for a beat
  // and tips into the water. The inverted image breaks on the ripples.
  float lift=smoothstep(.098,.318,P), fall=smoothstep(.351,.457,P);
  float radius=(.056+.213*lift-.156*fall)*mix(1.,1.18,smoothstep(1.,2.1,aspect));
  float angle=1.9+9.*smoothstep(.095,.521,P);
  float height=(.206+.134*lift)*(1.-fall);
  height*=mix(aspect,1.,smoothstep(.349,.421,P));
  vec2 centre=vec2(.039*sin(lift*TAU)*(1.-fall),-height+.226*smoothstep(.407,.468,P));
  vec2 offset=vec2(q.x, -abs(q.y))-centre;
  float aa=uView.x/uPixels.x/side/radius;
  float flash=bell((P-.428)*46.);
  if(P<.481) {
    float mirrored=step(0.,q.y);
    vec2 d=offset+mirrored*(reflection*1.13+vec2(.0,.018));
    float glow=exp(-9.*length(offset));
    c+=vec3(.36,.18,.084)*glow*(1.-smoothstep(.424,.479,P));
    // A band of dispersed light crosses the lens as the long faces
    // turn towards the sun. Its reflection breaks up on the near shore.
    float prism=smoothstep(.176,.293,P)*(1.-smoothstep(.334,.432,P));
    float path=length(d);
    float beam=atan(d.x,-d.y)+angle*.69;
    float shaft=cos(6.*beam);
    float ripple=.62+.38*noise(vec2(beam*57.,.47));
    vec3 spectrum=.52+.48*cos(vec3(.9,2.5,4.1)+19.*shaft);
    float beamLight=exp(-3.8*path)*prism*ripple;
    c+=beamLight*(spectrum*.48+.16)*(pow(max(shaft,0.),6.)+.35*pow(abs(shaft),16.));
    if(length(d)<radius*1.07) {
      vec3 jewel=quartz(c,d/radius,angle,aa,.075+flash*.45);
      c=mix(c,jewel,1.-.43*mirrored);
    }
    c+=vec3(1.,.74,.43)*star(d-radius*vec2(-.2,-.46),.4)*bell((P-.292)*69.);
    c+=vec3(.61,.95,1.)*star(d-radius*vec2(.29,.31),-.18)*bell((P-.351)*83.);
  }
  float shock=bell(dr*40.)*hit;
  c+=vec3(1.,.56,.184)*(2.*shock+.57*wave*max(0.,ridge+.34))*(1.-rise);
  c+=vec3(.37,.82,1.)*wave*max(.0,-ridge)*.65*(1.-rise);
  c+=vec3(1.,.66,.27)*(1.37*exp(-10.*length(q))+.61*star(q,.0))*flash;
  c*=1.-.67*dot(v,v);
  c+=grain*.039;
  return c;
}
`;
