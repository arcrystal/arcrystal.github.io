import {SADDLE,BREAKER,plotVertex} from './critical-angle.js';
import {NOISE} from './common.js';
import {columns,rows,ballRadius,rulesEnd,traceEnd,takeoff,ridgeTip,launchSpeed,ballAt} from '../fold-plan.js';

export const view=/* glsl */`#version 300 es
precision highp float;
precision highp int;
uniform vec2 size,bead,flow;
uniform float seconds,night,focal,phone,pan,open,curl,bloom,shore,river,rise,projectShadow;
uniform vec3 eye,forward,right,up;
const vec3 ink=vec3(.004,.008,.024),blue=vec3(.022,.089,.196);
const vec3 gold=vec3(1.,.76,.32),amber=vec3(1.,.43,.086),pearl=vec3(1.,.99,.85);
const float radiusBall=${ballRadius};
const float release=${takeoff},compression=.21*radiusBall;
const vec2 tipUV=vec2(${ridgeTip});
const vec2 impact=vec2(${ballAt(8.71)});
const vec3 tipPosition=vec3(.052,.232,.43);
const float strokeTime=.81,strokeHeight=.211;
const float ridgeWidth=1.14,steepness=2.56,skew=.64,bankCurve=.27;
// The centre travels slightly farther than the contact point as the
// normal turns over the crown. Carry that tangent into free flight.
const float bend=2.*strokeHeight*steepness*steepness;
const vec2 tilt=vec2(bend-2.*bankCurve,skew*bend);
const vec2 run=ridgeWidth*${launchSpeed}*(vec2(1.,0.)+(radiusBall-compression)*tilt);
const float climb=2.*strokeHeight/strokeTime;
float beat(float a,float b){return smoothstep(a,b,seconds);}
float pressure(){return beat(1.04,2.18)*(1.-beat(release,release+.18));}
float gauss(float x){return exp(-x*x);}
// Three folds on the original material. The travelling pressure wave
// reaches the shore, the near roofs, then the far bank (rows 48/64/80).
float wakeDistance(vec2 p){
  return length((p-impact)*vec2(1.46,1.));
}
float foldLines(float v){
  vec3 d=abs(4.5*v+vec3(1.5,.5,-.5));
  return min(min(d.x,d.y),d.z);
}
vec2 field(vec2 screen){return (screen-.5)*vec2(size.x/size.y,-1.);}
vec3 project(vec3 p){
  vec3 v=p-eye;
  return vec3(dot(v,right)*focal,dot(v,up)*focal,dot(v,forward));
}
float waterline(){
  vec3 p=project(vec3(0.,-.243,.276));
  return p.y/p.z;
}
float bridgeScale(){return (1.+.20*(1.-river))*(1.-.36*phone);}
// The ball leaves at the position and velocity of the rising ridge.
// Let gravity slow the climb as the camera comes level with the city.
vec3 flight(){
  const vec2 drift=vec2(.96,.74);
  vec2 t=clamp(vec2(seconds-release),vec2(0.),drift);
  vec2 arc=t*(1.-.5*t/drift);
  return tipPosition+vec3(run.x*arc.x,radiusBall-compression+climb*arc.y,run.y*arc.x);
}
vec2 sunrise(){
  // One centre for the airborne bead, disc, river and writing rays.
  vec3 p=project(flight());
  vec2 high=vec2(.144,.387)*(1.-.36*phone)+vec2(0.,waterline());
  return mix(p.xy/p.z,high,beat(release,15.6));
}
float solarRadius(){
  float r=radiusBall*focal/project(flight()).z;
  return mix(r,.111*(1.-.36*phone),beat(release,15.38));
}
`;

