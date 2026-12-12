import { CITY_COMMON } from './afterimage-city.js';
import { MATERIAL } from '../afterimage-vault.js';
import { MOUTH, EXIT, boreY } from '../afterimage-plan.js';

export const VAULT_VS=CITY_COMMON+/* glsl */`
layout(location=0) in vec3 location3;
layout(location=1) in vec2 st;
layout(location=2) in vec3 material;
out vec3 pos;
out vec2 uv;
flat out vec3 info;
void main(){
  pos=location3;uv=st;info=material;
  gl_Position=project(pos);
}
`;

export const VAULT_FS=CITY_COMMON+/* glsl */`
in vec3 pos;
in vec2 uv;
flat in vec3 info;
uniform sampler2D uPrints;
out vec4 o;
const float mouth=${MOUTH}.;
const float vaultY=${boreY(EXIT)};
const vec3 amber=vec3(1.,.395,.092);
const vec3 gas=vec3(.24,.94,.84);
const vec3 oxide=vec3(.73,.115,.123);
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
  return col+flux*(.11+.12*pulse)*soft(rail,.43);
}

// Curved phosphor, enamel housing, recessed screws and vents. Each
// receiver sweeps on at its own time, then the light travels inwards.
vec3 receiver(float id,vec2 px){
  vec2 p=uv*2.-1.;
  vec2 v=abs(p);
  vec2 glass=p*(1.+.041*dot(p,p));
  float sd=rect(glass,vec2(.895,.855))-.055;
  float width=max(.001,px.x+px.y);
  float centre=1.-step(.1,abs(id-1.));
  float reach=sat((abs(pos.x)-sign(pos.x)*p.x*.5*info.z)*.093);
  float start=.609-.032*reach-.01*hash(vec2(id,.21))+.029*centre;
  float wake=smoothstep(start-.017,start+.016,t);
  float develop=smoothstep(start+.004,start+.065,t);
  float color=smoothstep(.622-.04*reach,.724-.062*reach,t);
  vec3 tint=mix(gas,vec3(1.,.351,.238),smoothstep(-4.,4.,pos.x));
  vec3 rim=mix(tint,vec3(1.,.62,.266),color);
  float edge=max(v.x,v.y);
  vec3 col=vec3(.022,.025,.048)+rim*(.038+.123*max(0.,p.y)+.16*soft(sd-.027,.04));
  float fastener=length((v-vec2(.947,.928))*vec2(1.,.696));
  col+=rim*(.42*line(fastener-.017,.005,width)+.52*line(edge-.991,.006,width));
  float perimeter=abs(atan(p.y,p.x+.000001))/PI;
  float spark=soft(perimeter-mix(1.-wake,wake,step(pos.x,0.)),.086)*sin(PI*wake);
  col+=rim*1.64*spark*soft(edge-.975,.041);
  col*=1.-.82*line(sd-.042,.016,width);
  float grille=line(fract(p.x*50.)-.5,.26,width*50.);
  col*=1.-.87*grille*line(v.y-.949,.023,width)*step(.32,v.x)*step(v.x,.85);
  float led=length((p-vec2(.241,-.958))*vec2(1.,.696));
  col+=(amber+gas*wake)*soft(led,.011);
  vec2 source=glass/vec2(1.91,-1.83)+.5;
  vec2 cell=vec2(mod(id,4.),floor(id/4.));
  // Gradients explicitly ignore brief interference on each scanline.
  vec2 photoUV=clamp(source,.009,.991);
  vec2 st=(cell+photoUV)/vec2(4.,3.);
  float band=hash(vec2(floor(source.y*53.),floor(t*312.)+id));
  float jump=(1.-develop)*step(.91,band)*.019*(band-.95)*20.;
  vec4 image=textureGrad(uPrints,st+vec2(jump,0.),dFdx(st),dFdy(st));
  float y=dot(image.rgb,vec3(.279,.63,.091));
  float snow=hash(floor(source*vec2(332.,230.))+floor(t*211.));
  y=mix(.051+.217*snow,y,image.a);
  vec3 neutral=mix(vec3(.69,.91,1.),vec3(1.,.835,.68),smoothstep(-3.,3.,pos.x));
  vec3 photo=mix(neutral*(.025+y),image.rgb*vec3(1.07,1.,.91)+.012,color*image.a);
  float scan=sin(uv.y*1188.)*(1.-smoothstep(.0011,.0051,px.y));
  float stripe=soft(glass.y-(2.41*fract(t*6.+id*.29)-1.24),.033);
  float door=abs(glass.y)-wake;
  float signal=1.-smoothstep(-.005,.032,door);
  float grain=(snow-.5)*(.037+.14*(1.-develop));
  photo*=.72+.23*develop+.09*uFocus.w+.084*scan+.11*stripe;
  photo+=neutral*(grain+.051*stripe);
  photo=mix(vec3(.032,.054,.083)+tint*.083*y,photo,signal);
  photo+=(neutral+.25)*soft(door,.014)*sin(wake*PI);
  photo*=1.-.23*dot(p,p);
  // A last bar of projector light sweeps up the silver of the master.
  float sweep=soft(p.y-.27*p.x-mix(-1.31,1.31,smoothstep(.672,.743,t)),.126);
  photo+=centre*vec3(1.,.66,.3)*sweep*(.049+.18*y);
  photo+=neutral*(.066*soft(sd,.1)+.038*smoothstep(.49,.53,p.y-.37*p.x));
  // As the scan completes, recover the print's shadow detail and whites.
  photo=mix(photo,image.rgb,.74*image.a*smoothstep(.734,.802,t));
  col=mix(col,photo,1.-smoothstep(-width,width,sd));
  return col+rim*(.35+.29*wake)*soft(sd+.002,.008);
}

vec3 chamber(vec3 V,vec3 N,vec2 px){
  float id=info.y;
  float x=pos.x,y=pos.y-vaultY;
  float power=smoothstep(.563,.685,t);
  float warmth=smoothstep(.606,.707,t);
  vec3 rim=mix(vec3(.1,.68,.72),vec3(.82,.19,.25),smoothstep(-10.,10.,x));
  vec3 hot=mix(oxide,vec3(1.,.693,.27),warmth);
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
  }else if(info.x==${MATERIAL.halo}.){
    float k=info.z;
    float gap=line(uv.x-.5,.46,px.x);
    float d=abs(uv.y-.5);
    float f=fract((uv.x+id)/128.+.5-t*1.47+k*.027-uTime*.004);
    float arc=step(.21,fract(f*4.));
    float pulse=soft(fract(f*2.)-.5,.073);
    float notch=step(1.,mod(id+1.,4.));
    float bars=line(d-.42,.056,px.y);
    float slots=line(uv.x-.5,.219,px.x)*line(d-.12,.182,px.y);
    float gate=k==0.?(.54*slots+.85*bars):k==3.?gap*notch:arc;
    float settle=smoothstep(.702,.787,t);
    col+=hot*(.067+.126*gap+.81*gate+.48*pulse)*(.53+power*.62-.54*settle);
    col+=(gas+.17)*line(d-.32,.038,px.y)*notch;
  }else if(info.x==${MATERIAL.display}.){
    col=receiver(id,px);
  }else{
    float louvre=line(fract(uv.y*2.53)-.5,.12,px.y*2.53);
    col+=rim*(.038+.116*lit+.107*louvre+.31*line(uv.x-.13,.026,px.x));
    col+=hot*(.36+.38*power)*line(uv.y-.09,.04,px.y);
  }
  // Light wells descend through a cold aquifer. Distant architecture
  // loses contrast in separate bands of blue-green and vermilion vapour.
  float dist=length(uEye.xyz-pos);
  float sky=smoothstep(-.68,.39,-V.y);
  float shaft=value(vec2(32.*V.x-7.*V.y+uEye.z*.093,.8+V.y));
  vec3 mist=mix(vec3(.012,.038,.092),vec3(.046,.219,.286),sky);
  mist+=gas*sq(shaft)*(.09+.29*sky);
  mist+=hot*.452*soft(V.x,.37)*soft(V.y+.028,.24)*(.7+.3*power);
  float well=soft(V.x+.19*V.y-.11,.27)*soft(V.y+.36,.34);
  mist+=vec3(.27,.615,.63)*well*(.39+.61*shaft);
  mist+=vec3(.093,.275,.298)*soft(V.x-.28*V.y+.36,.16)*sky;
  float fog=1.-exp(-.017*dist);
  if(info.x==${MATERIAL.rock}.&&info.z==2.)fog*=.43;
  if(info.x>=${MATERIAL.halo}.)fog*=.38-.31*uFocus.w;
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
  vec2 q=(gl_FragCoord.xy-uPixels*.5)/uPixels.y;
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
  float air=(1.-exp(-.016*max(0.,min(z,90.-uEye.z))));
  col=mix(col,haze(q),air);
  o=vec4(col,reflectWater);
}
`;
