import { CITY_COMMON } from './afterimage-city.js';
import { LATENT } from './afterimage-print.js';
import { MATERIAL } from '../afterimage-vault.js';
import { MOUTH, EXIT, IRIS, boreY } from '../afterimage-plan.js';

export const VAULT_VS=CITY_COMMON+/* glsl */`
layout(location=0) in vec3 location3;
layout(location=1) in vec2 st;
layout(location=2) in vec3 material;
out vec3 pos;
out vec2 uv;
flat out vec3 info;
uniform float uRelease;
float bend(float x,float y){
  vec2 p=vec2(floor(x),floor(y));
  vec2 q=fract(vec2(x,y));
  float a=mix(hash(p),hash(p+vec2(1.,0.)),q.x);
  float b=mix(hash(p+vec2(0.,1.)),hash(p+vec2(1.)),q.x);
  return mix(a,b,smoothstep(.26,.74,q.y))-.5;
}
void main(){
  pos=location3;uv=st;info=material;
  if(material.x==${MATERIAL.wire}.){
    float pixel=(pos.z-uEye.z)/(uEye.w*uPixels.y);
    float radius=max(.0001,length(st));
    pos.xy+=st*max(0.,.72*pixel/radius-1.);
    uv.y=.5+.5*st.y/radius;
  }else if(material.x==${MATERIAL.spark}.){
    float k=material.y,branch=material.z;
    float u=st.x,frame=167.*t+17.26*k;
    float v=bend(8.*u,frame)+.48*bend(23.*u,frame+7.)+.26*bend(72.*u,frame+3.);
    float flare=pow(.5+.5*cos(t*194.+k*4.8),3.);
    float on=smoothstep(.602,.632,t)*(1.-smoothstep(.06,.51,uRelease));
    float pixel=(pos.z-uEye.z)/(uEye.w*uPixels.y);
    float lineWidth=max(.023,pixel*(.88+.24*uFocus.z));
    float tip=1.-smoothstep(.06,1.,branch);
    float thickness=on*(.71+.84*flare)*(lineWidth+.013*(1.-u));
    pos.y+=v*(1.-sq(2.*u-1.))+.71*branch*bend(18.*u,frame-3.)+st.y*tip*thickness;
    info.z=flare;
  }
  gl_Position=project(pos);
}
`;

