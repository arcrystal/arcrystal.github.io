// Air traffic on the open channel between the two rail bridges.
// Each hull, cockpit and pair of thrusters is a loft of octagonal ribs.
// The last two strips are the ion wakes. Draw the canal images in the
// second half of the same call, with the same mask as the towers.
import { CITY_COMMON } from './afterimage-city.js';

export const TRAFFIC_COUNT=2*2;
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
  // Two distant cars travel with the viewer. Each leaves the channel
  // beneath an awning before the camera reaches it. Follow the tangent
  // of the bend so neither car turns across the line of sight.
  float bank=i==0?-1.:1.;
  float route=i==0?258.*(t-.295):176.*(t-.333);
  float size=(i==0?.46:.39)*smoothstep(.226,.269,t);
  if(size<.001||route>20.){
    gl_Position=vec4(2,2,2,1);
    return;
  }
  float bend=max(0.,route);
  float z=(i==0?32.5:52.8)+route-.017*bend*bend;
  vec3 origin=vec3(bank*(2.69+.032*bend*bend),i==0?2.32:3.13,z);
  float angle=atan(bank*.064*bend,1.-.034*bend);
  float lean=-.094*bank*smoothstep(0.,9.,bend);
  vPaint=i==0?vec3(.57,.21,.14):vec3(.37,.42,.63);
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
    // Keep the wake close to the hull, clear of both long exposures.
    float k=float((segment-21)%6+corner/2)/6.;
    float width=.046*(1.-k);
    profile=vec4(-2.-1.38*k,width,-width,width);
    side=(segment<27?-1.:1.)*1.1;
  }
  vec3 local=vec3(side+profile.y*p.x,mix(profile.z,profile.w,p.y),profile.x);
  vLocal=local;
  if(vPart==3)local.x-=sq(local.z+2.)*.12*lean;
  if(i==0&&vPart==1)local.z+=.53*(local.y-.29);
  if(i==1)local.x*=1.1;
  local.xy=rot(lean)*local.xy;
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
  // Let the street describe the roof in soft reflected light.
  vec3 black=vec3(.011,.01,.036);
  vec3 slate=vec3(.221,.237,.401);
  vec3 cloud=vec3(.648,.742,.988);
  vec3 tail=vec3(1.,.19,.079);
  float side=step(.2,n.y);
  float top=step(.88,n.y);
  float flare=step(.52,dot(n,vec3(-.73,.62,.24)));
  float light=.092+.38*side+.32*top;
  float rim=1.-smoothstep(.13,.26,abs(dot(eye,n)));
  vec3 echo=reflect(-eye,n);
  float wall=sign(echo.x);
  float bounce=min(17.,(5.6-wall*vWorld.x)/max(.05,abs(echo.x)));
  vec2 reflected=vWorld.zy+echo.zy*bounce;
  vec3 neon=mix(vec3(.086,.77,1.),vec3(1.,.244,.077),step(0.,wall));
  vec3 streak=neon*.31*exp(-.49*abs(reflected.y-5.47))*smoothstep(.16,.75,abs(echo.x));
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
      float diode=trim(y-.136,.066);
      c+=tail*diode*(.94+.49*step(.49,x));
      c+=vec3(.71,.82,.95)*trim(y-.136,.016)*step(.29,x);
      c*=1.-.42*trim(fract(x*8.)-.5,.063)*step(.27,x);
      c+=slate*trim(y+.099,.076)*step(x,.205);
      c+=ice*.94*trim(y+.139,.011)*step(x,.157);
      c+=vPaint*.83*trim(y+.194,.018)*step(.29,x);
      c*=1.-.84*trim(x-.474,.032);
    }else if(n.y<-.62){
      c=black+slate*.28*trim(x-.55,.138);
      c+=cloud*.91*trim(z-1.26,.082)*step(.42,x);
    }else{
      c+=cloud*1.43*trim(y-.025,.052)*smoothstep(1.24,1.7,z);
    }
  }else if(vPart==1){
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
    c+=streak*.76;
  }else if(vPart==2){
    c+=vPaint*light*(.41+.43*step(.05,y));
    c+=vPaint*.35*trim(y-.125,.044)*step(z,-.7);
    c*=1.-.84*trim(z+1.6,.061);
    if(z<-1.995){
      float ring=length(vec2(x-1.1,y*1.33));
      c=black+vPaint*1.71*trim(ring-.179,.026)+vec3(1.,.88,.79)*trim(ring,.109);
      c+=cloud*.49*trim(ring-.229,.011);
    }
  }else{
    c=vPaint*(.23+.61*smoothstep(-3.38,-2.,z));
  }
  if(vPart<3){
    // Passing under a rail casts one angled shadow across the hull.
    float gantry=min(abs(vWorld.z-.134*vWorld.x-42.),abs(vWorld.z+.134*vWorld.x-67.5));
    float shadow=1.-smoothstep(1.13,1.44,gantry-.11*vWorld.y);
    c*=1.-shadow*.56*(1.-smoothstep(.47,.92,max(c.r,max(c.g,c.b))));
    c+=cloud*(.013+.086*flare+.051*rim+storm()*(.17*side+.176*flare+.49*rim));
    c+=streak*(.37+.41*rim);
    c=mix(c,black,.76*rim);
  }
  c=streetAir(c*.72,vWorld,eye,distanceToEye);
  o=vec4(c,vMirror);
}
`;
