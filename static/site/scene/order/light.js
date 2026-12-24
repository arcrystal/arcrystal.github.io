import { RIDGES, DUNES } from '../glsl/ink.js';
import { BED } from './passage.js';

// Shared lens, water and scattering. All geometry (including the sediment)
// goes through this lens. No effect time is integrated in the render loop.
export const vs = `#version 300 es
precision highp float;
uniform vec3 eye, right, up, fwd;
uniform vec4 lens;
uniform float t;
layout(location=0) in vec3 a;
layout(location=1) in vec3 n;
layout(location=2) in vec4 center;
layout(location=3) in vec4 angles;
layout(location=4) in vec4 data;
layout(location=5) in vec4 extra;
out float range;
out float windowLight;
vec4 project(vec3 p){
  vec3 delta=p-eye;
  range=dot(fwd,delta);
  // Project the rippling window down through the volume along the key
  // light. A fold, its strand and the forming body cross the same light.
  vec2 pane=p.xz+vec2(.65,-.54)*p.y;
  float wave=sin(1.18*pane.x+.51*pane.y+.42*t);
  windowLight=.5+.5*sin(.72*pane.x-1.16*pane.y+.68*wave-.74*t);
  return vec4(vec2(dot(right,delta),dot(up,delta))*lens.xy+lens.zw*range,
              1.001*range-.055,range);
}
mat2 rot(float x){float c=cos(x),s=sin(x);return mat2(c,s,-s,c);}
vec3 turn(vec3 p){
  p.yz=rot(angles.x)*p.yz;
  p.xz=rot(-angles.y)*p.xz;
  p.xy=rot(angles.z)*p.xy;
  return p;
}
float sat(float x){return clamp(x,0.,1.);}
`;

// Each twisted layer flows from the same source lobe to the wet contour.
const feeder = `
vec3 intake(float u, float phase, float seed){
  float wave=sin(3.141593*u);
  float az=phase+seed+u*6.-t*2.1;
  vec3 spin=vec3(cos(az),sin(az),sin(az*2.));
  vec3 p=mix(extra.xyz,center.xyz,u);
  vec3 bend=vec3(.09*sin(4.*u+t),.18*cos(3.*u+seed),.22);
  return p+center.w*wave*turn(bend+.087*spin);
}
`;

export const fs = `#version 300 es
precision highp float;
uniform vec3 eye, right, up, fwd;
uniform vec4 lens;
uniform vec2 res;
uniform float strike;
uniform float t,uNight;
uniform sampler2D grain;
in float range;
in float windowLight;
out vec4 outColor;
float noise(vec2 p){return texture(grain,p/256.).r;}
float fb(vec2 p){
  mat2 m=mat2(1.6,-1.2,1.2,1.6);
  return .53*noise(p)+.265*noise(m*p)+.132*noise(m*m*p)+.066*noise(m*m*m*p);
}
float hash(vec2 p){
  return fract(52.982*fract(.06711056*p.x+.00583715*p.y));
}
vec3 water(vec2 uv) {
  vec2 q=(uv-vec2(.56+.15*sin(.6*t),.96))*vec2(1.,.82);
  // Wisteria in the deep water, with the blue still clearest above.
  vec3 deep=mix(vec3(.155,.166,.358),vec3(.061,.064,.175),uNight);
  vec3 shallow=mix(vec3(.517,.584,.832),vec3(.192,.206,.413),uNight);
  vec3 blue=mix(deep,shallow,smoothstep(-.26,1.07,uv.y));
  vec3 source=mix(vec3(.856,.86,.995),vec3(.555,.587,.889),uNight);
  return mix(blue,source,mix(.69,.82,uNight)*exp(-mix(3.6,9.2,uNight)*dot(q,q)));
}
vec3 fog(vec3 c, float d){
  float density=mix(.132,.038,smoothstep(-9.,-2.72,t-strike));
  density*=1.-smoothstep(-4.72,-.32,t-strike);
  float x=max(d-.85,0.)*density;
  return mix(c,water(gl_FragCoord.xy/res),1.-exp(-x*(.77+.32*x)));
}
`;

