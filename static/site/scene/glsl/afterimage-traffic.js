// Air traffic on the open channel between the two rail bridges.
// Each hull, cockpit and pair of thrusters is a loft of octagonal ribs.
// The last two strips are the ion wakes. Draw the canal images in the
// second half of the same call, with the same mask as the towers.
import { CITY_COMMON } from './afterimage-city.js';

export const TRAFFIC_COUNT=6*2;
export const TRAFFIC_VERTICES=(6+5+5*2+6*2)*8*6;
export const TRAFFIC_VS=CITY_COMMON+/* glsl */`
out vec3 vLocal, vWorld;
flat out vec3 vPaint;
flat out float vMirror;
flat out int vPart;

const vec2 hull[8]=vec2[8](
  vec2(-.73,1),vec2(.73,1),vec2(1,.68),vec2(1,.34),
  vec2(.72,0),vec2(-.72,0),vec2(-1,.34),vec2(-1,.68)
);
// Longitude, beam, keel, crown. Swept nose, broad shoulders and
// a recessed glasshouse that rises a little aft of the centre.
const vec4 shell[7]=vec4[7](
  vec4(-1.75,0.,.01,.01), vec4(-1.75,.85,-.27,.24),
  vec4(-1.37,1.,-.32,.32),vec4(-.49,.98,-.34,.315),
  vec4(1.04,.89,-.29,.23),vec4(1.98,.68,-.13,.074),
  vec4(1.98,0.,0.,0.)
);
const vec4 cab[6]=vec4[6](
  vec4(-1.38,0.,.2,.2),vec4(-1.19,.62,.19,.325),
  vec4(-.63,.68,.22,.83),vec4(.015,.662,.22,.785),
  vec4(1.08,.64,.18,.246),vec4(1.16,0.,.2,.2)
);
const vec4 drive[6]=vec4[6](
  vec4(-2.,0.,0.,0.),vec4(-2.,.266,-.17,.18),
  vec4(-1.63,.29,-.24,.35),vec4(-1.16,.23,-.22,.38),
  vec4(.56,.16,-.18,.12), vec4(1.22,0.,.03,.03)
);
const int corners[6]=int[6](0,1,2,2,1,3);
void main(){
  int i=gl_InstanceID/2;
  vMirror=float(gl_InstanceID%2);
  float angle, lean, pitch=0., size=1.;
  vec3 origin;
  // One car draws us down from the rooftops, a second crosses
  // overhead into the rain and the last banks across the tunnel entry.
  if(i==0){
    float a=44.*(t-.277);
    origin=vec3(1.3+1.7*cos(a),5.12-19.*(t-.29),25.+(t-.29)*157.);
    angle=atan(-.476*sin(a));
    pitch=-.102;
    lean=.27*cos(a);
    vPaint=vec3(.92,.207,.095);
  }else if(i==1){
    float a=46.*(t-.396);
    origin=vec3(1.3+1.65*cos(a),6.1+.55*sin(36.*(t-.367)),57.-(t-.37)*154.);
    angle=PI+atan(.493*sin(a));
    pitch=.095*cos(36.*(t-.367));
    lean=-.24*cos(a);
    vPaint=vec3(.45,.50,.78);
  }else if(i==2){
    float a=41.*(t-.39);
    origin=vec3(-.65-2.15*cos(a),2.15+.58*sin(39.*(t-.41)),62.+(t-.39)*179.);
    angle=atan(.492*sin(a));
    pitch=.114*cos(39.*(t-.41));
    lean=-.31*cos(a);
    vPaint=vec3(.424,.482,.73);
  }else{
    float j=float(i-3);
    origin=i==3?vec3(-2.95,1.39,33.-(t-.322)*159.):
           i==4?vec3(-2.79,7.47,36.-(t-.31)*143.):
                vec3(-2.83,6.43,81.-(t-.23)*56.);
    origin.x+=.44*sin(54.*t+j);
    angle=PI;
    lean=.12*cos(57.*t+j);
    vPaint=i==4?vec3(.92,.316,.116):vec3(.41,.39,.69);
    size=.62+.1*j;
  }
  size*=smoothstep(.226,.264,t);
  if(size<.001||origin.z<uEye.z-10.){
    gl_Position=vec4(2,2,2,1);
    return;
  }
  int segment=gl_VertexID/48;
  int corner=corners[gl_VertexID%6];
  int rib=segment+corner/2;
  int face=(gl_VertexID/6+corner%2)%8;
  vec2 p=hull[face];
  vec4 profile;
  float side=0.;
  if(segment<6){
    vPart=0;
    profile=shell[rib];
  }else if(segment<11){
    vPart=1;
    profile=cab[rib-6];
    p.x*=1.-.28*p.y;
  }else if(segment<21){
    vPart=2;
    profile=drive[rib-(segment<16?11:16)];
    side=(segment<16?-1.:1.)*(.938-.081*profile.x);
  }else{
    vPart=3;
    // The exhaust undulates, tightening into a thin thread as it cools.
    float k=float((segment-21)%6+corner/2)/6.;
    float width=(.066+.014*cos(k*15.-t*145.))*(1.-k);
    profile=vec4(-2.-3.14*k,width,-width,width);
    side=(segment<27?-1.:1.)*1.1;
  }
  vec3 local=vec3(side+profile.y*p.x,mix(profile.z,profile.w,p.y),profile.x);
  vLocal=local;
  if(vPart==3)local.x-=sq(local.z+2.)*.12*lean;
  // Longer backswept cabin on the lead car, high fins on the escort.
  if(i==0&&vPart==1)local.z+=.53*(local.y-.29);
  if(i==2&&vPart==2)local.y+=.35*max(0.,-local.z-.84)*smoothstep(.19,.34,local.y);
  if(i==1)local.x*=1.1;
  local.xy=rot(lean)*local.xy;
  local.yz=rot(-pitch)*local.yz;
  local.xz=rot(-angle)*local.xz;
  vWorld=origin+size*local;
  gl_Position=project(vWorld*vec3(1.,1.-2.*vMirror,1.));
}
`;

