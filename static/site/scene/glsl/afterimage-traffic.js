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
    vPaint=vec3(1.,.245,.048);
  }else if(i==1){
    float a=46.*(t-.396);
    origin=vec3(1.3+1.65*cos(a),6.1+.55*sin(36.*(t-.367)),57.-(t-.37)*154.);
    angle=PI+atan(.493*sin(a));
    pitch=.095*cos(36.*(t-.367));
    lean=-.24*cos(a);
    vPaint=vec3(.38,.72,1.);
  }else if(i==2){
    float a=41.*(t-.39);
    origin=vec3(-.65-2.15*cos(a),2.15+.58*sin(39.*(t-.41)),62.+(t-.39)*179.);
    angle=atan(.492*sin(a));
    pitch=.114*cos(39.*(t-.41));
    lean=-.31*cos(a);
    vPaint=vec3(.02,1.,.81);
  }else{
    float j=float(i-3);
    origin=i==3?vec3(-2.95,1.39,33.-(t-.322)*159.):
           i==4?vec3(-2.79,7.47,36.-(t-.31)*143.):
                vec3(-2.83,6.43,81.-(t-.23)*56.);
    origin.x+=.44*sin(54.*t+j);
    angle=PI;
    lean=.12*cos(57.*t+j);
    vPaint=i==4?vec3(1.,.31,.087):vec3(.55,.33,1.);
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
  float rim=sq(1.-abs(dot(eye,n)));
  vec3 sky=mix(ice,rose,.5+.5*n.x);
  // Let the painted panels fall into ink shadow between bright edges.
  float grazing=smoothstep(.55,.69,rim);
  vec3 lacquer=vPaint*(.078+.196*step(.4,n.y)+.209*step(.91,n.y));
  vec3 c=vec3(.008,.01,.028)+(.036+rim*.16+grazing*.11)*sky;
  vec3 steel=vec3(.44,.57,.78);
  vec3 reflection=reflect(-eye,n);
  float rail=fract(reflection.x*.72+reflection.z*2.+.174);
  if(vPart==0){
    // A dark waist between panels, twin rocker strips and a split
    // headlight extending around the front corners into the fenders.
    c+=lacquer*step(.047,y)*(.4+.6*step(.28,x));
    c+=vPaint*(.44*trim(y+.117,.024)+.39*trim(x-.34,.029)*step(.21,y));
    if(n.y>.51){
      float chevron=z+.53*x;
      float hashMark=trim(fract(chevron*4.)-.5,.18)*trim(chevron-1.58,.34);
      float panel=trim(z-1.18,.019)+trim(x-.771,.009);
      c*=1.-.82*panel;
      c+=hashMark*step(.44,x)*(vPaint*.43+steel*.31);
    }
    if(z>1.975){
      c=vec3(.019,.022,.066)+sky*.07;
      c+=vec3(.68,.91,1.)*(2.7*trim(y-.02,.038)*step(.31,x)+.62*trim(y,.008));
      c+=vPaint*trim(y+.084,.016);
    }else if(z<-1.744){
      float slat=trim(fract((x-.42*y)*13.)-.5,.32);
      c=vec3(.025,.021,.074)+sky*.06+steel*.12*slat;
      float indicator=.34+.66*slat*step(.32,x);
      c+=vec3(1.,.065,.11)*indicator*(trim(y-.132,.046)*2.1+.83*trim(y-.053,.012));
      c+=vec3(1.,.52,.38)*step(.58,x)*trim(y-.13,.013);
      c+=steel*(.33*trim(y+.17,.009)+.14*trim(y-.203,.007));
      // Stamped registration plate with an aperture mark.
      float mark=trim(length(vec2(x,y+.075))-.043,.008);
      float stamp=step(.08,x)*trim(fract(x*22.)-.5,.29)*trim(y+.075,.025);
      c=mix(c,.12*steel+vec3(.62,.84,1.)*(stamp+mark),step(x,.18)*trim(y+.075,.065));
    }else if(n.y<-.62){
      // Underbody lift vanes and two magnetic runners visible on a flyby.
      float vanes=trim(fract(6.*(z-.44*x))-.5,.38);
      c+=steel*(.083*vanes+.42*trim(x-.29,.019));
      c+=vPaint*(1.2*trim(x-.432,.033)+.35*trim(x-.5,.014));
      c+=(ice+.26)*trim(z-1.3,.046)*step(.32,x);
    }else{
      c+=vec3(.71,.91,1.)*1.4*trim(y-.027,.032)*smoothstep(1.24,1.78,z);
      c+=vec3(.69,.8,1.)*.74*trim(z+.4,.049)*step(.62,x);
      c+=vPaint*trim(y-.019,.02)*step(z,.96);
      c+=(.3*vPaint+.32)*trim(y+.11,.016)*step(.42,x);
    }
  }else if(vPart==1){
    c+=vec3(.063,.084,.15)*step(.68,n.y);
    c+=(sky+.13)*(.25*step(.65,rail)+trim(rail-.63,.017)*.67);
    float canopy=step(.32,reflection.y);
    float city=trim(fract(reflection.x*6.7+.57*reflection.y)-.5,.31);
    c+=vec3(.21,.32,.54)*(.41+.4*city)*canopy;
    c*=1.-.79*trim(z-.34*x+.46,.018);
    c+=lacquer*(trim(z+.57,.06)+trim(z-.026,.045)+step(.76,y));
    if(z<-.64){
      float louvre=trim(fract(y*12.)-.5,.17);
      c=mix(c,.33*steel+.19*sky,louvre);
      c+=vPaint*(.54*trim(x-.39,.018)+.67*trim(y-.38,.014));
    }
  }else if(vPart==2){
    c+=lacquer*(.27+.73*step(.13,y));
    c+=vPaint*(.78*trim(y-.155,.027)+.46*trim(z+1.61,.031)+.41*trim(x-1.16,.019));
    c*=1.-.61*trim(fract(z*7.)-.5,.29)*step(y,.115);
    c+=(.13+sky)*(.46*trim(rail-.46,.068)+.44*trim(z+1.156,.013));
    if(z<-1.995){
      vec2 jet=vec2(x-1.1,y*1.35);
      float nozzle=length(jet);
      float turbine=.4+.6*step(.08,sin(16.*atan(jet.y,jet.x+.00001)+180.*t));
      c=vec3(.023,.015,.058)+vPaint*(1.86*turbine*trim(nozzle-.168,.034)+1.1*trim(nozzle-.108,.016));
      c+=steel*.64*trim(nozzle-.213,.006)+vec3(1.,.86,.77)*trim(nozzle,.082);
    }
  }else{
    float heat=smoothstep(-4.8,-2.,z);
    float diamonds=.64+.36*sq(cos(8.4*z+t*74.));
    c=(.55+heat)*diamonds*(vPaint+heat*heat*.98);
  }
  if(vPart<3){
    // Passing under the railway throws a real diagonal shadow over
    // the airframe. A thin cold flicker picks out the rain on its roof.
    float gantry=min(abs(vWorld.z-.134*vWorld.x-42.),abs(vWorld.z+.134*vWorld.x-67.5));
    float shadow=1.-smoothstep(1.13,1.44,gantry-.11*vWorld.y);
    float edge=trim(rail-.276,.013);
    float skyLight=.43*step(.58,n.y)+.17*rim+.33*edge;
    vec3 paint=c+steel*(.18+storm())*skyLight;
    c=mix(paint*(1.-.49*shadow),c,smoothstep(.58,.92,max(c.r,max(c.g,c.b))));
  }
  c=streetAir(c,vWorld,eye,distanceToEye);
  o=vec4(c,vMirror);
}
`;