export const skyV = vs+`
out vec2 uv;
void main(){
  range=0.;
  uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
  gl_Position=vec4(uv*2.-1.,.9999,1.);
}`;
export const skyF = fs+DUNES+`
in vec2 uv;
uniform vec2 sheetSize;
uniform float boardGap;
uniform vec3 carbonLight,ivoryShade;
float pool(vec2 uv,vec3 center){
  vec2 q=(uv-center.xy)*vec2(res.x/res.y,1.);
  return center.z*exp(-3.75*dot(q,q));
}
void main(){
  vec2 p=uv;
  vec2 dir=(p*2.-1.-lens.zw)/lens.xy;
  vec3 ray=fwd+right*dir.x+up*dir.y;
  // A shaft of skylight leans across the channel. The eye sweeps
  // across its axis on the climb, and looks into shade on the dive.
  float dive=1.-smoothstep(2.62,4.16,t);
  float turn=(1.-dive)*(1.-smoothstep(10.88,13.23,t));
  vec3 sight=normalize(ray);
  float slope=((p.x-.54)*res.x/res.y-.34)/(1.68-p.y)+.1*fwd.x;
  float side=.91*ray.x+.41*ray.z;
  slope=mix(slope,(side-.19+.04*eye.x)/(1.73-.81*sight.y),.78*turn);
  float f=fb(vec2(15.*slope,.38*t+.34*p.y));
  float shafts=pow(f,3.)+.12*noise(vec2(120.*slope,t*.51));
  float haze=fb(vec2(4.,7.)*p+vec2(.4*eye.x+.09*eye.z,t*.22));
  // A broad warm source in daylight, narrower slits of silver at night.
  vec3 rayColor=mix(vec3(.98,.94,.88),vec3(.72,.77,1.),uNight);
  shafts=mix(shafts,shafts*(.44+1.2*shafts),uNight);
  vec3 c=water(p)+rayColor*((shafts-.12)*(.059+.191*p.y)+.072*(haze-.5));
  float glow=dot(sight,normalize(vec3(.65,1.,-.85)));
  // A second, oblique window backlights the descending carbon cap.
  // Its projection slips past the lens as the dive becomes a bank.
  float inlet=1.-smoothstep(.04,.36,abs(slope+.35));
  c+=uNight*rayColor*inlet*dive*(.12+.14*shafts)*(1.-.64*p.y);
  c*=1.+turn*(.17*sight.y-.095);
  c+=turn*rayColor*(.105+.28*shafts)*smoothstep(.57,1.,glow);
  // The pale window is behind the carbon. The opposite side of the
  // channel is shaded, leaving space for the fine edges of the ivory.
  float light=pool(p,carbonLight);
  float shade=pool(p,ivoryShade);
  c=mix(c,mix(vec3(.23,.23,.48),vec3(.093,.104,.265),uNight),.84*shade);
  c=mix(c,mix(vec3(.849,.85,1.),vec3(.689,.719,.986),uNight),.83*light);
  // The underside of the rippling surface, sliding overhead as we bank.
  float ceiling=smoothstep(.24,.68,sight.y)*(1.-smoothstep(10.7,12.3,t));
  if(ceiling>0.){
    vec2 pane=eye.xz+ray.xz*((6.4-eye.y)/ray.y);
    vec2 wave=vec2(pane.x+.21*t,.56*pane.y-.16*t);
    float swell=fb(wave);
    float crest=fb(2.7*wave+vec2(.6,2.4)*swell);
    float line=abs(crest-.52+.27*(swell-.5));
    c+=ceiling*rayColor*(.23*(crest-.42)+.086*(1.-smoothstep(.0,.12,line)));
  }
  // The bottom of the gallery shows through the shallow, rising tray.
  // The room is gone when the first film reaches the water.
  float submerged=smoothstep(.08,1.22,t);
  vec3 tray=mix(vec3(.91,.612,.56),vec3(.12,.056,.079),uNight);
  c=mix(tray,c,smoothstep(.6,2.24,t));
  float d=t-strike;
  float floorLight=smoothstep(-6.16,-.82,d);
  float dry=0.;
  if(floorLight>0.){
    float harden=smoothstep(-1.56,0.,d);
    vec2 v=(eye+ray*((eye.y+mix(1.4,${BED.depth},harden))/max(.05,-ray.y))).xz;
    vec2 outside=v-clamp(v,vec2(-${BED.half}),vec2(${BED.half}));
    float dist=length(outside);
    float driver=fb(v*.93)-.5;
    float age=d-dist/(${BED.speed}+${BED.spread}*dist);
    age+=.071*driver*smoothstep(0.,2.,dist)*smoothstep(0.,.1,d);
    // The rounded pressure front lifts the old bed and combs its grains
    // outwards. A darker return wave follows in the trough.
    float shock=smoothstep(0.,.065,d);
    float u=age*16.;
    float roll=exp(-u*u)*shock;
    float wake=exp(-.59*(u-1.93)*(u-1.93))*shock;
    float undertow=exp(-.43*(u-3.6)*(u-3.6))*shock;
    vec2 drift=outside/max(.01,dist);
    v-=drift*(.76*roll-.28*wake+.13*undertow);
    // Resolve the fine grains against the paper when a distant cell
    // is smaller than a pixel. Otherwise the far side shimmers on tilt.
    vec2 sheet=vec2(p.x,1.-p.y);
    float fleck=sandGrain(sheet*sheetSize);
    vec2 pixel=fwidth(v*58.);
    float grainY=mix(hash(floor(v*58.))-.5,fleck,smoothstep(.43,1.,max(pixel.x,pixel.y)));
    float flutes=2.63*v.y+5.6*fb(.25*v)+.26*v.x+1.13*sin(v.x*.46);
    float ripples=sin(flutes)+.26*sin(2.02*flutes-.45);
    // Only the ridges still see the window. Between them the sand already
    // reflects the same sky that will light the four dune faces.
    float rippled=1.-.63*smoothstep(6.,19.,dist);
    float grazing=fb(v*.57)+.106*ripples*rippled;
    float crest=smoothstep(.16,.84,grazing);
    vec3 low=mix(vec3(.714,.69,.812),vec3(.116,.094,.221),uNight);
    vec3 high=mix(vec3(.964,.916,.857),vec3(.353,.312,.493),uNight);
    vec3 sand=mix(low,high,crest)+.089*grainY;
    // A raking highlight moves over the crest. A cooler face rises
    // behind it, and the reflected light returns through thinning silt.
    float lip=exp(-5.8*(u+.12)*(u+.12))*shock;
    sand+=rayColor*(roll*(.065-.27*u+.3*driver)+lip*.19+.103*undertow);
    sand-=wake*(.232+.17*driver)*(1.-.44*uNight);
    if(d>0.){
      // The pressure front bends the first wet ridge. Draw its lip out
      // from the foot of the wave before the returning sand closes over it.
      vec2 wet=sheet-(.026*roll+.042*wake-.008*undertow)*drift;
      vec3 hills=sandPrint(wet,sheetSize.x/sheetSize.y,age,fleck,fb(wet*vec2(8.,10.))-.47);
      dry=smoothstep(.035,.352,age+.023*driver);
      sand=mix(sand,hills,dry);
    }
    float contact=1.-clamp(boardGap/.85,0.,1.);
    sand*=1.-exp(-dist*dist*mix(.32,3.45,contact))*mix(.5,.62,contact)*(1.-.48*dry);
    c=mix(c,sand,floorLight*mix(.53+.47*smoothstep(-.5,.97,-ray.y),1.,dry));
  }
  c*=1.-.34*dot(p-.5,p-.5)*(1.-dry);
  outColor=vec4((c+(hash(gl_FragCoord.xy)-.5)*.032)*submerged,submerged);
}`;