export const TRAFFIC_FS=CITY_COMMON+/* glsl */`
in vec3 vLocal, vWorld;
flat in vec3 vPaint;
flat in float vMirror;
flat in int vPart;
out vec4 o;
float trim(float d,float r){return 1.-smoothstep(r,r+max(.002,fwidth(d)),abs(d));}
void main(){
  vec3 local=vLocal;
  float x=abs(local.x), y=local.y, z=local.z;
  vec3 view=uEye.xyz*vec3(1.,1.-2.*vMirror,1.)-vWorld;
  float distanceToEye=length(view);
  // The camera looks along +z. Reverse the cross product for the
  // reflected hull, whose virtual eye is below the water.
  vec3 n=normalize(cross(dFdy(vWorld),dFdx(vWorld)))*(1.-2.*vMirror);
  vec3 eye=view/max(.01,distanceToEye);
  // Each face takes one of three ink values. Only two short slashes
  // of the passing street survive on the dark windscreen.
  vec3 black=vec3(.011,.01,.036);
  vec3 slate=vec3(.221,.237,.401);
  vec3 cloud=vec3(.648,.742,.988);
  vec3 tail=vec3(1.,.19,.079);
  float side=step(.2,n.y);
  float top=step(.88,n.y);
  float flare=step(.52,dot(n,vec3(-.73,.62,.24)));
  float light=.092+.38*side+.32*top;
  float rim=1.-smoothstep(.13,.26,abs(dot(eye,n)));
  vec3 c=black;
  if(vPart==0){
    // Reserve the hottest vermilion for tail lights and the long
    // chamfer. A black wedge across the hood turns as the car banks.
    c+=vPaint*light*(.34+.52*step(.031,y));
    c+=vPaint*.39*trim(y+.08,.03)*step(.58,x);
    if(n.y>.51){
      c*=.49+.51*step(.53,z+.46*local.x);
      c+=slate*step(.57,x)*trim(z+.35*x-1.47,.26);
      c=mix(c,black,.89*trim(x-.774,.025));
    }
    if(z>1.974){
      c=black+cloud*1.6*trim(y-.029,.044)*step(.26,x);
    }else if(z<-1.744){
      c=black+slate*(.15+.19*step(0.,y));
      c+=tail*trim(y-.136,.073)*(1.34+.38*step(.49,x));
      c+=vec3(.47,.91,1.)*trim(y-.14,.027)*step(.61,x);
      c+=slate*trim(y+.099,.076)*step(x,.205);
      c*=1.-.84*trim(x-.474,.032);
    }else if(n.y<-.62){
      c=black+slate*.28*trim(x-.55,.138);
      c+=cloud*.91*trim(z-1.26,.082)*step(.42,x);
    }else{
      c+=cloud*1.43*trim(y-.025,.052)*smoothstep(1.24,1.7,z);
    }
  }else if(vPart==1){
    vec3 echo=reflect(-eye,n);
    float stripe=fract(echo.x*.81+echo.z*.46+.173*echo.y);
    c+=slate*(.14+.31*side+.47*top);
    c+=cloud*(.27*step(.69,stripe)+.25*trim(stripe-.637,.017));
    c*=1.-.86*trim(z-.31*x+.346,.032);
    c+=vPaint*.66*step(.754,y);
    if(z<-.64){
      float screen=step(.507,x)+step(y,.383);
      c=mix(c,black+slate*.26,sat(screen));
      c+=slate*.42*trim(y-.422,.025);
    }
  }else if(vPart==2){
    c+=vPaint*light*(.41+.43*step(.05,y));
    c+=vPaint*.35*trim(y-.125,.044)*step(z,-.7);
    c*=1.-.84*trim(z+1.6,.061);
    if(z<-1.995){
      float ring=length(vec2(x-1.1,y*1.33));
      c=black+vPaint*1.7*trim(ring-.17,.032)+vec3(1.,.88,.79)*trim(ring,.115);
    }
  }else{
    float heat=smoothstep(-4.8,-2.,z);
    float stutter=.91+.09*cos(8.4*z+t*74.);
    c=(.33+.71*heat)*stutter*(vPaint+.66*heat*heat);
  }
  if(vPart<3){
    // Passing under a rail casts one angled shadow across the hull.
    float gantry=min(abs(vWorld.z-.134*vWorld.x-42.),abs(vWorld.z+.134*vWorld.x-67.5));
    float shadow=1.-smoothstep(1.13,1.44,gantry-.11*vWorld.y);
    c*=1.-shadow*.56*(1.-smoothstep(.47,.92,max(c.r,max(c.g,c.b))));
    c+=cloud*(.013+.086*flare+.051*rim+storm()*(.17*side+.176*flare+.49*rim));
    c=mix(c,black,.91*rim);
  }
  c=streetAir(c,vWorld,eye,distanceToEye);
  o=vec4(c,vMirror);
}
`;
