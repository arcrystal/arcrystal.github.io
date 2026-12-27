import {SADDLE,plotVertex} from './critical-angle.js';
import {NOISE} from './common.js';
import {columns,rows,ballRadius,rulesEnd,traceEnd,takeoff,launchSpeed,tip,sheetSize,launchBend,launchAngle,segments,spacing,crest,airtime,traceStep,ballAt} from '../fold-plan.js';

export const view=/* glsl */`#version 300 es
precision highp float;
precision highp int;
uniform vec2 size,bead,bendAxis;
uniform float seconds,night,focal,phone,load,fan,ridge,bloom,shore,river,rise,projectShadow;
uniform vec3 eye,forward,right,up;
const vec3 ink=vec3(.004,.008,.024),blue=vec3(.022,.089,.196);
const vec3 gold=vec3(1.,.76,.32),amber=vec3(1.,.43,.086),pearl=vec3(1.,.99,.85);
const float radiusBall=${ballRadius};
const float release=${takeoff},compression=.065*radiusBall;
const vec2 halfSize=vec2(${sheetSize});
const vec3 tipPosition=vec3(${tip});
const float strokeTime=1.56,strokeHeight=.235;
// At release the axis and radius have settled. A sphere rolling on the
// outside of the bend travels farther than the point under it.
const vec2 finalAxis=vec2(${Math.cos(launchAngle)},${Math.sin(launchAngle)});
const vec2 run=halfSize.x*${launchSpeed}*(vec2(1.,0.)-
  (radiusBall-compression)*(${launchBend})*finalAxis.x*finalAxis);
const float climb=strokeHeight/strokeTime;
float beat(float a,float b){return smoothstep(a,b,seconds);}
float basin(){return beat(1.20,2.86)*(1.-beat(4.99,6.71));}
const vec2 landing=vec2(${ballAt(crest+airtime/2)})*halfSize;
float pressure(){return beat(1.04,2.18)*(1.-beat(release,release+.18));}
float crestPulse(float width){
  float u=(seconds-${crest})/width;
  float a=max(0.,1.-u*u);
  return a*a*a;
}
const float apex=${crest}, hang=${airtime*.5};
float clearance(){return .188*crestPulse(hang);}
float freeFall(){return 1.-smoothstep(hang-.383,hang,abs(seconds-apex));}
float gauss(float x){return exp(-x*x);}
vec2 field(vec2 screen){return (screen-.5)*vec2(size.x/size.y,-1.);}
vec3 project(vec3 p){
  vec3 v=p-eye;
  return vec3(dot(v,right)*focal,dot(v,up)*focal,dot(v,forward));
}
float waterline(){
  vec3 p=project(vec3(0.,-.243,.276));
  return p.y/p.z;
}
// One glint crosses the last engraved rule and the first water pass.
// Coordinates are relative to the waterline, in viewport heights.
vec2 shoreGlint(){
  return (vec2(.043,-.046)+(seconds-13.59)*vec2(.115,-.080))*(1.-.36*phone);
}
float bridgeScale(){return (1.+.20*(1.-river))*(1.-.36*phone);}
// The ball leaves at the position and velocity of the rising ridge.
// Let gravity slow the climb as the camera comes level with the city.
vec3 flight(){
  const vec2 drift=vec2(.62,.32);
  vec2 t=clamp(vec2(seconds-release),vec2(0.),drift);
  vec2 arc=t*(1.-.5*t/drift);
  return tipPosition+vec3(run.x*arc.x,radiusBall-compression+climb*arc.y,run.y*arc.x);
}
vec2 sunrise(){
  // One centre for the airborne bead, disc, river and writing rays.
  vec3 p=project(flight());
  vec2 high=vec2(.144,.387)*(1.-.36*phone)+vec2(0.,waterline());
  return mix(p.xy/p.z,high,beat(release+.08,15.6));
}
float solarRadius(){
  float r=radiusBall*focal/project(flight()).z;
  return mix(r,.111*(1.-.36*phone),beat(release,15.38));
}
`;