// Each billow has its own curved skin, flow coordinates and depth. The
// density, scattered light and diffuse channels are generated by wash.cpp.
export const washV = vs+RIDGES+feeder+`
out vec4 tex;
out vec4 info;
void main(){
  vec2 uv=a.xy;
  float z=angles.w;
  // extra.w marks a feed below zero, a free roll at 1, a moving fold
  // at 1.5 and a weighted pull on an existing bank above 2.
  if(extra.w<0.){
    // Layers of the same curved volume. The outer edge rides over the
    // denser middle, then both are pulled into the growing piece.
    float u=uv.x, v=uv.y-.5, layer=-extra.w-1.;
    float az=.81*layer+z+4.7*u-1.46*t;
    vec3 spine=intake(u,layer*.89,z);
    vec3 across=turn(vec3(cos(az),sin(az),.46*sin(az+u*4.)));
    vec3 roll=turn(vec3(-sin(az),cos(az),.6*cos(az)));
    float wave=sin(u*3.141593);
    float width=(1.-u*.52)*center.w;
    float twist=.013*sin(az*3.+u*7.)+.18*wave*sin(az);
    vec3 p=spine+width*(across*v+roll*(twist+(.04-.61*v*v)));
    gl_Position=project(p);
    tex=vec4(uv,z+layer,extra.w);info=data;
    return;
  }
  if(extra.w==1.5){
    // The inlet is a chain of moving volumes. Give each fold a rolling
    // edge and a narrowing head, stretched along the local flow.
    float u=uv.x-.5, v=uv.y-.5, phase=angles.y;
    vec3 along=normalize(extra.xyz+.0001*right);
    vec3 side=normalize(cross(along,fwd)+.013*up);
    vec3 normal=cross(along,side);
    // A tipped fold still has thickness in projection. Avoid a knife
    // edge as its tangent turns parallel to the viewing direction.
    along=normalize(along+.52*cross(fwd,side));
    float curl=angles.x+phase*4.2+3.4*u;
    float r=center.w*(1.-.61*u);
    vec3 p=center.xyz+angles.z*u*along;
    p+=r*(side*(v*1.03+.084*sin(curl))+
          normal*(.16*cos(curl)-.31*v*v+.28*v*sin(curl)));
    gl_Position=project(p);
    tex=vec4(uv,z,1.5);info=data;
    return;
  }
  bool gathering=extra.w>2.;
  float draw=gathering ? 0. : extra.x;
  vec2 q=rot(angles.x+.63*draw)*((uv-.5)*center.w*vec2(1.+.51*draw,-angles.y));
  float curl=sin(uv.x*5.+z+t*.67)*sin(uv.y*4.-t*.54);
  float scale=sin(uv.x*3.14)*sin(uv.y*3.14);
  q+=scale*vec2(curl,sin(uv.y*5.+t+z))*.065*center.w;
  vec3 p=center.xyz+right*q.x+up*q.y+fwd*center.w*scale*(.055*curl+.052*angles.z);
  if(gathering){
    vec3 toSink=extra.xyz-p;
    float pull=(extra.w-2.)*(1.-smoothstep(.2,14.,dot(toSink,toSink)));
    p+=.53*pull*toSink;
    p.xz+=vec2(-toSink.z,toSink.x)*(.29*pull);
  }else if(extra.w>0.){
    // A tumbling world-space roll. The nearer lip crosses its hollow as
    // the eye goes over the rook and down the channel.
    float yaw=.93+.76*sin(.93*t+z);
    vec3 across=vec3(cos(yaw),0.,-sin(yaw));
    vec3 vertical=vec3(-.40*sin(yaw),.9165,-.40*cos(yaw));
    float bend=.88*dot(q,q)/center.w + center.w*scale*(.063*curl-.16);
    p=center.xyz + across*q.x + vertical*q.y + cross(across,vertical)*bend;
  }
  gl_Position=project(p);
  if(draw>0.){
    // The whole skin rolls over and cinches onto the moving slip face.
    // Keep its original depth so the board still occludes passing mist.
    vec2 screen=.5+.5*gl_Position.xy/gl_Position.w;
    float aspect=lens.y/lens.x;
    float x=.5+.5*(dot(center.xyz-eye,right)*lens.x/dot(center.xyz-eye,fwd)+lens.z);
    float bank=rollingCrest(screen.x,int(extra.y),aspect,extra.z);
    float root=rollingCrest(x,int(extra.y),aspect,extra.z);
    // Stretch the shoulders of the fold along the new ridge before
    // the low point catches up. Keep some grit on the descending face.
    float bend=sin(draw*3.141593)*(1.-draw);
    float tail=.003-q.y/center.w*(.032+.019*scale);
    float sheet=mix(1.-screen.y,bank+tail,draw)+.72*bend*(bank-root);
    gl_Position.y=(1.-2.*sheet)*gl_Position.w;
  }
  tex=vec4(uv,z,gathering ? 0. : extra.w); info=data;
  if(gathering){
    float gap=length(extra.xyz-p);
    info.y*=1.-(extra.w-2.)*(1.-smoothstep(.25,2.5,gap))*.95;
  }
}`;

