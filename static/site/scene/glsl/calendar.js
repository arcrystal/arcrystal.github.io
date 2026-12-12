import { LIGHT } from './palace-light.js';

// Rise out of the solar disk, opening the rings in succession.
const RADIUS = /* glsl */ `
float clockRadius(){
  return mix(uSun*.94,small()*.283,smoothstep(.583,.764,P));
}
`;
export const SUN_CLOCK=RADIUS+/* glsl */ `
vec3 sunClock(vec2 px,vec3 back){
  vec2 q=px-uLens.zw;
  float r=length(q)/uSun;
  float base=clockRadius();
  float a=atan(q.y,q.x);
  float radius=length(q)/base;
  float aa=.9*uView.y/(base*uPixels.y);
  float clock=1.-smoothstep(.775,.858,P);
  float breathe=.026*sin(uTime*.72);
  float rise=smoothstep(.60,.765,P);
  float spin=rise*1.18+breathe;
  float rotor=a-1.82*spin;
  vec3 b=chased(a,radius,spin);
  vec3 c=back;
  // The last sunset is also the sun at the pivot of the cover.
  if(r<4.2 && P>.577 && P<.876){
    float rays=.5+.5*cos(72.*rotor);
    float spokes=pow(rays,10.);
    float flare=.5+.5*cos(a*12.+2.*spin);
    float ring=radius-.702;
    c+=gold*rise*clock*exp(-abs(ring)*3.1)*(.19+.43*spokes);
    float cut=abs(sin(6.*(a+spin)));
    float scallop=.802+.203*pow(1.-cut,1.46);
    float arc=.562+.212*cut;
    c=rib(c,b,radius-scallop,.006,aa);
    c=rib(c,b,radius-scallop+.036,.0032,aa);
    c=rib(c,b,radius-arc,.005,aa);
    c=rib(c,b,radius-.615,.007,aa);
    c=rib(c,b,radius-.65,.012,aa);
    c=rib(c,b,radius-.71,.0035,aa);
    c=rib(c,b,radius-1.034,.004,aa);
    c=rib(c,b,radius-1.075,.0024,aa);
    // A rotating eccentric ring and thin alidade.
    vec2 tangent=rot(-spin*1.3)*q/base;
    float off=length(tangent-vec2(.221,0.))-.796;
    c=rib(c,b,off,.006,aa);
    vec2 hand=rot(2.56*spin-.62)*q/base;
    float blade=abs(hand.y)+.015*abs(hand.x);
    if(abs(hand.x)<1.047)c=rib(c,b,blade,.017,aa);
    c=rib(c,b,radius-.058,.014,aa);
    float disk=smoothstep(.787,.837,P);
    c=mix(c,vec3(.94,.353,.062)+cream*(1.-r*.89),disk*(1.-smoothstep(.967,1.,r)));
    float maxR=1.15+.15*flare;
    float ticks=fillet(fold(rotor,TAU/144.)*radius,.0026,aa);
    c=mix(c,b*1.2,ticks*smoothstep(1.082,1.09,radius)*(1.-smoothstep(maxR-.06,maxR,radius)));
    float spark=length(vec2(fold(a+spin,TAU/12.)*1.07,radius-1.075));
    c+=cream*hair(spark,54.)*(.69+flare);
  }
  float vis=smoothstep(.578,.694,P)*clock;
  return mix(back,c,vis);
}

// A sun print left in the paper. The small nested circular arcs echo the
// screen cutouts. Let the outer ones disappear before the type arrives.
vec3 engraving(vec2 q,float a,vec3 sheet){
  float t=smoothstep(.768,.916,P);
  float r=length(q);
  float scale=.83+.66*t;
  vec2 v=q/scale;
  float d=r/scale;
  float line=1./min(uPixels.x,uPixels.y);
  float w=fold(a+.64*t,TAU/12.);
  float arc=length(d*vec2(cos(w),sin(w))-vec2(.37,0.));
  float rosette=abs(arc-.238);
  float whirl=abs(arc-.107);
  float g=abs(fold(d+.004*sin(24.*a),.069));
  float tool=fillet(min(min(rosette,whirl),g),.00052,line);
  float ray=fillet(d*fold(a,TAU/144.),.00042,line);
  float tape=fillet(fold(d,.143),.00165,line);
  float weight=.38*tool+.52*tape+.24*ray*smoothstep(.032,.16,d);
  weight*=.7+.3*cos(24.*a+12.*d);
  vec3 c=mix(sheet,vec3(.93,.631,.326),.29*exp(-sq(d-.32)*8.));
  c-=vec3(.24,.384,.51)*weight;
  return mix(sheet,c,during(.762,.809,.832,.922)*(1.-smoothstep(.44,.842,d)));
}
`;