// Unroll a sector about an apex beyond the edge. The radius is
// rationalised so it also works when the apex is at infinity.
const surface=view+SADDLE+/* glsl */`
uniform vec4 profile[${2*(segments+1)}];
// Arc coordinate on the unit-radius profile. Use the series at zero
// fan so the cylinder connects smoothly to either cone orientation.
float alongBank(float s,float scale){
  float ratio=s/scale;
  float r=fan*ratio;
  return abs(r)<.02?ratio*(1.-r*r/3.):atan(r)/fan;
}
vec3 terrain(vec2 q,out vec3 normal,out float curve){
  vec2 p=q*2.-1.;
  normal=vec3(0.,1.,0.);
  curve=0.;
  if(seconds<=1.06)return saddle(p);
  float spring=beat(11.,12.69);
  vec2 offset=spring*tipPosition.xz;
  vec2 planar=p*halfSize*vec2(1.,-1.)-offset;
  vec2 span=vec2(-bendAxis.y,bendAxis.x);
  float s=dot(planar,bendAxis),b=dot(planar,span);
  vec2 ray=vec2(fan*s,1.+fan*b);
  float scale=length(ray);
  float v=(2.*b+fan*dot(planar,planar))/(1.+scale);
  float u=alongBank(s,ray.y);
  // Cubic Hermite interpolation of the unit speed curve. Its derivative
  // gives the true normal even at the sharpest point of a crest.
  const float ds=${spacing};
  float f=u/ds+${segments/2}.;
  int i=clamp(int(f),0,${segments-1});
  f-=float(i);
  vec4 a=profile[2*i],d=profile[2*i+2];
  vec3 m=profile[2*i+1].xyz*ds,n=profile[2*i+3].xyz*ds;
  vec3 c=3.*(d.xyz-a.xyz)-2.*m-n;
  vec3 e=m+n-2.*(d.xyz-a.xyz);
  vec3 point=a.xyz+f*(m+f*(c+f*e));
  vec3 tangent=m+f*(2.*c+3.*f*e);
  vec3 g=vec3(0.,0.,1.)+fan*point;
  vec3 lift=normalize(cross(g,tangent));
  normal=vec3(lift.x*bendAxis.x+lift.z*span.x,lift.y,lift.x*bendAxis.y+lift.z*span.y);
  curve=mix(a.w,d.w,f)/scale;
  point=scale*point+vec3(0.,0.,v);
  vec2 xz=offset+point.x*bendAxis+point.z*span;
  float y=point.y+mix(-.195,tipPosition.y-strokeHeight,spring);
  // The high shoulder springs under the climb, then relaxes just
  // long enough to let the bead skim across to the descending face.
  y+=.102*crestPulse(1.26)-clearance();
  // Give with the descending ball, then move through the low point.
  y-=.055*beat(7.84,8.38)*(1.-beat(8.38,9.39));
  // The crest carries the bead toward the horizon. Let the surface
  // move with it until the bright rim of the disc has caught the light.
  float t=seconds-release;
  float push=clamp(1.+t/strokeTime,0.,1.);
  float stop=clamp(t,0.,.20);
  y+=(strokeHeight*push*push*(2.-push)+climb*stop*(1.-stop/.4))*(1.-beat(release+.235,release+1.14));
  vec3 plate=vec3(xz.x,y,xz.y);
  // Recover the descent plot as a radial potential. Preserve its
  // horizontal coordinates so a material point cannot turn inside out.
  if(seconds<6.71){
    float w=basin();
    float depth=1.016*exp(-2.15*dot(planar,planar));
    // A shallow first ripple leaves the footprint at the loaded turn.
    float z=(u-ridge)/.238;
    float liftBank=.076*beat(3.15,4.55)*exp(-.5*z*z);
    vec3 radial=vec3(planar.x,.313-depth+liftBank,planar.y);
    vec2 slope=4.30*depth*planar-z*liftBank/.238*bendAxis;
    normal=normalize(mix(normal,normalize(vec3(-slope.x,1.,-slope.y)),w));
    curve=mix(curve,4.30*depth*(1.-4.30*dot(planar,planar)),w);
    plate=mix(plate,radial,w);
  }
  if(seconds>=2.58)return plate;
  return mix(saddle(p),plate,beat(1.06,2.58));
}

vec3 graph(vec2 q){
  vec3 normal;
  float curve;
  return terrain(q,normal,curve);
}
// Sample opposite sides of the footprint for a stable tangent frame
// on both the printed saddle and the bent sheet.
void footing(out vec3 base,out vec3 tangent,out vec3 lift){
  vec2 q=.5+.5*bead;
  base=graph(q);
  vec2 stepUV=.40*radiusBall/halfSize;
  vec3 span=vec3(0.);
  tangent=vec3(0.);
  for(int j=0;j<4;j++){
    float side=j%2==0 ? 1. : -1.;
    vec2 delta=j<2?vec2(stepUV.x,0.):vec2(0.,stepUV.y);
    vec3 point=graph(q+side*delta)*side;
    if(j<2)tangent+=point;
    else span+=point;
  }
  tangent=normalize(tangent);
  lift=normalize(cross(tangent,span));
}
// Keep the key above the local horizon as the fold pitches away
// from it. Both the moving highlight and the cast shadow use this ray.
vec3 beadLight(vec3 lift){
  vec3 key=normalize(vec3(-.84,.48,.36)-.27*forward);
  float low=.38-dot(key,lift);
  return normalize(key+.5*(low+sqrt(low*low+.012))*lift);
}
// The strongly curved banks resist the bead. Allow more travel as
// the sheet opens into the broad launch ramp.
float dent(){
  float compliance=mix(.32,1.,beat(11.4,12.68));
  compliance+=1.25*(1.-beat(1.51,2.96));
  return compression*pressure()*load*compliance*(1.-freeFall());
}
vec3 centreBall(vec3 base,vec3 lift){
  if(seconds>=release)return flight();
  vec3 centre=base+lift*(radiusBall*beat(.55,1.62)-dent());
  // A brief free arc over the crest. Keep the forward velocity through
  // the apex and match the moving slope at either end of the arc.
  float t=seconds-apex;
  vec3 arc=vec3(.418,.386,-.47)+t*vec3(.104,.066-.498*t,.395);
  return mix(centre+vec3(0.,clearance(),0.),arc,freeFall());
}
`;
export const PLOT_VS=plotVertex(surface);
export const FOLD_VS=surface+/* glsl */`
layout(location=0) in vec4 back;
layout(location=1) in vec4 front;
out vec3 world,normal;
out float curvature;
out float course;
out vec2 uv;
out vec3 toBall,lightRay;
out vec3 relief;
flat out float pane;
// Treat the far and near elevations as two panels of a pop-up book.
// Row 64 is their first roof. Row 80 is both the end of its return
// panel and the foot of the skyline. The hinge travels out from centre.
vec3 bank(float row,float hinge){
  float x=(back.x-493.)*.00290;
  // Continue the outlying neighborhoods beyond a panoramic viewport.
  x+=sign(x)*max(abs(x)-1.26,0.)*max(0.,size.x/size.y-2.09)*1.73;
  float nearH=front.y*.00292;
  float farH=back.y*.00292;
  float a=1.57079633*hinge;
  float s=sin(a),c=cos(a);
  vec2 base=vec2(0.,.238);
  vec2 roof=vec2(nearH*s,mix(.083,front.z,hinge));
  vec2 foot=vec2(0.,mix(-.115,back.z,hinge));
  vec2 end=foot+vec2(farH*s,-mix(.78,farH,hinge)*c);
  vec2 yz;
  if(row<48.)yz=base+vec2(0.,1.65*(1.-row/48.));
  else if(row<64.)yz=mix(base,roof,(row-48.)/16.);
  else if(row<80.)yz=mix(roof,foot,(row-64.)/16.);
  else yz=mix(foot,end,(row-80.)/64.);
  return vec3(x,yz.x-.243,yz.y);
}
void main(){
  float row=float(gl_InstanceID+gl_VertexID%2);
  if(projectShadow>0.)row=80.+64.*row;
  uv=vec2(float(gl_VertexID/2)/${columns-1}.,row/${rows}.);
  // Four ruled strips close the cut edge. Reuse the top grid's exact
  // border vertices so the lip never breaks away on a camera pass.
  int edge=gl_InstanceID-${rows};
  if(edge>=0){
    if(edge<2)uv.y=float(edge);
    else uv=vec2(float(edge-2),min(1.,float(gl_VertexID/2)/${rows}.));
  }
  float delay=.39*abs(2.*uv.x-1.);
  if(edge>=0)row=uv.y*${rows}.;
  float spread=beat(13.19+delay,14.11+delay);
  float hinge=beat(13.28+delay,14.76+delay);
  vec3 p=vec3(0.);
  toBall=vec3(0.);
  lightRay=vec3(0.);
  normal=vec3(0.,1.,0.);
  curvature=0.;
  if(spread<1.){
    p=terrain(uv,normal,curvature);
    if(seconds<2.58){
      vec3 dx=graph(uv+vec2(.0004,0.))-p,dy=graph(uv+vec2(0.,.0004))-p;
      normal=normalize(cross(dx,dy)+vec3(0.,1.e-12,0.));
    }
    // Only the patch beneath the bead needs the extra surface samples.
    vec2 delta=(uv*2.-1.-bead)*halfSize;
    if(dot(delta,delta)<.16 && pressure()>0.){
      vec3 base,tangent,lift;
      footing(base,tangent,lift);
      vec3 d=p-base;
      // A slight, local deflection under the load. No displaced rim.
      float width=radiusBall*(2.15+.68*(1.-beat(1.51,2.96)));
      float press=dent()*exp(-dot(d,d)/(width*width));
      p-=lift*press;
      normal=normalize(normal-2.*press*dot(normal,lift)*d/(width*width));
      lightRay=beadLight(lift);
      toBall=(centreBall(base,lift)-p)/radiusBall;
    }
  }
  // The pulse of reflected light travels on the same bent meridian
  // as the front of the physical wave.
  vec2 flatPoint=(2.*uv-1.)*halfSize*vec2(1.,-1.)-beat(11.,12.69)*tipPosition.xz;
  float crossBank=dot(flatPoint,bendAxis);
  float radius=1.+fan*dot(flatPoint,vec2(-bendAxis.y,bendAxis.x));
  course=alongBank(crossBank,radius)-ridge;
  world=mix(p,bank(row,hinge),spread);
  relief=vec3(spread,hinge,row);
  pane=gl_InstanceID>=80?back.w:front.w;
  if(edge>=0){
    float thickness=.021*beat(1.06,2.38)*(1.-beat(12.78,13.58));
    float cut=float(gl_VertexID%2);
    world-=normal*cut*thickness;
    relief=vec3(cut,0.,-1.);
  }
  // The panels above row 80 are straight in v. Only the two ends
  // of each upright are needed to project the full wall on the water.
  if(projectShadow>0.){
    vec2 sun=sunrise();
    vec3 ray=focal*forward+sun.x*right+sun.y*up;
    float altitude=ray.y;
    if(altitude>0.)world-=ray*((world.y+.243)/altitude);
    else world.y=-.243;
    world.y+=.0003;
    relief.x=smoothstep(.0,.04,altitude);
  }
  gl_Position=camera(world);
}`;