export const washF = fs+`
in vec4 tex;
in vec4 info;
uniform sampler2D wash;
void main(){
  vec2 p=tex.xy;
  float s=tex.z;
  vec2 v=vec2( .06*t+.13*s, .24*t-.75*s);
  vec2 flow=vec2(fb(p*6.+v),fb(5.*p.yx+v*.68))-.5;
  float rad=length(p-.5);
  vec2 q=p+flow*.105+vec2(p.y-.5,.5-p.x)*.19*sin(rad*13.-t*.95+s);
  if(tex.w==1.){
    // The inside of the roll turns further than the outside. Advect the
    // existing wash, retaining gaps and wispy edges in its density field.
    vec2 pivot=vec2(.42,.47)+flow*.08;
    float a=(1.21+.74*cos(t*1.17+.69*s))*exp(-16.*dot(p-pivot,p-pivot));
    float c=cos(a), b=sin(a);
    q=pivot+mat2(c,b,-b,c)*(q-pivot);
  }
  if(tex.w<0.){
    // Stretch stratified wisps along the inflow. The crests overtake
    // one another while keeping the edge of the skin open to water.
    q.x=.5+.44*sin(3.*p.x-2.85*t+s+flow.x*.9);
    q.y=p.y+flow.y*.18+.036*cos(9.*p.x-t*3.+s);
  }
  vec2 atlas=vec2(mod(info.z,2.),floor(info.z/2.));
  vec3 d=texture(wash,.5*(clamp(q,.002,.998)+atlas)).rgb;
  float soft=info.w;
  float D=mix(d.r,d.b,soft);
  float opacity=(1.-exp(-3.6*D))*info.y*smoothstep(.18,.98,range);
  if(tex.w<0.){
    float seal=smoothstep(.0,.28,p.x)*(1.-smoothstep(.81,.995,p.x));
    float lip=1.-smoothstep(.15,.49,abs(p.y-.5+flow.y*.16));
    opacity=info.y*seal*lip*(.46+.77*D);
  }
  if(tex.w==1.5){
    float rim=smoothstep(0.,.19,p.x)*(1.-smoothstep(.8,1.,p.x));
    opacity*=rim*(1.-smoothstep(.23,.5,abs(p.y-.5)))*1.18;
  }
  if(tex.w==1.)opacity*=(1.-smoothstep(.4,.5,rad))*(.59+.56*d.r+.16*d.g);
  // Leave a little skylight behind the dark navigation as the wave passes.
  opacity*=1.-.67*smoothstep(.84,.97,gl_FragCoord.y/res.y)*smoothstep(-1.1,.1,t-strike);
  if(opacity<.005) discard;
  // Scattered light passes through the thin edges of a rolling fold.
  // Its dense interior keeps the same pigment as the piece it feeds.
  float shine=.61*d.g+.39*d.b+.16*flow.x;
  float light=mix(windowLight,windowLight*windowLight*windowLight,uNight);
  vec3 milk=mix(vec3(.52,.604,.768),vec3(.267,.3,.466),uNight)
    +shine*mix(vec3(.511,.389,.27),vec3(.72,.705,.604),uNight)
    +light*mix(vec3(.118,.086,.048),vec3(.177,.182,.193),uNight);
  // Let the nearest ivory keep its white point as it passes pale mist.
  milk*=1.-.1*(1.-uNight)*smoothstep(1.9,4.8,range);
  vec3 coal=mix(vec3(.027,.024,.064),vec3(.219,.245,.378),pow(1.-d.b,2.)*(.27+d.g));
  float lip=(1.-d.r)*d.g*(.23+.77*light);
  if(tex.w==1.){
    // Light travels farther through the curled inner lip than through
    // the dense back. Follow its own advected density as the view turns.
    lip+=d.g*smoothstep(.02,.26,rad)*(1.-smoothstep(.28,.82,d.r));
  }
  coal+=mix(vec3(.25,.38,.49),vec3(.51,.66,.88),uNight)*lip;
  milk=mix(milk,vec3(.77,.8,.995)+.24*shine,.4*(1.-smoothstep(-5.,-2.,t-strike)));
  vec3 rgb=mix(milk,coal,info.x);
  float value=dot(rgb,vec3(.28,.59,.13));
  vec3 silt=value*mix(vec3(.998,.966,1.),vec3(.68,.685,.92),uNight);
  rgb=mix(rgb,silt,smoothstep(-3.1,-.35,t-strike));
  outColor=vec4(fog(rgb,range),opacity);
}`;