export const VAULT_FS=CITY_COMMON+/* glsl */`
in vec3 pos;
in vec2 uv;
flat in vec3 info;
uniform sampler2D uPrints;
uniform float uRelease;

${LATENT}
out vec4 o;
const float mouth=${MOUTH}.;
const float vaultY=${boreY(EXIT)};
const vec3 soot=vec3(.024,.019,.061);
const vec3 slate=vec3(.18,.184,.342);
const vec3 frost=vec3(.572,.658,.955);
const vec3 copper=vec3(.96,.21,.117);
const vec3 flame=vec3(1.24,.396,.172);

float soft(float d,float w){return 1./(1.+sq(d/w));}
float rect(vec2 p,vec2 size){vec2 d=abs(p)-size;return length(max(d,0.))+min(0.,max(d.x,d.y));}
float line(float d,float w,float px){
  return (1.-smoothstep(max(0.,w-.5*px),w+.5*px,abs(d)))*min(1.,2.*w/max(.0001,px));
}

// Iron pressure door with a faded warning stencil, two service bays and
// a single red inspection seal. Its lower lip meets the canal reflection.
vec3 lock(vec2 p,float px){
  vec2 q=vec2(p.x/4.98,(p.y-3.8)/4.03);
  float r=length(q);
  float a=atan(q.y,q.x);
  float section=4.*a/PI+.5;
  float f=fract(section);
  float edge=hash(vec2(floor(section),.27));
  vec2 v=vec2(abs(p.x),p.y);
  float dry=value(vec2(v.x*2.,v.y*.31));
  float joins=step(.97,fract(.45*p.x+.06*p.y));
  float wall=step(1.33,r);
  float cap=step(.84,sin(a))+.43*step(.68,cos(a));
  vec3 col=soot+slate*(.17+.14*dry+.28*cap+.17*edge);
  col*=1.-.7*joins*wall;
  col+=copper*.23*soft(r-1.16,.22);
  col*=.23+.77*step(.08,min(f,1.-f));
  col+=slate*(.12+.43*cap)*line(r-1.31,.021,.21*px);
  col+=copper*(.23+step(.51,edge)*.51)*line(r-1.066,.018,.22*px);
  float gill=step(.08,abs(q.x))*step(r,1.22)*step(1.11,r);
  col+=flame*.42*step(.55,fract(a*13.4))*gill*step(.64,edge);
  // Hard light wedges above the maintenance bays. A broad matte wall
  // keeps the gate emblem and spill of light legible through canal fog.
  vec2 bay=v-vec2(7.77,5.12);
  float window=rect(bay,vec2(1.11,2.95));
  float hood=rect(bay-vec2(.13,3.38),vec2(1.92,.48));
  vec3 paint=p.x>0.?copper:frost;
  col+=paint*.29*soft(max(0.,window),1.23)*step(.0,hood);
  col*=.13+.87*step(.0,hood);
  if(window<.0){
    float vent=step(.55,fract(bay.y*.86+bay.x*.19));
    float glass=step(.12,abs(bay.x-.32));
    vec2 badge=bay-vec2(.03,.94);
    float stamp=line(length(badge)-.72,.082,px)+step(length(badge),.31);
    col=soot+paint*(.36-.21*dry+.49*vent)*glass;
    if(p.x>0.)col=soot+flame*(.71+.25*dry-.17*vent)*(1.-stamp);
  }
  float flare=soft(p.x+1.21,1.88)*soft(p.y-8.62,.51);
  col+=flame*(.84*flare+line(p.y-8.59,.14,px)*step(abs(p.x+1.21),1.58));
  return col;
}

// Descending into the lock. Intermittent banks of sodium light and
// cold service windows briefly rake the pipes. The mouth loses light
// before the blue draft from the far end picks out the final two ribs.
vec3 tunnel(vec2 px){
  float sector=info.y;
  float z=pos.z-mouth;
  float y=pos.y-3.8+.55*z;
  float side=pos.x<0.?0.:1.;
  float dist=length(pos-uEye.xyz);
  float bay=floor(z*.25);
  float rung=fract(z*.25);
  float lampY=mix(1.73,.38,side)+.23*sin(bay);
  float lampZ=mod(z+side*4.,12.)-2.1;
  float lower=step(y,-2.97);
  float service=soft(y-lampY,1.27)*soft(lampZ,1.83);
  float dust=value(vec2(z*.57+pos.x*.04,y*.93+pos.x));
  float flood=soft(pos.x+1.08,2.34)*soft(mod(z+5.,16.)-6.1,4.2)*step(2.7,y);
  float pulse=soft(pos.z-uEye.z-3.,3.9);
  float exitLight=smoothstep(19.,32.,z);
  vec3 light=mix(frost,copper,side);
  vec3 ink=soot;
  if(info.x==${MATERIAL.lining}.){
    float shell=hash(vec2(bay,sector));
    float ledge=step(.81,uv.x+.126*shell)*step(.5,shell);
    float beam=step(.36,shell+.15*dust)*.24;
    float scrape=smoothstep(.51,.59,dust+.23*rung);
    ink+=slate*(.12+beam+.08*scrape+.25*exitLight+.16*lower);
    ink*=1.-.68*ledge;
    ink+=light*service*(.29+.18*scrape);
    ink+=frost*flood*(.44+.22*scrape);
    float slot=rect(vec2(lampZ,y-lampY),vec2(1.22,.514));
    if(slot<.13){
      float mask=step(.19,abs(lampZ-.28))*step(.13,abs(lampZ+.88));
      ink=soot+light*mask*step(slot,.0)*(.71+.28*dust);
      ink+=light*line(slot,.035,px.x)*.21;
    }
    float wet=soft(abs(pos.x)-1.96,.35)*(.6+.4*dust);
    ink+=lower*wet*(.16+.47*soft(lampZ,2.31))*light;
  }else if(info.x==${MATERIAL.duct}.){
    float edge=step(.5,cos(info.z+sector*1.0472));
    float stripe=step(.86,fract(z*.25));
    ink+=slate*edge*(.22+.35*stripe+.21*dust);
    ink+=light*service*(.17+.53*edge);
  }else{
    float id=mod(info.z,10.);
    float cover=hash(vec2(sector,id));
    float wear=step(.62,cover+.11*dust);
    float inset=step(.29,uv.y)*step(uv.y,.82);
    float upper=step(3.,y);
    float lightBay=step(.24,cover)*step(.63,fract((sector+.4)*.31));
    float beam=step(.6,fract(uv.x*2.+uv.y*.53));
    if(info.z<10.){
      ink+=slate*(.09+.23*wear+.38*step(.82,uv.y));
      ink+=light*(.31*service+.067*cover)*inset;
      ink+=copper*beam*lightBay*inset*(.47+.33*pulse);
      ink+=frost*(.12+.48*upper)*(.21+.53*exitLight)*step(uv.y,.13);
      ink*=.39+.61*step(.08,uv.x);
    }else{
      ink+=slate*(.27+.34*wear+.43*lower);
      ink+=flame*lightBay*step(.27,uv.y)*(.36+.25*pulse);
      ink+=frost*.46*flood;
    }
  }
  // Cold air pours over the low rails, cutting into the darkness like
  // broad swathes of dry pigment. The crest is brightest at the exit.
  float air=1.-exp(-dist*.084);
  float fog=value(vec2(.56*pos.x+.28*z,y*.84-.26*pos.x+.18*z+3.7*t-.09*uTime));
  float low=smoothstep(-.77,1.68,-y+fog-.44);
  vec3 mist=mix(vec3(.157,.151,.304),frost,.16+.27*exitLight+.18*low);
  mist+=light*.32*service;
  ink+=light*service*.15+frost*.1*flood;
  return mix(ink,mist,air*(.3+.21*fog+.29*low+.16*exitLight));
}

// The iron conducts the same cold and warm signals that feed the glass.
// Shoulders look almost black until an impulse reaches them.
vec3 voltage(float x){
  return mix(frost,copper,smoothstep(-5.,5.,x));
}
float surge(float d){
  return soft(d+190.*(t-.681),1.3)+1.44*soft(d-234.*(t-.733),1.9);
}
// Planar pieces of doped glass. Two scanning lines wake each chip from
// the centre out. Only the exposed pattern transfers to the rising print.
vec3 receiver(float id,vec2 px){
  vec2 p=uv*2.-1.;
  vec2 v=abs(p);
  float width=max(.001,px.x+px.y);
  float reach=sat(abs(pos.x-.5*info.z*p.x)*.087);
  float start=id==1.?.708:.668-.018*reach-.007*hash(vec2(id,.21));
  float wake=smoothstep(start-.016,start+.023,t);
  float open=smoothstep(.021,.061,liftAt(id,uRelease));
  vec3 tint=dye(id);
  float edge=max(max(v.x,v.y),v.x+v.y*.696-.61);
  float d=1.-edge;
  float border=line(d-.008,.011,width);
  float gate=abs(p.y)-wake*1.12;
  float led=soft(gate,.04)*sin(wake*PI);
  float seam=line(d-.047,.009,width)*step(.77,max(v.x*v.y,.72*max(v.x,v.y)));
  float corner=step(.81,min(v.x,v.y));
  float glow=surge(.38*length(pos.xy-vec2(0.,vaultY)));
  vec3 socket=vec3(.009,.013,.039)+tint*(.029+.155*soft(d,.094));
  vec3 signal=latentImage(id,vec2(uv.x,1.-uv.y));
  if(id==1.){
    // A burnt-in negative waits behind the aperture. The first read
    // of the mountain erases it from the centre line outwards.
    float polarity=1.-smoothstep(.055,.73,dot(signal,vec3(.28,.55,.17)));
    float latent=smoothstep(${IRIS.reveal},${IRIS.reveal}+.016,t)*(1.-smoothstep(.69,.733,t));
    socket+=vec3(.42,.095,.064)*latent*(.14+.86*polarity);
  }
  vec3 col=mix(socket,signal,(1.-smoothstep(-.013,.032,gate))*(1.-open));
  col+=tint*(led+.035*soft(d,.036)+.72*seam);
  col=mix(col,socket,smoothstep(.987,1.02,edge));
  return col+(tint+.3*corner)*(.2+.44*wake+.34*glow)*(border+.13*soft(d,.021));
}

// The broad matt shields are almost black in silhouette. Two thin
// scraps of painted highlight describe each plane during the surge.
vec3 shielding(vec3 V,vec3 N,vec2 px){
  float id=info.y;
  vec3 ion=voltage(pos.x);
  float hi=max(dot(N,normalize(vec3(-.4,.9,-.58))),0.);
  float plane=.068+.17*step(.355,hi)+.24*step(.77,hi);
  float sink=abs(pos.y-vaultY)-6.;
  float distanceToGap=abs(abs(pos.y-vaultY)-9.45);
  float pulse=surge(abs(pos.x)+distanceToGap*.53);
  float field=soft(distanceToGap,3.51)*soft(pos.x,3.78);
  vec3 col=soot;
  if(id>=5.){
    float lip=step(.5,mod(info.z,2.));
    float edged=step(.51,1.-abs(dot(N,V)));
    if(id==5.)return col+slate*(plane*(.74+field)+.23*edged)+ion*.17*pulse;
    return col+slate*plane*(.32+.24*lip+.38*edged);
  }
  float x=uv.x,y=uv.y;
  float dist=min(y,1.-y);
  float enamel=.51-.34*step(.428,y)+.26*step(.89,y);
  float seam=step(.21,y)*step(y,.83);
  float bevel=step(dist,.145);
  float tag=floor(x*.58);
  float panel=hash(vec2(tag,id));
  float slope=soft(x-sink*.31-(t-.64)*55.,.8);
  col+=slate*plane*(enamel+.21*panel);
  col+=ion*(.17*field+.09*pulse)*seam;
  if(id==1.){
    col*=1.-.78*seam*step(.31,panel);
    col+=ion*(.083+.051*panel+.144*slope)*bevel;
  }else if(id==2.){
    float bar=step(.21,fract(x*.58))*seam*step(.51,panel);
    col+=ion*bar*(.28+.54*slope+.48*pulse);
  }else if(id==3.){
    float live=smoothstep(.656,.733,t);
    col+=ion*(.081+.33*live+.45*pulse)*seam;
    col+=(ion+.34)*(.83*slope+.23*pulse)*line(y-.43,.19,px.y);
  }else if(id==4.){
    float slant=step(.65,fract(1.67*x+.3*y));
    col+=copper*(.41+.35*pulse+.28*field)*slant*seam;
  }else{
    col+=slate*bevel*(.23+.32*field);
  }
  return col;
}

// A fractal displacement with sharp bends at the discharges' junctions.
// The long bends move first, then the finer filaments skip across them.
float zig(float y,float seed){
  float i=floor(y);
  float time=seed+t*151.;
  vec2 w=vec2(i,floor(time));
  float a=mix(hash(w),hash(w+vec2(1.,0.)),fract(y));
  float b=mix(hash(w+vec2(0.,1.)),hash(w+vec2(1.,1.)),fract(y));
  return mix(a,b,smoothstep(.32,.82,fract(time)))-.5;
}
vec3 discharge(vec2 px){
  vec2 p=(uv-.5)*vec2(5.62,6.4);
  float signY=info.y;
  float seed=21.+63.*signY;
  float x=p.x,y=p.y*signY;
  float live=smoothstep(.634,.729,t);
  float charge=.19+.46*live+.083*sin(121.*t)+.39*soft(t-.742,.013);
  vec3 hue=mix(copper,frost,.5+.5*signY);
  vec3 env=mix(hue,copper,.36);
  vec3 col=vec3(.007,.01,.037)+env*.117*soft(x,2.);
  float iron=smoothstep(1.03,1.17,abs(x)+abs(y)*.28);
  float seam=step(.27,fract(abs(y)*1.37));
  col+=env*iron*(.19+.14*seam)*soft(abs(x)+abs(y)*.34-1.37,.25);
  float gap=clamp(1.14-y*y*.209,0.,1.);
  float nozzle=soft(abs(y)-2.1,.39)*soft(x,.52);
  col+=(hue+.15)*nozzle*.81;
  float twist=zig(y*1.43,seed)*.71+.39*zig(y*4.7,seed+7.)
             +.147*zig(y*14.,seed+4.)+.077*zig(y*32.,seed+6.);
  float width=max(.014,px.x*4.9);
  float bolt=abs(x-twist*gap);
  float split=abs(abs(x+.094*twist)-gap*(.7+.47*sin(y*4.31+56.*t)+.48*twist));
  float corona=soft(bolt,.196)+.45*soft(split,.109);
  float flare=soft(bolt,width)*(.033/width)+.61*soft(split,width*.74)*(.019/width);
  float filament=soft(x,.023)*.86;
  float core=soft(length(p*vec2(1.,1.24)),.54);
  float spike=soft(y,.067)*soft(x,1.42);
  float beam=soft(x,.07);
  col+=hue*(.49*corona+.28*soft(x,1.)+.77*core+beam*.6)*charge;
  col+=env*(.19*soft(split,.18)+.51*soft(split,.037));
  col+=env*soft(abs(y)-.86,.047)*soft(x,.72)*.37;
  col+=vec3(1.,.947,.81)*(flare+.76*core+.32*spike+.28*filament)*charge;
  return col;
}

vec3 etch(vec2 plane){
  vec2 p=abs(plane);
  float run=p.x+.48*p.y;
  float k=p.y+.38*clamp(p.x-4.,0.,3.61);
  float route=step(.83,fract(k*1.61));
  return soot+voltage(plane.x)*(.072+.118*route+.56*route*surge(run));
}

vec3 chamber(vec3 V,vec3 N,vec2 px){
  float id=info.y;
  float x=pos.x,y=pos.y-vaultY;
  vec3 rim=mix(slate,frost,smoothstep(1.,15.,y));
  vec3 hot=voltage(x);
  vec3 col=soot;
  float key=max(0.,dot(N,normalize(vec3(-x,20.-y,191.-pos.z))));
  float lit=.18+.48*step(.21,key)+.34*step(.64,key);
  float angle=abs(dot(N,V));
  if(info.x==${MATERIAL.rock}.){
    float layer=value(pos.xz*.38+vec2(y*.051,.027*y));
    float seam=step(.64,layer+.073*id);
    col+=slate*(.11+.19*seam+.16*id)*lit;
    col+=frost*step(.79,key)*pow(1.-angle,3.)*(.32+.18*seam);
    if(info.z==2.)col*=.63+.31*seam;
  }else if(info.x==${MATERIAL.habitat}.){
    vec2 grid=uv*vec2(.91,.81);
    vec2 f=fract(grid);
    float deck=hash(vec2(floor(grid.y),id));
    float room=hash(floor(grid)+id*3.);
    float vent=step(.29,f.x)*step(.25,f.y)*step(f.y,.74);
    float cut=step(.61,room+.07*deck);
    float vacant=step(.7,deck);
    float frame=step(.9,f.y);
    vec3 lamp=mix(frost,copper,step(.38,deck));
    col+=slate*(.14+.31*lit+.17*frame);
    col+=lamp*vent*cut*vacant*(.41+.47*room);
    col*=1.-.8*step(.77,f.y);
    col+=lamp*step(uv.x,.14)*.18;
  }else if(info.x==${MATERIAL.wire}.){
    float race=soft(info.z-1.+(t-.56)*8.,.12);
    col+=rim*(.026+.17*step(.79,uv.y));
    col+=hot*id*(.24+.84*race+.18*step(.67,uv.y));
  }else if(info.x==${MATERIAL.gantry}.){
    float edge=step(uv.y,.137)+step(uv.x,.099);
    float lamp=max(step(.14,id)*step(id,1.1),step(2.8,id));
    col+=slate*(.04+.27*lit+.18*edge);
    col+=copper*lamp*step(uv.y,.19)*.34;
    col*=.52+.48*step(.35,info.z);
  }else if(info.x==${MATERIAL.signal}.){
    float shade=step(.63,fract(uv.y*1.8+.29*uv.x));
    float flicker=.96-.26*step(1.8,id)*soft(sin(t*47.+pos.z*1.36),.27);
    float mark=0.;
    // The same iris stamp as the pressure door, black on red glass.
    if(id==2.&&info.z==0.){
      vec2 signUV=uv-vec2(.29,2.88);
      float r=length(signUV);
      mark=max(line(r-.19,.04,px.y),step(r,.077));
      float slash=step(.62,fract((uv.y+.71*uv.x)*2.26));
      mark+=slash*step(.057,uv.x)*step(uv.x,.523)*step(uv.y,1.56);
    }
    col+=flame*(.92+.26*shade)*flicker*(1.-.81*mark);
  }else if(info.x==${MATERIAL.armor}.){
    col=shielding(V,N,px);
  }else if(info.x==${MATERIAL.spark}.){
    col=hot*(.74+.43*info.z)+vec3(.38,.31,.29)*(1.-sq(uv.y));
  }else if(info.x==${MATERIAL.plasma}.){
    col=discharge(px);
  }else if(info.x==${MATERIAL.substrate}.){
    col=etch(vec2(x,y));
  }else if(info.x==${MATERIAL.display}.){
    col=receiver(id,px);
  }else{
    col+=rim*(.058+.147*lit+.21*step(uv.x,.17));
    col+=hot*.22*step(uv.y,.11);
  }

  // Layer cold paint and diffuse light through the chasm. The nearer
  // banks of vapour cross the gantries at a different speed than the
  // shaft in the distance. A single moving edge rakes the upper fog.
  float dist=length(uEye.xyz-pos);
  float sky=smoothstep(-.44,.46,-V.y);
  float reach=24.*(1.-exp(-dist*.034));
  vec3 air=uEye.xyz-reach*V;
  float drift=uTime*.047+t*7.;
  vec2 p=vec2(air.x*.137+air.z*.147,air.y*.35-air.x*.064);
  float fold=value(p*.43-.26*drift);
  float veil=value(p+fold*1.27-vec2(drift,.093*drift));
  float steam=value(p*2.91+.51*veil);
  float gust=smoothstep(.22,.79,veil*.51+steam*.23+fold*.26);
  float cone=air.x-.32*air.y-3.71-2.3*sin(t*32.);
  float shaft=.53*soft(cone,4.7)+.47*smoothstep(2.1,2.4,3.8-abs(cone)+fold);
  float wave=.081*soft(t-.605,.023)+.12*soft(t-.725,.013);
  float light=soft(V.x-.29*V.y-.21,.51);
  vec3 mist=mix(vec3(.136,.116,.258),vec3(.262,.303,.507),sky);
  mist+=frost*(.16+.27*gust+light*(.18+.36*shaft+wave))*(.63+.41*sky);
  mist+=copper*.29*soft(V.x+.18*V.y+.49,.24)*soft(V.y-.08,.32);
  mist*=.69+.28*gust;
  float fog=1.-exp(-(.028+.019*gust)*dist);
  if(info.x==${MATERIAL.rock}.&&info.z==2.)fog*=.42;
  if(info.x==${MATERIAL.wire}.||info.x==${MATERIAL.gantry}.)fog*=.47;
  bool device=info.x>=${MATERIAL.armor}.&&info.x<=${MATERIAL.spark}.;
  if(device)fog*=.42-.39*uFocus.w;
  // Keep foreground tenements in silhouette as the camera rises
  // through the warmer fug hanging above the loading docks.
  if(info.x==${MATERIAL.habitat}.||info.x==${MATERIAL.steel}.){
    fog*=.46+.54*smoothstep(13.,48.,dist);
    col+=copper*.13*soft(abs(x)-10.1,2.5)*soft(y+.13,2.5);
  }
  // Lamps stay legible in the fog beyond the suspension cables.
  if(info.x==${MATERIAL.signal}.)fog*=.31;
  float pool=smoothstep(9.,32.,-y+6.*gust)*smoothstep(7.,23.,dist);
  mist=mix(mist,vec3(.1,.096,.193)+vec3(.18,.21,.31)*gust,pool);
  fog=mix(fog,.984,pool);
  return mix(col,mist,fog);
}
void main(){
  vec3 V=normalize(uEye.xyz-pos);
  vec3 N=normalize(cross(dFdx(pos),dFdy(pos)));
  vec2 px=max(fwidth(uv),vec2(.0001));
  float z=length(pos-uEye.xyz);
  // At a grazing angle only the slice inside the lock is below ground.
  if(uEye.z<mouth && pos.z>120. &&
    abs(uEye.y+(pos.y-uEye.y)*(mouth-uEye.z)/(pos.z-uEye.z))>9.)discard;

  vec3 col;
  float reflectWater=0.;
  if(info.x==${MATERIAL.gate}.){
    vec2 p=pos.xy;
    reflectWater=step(p.y,0.);
    p.y=abs(p.y);
    if(p.y>10.)discard;
    col=lock(p,max(.002,fwidth(p.x)));
    if(reflectWater>.5 && length(vec2(p.x/4.98,(p.y-3.8)/4.03))<.99)col=coal;
  }else if(info.x<=${MATERIAL.rib}.||info.x==${MATERIAL.duct}.){
    col=tunnel(px);
  }else{
    col=chamber(V,N,px);
  }
  if(uEye.z<mouth){
    float reach=min(z,(mouth-uEye.z)/max(.15,-V.z));
    col=streetAir(col,uEye.xyz-reach*V,V,reach);
  }
  o=vec4(col,reflectWater);
}
`;