// Each row rolls up from its tip. The two ends advance at different
// times, so the fan can open while the inside of the shell still turns.
const surface=view+SADDLE+BREAKER+/* glsl */`
vec2 shell(float a,float r){
  const float k=.12;
  vec2 u=vec2(cos(a),sin(a));
  return r*(vec2(u.y,-u.x)-k*u);
}
// A fold runs across the near bank. The marble arrives at the crown
// with horizontal speed of its own as the row rises under it.
vec3 ridge(vec2 p){
  float t=seconds-release;
  vec2 d=(p-tipUV)*vec2(ridgeWidth,-.82);
  float push=clamp(1.+t/strokeTime,0.,1.);
  float stop=clamp(t,0.,.17);
  float lift=strokeHeight*push*push+climb*stop*(1.-stop/.34);
  lift*=1.-beat(release+.17,release+.86);
  float lip=gauss((d.x+skew*d.y)*steepness);
  float y=lift*lip-strokeHeight+bankCurve*d.x*d.x-.32*d.y*d.y;
  return tipPosition+vec3(d.x,y,d.y);
}
vec3 graph(vec2 q){
  vec2 p=q*2.-1.;
  // Pull the material through the banks without pulling the boundary
  // away from the four corners. The inverse is the same map with -flow.
  p=(p+flow)/(1.+p*flow);
  float u=p.x,v=p.y;
  float t=seconds-9.;
  // Keep the lip travelling as the first interference peaks rise.
  vec3 start=seconds<9.72?breaker(p):vec3(1.53*u,0.,-v);
  if(seconds<5.35)return start;
  float flare=.5-.5*v;
  float fan=beat(10.96+.52*flare,12.87+.61*flare);
  float tip=beat(8.93+.34*flare,11.47+.53*flare);
  tip*=.73+.27*tip;
  float bow=tip-fan;
  // phase + u*sweep = tau * ((1+u)*tip + .49*(1-u)*fan).
  // Both weights stay nonnegative across the sheet. The turn advances
  // even as the angular span between the edges begins to shrink.
  float phase=6.2831853*(tip+.49*fan);
  float sweep=(tip-.49*fan)*6.2831853;
  float bend=sweep*u;
  float a=phase+bend;
  // Keep the corrugations in material space. Driving the rib count by
  // the instantaneous arc length makes the rim flicker during the lift.
  float ribs=30.2*u+3.7*v-3.3*t;
  float mantle=.145*cos(14.76*u-2.4*v+t)+.066*sin(ribs)+.020*cos(ribs*2.1);
  mantle*=.59+.41*smoothstep(.13,.54,abs(u));
  vec2 xy=start.xy;
  // Close to zero curvature use the flat tangent, avoiding cancellation
  // in the difference of two spiral samples divided by a small angle.
  if(sweep>.025){
    float lip=bow*(.51*v+.15*sin(2.2*v+5.59*u+t)+.48);
    float k=1.-smoothstep(.0,3.3,sweep);
    vec2 coil=shell(a+lip,exp(-.12*bend))-k*shell(phase+lip,1.);
    coil*=(1.53+bow*(1.75*bow-1.))/sweep;
    // Flare the near lip outward. The bead rolls inside the shell
    // while the far edge is still winding around it.
    float flareOut=beat(9.59,10.58)*(1.-beat(10.66,11.73));
    flareOut=flareOut*flareOut*(3.-2.*flareOut);
    float bank=.35*flare*flare-.46*v;
    bank+=mantle*(.42+flare);
    bank+=flareOut*(1.18*smoothstep(.08,1.06,-v)-.26*bank-.39);
    coil*=1.+bow*bow*bank;
    // Curvature as well as slope must match at the seam. A cubic
    // changes the ball's normal velocity as its footprint crosses it.
    float join=clamp((sweep-.025)/.573,0.,1.);
    xy=mix(xy,coil,join*join*join*(10.+join*(6.*join-15.)));
  }
  float z=start.z*(1.-.06*bow)+bow*(.23*sin(a+.32*t)+.39*mantle);
  // The lip opens into a fluted saddle, first at the far tip and last
  // at the near edge. Its tall ridges overlap the first rising roofs.
  float tail=beat(11.27+.51*flare-.31*u,13.04+.34*flare-.14*u);
  if(tail>0.){
    float vein=4.4*v-3.*u+.84*t;
    float edge=sin(vein)+.39*cos(2.1*vein+1.7*u);
    float crest=cos(13.*v+4.*u+1.5*sin(5.*u)-2.4*t);
    float flute=sin(21.*u+6.*v+4.*edge+3.*t)*v*v;
    float wing=tail*(1.-beat(13.18,14.28));
    xy=mix(xy,vec2(1.58*u,0.),tail);
    xy.y+=wing*(.56*u*u+.43*sin(3.5*u+1.7*v-t)+.32*edge+.13*crest+.09*flute);
    xy.x+=wing*(.31*edge*u+.10*crest+.095*flute);
    z+=.23*wing*sin(4.2*u+2.*v);
  }
  xy+=vec2(-.245,-.065)*bow;
  // The mouth rolls to the left as it opens. The last ridge overtakes
  // the near rim, giving the ball a full bank to cross before release.
  float carry=beat(10.35,11.78)*(1.-beat(11.78,13.37));
  xy.x-=.245*carry;
  xy.y-=.038*carry;
  xy.y+=.24*bow*bow*gauss((u+1.)*5.);
  // Two off-axis impacts leave interfering rings on the rising surface.
  if(curl<1.){
    vec2 P=p*vec2(1.51,1.09);
    float r=length(P-vec2(-.26,.21));
    float d=length(P-vec2(.42,-.15));
    float b=13.*r-6.1*t;
    float h=.17*cos(b+.48*cos(7.*d))+.106*cos(11.*d-5.3*t)+.037*sin(2.*b+2.*d);
    h*=.11+.89*smoothstep(-.39,.05,v);
    xy.y+=h*open*(1.-curl)*(1.-smoothstep(.02,.43,tip))*exp(-.39*dot(P,P));
  }
  // As the shell tightens the two banks draw together.
  float small=1.-(.41+.09*phone)*tip*(1.-beat(12.58,14.13));
  small+=.39*beat(5.35,7.53)*(1.-beat(9.02,10.1));
  xy*=small;
  z*=small;
  z-=.65*bow*smoothstep(.43,.89,u);
  xy.y+=.09*bow-.18*fan*(1.-beat(13.,14.27));
  // A long swell lifts the whole face under the shorter breaker.
  xy.y+=.112*beat(6.03,7.44)*(1.-beat(7.48,8.89));
  xy.y-=.24*beat(5.35,7.53)*(1.-beat(7.78,9.94));
  vec3 sheet=vec3(xy,z);
  if(seconds>11.4 && seconds<release+.88){
    float bank=1.-smoothstep(-.72,-.14,v+1.31*u*u);
    float gather=beat(11.52,12.75)*(1.-beat(release+.12,release+.88));
    sheet=mix(sheet,ridge(p),bank*gather);
  }
  // Dip the back folds to leave clear sky above the launching ridge.
  float dip=beat(12.49,12.93)*(1.-beat(13.15,13.95));
  sheet.y-=.17*dip*gauss((sheet.x-.09)*3.6)*smoothstep(-.72,-.28,v);
  return sheet;
}

// Sample either side of the footprint. The material's winding, even on
// the underside of a curl, determines which way the ball stands proud.
// Average across the tiny ripples that are narrower than the ball.
void footing(out vec3 base,out vec3 tangent,out vec3 lift){
  vec2 q=.5+.5*bead;
  base=graph(q);
  vec2 stepUV=.40*radiusBall/vec2(1.53,1.);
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
float dent(){return compression*pressure();}
vec3 centreBall(vec3 base,vec3 lift){
  if(seconds>=release)return flight();
  return base+lift*(radiusBall*beat(.55,1.62)-dent());
}
`;
export const PLOT_VS=plotVertex(surface);
export const FOLD_VS=surface+/* glsl */`
layout(location=0) in vec4 back;
layout(location=1) in vec4 front;
out vec3 world,normal;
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
  float delay=.39*abs(2.*uv.x-1.);
  float spread=beat(12.89+delay,14.04+delay);
  float hinge=beat(13.28+delay,14.76+delay);
  vec3 p=vec3(0.);
  toBall=vec3(0.);
  lightRay=vec3(0.);
  normal=vec3(0.,1.,0.);
  if(spread<1.){
    p=graph(uv);
    vec3 dx=graph(uv+vec2(.0004,0.))-p,dy=graph(uv+vec2(0.,.0004))-p;
    normal=normalize(cross(dx,dy)+vec3(0.,1.e-12,0.));
    // Only the patch beneath the bead needs the extra surface samples.
    vec2 delta=(uv*2.-1.-bead)*vec2(1.53,1.);
    if(dot(delta,delta)<.16 && pressure()>0.){
      vec3 base,tangent,lift;
      footing(base,tangent,lift);
      vec3 d=p-base;
      float width=2.05*radiusBall;
      float press=dent()*exp(-dot(d,d)/(width*width));
      p-=lift*press;
      normal=normalize(normal-2.*press*dot(normal,lift)*d/(width*width));
      lightRay=beadLight(lift);
      toBall=(centreBall(base,lift)-p)/radiusBall;
    }
  }
  world=mix(p,bank(row,hinge),spread);
  relief=vec3(spread,hinge,row);
  pane=gl_InstanceID>=80?back.w:front.w;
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
  vec3 c=ink+blue*(.26*edge+.35*gauss(length(uv)*2.1));
  // The lamp is seen through the opening of the shell. Its warm spill
  // stays on the underside of the fan as the horizon opens.
  vec2 source=vec2(-.137+.212*bloom,.023+.062*bloom)*(1.-.38*phone);
  vec2 delta=uv-source;
  float lamp=beat(10.3,11.95)*(1.-beat(12.17,13.28));
  float height=delta.y+.085*delta.x;
  c+=mix(vec3(.0,.062,.12),vec3(.28,.064,.092),bloom)*gauss(length(delta)*2.85);
  c+=lamp*(amber*.32*gauss(length(delta)*4.2)+gold*.19*gauss(length(delta)*10.));
  c+=lamp*gauss(delta.x*2.9)*(.20*amber*gauss(height*44.)+.34*pearl*gauss(height*250.));
  if(shore>0.){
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
    c=mix(c,min(dawn,vec3(1.,.89,.55)),shore);
    c=mix(c,pearl+vec3(0.,.02,.08),sun);
  }
  if(seconds<9.62){
    float air=beat(.27,2.);
    vec2 p=uv-vec2(.14*sin(seconds*.87),.15);
    vec3 halo=mix(vec3(.11,.52,.44),vec3(.06,.19,.54),beat(4.,8.));
    c+=halo*(.4*gauss(length(p)*2.7)+.09*gauss((p.y+.38*p.x)*6.))*(1.-beat(7.44,9.62));
    c+=(1.-night)*vec3(.018,.104,.098)*(.46+.54*gauss(length(p)*2.1))*(1.-beat(7.44,9.62));
    c=mix(vec3(.361,.263,0.),c,air);
  }
  color=vec4(c,1.);
}`;

