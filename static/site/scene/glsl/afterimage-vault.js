import { CITY_COMMON } from './afterimage-city.js';
import { LATENT } from './afterimage-print.js';
import { MATERIAL } from '../afterimage-vault.js';
import { MOUTH, EXIT, boreY } from '../afterimage-plan.js';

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
  if(material.x==${MATERIAL.spark}.){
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
const vec3 amber=vec3(1.,.395,.092);
const vec3 gas=vec3(.24,.94,.84);

float soft(float d,float w){return 1./(1.+sq(d/w));}
float rect(vec2 p,vec2 size){vec2 d=abs(p)-size;return length(max(d,0.))+min(0.,max(d.x,d.y));}
float line(float d,float w,float px){
  return (1.-smoothstep(max(0.,w-.5*px),w+.5*px,abs(d)))*min(1.,2.*w/max(.0001,px));
}

// The first ring is a pressure door in the canal wall. Its lower lip
// meets the water, with the same reflection mask as the raised railway.
vec3 lock(vec2 p,float px){
  vec2 q=vec2(p.x/4.98,(p.y-3.8)/4.03);
  float r=length(q);
  float a=atan(q.y,q.x);
  float sector=fract(a*5.093);
  vec2 v=vec2(abs(p.x),p.y);
  float panels=hash(floor(p*vec2(.8,.36)));
  float groove=abs(fract((v.y+.51*v.x)*2.)-.5);
  float f=soft(r-1.09,.25);
  vec3 color=mix(ice,rose,smoothstep(-5.,5.,p.x));
  vec3 col=vec3(.013,.028,.055)+.09*color*panels;
  col+=color*(.064*line(groove,.056,px)+.18*f);
  col*=.51+.49*smoothstep(0.,.05,abs(fract(v.x*.8)-.5));
  float gap=smoothstep(.055,.08,min(sector,1.-sector));
  float tick=line(sector-.5,.18,px)*line(r-1.198,.041,px*.19);
  col+=amber*(.94*line(r-1.11,.021,.21*px)*gap+.117*f+tick*.6);
  col+=color*(line(r-1.02,.012,.22*px)+.55*line(r-1.3,.016,.21*px));
  float bank=rect(v-vec2(6.91,4.33),vec2(.483,3.59));
  col+=color*(.44*soft(bank,.05)+.068*soft(bank,.57));
  float chevron=fract(.74*v.y-.41*abs(v.x-6.91)-t*7.);
  if(bank<0.)col=vec3(.022,.026,.056)+amber*line(chevron-.5,.087,px);
  float cap=abs(p.y-9.78);
  col+=color*(line(cap,.047,px)+.31*line(cap-.23,.025,px));
  float symbol=abs(v.y-8.84-.51*v.x);
  col+=amber*line(symbol,.105,px)*(1.-smoothstep(1.02,1.2,v.x));
  return col;
}

vec3 tunnel(vec2 px){
  float n=info.y;
  float side=smoothstep(-1.,1.,pos.x);
  vec3 flux=mix(ice,rose,side);
  float z=pos.z-mouth;
  float pulse=soft(z-(uEye.z-mouth)-5.,5.);
  float rail=abs(abs(pos.x)-3.73);
  vec3 col=vec3(.009,.011,.033);
  vec2 d=min(uv,1.-uv);
  if(info.x==${MATERIAL.lining}.){
    float shell=hash(vec2(floor(uv.y*.5),n));
    float seam=line(d.x,.023,px.x);
    float slit=abs(fract(uv.y*.5)-.5);
    float panel=1.-line(slit,.041,.5*px.y);
    float race=pow(max(0.,1.-3.*abs(fract(uv.y*.08-t*10.)-.5)),3.);
    float vent=line(d.x-.21,.023,px.x)*line(fract(uv.y*5.)-.5,.32,px.y*5.);
    float lamp=line(rail,.084,max(.01,px.x));
    float shine=soft(rail,.43);
    col+=flux*(.043+panel*(.113*shell+.15*seam)+.37*vent);
    col+=flux*(lamp*(1.07+race)+shine*(.18+.17*pulse));
    col+=vec3(.74,.66,.9)*lamp*race;
    // Long wet tracks pick up the bank of light on the opposite wall.
    float floorLamp=soft(abs(pos.x)-2.04,.12)*step(pos.y,3.8-.55*z);
    col+=mix(rose,ice,side)*floorLamp*(.41+.48*shell);
  }else{
    float id=mod(info.z,10.);
    vec3 lamp=mix(amber,gas,smoothstep(3.,7.,id));
    float on=step(1.,mod(n+1.,4.));
    float travel=sat(1.-abs(id-((uEye.z-76.)*.25))*.37);
    if(info.z<10.){
      float cut=line(d.x,.04,px.x);
      float rim=line(uv.y-.176,.085,px.y);
      float check=step(.46,fract((uv.x+uv.y*.13)*5.));
      col+=flux*(.058+.071*check+.23*cut);
      col+=lamp*(.62+.76*travel)*(rim*(.18+.82*on)+.12*soft(uv.y-.19,.4));
      col+=(flux+.11)*line(uv.y-.86,.035,px.y);
    }else{
      col+=flux*(.053+.13*line(uv.y-.72,.04,px.y));
      col+=lamp*line(d.x,.19,px.x)*on*(.39+.63*travel);
    }
  }
  col+=flux*(.11+.12*pulse)*soft(rail,.43);
  // Vapour pouring back along the ribs catches the next running light.
  float thick=1.-exp(-.052*length(pos-uEye.xyz));
  float veil=value(pos.xy*.67+vec2(.12*z,.074*z+17.*t+.04*uTime));
  float gust=value(pos.xy*1.84+vec2(.38*z,.4*uTime+29.*t+veil));
  float drift=veil*.68+.32*gust;
  vec3 mist=mix(vec3(.143,.184,.427),flux,.34)*(.41+.94*drift);
  mist+=vec3(.142,.236,.352)*gust*pulse;
  return mix(col,mist,thick*(.32+.61*drift));
}

// The silver traces in the substrate ramp into the two colours of the
// travelling electrons. The middle stays nearly black between pulses.
vec3 voltage(float x){
  return mix(vec3(.012,.731,1.),vec3(.986,.047,.422),smoothstep(-5.,5.,x))
    +vec3(.037,.012,.49)*soft(x,3.17);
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
  float start=.598-.024*reach-.013*hash(vec2(id,.21))+.037*float(id==1.);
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
  vec3 col=mix(socket,signal,(1.-smoothstep(-.013,.032,gate))*(1.-open));
  col+=tint*(led+.035*soft(d,.036)+.72*seam);
  col=mix(col,socket,smoothstep(.987,1.02,edge));
  return col+(tint+.3*corner)*(.2+.44*wake+.34*glow)*(border+.13*soft(d,.021));
}

// Rectangular bars have front, recessed, and bevel materials. Along
// each bus, ions pass through alternating open and shielded segments.
vec3 shielding(vec3 V,vec3 N,vec2 px){
  float id=info.y;
  vec3 ion=voltage(pos.x);
  vec3 col=vec3(.005,.006,.021);
  float hi=max(dot(N,normalize(vec3(-.4,.9,-.58))),0.);
  float plane=.055+.112*step(.355,hi)+.23*step(.77,hi);
  float sink=abs(pos.y-vaultY)-6.;
  float distanceToGap=abs(abs(pos.y-vaultY)-9.45);
  float pulse=surge(abs(pos.x)+distanceToGap*.53);
  float field=soft(distanceToGap,3.51)*soft(pos.x,3.78);
  vec3 key=vec3(.23,.391,.61)+.49*ion;
  if(id>=5.){
    float end=step(.5,mod(info.z,2.));
    float edged=step(.51,1.-abs(dot(N,V)));
    if(id==5.)return col+key*(plane*(.67+field)+.18*edged+.124*pulse);
    return col+key*plane*(.129+.19*end+.25*edged);
  }
  float x=uv.x,y=uv.y,dist=min(y,1.-y);
  float metallic=.61-.54*smoothstep(.41,.428,y)+.2*step(.9,y);
  float grain=hash(floor(pos.xy*81.));
  col+=key*plane*(metallic+.09*grain);
  float cut=line(dist-.128,.019,px.y);
  float band=abs(fract(x*3.4)-.5);
  float notch=line(band,.17,px.x*3.4);
  float channel=soft(dist-.12,.11);
  float slope=soft(x-sink*.31-(t-.64)*55.,.48);
  col+=ion*(.119*field+.042*channel+.074*pulse);
  if(id==1.){
    // Load bearing grooves and ceramic ribs.
    float indented=step(.29,y)*step(y,.79);
    float cutout=line(band,.34,px.x*3.4)*indented;
    col*=1.-.67*cutout;
    col+=ion*((.14+.77*slope+.23*pulse)*notch*indented*soft(y-.51,.13)+.35*cut);
    col+=key*step(.7,y)*(.012+.19*line(y-.832,.022,px.y));
  }else if(id==2.){
    // Two rails carrying lockstep pulses, separated by thin pins.
    float pin=line(fract(x*7.)-.5,.194,px.x*7.);
    float beam=line(y-.47,.087,px.y);
    col+=ion*(.48*cut+.26*pin*line(y-.69,.16,px.y)+.16*soft(y-.5,.28));
    col+=(ion+.25)*beam*(.49+.54*slope+.65*pulse);
  }else if(id==3.){
    float live=smoothstep(.52,.664,t);
    col+=ion*(.16+.61*live+.54*pulse)*soft(y-.5,.27);
    col+=(ion+.64)*line(y-.5,.18,px.y)*(.29+.84*slope+.38*pulse);
  }else if(id==4.){
    float slant=line(fract(3.73*x+.2*y)-.5,.195,px.x*3.73);
    col+=ion*(.17+.67*pulse+.32*field)*slant*line(y-.5,.39,px.y);
    col+=key*(.24+.57*slope)*cut;
  }else{
    col+=key*line(y-.28,.092,px.y)*(.21+.26*step(.35,band)+.24*field);
    col+=(ion+.12)*line(y-.44,.054,px.y)*(.41+.126*pulse);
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
  float live=smoothstep(.545,.64,t);
  float charge=.45+.33*live+.17*sin(121.*t)+.42*soft(t-.742,.013);
  vec3 cold=vec3(.168,.429,1.);
  vec3 hue=mix(cold,vec3(.31,.79,1.),.5+.5*signY);
  vec3 env=voltage(2.34*x);
  vec3 col=vec3(.007,.01,.037)+env*.117*soft(x,2.);
  float iron=smoothstep(1.03,1.17,abs(x)+abs(y)*.28);
  float seam=step(.27,fract(abs(y)*3.07));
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
  col+=vec3(.799,.982,1.)*(flare+1.2*core+.76*spike+filament)*charge;
  return col;
}

vec3 etch(vec2 plane){
  vec2 p=abs(plane);
  vec3 ion=voltage(plane.x);
  float run=p.x+.48*p.y;
  float k=p.y+.381*clamp(p.x-4.,0.,3.61);
  float route=line(fract(k*6.)-.5,.13,.35);
  float node=step(.78,hash(floor(plane*vec2(3.,6.))));
  return vec3(.018,.022,.057)+ion*(.083+.27*route+.34*node+.78*route*surge(run));
}

vec3 chamber(vec3 V,vec3 N,vec2 px){
  float id=info.y;
  float x=pos.x,y=pos.y-vaultY;
  float power=smoothstep(.563,.685,t);
  vec3 rim=mix(vec3(.1,.68,.72),vec3(.82,.19,.25),smoothstep(-10.,10.,x));
  vec3 hot=voltage(x);
  vec3 col=vec3(.009,.011,.026);
  float key=max(0.,dot(N,normalize(vec3(-x,20.-y,191.-pos.z))));
  float lit=.18+.48*smoothstep(.18,.21,key)+.34*smoothstep(.63,.69,key);
  float angle=abs(dot(N,V));
  if(info.x==${MATERIAL.rock}.){
    float seam=value(pos.xz*.22+pos.y*.028);
    vec3 strata=vec3(.061,.136,.213)*(.34+id*.57);
    float catchLight=smoothstep(.64,.68,key+.22*seam);
    col+=strata*(lit+.41*seam)+gas*catchLight*sq(1.-angle)*.44;
    col+=rim*(.08+.31*catchLight)*pow(seam,3.)*smoothstep(7.,22.,y);
    if(info.z==2.){
      // Broken strata on the wet lower face of each hanging spur.
      float layer=value(pos.xz*.47+.11*pos.y+seam);
      float shadow=smoothstep(.56,.59,layer+.14*lit);
      col*=.24+.49*shadow;
      col+=vec3(.11,.65,.69)*lit*pow(1.-angle,3.)*(.34+.45*shadow);
      col+=gas*line(fract(7.*layer)-.5,.027,.113)*.081*lit;
    }
  }else if(info.x==${MATERIAL.habitat}.){
    vec2 scale=vec2(4.4,2.48),grid=uv*scale;
    vec2 wide=px*scale;
    float deck=hash(vec2(floor(grid.y),id));
    float window=hash(floor(grid)+id*3.);
    float vents=line(fract(grid.x)-.5,.306,wide.x)*line(fract(grid.y)-.5,.202,wide.y);
    float lights=vents*step(.745,window+.34*deck-.129);
    vec3 lamp=mix(gas,amber,step(.62,deck));
    float rails=line(fract(grid.y*.09)-.5,.012,wide.y*.09);
    col+=rim*lit*(.099+.074*deck);
    col+=lamp*(lights*(.21+.75*deck)+.42*rails*step(.53,id));
    col+=rim*line(uv.x-.13,.035,px.x)*(.47+.32*power);
  }else if(info.x==${MATERIAL.wire}.){
    float race=soft(info.z-1.+(t-.56)*8.,.086);
    col+=rim*(.03+.13*soft(uv.y-.72,.08));
    col+=mix(rim,hot,power)*id*(.36+1.16*race+.46*line(uv.y-.47,.13,px.y));
  }else if(info.x==${MATERIAL.armor}.){
    col=shielding(V,N,px);
  }else if(info.x==${MATERIAL.spark}.){
    col=hot*(1.28+.62*info.z)+vec3(.34,.48,.74)*(1.-sq(uv.y));
  }else if(info.x==${MATERIAL.plasma}.){
    col=discharge(px);
  }else if(info.x==${MATERIAL.substrate}.){
    col=etch(vec2(x,y));
  }else if(info.x==${MATERIAL.display}.){
    col=receiver(id,px);
  }else{
    float louvre=line(fract(uv.y*2.53)-.5,.12,px.y*2.53);
    col+=rim*(.038+.116*lit+.107*louvre+.31*line(uv.x-.13,.026,px.x));
    col+=hot*(.36+.38*power)*line(uv.y-.09,.04,px.y);
  }
  // Turbulent curtains of vapour between the cliff faces. Sample the
  // density along the view ray, so the nearer banks slide past first.
  float dist=length(uEye.xyz-pos);
  float sky=smoothstep(-.54,.48,-V.y);
  float reach=22.*(1.-exp(-dist*.036));
  vec3 air=uEye.xyz-reach*V;
  float drift=uTime*.058+t*8.;
  vec2 p=vec2(air.x*.16+air.z*.14,air.y*.39+air.x*.026);
  float fold=value(p*.46-.26*drift);
  float veil=value(p+fold*1.27-vec2(drift,.093*drift));
  float steam=value(p*2.91+.51*veil);
  float gust=smoothstep(.22,.79,veil*.51+steam*.23+fold*.26);
  float slit=value(vec2(air.x*.62-air.y*.121+air.z*.16,air.z*.079+.15*fold));
  float shaft=.75*sq(slit)+.34*smoothstep(.64,.74,slit);
  float electrical=.174*soft(t-.612,.033)+.34*soft(t-.734,.022);
  float bank=smoothstep(-.39,.49,-V.x);
  vec3 mist=mix(vec3(.018,.026,.107),vec3(.073,.226,.359),sky);
  mist+=mix(vec3(.037,.453,.691),vec3(.401,.127,.521),bank)*(.48*gust+.22);
  float well=soft(V.x+.17*V.y-.09,.331)*soft(V.y+.37,.46);
  vec3 blue=vec3(.247,.675,.819);
  mist+=blue*well*(.24+.64*shaft+.31*gust+electrical);
  mist+=mix(blue,vec3(.58,.26,.67),bank)*shaft*(.091+.49*sky);
  mist+=hot*(.17+electrical)*soft(V.x,.38)*soft(V.y+.028,.29)*(.7+.3*power);
  mist*=.56+.42*gust;
  float fog=1.-exp(-(.023+.016*gust)*dist);
  if(info.x==${MATERIAL.rock}.&&info.z==2.)fog*=.41;
  if(info.x==${MATERIAL.wire}.)fog*=.46;
  if(info.x>=${MATERIAL.armor}.)fog*=.47-.46*uFocus.w;
  // The suspended leads and the distant pylons sink into the same
  // deep-blue cloud at the floor of the chasm.
  float pool=smoothstep(12.,34.,-y+5.*gust)*smoothstep(8.,24.,dist);
  mist=mix(mist,vec3(.062,.084,.209)+vec3(.12,.156,.221)*gust,pool);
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
  }else if(info.x<=${MATERIAL.rib}.){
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