export const SKY_FS=view+NOISE+/* glsl */`
in vec2 screen;
out vec4 color;
void main(){
  vec2 uv=field(screen);
  float edge=gauss((uv.y+.02)*11.);
  vec3 c=ink+blue*(.30*edge+.46*gauss(length(uv)*2.1));
  // A low backlight warms the horizon as the springboard lifts.
  vec2 source=vec2(-.137+.212*bloom,.023+.062*bloom)*(1.-.38*phone);
  vec2 delta=uv-source;
  float lamp=beat(10.3,11.95)*(1.-beat(12.42,13.35));
  float height=delta.y+.085*delta.x;
  c+=mix(vec3(.0,.062,.12),vec3(.28,.064,.092),bloom)*gauss(length(delta)*2.85);
  c+=lamp*(amber*.32*gauss(length(delta)*4.2)+gold*.19*gauss(length(delta)*10.));
  c+=lamp*gauss(delta.x*2.9)*(.20*amber*gauss(height*44.)+.34*pearl*gauss(height*250.));
  if(seconds>11.17){
    vec2 d=uv-sunrise();
    float sky=uv.y-waterline();
    float r=length(d);
    float cloud=fbm3(uv*vec2(3.6,21.));
    float wisp=fbm3(uv*vec2(8.,81.)+cloud*.83);
    float haze=smoothstep(.32,.82,.68*cloud+.32*wisp);
    float low=gauss((sky-.17)*2.43);
    float aura=gauss(r*2.9);
    vec3 orange=vec3(1.,.31,.12);
    vec3 dawn=blue*(.65+.37*cloud)+vec3(.034,.047,.122);
    dawn+=orange*(.18+.32*haze+.29*rise)*low;
    dawn+=vec3(1.,.19,.12)*(.28+.22*haze)*gauss((sky-.4)*4.8);
    dawn+=gold*(.34+.39*rise)*aura+gold*rise*(.19+.24*haze+.19*low);
    dawn+=vec3(1.,.68,.34)*(.16+.64*rise)*gauss(d.y*5.)*(.32+.42*haze);
    float R=solarRadius();
    float sun=(1.-smoothstep(R-.001,R+.001,r))*beat(13.2,13.52);
    dawn+=gold*gauss((r-R)*19.)*.15*rise;
    c=mix(c,min(dawn,vec3(1.,.89,.55)),beat(11.17,14.24));
    c=mix(c,pearl+vec3(0.,.02,.08),sun);
  }
  if(seconds<9.62){
    float air=beat(.27,2.);
    vec2 p=uv-vec2(.14*sin(seconds*.87),.15);
    vec3 halo=mix(vec3(.11,.52,.44),vec3(.034,.165,.37),beat(4.,8.));
    c+=halo*(.4*gauss(length(p)*2.7)+.09*gauss((p.y+.38*p.x)*6.))*(1.-beat(7.44,9.62));
    c+=(1.-night)*vec3(.018,.104,.098)*(.46+.54*gauss(length(p)*2.1))*(1.-beat(7.44,9.62));
    c=mix(vec3(.361,.263,0.),c,air);
  }
  color=vec4(c,1.);
}`;