export const sprayV = vs+`
uniform float height, strike;
out vec2 mote;
void main(){
  if(t>=strike){
    // A little grit separates from the wave and falls back under gravity.
    // a.xy is on the rail, n.xy points out from it. The seeds set the
    // launch time, height, reach and colour without a particle simulation.
    float seed=fract(67.3*a.z+91.7*n.z);
    float flight=.19+.64*a.z;
    float q=clamp((t-strike-.14*seed*seed)/flight,0.,1.);
    float r=q*(1.22-.22*q)*flight*${BED.speed}*(.57+.51*n.z)/(1.-${BED.spread}*flight);
    vec2 v=a.xy+n.xy*r;
    float y=q*(1.-q)*flight*flight*(2.+7.*seed)-${BED.depth};
    gl_Position=project(vec3(v.x,y,v.y));
    gl_PointSize=clamp(height*(.024+.043*n.z*n.z)/max(.1,range),1.,4.);
    float alpha=smoothstep(0.,.08,q)*(1.-smoothstep(.67,1.,q));
    mote=vec2(alpha,step(.56,fract(73.21*seed)));
    return;
  }
  float k=a.x*57.+a.y*21.;
  vec3 p=a+vec3(.25*sin(t*.78+k),.27*sin(t*.68+k)+t*.065,.22*cos(k+t));
  gl_Position=project(p);
  gl_PointSize=clamp(n.x*height/max(.15,range),1.,52.);
  mote=vec2(smoothstep(.13,.85,range)*(1.-smoothstep(4.,12.,range)),n.y);
}`;
export const sprayF = fs+`
in vec2 mote;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float a=1.-smoothstep(.1,1.,length(p));
  if(t>=strike) outColor=vec4(vec3(mix(.125,1.,mote.y)),a*mote.x*.73);
  else outColor=vec4(mix(vec3(.035,.08,.106),vec3(1.,.962,.845),mote.y),
      a*mote.x*.65*(1.-smoothstep(-5.89,-2.72,t-strike)));
}`;