export const FOLD_FS=view+NOISE+/* glsl */`
uniform vec4 contacts[3];
in vec3 world,normal;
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
// The contact line belongs to the grid. Older points ride the folds
// and disappear behind the lip when it curls over them.
float inkSegment(vec2 p,vec2 a,vec2 b,float age,float width){
  vec2 segment=b-a;
  float j=clamp(dot(p-a,segment)/max(1.e-8,dot(segment,segment)),0.,1.);
  float taper=1.-(age+j)/6.;
  float d=length(p-mix(a,b,j));
  return taper*gauss(d/(width+.008*taper));
}
float track(vec2 p,float width){
  vec4 a=contacts[0],b=contacts[1],c=contacts[2];
  float hot=max(inkSegment(p,bead,a.xy,0.,width),inkSegment(p,a.xy,a.zw,1.,width));
  hot=max(hot,inkSegment(p,a.zw,b.xy,2.,width));
  hot=max(hot,inkSegment(p,b.xy,b.zw,3.,width));
  hot=max(hot,inkSegment(p,b.zw,c.xy,4.,width));
  return max(hot,inkSegment(p,c.xy,c.zw,5.,width));
}
vec3 enamel(vec3 n,vec3 face){
  vec3 v=normalize(eye-world);
  // The two sides of a crease can exchange orientation while rising.
  // Blend their reflected light, which is independent of the normal's sign.
  vec3 reflection=mix(reflect(-v,n),reflect(-v,face),relief.x);
  float rim=pow(max(0.,1.-mix(abs(dot(n,v)),abs(dot(face,v)),relief.x)),2.);
  float spec=dot(reflection,vec3(.37,.69,-.62));
  float returnLight=dot(reflection,vec3(-.84,.48,.25));
  float soft=.31*gauss((spec-.38)*3.2)+.15*gauss((returnLight-.54)*4.);
  float glint=.42*line(spec-.50,.049)+.53*line(spec-.57,.012)+.26*line(returnLight-.46,.023);
  vec2 p=(uv-.5)*18.;
  float hair=grid(p,.013);
  float major=grid(p*.25,.007);
  float fine=stroke(p.y*4.,.017);
  float axis=min(abs(p.y),abs(p.x));
  float thread=line(axis,.049)+.32*gauss(axis*5.)+.14*gauss(axis*1.4);
  float border=min(.5-abs(uv.y-.5),.5-abs(uv.x-.5));
  float trim=line(border,.0025)+.21*gauss(border*63.);
  float h=world.y+.1;
  float trace=gauss((h-.22)*6.);
  // Gold reaches the inside first, following the opening lip across
  // the very same grid lines that will become the window mullions.
  float heat=uv.x+.36*uv.y-1.53+1.96*beat(10.69,13.71);
  float lightFront=heat+.13*sin(4.*uv.y+5.*uv.x);
  float warmth=smoothstep(-.24,.47,lightFront+.24*h+.11*returnLight);
  vec3 cool=mix(vec3(.061,.36,.88),vec3(.041,1.,.86),smoothstep(-.86,.42,returnLight+rim));
  vec3 light=mix(cool,mix(amber,gold,.50+.41*spec),warmth);
  vec3 hot=mix(vec3(.77,1.,.38),gold,curl);
  vec3 body=ink+blue*(.26+.5*trace+.4*rim);
  body+=light*(soft+.086*trace+.25*rim);
  body+=pearl*(glint*.57+.32*rim*rim);
  float rimLight=gauss(lightFront*6.4);
  float paths=stroke(p.x*3.+.2,.031);
  body+=gold*(.21*rimLight+gauss(lightFront*24.)*.42)*(.42+hair+paths+trim*1.65);
  body+=mix(vec3(.07,.24,.86),amber,warmth)*(.43*soft+.24*rim+.18*paths*gauss(spec*2.1));
  body+=light*(hair*.46+major*.38+fine*.104)*(.71+soft+.65*rim);
  body+=hot*(thread*.72+.83*trim)+pearl*line(axis,.011)*.46;
  if(seconds<9.62){
    float bright=beat(.29,1.61);
    vec2 q=(uv-.5)*2.;
    float d=length(q*vec2(1.31,1.)-vec2(.493-.38*beat(1.04,3.36),.023));
    float radius=d-.52*(seconds-1.14);
    float wave=beat(4.53,6.39)*(1.-beat(7.48,9.72));
    float dial=gauss(radius*6.4)*beat(1.,1.53);
    float gleam=gauss((h-.41)*6.7)*wave;
    float etch=stroke(p.y*4.,.025)+.53*stroke(p.x*4.,.02);
    float ridges=stroke(h*14.+.32*seconds,.051);
    float opal=.5+.5*sin(9.*spec+7.*world.y+1.6*seconds);
    float blueHour=beat(1.15,3.33);
    vec3 citrus=vec3(1.,.79,.092);
    vec3 teal=mix(vec3(.052,.52,.94),vec3(.05,1.,.74),opal);
    vec3 spice=mix(citrus,teal,blueHour);
    vec3 fire=mix(vec3(1.,.34,.086),vec3(.87,1.,.27),opal);
    vec3 film=ink+vec3(.004,.071,.084)+spice*(.39*soft+.09*rim+.13*etch+.14*hair);
    film+=spice*(.21*major+rim*.23+ridges*.14+trim*.51);
    film+=pearl*(.51*glint+.18*rim*rim+gleam*(.14+.21*ridges));
    film+=fire*(.42*line(spec-.44,.014)+.21*line(returnLight-.61,.021)+.19*thread);
    film+=citrus*dial*(.24+.41*ridges+.27*hair)+pearl*.92*line(radius,.009)*beat(.9,1.55);
    film+=teal*gleam*(.47+.41*etch+.69*soft);
    // A caustic races across the moving crest, then its streaks fall
    // apart into finer ripples on the same ruled surface.
    float lateral=dot(world.xz,vec2(.91,.4146));
    float pulse=lateral-(seconds-7.49)*1.72;
    float grazing=gauss((world.y-.37)*3.9)*wave;
    float caustic=13.*world.y+.38*sin(6.1*lateral-1.7*seconds)+.7*returnLight;
    float brush=stroke(caustic,.038)+.56*stroke(caustic*2.01,.026);
    float fleck=stroke(caustic*5.1,.034)*stroke(p.x*6.,.094);
    float flash=gauss(pulse*4.2)*(.63+.37*sin(3.*seconds));
    film+=grazing*(teal*(.19+.49*brush+.43*fleck)+pearl*(.23*brush+.12*etch+.28*rim));
    film+=wave*flash*gauss((world.y-.43)*3.1)*(pearl*(.79+.53*brush)+fire*(.53+.72*fleck));
    // A hot seam travels along the meridians of the turning surface.
    // Differentiate the inside of the fold as it passes through the rim.
    float roll=beat(1.32,6.69);
    float foldLight=sin(3.141593*roll);
    float latitude=length(q*vec2(1.,.83))+.09*sin(9.*q.x+4.*q.y);
    float iso=latitude-1.55+1.9*roll;
    float seam=line(iso,.011)+.42*gauss(iso*14.)+.15*gauss(iso*5.);
    float meridian=stroke(latitude*12.,.051);
    float inner=smoothstep(-.35,.5,iso-.42*returnLight);
    // Daylight fills the underside with a wider turquoise reflection.
    // Both lights fall away with the glass as the wake reaches the shore.
    vec3 iris=mix(mix(vec3(.015,.79,.61),vec3(.40,.25,1.),night),vec3(.03,.84,1.),inner);
    film+=(1.-night)*vec3(.046,.156,.133)*(.41+1.5*soft+.32*rim);
    film+=foldLight*(iris*(.72*rim+.29*meridian+.39*soft+.17*hair)+gold*seam*(.64+.44*etch)+pearl*line(iso,.005));
    vec3 wire=vec3(.361,.263,0.)+vec3(.98,.91,.73)*hair*.81*beat(.43,1.47);
    body=mix(mix(wire,film,bright),body,beat(7.15,9.62));
  }
  // Gold runs around the contact ring and stays in the three creases.
  if(seconds>8.71 && seconds<14.3){
    vec2 q=uv*2.-1.;
    float ring=wakeDistance(q)-1.31*(seconds-8.71);
    float fold=foldLines(q.y);
    float channel=gauss(fold*12.)+.35*gauss(fold*4.);
    float glow=(1.-smoothstep(-.1,.08,ring))*channel;
    float print=beat(8.71,8.95)*(1.-beat(12.48,14.3));
    body+=print*(gold*(.20+.36*hair)*glow
      +(gold*.29+pearl*.38*paths)*gauss(ring*15.)+pearl*.36*line(ring,.008));
  }
  // A last pulse runs out along the grid as the ridge springs back.
  if(seconds>release && seconds<release+.94){
    float age=seconds-release;
    float wave=length((uv*2.-1.-tipUV)*vec2(.76,1.))-age*1.8;
    float spark=beat(release,release+.09)*(1.-beat(release+.25,release+.94));
    body+=spark*(gold*gauss(wave*12.)*(.24+.48*hair)+pearl*.46*gauss(wave*47.));
  }
  // Cast from this point on the actual fold towards the key. The cone
  // grows softer with distance, leaving a tight, dark contact patch.
  vec2 delta=(uv*2.-1.-bead)*vec2(1.53,1.);
  float reach=dot(delta,delta);
  vec2 pitch=fwidth(uv);
  if(reach<.40 && seconds>${rulesEnd} && seconds<${traceEnd}){
    float pen=track(uv*2.-1.,min(.009,max(pitch.x,pitch.y)));
    pen*=beat(${rulesEnd},2.24)*(1.-beat(release-.08,${traceEnd}));
    body=mix(body,vec3(.61,.16,.008),.82*smoothstep(.04,.33,pen));
    body+=pen*(vec3(1.51,1.12,.25)+pearl*(.94*hair+1.06*pen));
  }
  if(reach<.14 && pressure()>0.){
    float along=max(0.,dot(lightRay,toBall));
    float miss=length(toBall-along*lightRay);
    float softEdge=.08+.14*along;
    float shadow=(1.-smoothstep(1.-softEdge,1.+softEdge,miss))*exp(-.045*along*along);
    float d2=max(0.,dot(toBall,toBall)-1.);
    float contact=exp(-.64*d2);
    float load=pressure()*(1.-smoothstep(.063,.14,reach));
    body+=load*amber*(.20+.27*hair)*exp(-.17*d2);
    body=mix(body,ink,load*(1.-(1.-.94*contact)*(1.-.88*shadow)));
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
  vec3 c=enamel(normalize(normal),face);
  if(shore>0.){
    float architecture=smoothstep(.10,.94,relief.y);
    // The vertical framebuffer axes of WebGL and WebGPU are opposite.
    vec3 city=block(dot(face,eye-world)<0.?-face:face);
    // The wire first outlines each raised wall. Window lights overtake
    // these engraved ribs as the sun clears the bank.
    float rib=stroke(uv.x*54.+.2,.038);
    float course=stroke(uv.y*36.,.032);
    float rim=line(relief.z-144.,.42);
    city+=(gold*(.47*rib+.28*course)+pearl*.65*rim)*(1.-beat(13.,14.84));
    c=mix(c,city,architecture*step(48.,relief.z));
    if(relief.z<48.)c=mix(c,ink+blue*.51+amber*.28,river);
  }
  color=vec4(c,1.);
}`;