// Material coordinate s runs from -1/2 to 1/2 around the clock. Hold
// arc length constant while the curvature goes to zero. Use sin(x)/x
// and the half-angle identity for a well-conditioned straight edge.
const CALENDAR=LIGHT+RADIUS+/* glsl */ `
uniform vec4 uStrip;
uniform sampler2D uMarks;
float sinc(float x){return abs(x)<.001 ? 1.-x*x/6. : sin(x)/x;}

vec2 bend(float s,float extent,float h,float t){
  float curl=1.-t;
  float a=TAU*s*curl;
  vec2 delta=extent*s*vec2(sinc(a),-.5*a*sq(sinc(.5*a)));
  float az=.54*(1.-smoothstep(.691,.832,P))*(.752-P)*12.;
  float R=clockRadius();
  vec2 root=mix(uLens.zw+vec2(0.,R),uStrip.xy+uStrip.zw*vec2(.5,1.),t);
  vec2 axis=vec2(sin(a),cos(a));
  return root+rot(az)*(delta+axis*h+vec2(0.,R*curl))-vec2(0.,R*curl);
}
float unwrap(){return smoothstep(.782,.946,P);}
float circumference(float t){
  float width=mix(clockRadius()*TAU,uStrip.z,t);
  // Allow the ring to contract a little during its widest span in portrait.
  return width-.14*uView.x*(1.-smoothstep(.51,.89,uView.x/uView.y))*sq(sin(t*PI));
}
`;
export const RULE_VS = CALENDAR + /* glsl */ `
out vec2 vPaper;
flat out float vShadow;
void main(){
  float s=float(gl_VertexID/2)/480.-.5;
  float h=gl_VertexID%2==0?-1.:1.;
  float t=unwrap();
  float span=clockRadius()*(1.-.78*t);
  vec2 point=bend(s,circumference(t),span*(h*.175-.075),t);
  vShadow=float(gl_InstanceID==0);
  point+=vShadow*small()*vec2(.008,.014);
  gl_Position=clipAt(point);
  vPaper=vec2(s,h);
}`;

export const RULE_FS=LIGHT+/* glsl */ `
in vec2 vPaper;
flat in float vShadow;
out vec4 color;
void main(){
  float s=vPaper.x,h=vPaper.y;
  float w=fwidth(h)*.62;
  float t=smoothstep(.793,.96,P);
  float ornament=abs(sin(PI*24.*s));
  float c=fillet(h-.535,.047,w)+fillet(h-.72,.018,w);
  float g=fillet(h+.74,.023,w)+fillet(h+.868,.034,w);
  float beads=fillet(h+.686+.1*ornament,.018,w);
  float fill=fillet(h+.1,.584,w);
  float gilded=sat(c+g+beads);
  float l=.5+.5*cos(PI*6.*s+P*17.);
  vec3 brass=mix(vec3(.41,.119,.015),cream,l);
  vec3 pigment=mix(vec3(.221,.017,.068),vec3(.655,.137,.054),.33+.24*cos(TAU*12.*s));
  float a=max(gilded,fill*(1.-t)*.91)*during(.614,.724,.842,.972);
  a*=1.-smoothstep(.833,.936,P-.054*s);
  if(vShadow>.5){
    float ao=(1.-smoothstep(.06,1.,abs(h)))*during(.766,.808,.843,.931)*.32;
    color=vec4(plum*ao,ao);
    return;
  }
  // Small stamped stars in the lower flange and a moving highlight.
  float star=abs(fold(s*24.,1.))*1.48+.91*abs(h+.547);
  float stamp=1.-smoothstep(.096,.142,star);
  gilded=max(gilded,stamp);
  vec3 col=mix(pigment,brass,gilded);
  col+=gold*.81*hair(s+.5-9.1*(P-.80),14.);
  col+=brass*.24*fillet(h+.338,.018,w);
  color=vec4(col*a,a);
}`;
export const MARK_VS=CALENDAR+/* glsl */ `
out vec2 vUV;
flat out vec4 vMark;
void main(){
  int i=gl_InstanceID;
  float count=float(textureSize(uMarks,0).x);
  vec4 box=texelFetch(uMarks,ivec2(i,0),0);
  float u=(float(i)+.5)/count;
  float t=unwrap();
  float done=smoothstep(.839+.056*u,.925+.056*u,P);
  float f=smoothstep(.598+.064*abs(2.*u-1.),.72,P);
  float s=mix(u-.5,box.x+.5*box.z-.5,done);
  vec2 at=vec2(float(gl_VertexID%2),float(gl_VertexID/2));
  float R=clockRadius();
  float total=circumference(t);
  float major=float(i%8==0);
  float width=mix(total/count*(.39+.235*major),box.z*uStrip.z,done);
  float y=mix((.027+.034*major+.098*box.w)*R*f,box.w*uStrip.w,done);
  float x=s+(at.x-.5)*width/total;
  float offset=R*.017*(1.-done);
  vec2 q=bend(x,total,offset-(1.-at.y)*y,t);
  q.y+=(box.y+box.w-1.)*uStrip.w*done;
  vUV=at;
  vMark=vec4(u,done,step(.82,box.w),f);
  gl_Position=clipAt(q);
}`;
export const MARK_FS=LIGHT+/* glsl */ `
in vec2 vUV;
flat in vec4 vMark;
out vec4 color;
void main(){
  float u=vMark.x,t=vMark.y;
  float angle=TAU*(u*4.+P*3.);
  vec3 col=mix(gold,cream,.48+.51*cos(angle));
  col*=.674+.48*step(vUV.x,.5);
  col=mix(col,vec3(.66,.236,.037),smoothstep(.796,.872,P));
  col=mix(col,vec3(.078,.078,.086),smoothstep(.563,1.,t));
  float hot=hair(P-(.91+.063*u),162.);
  col+=gold*hot*.92;
  float alpha=vMark.w*mix(1.,mix(.55,1.,vMark.z),t)*(1.-smoothstep(.982,.999,P));
  color=vec4(col*alpha,alpha);
}`;