export const FOLD_FS=view+NOISE+/* glsl */`
uniform vec4 contacts[3];
in vec3 world,normal;
in float curvature;
in float course;
in vec2 uv;
in vec3 toBall,lightRay;
in vec3 relief;
flat in float pane;
out vec4 color;
float stroke(float p,float w){
  float dx=max(.00001,fwidth(p));
  float d=abs(fract(p+.5)-.5);
  float r=max(dx*.51,w);
  return (1.-smoothstep(r-.52*dx,r+.52*dx,d))*(1.-smoothstep(.38,1.,dx));
}
float grid(vec2 p,float w){return max(stroke(p.x,w),stroke(p.y,w));}
float line(float u,float w){
  return gauss(u/max(w,.8*fwidth(u)));
}
// Keep earlier contact points on the same engraved lines as the sheet banks.
float inkSegment(vec2 p,vec2 a,vec2 b,vec2 bow,float age,float width){
  vec2 segment=b-a;
  float j=clamp(dot(p-a,segment)/max(1.e-8,dot(segment,segment)),0.,1.);
  // Six straight chords would flatten the turns. Fit a parabola
  // through each pair using the local second difference, then refine
  // the closest point along its tangent.
  vec2 tangent=segment+bow*(1.-2.*j);
  vec2 q=p-a-j*(segment+bow*(1.-j));
  j=clamp(j+dot(q,tangent)/max(1.e-8,dot(tangent,tangent)),0.,1.);
  // Age a contact in place. Leave a genuine break between the last
  // point on the ascent and the first point on the downslope.
  float time=seconds-${traceStep}*(age+j);
  float taper=(1.-(age+j)/6.)*smoothstep(hang-.045,hang+.075,abs(time-apex));
  float d=length(p-a-j*(segment+bow*(1.-j)));
  return taper*gauss(d/(width+.008*taper));
}
float track(vec2 p,float width){
  vec4 a=contacts[0],b=contacts[1],c=contacts[2];
  vec2 m=.5*(2.*a.xy-bead-a.zw),n=.5*(2.*a.zw-a.xy-b.xy);
  vec2 v=.5*(2.*b.xy-a.zw-b.zw),w=.5*(2.*b.zw-b.xy-c.xy);
  vec2 z=.5*(2.*c.xy-b.zw-c.zw);
  float hot=inkSegment(p,bead,a.xy,m,0.,width);
  hot=max(hot,inkSegment(p,a.xy,a.zw,.5*(m+n),1.,width));
  hot=max(hot,inkSegment(p,a.zw,b.xy,.5*(n+v),2.,width));
  hot=max(hot,inkSegment(p,b.xy,b.zw,.5*(v+w),3.,width));
  hot=max(hot,inkSegment(p,b.zw,c.xy,.5*(w+z),4.,width));
  return max(hot,inkSegment(p,c.xy,c.zw,z,5.,width));
}
vec3 ridgeLight(vec3 ice,float clear,float hair,float fine,float major,float pin){
  vec3 light=vec3(0.);
  vec3 mint=mix(vec3(.23,1.,.76),gold,smoothstep(.08,.96,bloom));
  if(seconds>3.58 && seconds<13.57){
    // A glancing reflection rides the raised meridian. The brightest
    // part starts at the loaded wall, sweeps up the bank and returns
    // down the very same grid to the point of contact.
    float start=beat(3.58,4.45);
    float reachBack=beat(3.78,6.29);
    float gather=beat(apex-.32,apex+hang);
    float path=mix(.29,.93,reachBack)-.29*gather;
    path=mix(path,.24,beat(apex+hang,9.35));
    float along=uv.y-path;
    float focus=gauss(along*4.1);
    float crest=start*(1.-.91*beat(5.94,6.79)+.91*gather)*(1.-beat(12.67,13.57));
    float direction=1.-2.*beat(6.38,7.11);
    float spread=.24+.76*focus;
    float hot=line(course,.0045);
    float glimmer=gauss(course*19.);
    float pearlEdge=line(course+.034*direction,.0019);
    float caustic=gauss((course+.047*direction)*6.7);
    float etched=caustic*(.42*hair+.29*fine+.48*pin);
    light+=crest*clear*spread*(mint*(.19*caustic+.23*glimmer+.28*pearlEdge+etched)
      +ice*(.75*hot+.11*focus*glimmer));
  }
  if(seconds>apex+hang-.045 && seconds<9.91){
    // The catch sends light out through the engraved rows. Measure the
    // distance on the unrolled metal so the wave bends away in perspective.
    float age=seconds-(apex+hang);
    vec2 fromCatch=((2.*uv-1.)*halfSize-landing)*vec2(.84,1.12);
    float radius=length(fromCatch);
    float front=radius-age*1.08;
    float echo=beat(apex+hang-.045,apex+hang+.13)*(1.-beat(8.39,9.91));
    float response=gauss(front*7.2)+.33*gauss((front+.22)*9.);
    light+=echo*clear*response*(mint*(.09+.57*hair+.28*fine)+ice*(.5*pin+.22*major));
    light+=echo*(amber+.45*pearl)*gauss(radius*4.7)*(.18+.36*hair);
  }
  // The last illuminated rule is a strip of sunlight on the arch.
  // Its glint rides down the moving surface until the water takes it.
  if(seconds>11.45 && seconds<14.13){
    vec3 viewPoint=project(world);
    vec2 fieldPoint=viewPoint.xy/viewPoint.z;
    float fit=1.-.36*phone;
    vec2 water=vec2(0.,waterline())+shoreGlint();
    vec3 origin=project(tipPosition);
    vec2 lightPos=mix(origin.xy/origin.z,water,beat(13.09,13.76));
    vec2 ray=(fieldPoint-lightPos)/fit;
    float arc=uv.y-(.5-.5*tipPosition.z/halfSize.y)*(1.-beat(13.,13.78));
    float burn=beat(11.45,12.7)*(1.-beat(13.47,13.95));
    float rimLight=burn*gauss((course+.022)*1.04);
    light+=rimLight*(gold*(.17*gauss(arc*14.)+.31*hair*gauss(arc*26.))
      +pearl*(.78*line(arc,.0035)+.34*line(arc+.018,.0016)));
    float lightOn=beat(12.3,12.93)*(1.-beat(13.74,14.13));
    light+=lightOn*(gold*gauss(length(ray*vec2(7.,23.)))*.48
      +pearl*gauss(length(ray*vec2(12.,168.)))*.91);
  }
  return light;
}
vec3 enamel(vec3 n,vec3 face){
  vec3 v=normalize(eye-world);
  vec3 reflection=mix(reflect(-v,n),reflect(-v,face),relief.x);
  float grazing=1.-clamp(abs(dot(n,v)),0.,1.);
  float rim=grazing*grazing;
  vec3 key=normalize(vec3(-.84,.48,.36)-.27*forward);
  float diffuse=max(0.,dot(key,n));
  // A long softbox in the room catches the convex side of each bank.
  // Its two edges share one reflection in the enamel. Let the trough
  // turn to deep petrol, leaving the engraved lines visible in shadow.
  vec2 delta=(uv*2.-1.-bead)*halfSize;
  float reach=dot(delta,delta);
  float clear=1.-.84*(1.-freeFall())*(1.-smoothstep(.003,.041,reach))*pressure();
  float high=smoothstep(.05,2.45,-curvature);
  float low=smoothstep(.38,3.,curvature);
  float panel=dot(reflection,normalize(vec3(-.41,.64,-.69)));
  float shine=pow(max(0.,panel),11.);
  float box=dot(reflection,normalize(vec3(.82,.23,.54)))+.57;
  float strip=gauss(box*4.7)*smoothstep(-.61,.32,reflection.y);
  float rimKey=gauss((reflection.x-.68)*6.3)*smoothstep(.07,.61,reflection.y);
  float blueHour=beat(4.9,10.2);
  float warm=smoothstep(.05,1.,bloom+.16*world.x-.115*world.z);
  float sky=smoothstep(-.6,.84,reflection.x-.31*reflection.z);
  vec3 jade=mix(vec3(.0,.068,.096),vec3(.013,.43,.32),sky);
  vec3 sea=mix(jade,mix(vec3(.005,.054,.166),vec3(.019,.31,.63),sky),blueHour);
  vec3 light=mix(sea,vec3(.72,.27,.062),warm);
  vec3 ice=mix(vec3(.52,1.,.855),vec3(.52,.90,1.),blueHour);
  ice=mix(ice,vec3(1.,.83,.48),warm);
  vec3 edge=mix(vec3(.014,.96,.77),vec3(.025,.64,1.),blueHour);
  edge=mix(edge,gold,warm);
  float frost=.74-.10*night;
  vec3 body=ink+light*(.094+.38*diffuse+.094*sky+.122*rim+.23*shine);
  body+=mix(vec3(.007,.089,.077),vec3(.013,.053,.122),blueHour)*(1.-warm)*frost;
  body*=1.-.32*low;
  body+=ice*(.18*shine+.085*rim+.085*rimKey)*frost*clear;
  // The edge light skims across the slope and scatters in the glass.
  // Its bright return is thin and only appears on the facing shoulder.
  float fall=dot(n,normalize(vec3(.87,0.,-.49)));
  float gap=fall+.09+.165*world.z+.046*world.x;
  float broad=gauss(gap*2.6);
  float detail=gauss((gap-.065)*31.);
  float glow=high*(.14+.73*broad+.28*rim);
  float veil=high*(gauss(gap*12.)+.28*gauss((gap-.13)*18.));
  vec3 spring=mix(vec3(.79,1.,.30),vec3(.28,.94,1.),beat(3.1,8.7));
  spring=mix(spring,pearl,warm);
  body+=clear*frost*(edge*(.31*glow+.175*veil+.18*rimKey)+ice*(.115*strip+.08*shine)
    +spring*high*(.45*detail+.24*shine));
  body+=clear*light*(.49*strip+.37*rimKey);
  body+=ice*.195*clear*gauss(box*39.)*smoothstep(.04,.54,reflection.y);
  float tooth=hash(floor(uv*vec2(890.,2760.)))-.5;
  body+=.028*tooth*(.45+.55*shine);
  body*=mix(1.,.7,smoothstep(2.9,4.15,dot(world-eye,forward)));
  // Leave the moonlit side in shadow so the leading edge reads
  // even as the bank turns directly towards the light.
  float dusk=beat(5.38,7.04);
  body*=.71+.04*night-.20*dusk-.17*warm;
  // Etch two weights of ruling in the metal, with flush inlaid axes.
  vec2 p=(uv-.5)*18.;
  float hair=grid(p,.009);
  float major=grid(p*.25,.0053);
  float fine=grid(p*4.,.009);
  float border=min(.5-abs(uv.y-.5),.5-abs(uv.x-.5));
  float trim=line(border,.0023);
  float centre=min(abs(p.x),abs(p.y));
  float thread=line(centre,.026);
  float glaze=clamp(.53+.21*shine+.14*rim+.29*high,0.,1.);
  body+=ice*(.31*hair+.21*major+.059*fine)*glaze;
  body+=clear*glow*(spring*.21*hair+ice*.13*fine);
  // Registration marks are cut into the surface at each division.
  // Their shadows and glints turn with the sheet.
  float pitch=length(fwidth(p));
  vec2 local=abs(fract(p+.5)-.5);
  float pin=line(length(local),.032)*(1.-smoothstep(.038,.114,pitch));
  float ticks=max(line(p.x,.11)*stroke(p.y*4.,.034),line(p.y,.11)*stroke(p.x*4.,.034));
  body+=ice*(.36*pin+.31*ticks*clear)+pearl*.54*pin*glow;
  float rimLine=line(border-.006,.00077);
  body+=ice*(.48*rimLine+.65*trim)+gold*.26*rimLine;
  vec3 inlay=mix(vec3(.57,.97,.8),gold,beat(8.92,12.37));
  body=mix(body,inlay,max((.20+.09*warm)*thread*clear,.87*trim));
  body+=ice*(.083*clear*gauss(centre*8.)+.44*gauss(border*105.));
  body+=pearl*(.11*clear*line(centre,.009)+.32*line(border,.0008));
  body+=ridgeLight(ice,clear,hair,fine,major,pin);
  vec3 wire=vec3(.361,.263,0.)+vec3(.98,.91,.73)*hair*.81*beat(.43,1.47);
  body=mix(wire,body,beat(.29,1.61));
  // Cast from this point on the actual fold towards the key. The cone
  // grows softer with distance, leaving a tight, dark contact patch.
  vec2 pixel=fwidth(uv);
  if(reach<.40 && seconds>${rulesEnd} && seconds<${traceEnd}){
    float pen=track(uv*2.-1.,min(.009,max(pixel.x,pixel.y)));
    pen*=beat(${rulesEnd},2.24)*(1.-beat(release-.08,${traceEnd}));
    pen*=.53+.47*smoothstep(.1,1.55,load);
    body=mix(body,vec3(.49,.126,.016),.72*smoothstep(.035,.32,pen));
    body+=pen*(vec3(.89,.63,.21)+pearl*(.56*hair+.58*pen));
  }
  if(reach<.14 && pressure()>0.){
    float along=max(0.,dot(lightRay,toBall));
    float miss=length(toBall-along*lightRay);
    float softEdge=.08+.14*along;
    float shadow=(1.-smoothstep(1.-softEdge,1.+softEdge,miss))*exp(-.045*along*along);
    float d2=max(0.,dot(toBall,toBall)-1.);
    vec3 mirror=normalize(toBall+vec3(.0001));
    float flash=max(0.,dot(mirror,reflect(-v,n)));
    body+=freeFall()*(gold*.17*pow(flash,33.)+amber*.085*pow(flash,5.));
    // Broad and faint in flight, tight against the leading edge
    // in the last few frames as the surfaces meet.
    float contact=exp(-.64*d2);
    float drop=freeFall()*.38*exp(-reach*27.);
    body*=1.-drop;
    float footprint=pressure()*(1.-smoothstep(.063,.14,reach));
    // Warm reflected light skims the compressed grid on either side
    // of the bead. Keep its centre in shadow even at maximum load.
    float squeeze=beat(apex+hang-.16,apex+hang+.11)*(1.-beat(8.15,8.84));
    float sheen=exp(-.15*d2)*(.17+.27*hair+.29*pin);
    body+=footprint*(amber*(.14+.108*load+.24*hair)*exp(-.20*d2)
      +squeeze*gold*sheen);
    body=mix(body,ink,footprint*(1.-(1.-.94*contact)*(1.-.84*shadow)));
  }
  return body;
}
vec3 block(vec3 n){
  float id=pane;
  float front=1.-step(80.,relief.z);
  float h=world.y+.243;
  float side=smoothstep(.12,.58,abs(n.x));
  float sunny=smoothstep(.0,.4,n.x*sign(.21-world.x));
  vec2 g=vec2(world.x*89.+id*7.,h*(78.-15.*id));
  vec2 cell=floor(g);
  float frames=max(stroke(g.x,.069),stroke(g.y,.127));
  float columns=stroke(g.x*.2,.046);
  float spandrel=stroke(g.y*.16667,.064);
  float band=hash(vec2(cell.x,27.*id));
  float office=smoothstep(.868,.98,hash(cell+id))*(1.-smoothstep(.7,1.24,fwidth(g.x)));
  float reach=gauss((world.x-.21)*2.7);
  float blaze=gauss((h-.03-id*.17-.21*rise)*7.);
  float sunlit=rise*(.18+.78*reach+.44*blaze);
  vec3 shadow=ink+blue*(.22+.66*h+.49*id+.24*band);
  vec3 reflected=mix(vec3(.25,.082,.057),gold,blaze);
  vec3 c=shadow+reflected*sunlit*(.06+.16*band+.072*id);
  c+=amber*(.14+.54*sunlit)*sunny*(.64+blaze*.62);
  c+=gold*office*(.17+.5*band);
  c*=1.-.57*frames-.15*spandrel;
  c+=gold*(.18+.78*sunlit)*columns*(.18+.72*sunny);
  c*=1.-.32*side*(1.-sunny);
  c+=vec3(.38,.145,.046)*rise*(.46+.39*reach)*(1.-front);
  c+=gold*.46*line(relief.z-144.,.3);
  // The Pru has long bright uprights and three mechanical floors.
  // The glass of 200 Clarendon picks up the opposite, cooler sky.
  float x=world.x/.00290+493., y=328.-h/.00292;
  float mullion=stroke((x-471.)/11.,.073);
  if(front<.5 && x>456. && x<536.){
    float sill=min(abs(y-112.),min(abs(y-156.),abs(y-216.)));
    c*=1.-.61*(1.-smoothstep(2.,3.,sill));
    c+=gold*mullion*(.037+.16*rise)*step(112.,y);
    if(y<96.)c=mix(c,ink+blue*.35,.76);
  }
  if(front<.5 && x>322. && x<386.){
    c=mix(c,blue*(.46+.18*band)+vec3(.31,.145,.067)*rise*(.56+blaze),.36);
  }
  return c*(1.-.32*front);
}
void main(){
  if(projectShadow>0.){
    color=vec4(0.,0.,0.,1.-relief.x);
    return;
  }
  vec3 face=normalize(cross(dFdx(world),dFdy(world)));
  // After the outermost hinge has settled, every pixel is either
  // river or facade. Skip all the enamel and contact shading.
  vec3 c=vec3(0.);
  if(seconds<15.16)c=enamel(normalize(normal),face);
  if(shore>0.){
    float architecture=smoothstep(.10,.94,relief.y);
    // The vertical framebuffer axes of WebGL and WebGPU are opposite.
    vec3 city=block(dot(face,eye-world)<0.?-face:face);
    // The wire first outlines each raised wall. Window lights overtake
    // these engraved ribs as the sun clears the bank.
    float rib=stroke(uv.x*54.+.2,.038);
    float sill=stroke(uv.y*36.,.032);
    float rim=line(relief.z-144.,.42);
    city+=(gold*(.47*rib+.28*sill)+pearl*.65*rim)*(1.-beat(13.,14.84));
    c=mix(c,city,architecture*step(48.,relief.z));
    if(relief.z<48.)c=mix(c,ink+blue*.51+amber*.28,river);
  }
  // Evaluate screen-space derivatives for every lane before selecting
  // the edge. Divergent control flow here makes the thin rules flicker.
  if(relief.z<0.){
    float edge=relief.x;
    float kick=pow(abs(dot(face,normalize(vec3(.8,.14,.51)))),4.);
    vec3 base=mix(vec3(.035,.38,.44),vec3(.17,.39,.88),beat(4.6,9.75));
    base=mix(base,amber,bloom);
    vec3 trim=ink+base*(.14+.48*kick+.45*gauss((edge-.22)*8.));
    trim+=pearl*(.25+.52*kick)*gauss((edge-.85)*11.);
    c=trim;
  }
  color=vec4(c,1.);
}`;
