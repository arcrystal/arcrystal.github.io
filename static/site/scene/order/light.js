import { RIDGES, DUNES } from '../glsl/ink.js';
import { BED, IMMERSED } from './passage.js';
import { focusedLight } from './shallows.js';

// Intersect a point with two travelling creases in the surface. The
// changing slope of the swell displaces the image further down in the
// water. The same function lights the water column, ink and carvings.
const skylight = `
// The rising tray reveals water and submerged ink together. The
// gallery still shows through until the first film touches the water.
float immersion(){
  return smoothstep(.08,${IMMERSED},t);
}
float channel(float time){
  return smoothstep(1.86,3.32,time)*(1.-smoothstep(10.92,13.62,time));
}
uniform highp sampler2D columns;
// Integrate along the incident ray in world space. Keep the opening
// and the three shadow bands in one linearly filtered fetch.
vec2 corridor(vec3 p,float time){
  vec2 q=p.xz+vec2(.31,.02)*p.y;
  vec2 r=vec2(sin(.71*q.y-.29*q.x+.61*time),cos(.58*q.x+.34*q.y-.47*time));
  vec2 col=.5+(q+.31*r)/36.;
  vec4 sky=textureLod(columns,col,0.);
  // Slowly travelling swells refract the light. Their wave crests
  // cross the still shadows at the bottom of the column.
  float east=smoothstep(2.6,7.4,q.x);
  float west=smoothstep(.2,5.7,-q.y);
  vec2 drift=vec2(3.43,-2)*sin(0.67*time+2.4)*east;
  drift+=vec2(-3.42,-3.65)*sin(0.57*time+0.36)*west;
  sky.r=textureLod(columns,col+drift/36.,0.).r;
  float a=mix(sky.g,sky.b,clamp((p.y+2.6)/3.4,0.,1.));
  a=mix(a,sky.a,clamp((p.y-.8)/3.4,0.,1.));
  return vec2(sky.r,mix(a,1.,clamp((p.y-4.2)/3.4,0.,1.)));
}
float caustic(vec3 p,float time){
  vec2 uv=p.xz+vec2(.65,-.54)*p.y;
  float swell=sin(.74*uv.y+.49*uv.x-.83*time);
  float fold=1.43*uv.x-.49*uv.y+1.24*time+(.56-.045*p.y)*swell;
  float band=.5+.5*cos(fold);
  float fan=.5+.5*cos(3.14*fold+.8*swell+.65*time);
  float line=band*band;
  return line*line*(.36+.64*fan*fan);
}
`;

export const transmission = `
float transmission(float d){
  float clear=smoothstep(-4.27,-1.07,t-strike);
  // Direct absorption and the widening cone of scattered light.
  float x=max(0.,d*attenuation)*(1.-clear);
  return exp(-x*(.016+x*(.0033+.00068*x)));
}
`;

// Shared lens, water and scattering. All geometry (including the sediment)
// goes through this lens. No effect time is integrated in the render loop.
export const vs = `#version 300 es
precision highp float;
uniform vec3 eye, right, up, fwd;
uniform vec4 lens;
uniform float t,rippleTime;
layout(location=0) in vec3 a;
layout(location=1) in vec3 n;
layout(location=2) in vec4 center;
layout(location=3) in vec4 angles;
layout(location=4) in vec4 data;
layout(location=5) in vec4 extra;
out float range;
out float windowLight;
out float shaft;
${skylight}
vec4 project(vec3 p){
  vec3 delta=p-eye;
  range=dot(fwd,delta);
  // Project the rippling window down through the volume along the key
  // light. A fold, its strand and the forming body cross the same light.
  vec2 pane=p.xz+vec2(.65,-.54)*p.y;
  float wave=sin(1.18*pane.x+.51*pane.y+.42*t);
  windowLight=.5+.5*sin(.72*pane.x-1.16*pane.y+.68*wave-.74*t);
  float activeWater=channel(t);
  if(activeWater>0.) {
    vec2 through=corridor(p,t);
    float amount=(.43+.57*through.x)*through.y;
    windowLight=mix(windowLight,.64*windowLight+.71*amount-.16,activeWater);
    shaft=activeWater*caustic(p,rippleTime)*(.47+.88*amount);
  } else shaft=0.;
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

export const fs = `#version 300 es
precision highp float;
uniform vec3 eye, right, up, fwd;
uniform vec4 lens;
uniform vec2 res;
uniform float strike;
uniform float t,rippleTime,uNight,attenuation;
uniform sampler2D grain;
in float range;
in float windowLight;
in float shaft;
${skylight}
layout(location=0) out vec4 outColor;
float grainNoise(vec2 p){return texture(grain,p/256.).r;}
float fb(vec2 p){
  mat2 m=mat2(1.6,-1.2,1.2,1.6);
  return .53*grainNoise(p)+.265*grainNoise(m*p)+.132*grainNoise(m*m*p)+.066*grainNoise(m*m*m*p);
}
float dither(vec2 p){
  return fract(52.982*fract(.06711056*p.x+.00583715*p.y));
}
// Wisteria. The water is lit from above with pale lavender and
// falls away into the dark wash through a violet intermediate layer.
vec3 water(vec2 uv) {
  vec2 p=uv-vec2(.5,.61);
  vec3 deep=mix(vec3(.314,.174,.536),vec3(.085,.066,.154),uNight);
  vec3 shallow=mix(vec3(.715,.564,.959),vec3(.323,.226,.538),uNight);
  vec3 source=mix(vec3(.886,.773,1.),vec3(.577,.428,.839),uNight);
  vec3 sea=mix(deep,shallow,smoothstep(-.42,1.,uv.y));
  return mix(sea,source,.68*exp(-4.4*p.x*p.x-2.7*p.y*p.y));
}
${transmission}vec3 fog(vec3 c,float d){
  return mix(water(gl_FragCoord.xy/res),c,transmission(d));
}
`;

export const skyV =
  vs +
  `
out vec2 uv;
void main(){
  range=0.;
  shaft=0.;
  windowLight=0.;
  uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
  gl_Position=vec4(uv*2.-1.,.9999,1.);
}`;
export const skyF =
  fs +
  DUNES +
  focusedLight +
  `
in vec2 uv;
uniform vec2 sheetSize;
uniform float boardGap, surfaceLevel;
uniform float studio;
uniform vec3 bedEye, bedForward, bedRight, bedUp;
uniform vec4 bedLens;
float scatter(vec3 spot) {
  vec2 path=corridor(spot,t);
  return (.066+.86*path.x)*(.68+.32*path.y)+.14*(path.y-.69);
}

// Gravity waves underneath a travelling train of capillary waves. The
// narrow specular lobes separate only near the underside of the water.
vec2 slopeOfWater(vec2 p){
  vec2 bend=sin(vec2(dot(p,vec2(5.4,6.6))-.97*rippleTime,dot(p,vec2(-3.9,10.8))+1.17*rippleTime));
  p+=bend*vec2(.036,.026);
  vec4 a=vec4(5.2,-13.8,18.4,-9.7)*p.x+vec4(19.3,23.3,11.7,37.2)*p.y
    +vec4(-1.59,1.85,1.65,-2.14)*rippleTime;
  vec4 b=vec4(-28.1,15.9,55.7,-41.3)*p.x+vec4(33.6,60.2,29.5,78.4)*p.y
    +vec4(-2.33,2.82,-3.15,3.63)*rippleTime;
  vec4 s=sin(a),c=sin(b);
  vec2 slope=vec2(dot(s,vec4(.135,-.21,.26,-.085)),dot(s,vec4(.53,.35,.165,.32)));
  slope+=vec2(dot(c,vec4(-.15,.052,.106,-.04)),dot(c,vec4(.18,.21,.056,.088)));
  return slope;
}

void main(){
  vec2 p=uv;
  float tank=step(.5,studio);
  vec2 dir=(p*2.-1.-lens.zw)/lens.xy;
  vec3 ray=fwd+right*dir.x+up*dir.y;
  vec3 sight=normalize(ray);
  float slope=(.91*sight.x+.41*sight.z-.19+.04*eye.x)/(1.73-.81*sight.y);
  float f=fb(vec2(14.*slope,.31*rippleTime+.34*p.y));
  float haze=fb(vec2(4.,7.)*p+vec2(.4*eye.x+.09*eye.z,rippleTime*.22));
  vec3 rayColor=mix(vec3(.98,.924,1.),vec3(.754,.643,1.),uNight);
  // Keep the blue backlight behind the dark folds. Cooler scattered
  // light at night separates the two skies even through dense ink.
  vec3 lavender=mix(vec3(.915,.808,1.075),vec3(.684,.615,.995),uNight);
  vec3 depth=mix(vec3(.189,.104,.368),vec3(.071,.043,.144),uNight);
  float opening=1.-smoothstep(10.75,13.62,t);
  vec3 c=water(p);
  if(tank<.5 && opening>0.) {
    // Light scattered through three depths of the water column. The
    // view changes by parallax, even when a current has come to rest.
    float v=scatter(eye+sight*4.72)*.23
          + scatter(eye+sight*7.21)*.47
          + scatter(eye+sight*9.96)*.30;
    float sun=clamp(.131+.895*v+.078*sight.y+.122*(haze-.52),.058,1.);
    vec3 under=mix(depth,lavender,smoothstep(-.104,1.03,sun));
    under.b+=.105*sin(3.14159*sun);
    // The side of the tank that catches carbon faces the window.
    // Opposite it the light falls away behind the ivory.
    float plunge=1.-smoothstep(2.12,3.67,t);
    float wash=smoothstep(-.57,.51,-sight.x+.26*sight.y+.12*(haze-.5));
    vec3 inlet=mix(depth,lavender,.12+.84*wash);
    under=mix(under,inlet,.74*plunge);
    c=mix(c,under,opening);
  }
  if(tank>.5){
    vec2 q=(p-vec2(.5,.5))*vec2(1.242,1.024);
    float glow=exp(-2.61*dot(q,q));
    c=mix(mix(vec3(.358,.184,.611),vec3(.105,.076,.172),uNight),
       mix(vec3(.82,.66,1.07),vec3(.36,.24,.54),uNight),1.-smoothstep(.06,.93,length(q)));
    c=mix(c,lavender,glow*(2.-studio));
    c=mix(c,depth,glow*(studio-1.));
    opening=.24;
  }
  vec3 waterSpot=eye+sight*(4.8+1.3*(haze-.5));
  float caustics=.56*caustic(waterSpot,rippleTime)+.28*caustic(eye+sight*7.2,rippleTime)+.16*caustic(eye+sight*11.4,rippleTime);
  float beam=grainNoise(vec2(54.*slope+.54*rippleTime,.31*rippleTime+.25*p.y));
  float rays=(.36+beam*beam)*smoothstep(.26,.9,f+.13*beam);
  c+=rayColor*opening*((.062+.104*p.y)*(rays-.18)+.067*caustics+.058*(haze-.5));
  float dTop=tank>.5 ? 1.-p.y : .156*(.77-sight.y)+.051*(6.4-eye.y)/6.
    -.036*(1.-smoothstep(2.12,3.4,t));
  float ceiling=(1.-smoothstep(.003,.102,dTop))*(1.-smoothstep(10.85,12.52,t)*(1.-tank));
  if(tank>.5 || t<12.52){
    vec2 pane=eye.xz+ray.xz*((6.4-eye.y)/max(.13,ray.y));
    vec2 wave=vec2(.392*pane.x,.301*pane.y);
    if(tank>.5)wave=vec2(p.x*res.x/res.y*1.46,(5.8+10.4*dTop)*dTop);
    // A returning capillary train crosses the prevailing swell.
    // Attenuate it once its shortest ripple spans less than a pixel.
    vec2 l=vec2(0.);
    vec2 wind=mat2(1.59,1.41,-1.41,1.59)*wave;
    float limit=1.-smoothstep(.006,.034,length(fwidth(wind)));
    // Only the last tenth of the lens sees the surface in the
    // close study. Sample one row beyond the visible boundary so
    // both sides of every ripple have neighbouring rays. Derivatives
    // must run on the whole quad, including the side in open water.
    if(dTop<.102+1.5*fwidth(dTop)){
      l=slopeOfWater(wave);
      vec2 ripples=slopeOfWater(wind+vec2(.016*l.y,.011*l.x)+vec2(-.042,.03)*rippleTime);
      l+=limit*vec2(.24*ripples.y,-.47*ripples.x);
    }
    ceiling*=mix(.41+.43*(1.-smoothstep(1.8,4.5,t)),1.,tank);
    // Seen from below, the sky breaks into pools at the critical
    // angle. Water outside the window mirrors the darker column.
    float incidence=dot(sight,normalize(vec3(.27*l.x,1.,.23*l.y)));
    float blur=max(.019,fwidth(incidence));
    vec2 footprint=fwidth(l);
    if(ceiling>0.){
      float sky=smoothstep(.661-blur,.694+blur,incidence);
      float y=l.y-.11-2.3*dTop;
      float x=l.x+(p.x-.57)*1.32;
      float sheen=exp2(-4.*x*x-3.46*y*y);
      float glint=exp2(-6.*x*x-y*y/(.009+.11*abs(dTop)+dot(footprint,footprint)));
      vec3 surface=c*(.826-.119*l.y);
      float silver=.19*sheen+.455*glint;
      silver=mix(silver+.237*sky,.18*sheen+.82*glint,tank);
      surface*=1.+.125*(sky-.5)*(1.-tank);
      c=mix(c,mix(surface,rayColor*1.21,clamp(silver,0.,1.)),ceiling);
    }
  }
  // Seen nearly edge on, the underside of the tray compresses the
  // reflected window into fine lines. They open up as the lens dives.
  if(surfaceLevel>0. && tank<.5) {
    float below=1.-p.y-surfaceLevel;
    float distance=max(.0,below);
    float width=sheetSize.x/sheetSize.y;
    vec2 q=vec2((p.x-.5)*width, distance);
    float near=1.-smoothstep(.009,.182,distance);
    float coverage=smoothstep(.72,1.47,t)*(1.-smoothstep(1.81,2.12,t));
    vec2 pane=vec2(2.13*q.x/(1.+3.1*q.y),4.5*q.y+.096*rippleTime);
    vec2 slope=slopeOfWater(pane);
    float incidence=slope.y-.19+.48*sin(.87*pane.x-.41);
    float aa=fwidth(incidence);
    float ridge=exp2(-incidence*incidence/(.025+aa*aa));
    float facing=.54+.46*sin(slope.x*6.5+.43*slope.y);
    vec3 sky=mix(vec3(1.,.865,.765),vec3(.846,.681,1.),uNight);
    vec3 shade=mix(vec3(.321,.162,.496),vec3(.088,.048,.192),uNight);
    float line=smoothstep(-.13,.71,slope.y);
    float shine=(.18+.51*facing)*ridge+.19*line;
    vec3 reflection=mix(mix(c,shade,.25+.32*(1.-line)),sky,shine);
    c=mix(c,reflection,near*coverage*.69);
    // The same rays spreading beneath each contact carry a little
    // of the colour of the window down through the column.
    float focus=sin((q.x+.164*q.y)*62.+5.*slope.x+2.*rippleTime);
    c+=sky*.085*near*coverage*focus*focus*facing;
  }
  float submerged=immersion();
  vec3 tray=mix(vec3(.91,.612,.56),vec3(.12,.056,.079),uNight);
  c=mix(tray,c,smoothstep(.29,2.05,t));
  float d=t-strike;
  float floorLight=(1.-tank)*smoothstep(-4.54,-2.23,d);
  float dry=0.;
  if(floorLight>0.){
    float harden=smoothstep(-1.56,0.,d);
    vec2 q=(p*2.-1.-bedLens.zw)/bedLens.xy;
    vec3 bedRay=bedForward+bedRight*q.x+bedUp*q.y;
    vec2 v=(bedEye+bedRay*((bedEye.y+mix(1.4,${BED.depth},harden))/max(.05,-bedRay.y))).xz;
    vec2 outside=v-clamp(v,vec2(-${BED.half}),vec2(${BED.half}));
    float dist=length(outside);
    float driver=fb(v*.93)-.5;
    float age=d-dist/(${BED.speed}+${BED.spread}*dist);
    age+=.086*driver*smoothstep(0.,2.,dist)*smoothstep(0.,.1,d);
    // The rim displaces a steep sheet of sand. Its upper lip rolls
    // forward while the grains underneath flow back into the trough.
    float shock=smoothstep(0.,.043,d)*(1.-.46*smoothstep(4.,17.,dist));
    float u=age*16.;
    float roll=exp(-u*u)*shock;
    float wake=exp(-1.14*(u-1.34)*(u-1.34))*shock;
    float undertow=exp(-.68*(u-2.9)*(u-2.9))*shock;
    vec2 drift=outside/max(.01,dist);
    v-=drift*(1.02*roll-.35*wake+.18*undertow);
    // Resolve the fine grains against the paper when a distant cell
    // is smaller than a pixel. Otherwise the far side shimmers on tilt.
    vec2 sheet=vec2(p.x,1.-p.y);
    float fleck=sandGrain(sheet*sheetSize);
    vec2 pixel=fwidth(v*58.);
    float grainY=mix(dither(floor(v*58.))-.5,fleck,smoothstep(.43,1.,max(pixel.x,pixel.y)));
    float flutes=2.63*v.y+5.6*fb(.25*v)+.26*v.x+1.13*sin(v.x*.46);
    float ripples=sin(flutes)+.26*sin(2.02*flutes-.45);
    // Only the ridges still see the window. Between them the sand already
    // reflects the same sky that will light the four dune faces.
    float rippled=1.-.63*smoothstep(6.,19.,dist);
    // The sunlit side of the pool stays behind the returning ebony.
    // Let the caustics ride up the sand, then break on the pressure front.
    float sway=sin(.26*v.x+.16*v.y-.84*rippleTime);
    float line=dot(v,vec2(.085,.081))+.195*sway+.72*driver;
    float sky=smoothstep(-.96,1.37,-line+.37);
    float blur=1.32+1.24*smoothstep(5.,27.,dist);
    float mainRay=sunlight(vec3(v.x,0.,v.y),blur);
    vec2 wave=mat2(1.68,-.84,.84,1.68)*v+vec2(-3.,4.);
    float light=.79*mainRay+.33*sunlight(vec3(wave.x,0.,wave.y),blur+.26);
    float lamp=.82*sky+.053*ripples*rippled+.12*(haze-.5);
    vec3 low=mix(vec3(.223,.136,.392),vec3(.059,.037,.143),uNight);
    vec3 high=mix(vec3(.874,.759,.995),vec3(.595,.503,.878),uNight);
    vec3 sand=mix(low,high,lamp)+.032*grainY;
    sand+=rayColor*(light-.105)*(.49+.19*sky);
    sand*=1.-.17*smoothstep(4.,13.,dist);
    float shoal=smoothstep(-1.28,.09,d);
    vec3 silt=mix(vec3(.965,.813,.822),vec3(.482,.385,.658),uNight);
    sand=mix(sand,silt+.061*ripples+.064*grainY+.16*(light-.12),shoal*(.39+.2*sky));
    // A raking highlight moves over the crest. A cooler face rises
    // behind it, and the reflected light returns through thinning silt.
    float facing=dot(drift,vec2(-.69,-.72));
    sand*=1.-wake*(.151+.086*uNight+.18*driver+.065*facing);
    sand+=rayColor*(roll*(.04-.163*u+.18*driver)+.129*undertow);
    if(d>0.){
      // A refracting lip like the one at the dive. The two crossings
      // of a folded wave come apart on the return face. Phase is
      // measured along the moving front, so the glints travel with it.
      float tangent=dot(v,vec2(-drift.y,drift.x));
      float flute=sin(3.16*tangent+4.*driver-9.*d);
      float refraction=u+.2*flute+.31*driver+.22*(mainRay-.12);
      float curl=refraction+.18*cos(7.28*tangent+.74*flute+4.*d);
      float lip=exp(-18.*(refraction+.16)*(refraction+.16));
      float echo=exp(-24.*(curl-.38)*(curl-.38));
      float returnFace=exp(-4.*(curl-.94)*(curl-.94));
      float lit=.74+.31*flute+.74*light+.28*facing;
      vec3 window=mix(vec3(1.,.937,.825),vec3(.782,.732,1.),uNight);
      vec3 trough=mix(vec3(.263,.184,.591),vec3(.131,.092,.338),uNight);
      sand=mix(sand,trough,shock*(.31*returnFace+.17*wake));
      vec3 radiance=window*max(0.,lit*(.74*lip+.175*roll+.061*fleck*lip))
        +vec3(.671,.685,1.)*(.39*echo+.21*returnFace*light);
      // Small capillary waves outrun the displacement of the bed.
      // Compress their interval at the leading edge and filter the
      // highlight by its projected footprint as it runs into the distance.
      float advance=max(0.,-u-.27+.115*flute+.34*driver);
      float phase=advance*(4.56+.67*advance)+1.14*mainRay+.54*cos(2.12*tangent+driver);
      float slope=sin(phase+.39*sin(phase));
      float blurLine=.18+.48*fwidth(slope);
      float crest=blurLine*blurLine/(blurLine*blurLine+(slope-.8)*(slope-.8));
      float lead=smoothstep(.0,.77,advance)*(1.-smoothstep(.4,3.6,advance));
      lead*=smoothstep(0.,.093,d)*(.69+.31*flute);
      sand=mix(sand,trough,.32*lead*shock*max(0.,-slope));
      radiance+=window*lead*crest*(.264+.58*light);
      sand+=(1.-sand)*(1.-exp(-1.84*shock*radiance));
      // The wet ridges ride up behind the crest. The nearer, heavier
      // banks keep rising after the far ones have settled into the print.
      float settle=age-.063*sheet.y;
      vec2 wet=sheet-(.036*roll+.063*wake-.017*undertow)*drift;
      vec3 hills=sandPrint(wet,sheetSize.x/sheetSize.y,settle,fleck,fb(wet*vec2(8.,10.))-.47);
      dry=smoothstep(.042,.273,age+.023*driver);
      sand=mix(sand,hills,dry);
    }
    float contact=1.-clamp(boardGap/${BED.lift},0.,1.);
    sand*=1.-exp(-dist*dist*mix(.27,3.45,contact))*mix(.44,.62,contact)*(1.-.48*dry);
    c=mix(c,sand,floorLight*mix(.53+.47*smoothstep(-.5,.97,-bedRay.y),1.,dry));
  }
  c*=1.-.34*dot(p-.5,p-.5)*(1.-dry);
  // The brightest violet shafts reach the blue limit first. Preserve
  // their gradation without desaturating the rest of the water column.
  if(tank<.5 && opening>0.){
    float excess=max(0.,c.b-.953);
    c.b-=opening*excess*excess/(.039+excess);
  }
  outColor=vec4((c+(dither(gl_FragCoord.xy)-.5)*.009)*submerged,submerged);
}`;

// The silt disturbed by the board shares the three-channel wash.cpp
// atlas with the inlet skins in matter.js.
export const washV =
  vs +
  RIDGES +
  `
out vec3 tex;
out vec4 info;
void main(){
  vec2 uv=a.xy;
  float z=angles.w;
  float draw=extra.x;
  vec2 q=rot(angles.x+.63*draw)*((uv-.5)*center.w*vec2(1.+.51*draw,-angles.y));
  float curl=sin(uv.x*5.+z+t*.67)*sin(uv.y*4.-t*.54);
  float scale=sin(uv.x*3.14)*sin(uv.y*3.14);
  q+=scale*vec2(curl,sin(uv.y*5.+t+z))*.065*center.w;
  vec3 p=center.xyz+right*q.x+up*q.y+fwd*center.w*scale*(.055*curl+.052*angles.z);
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
  tex=vec3(uv,z);
  info=data;
}`;

export const washF =
  fs +
  `
in vec3 tex;
in vec4 info;
uniform sampler2D wash;
void main(){
  vec2 p=tex.xy;
  float s=tex.z;
  vec2 v=vec2( .06*t+.13*s, .24*t-.75*s);
  vec2 flow=vec2(fb(p*6.+v),fb(5.*p.yx+v*.68))-.5;
  float rad=length(p-.5);
  vec2 q=p+flow*.105+vec2(p.y-.5,.5-p.x)*.19*sin(rad*13.-t*.95+s);
  vec2 atlas=vec2(mod(info.z,2.),floor(info.z/2.));
  vec3 d=texture(wash,.5*(clamp(q,.002,.998)+atlas)).rgb;
  float soft=info.w;
  float D=mix(d.r,d.b,soft);
  float opacity=(1.-exp(-3.6*D))*info.y*smoothstep(.18,.98,range);
  // Leave a little skylight behind the dark navigation as the wave passes.
  opacity*=1.-.67*smoothstep(.84,.97,gl_FragCoord.y/res.y)*smoothstep(-1.1,.1,t-strike);
  if(opacity<.005) discard;
  // Scattered light passes through the thin edges of a rolling fold.
  float shine=.61*d.g+.39*d.b+.16*flow.x;
  float light=mix(windowLight,windowLight*windowLight*windowLight,uNight);
  vec3 milk=mix(vec3(.52,.604,.768),vec3(.267,.3,.466),uNight)
    +shine*mix(vec3(.511,.389,.27),vec3(.72,.705,.604),uNight)
    +light*mix(vec3(.118,.086,.048),vec3(.177,.182,.193),uNight);
  // Let the nearest ivory keep its white point as it passes pale mist.
  milk*=1.-.1*(1.-uNight)*smoothstep(1.9,4.8,range);
  vec3 coal=mix(vec3(.027,.024,.064),vec3(.219,.245,.378),pow(1.-d.b,2.)*(.27+d.g));
  float lip=(1.-d.r)*d.g*(.23+.77*light);
  coal+=mix(vec3(.25,.38,.49),vec3(.51,.66,.88),uNight)*lip;
  milk=mix(milk,vec3(.77,.8,.995)+.24*shine,.4*(1.-smoothstep(-5.,-2.,t-strike)));
  vec3 rgb=mix(milk,coal,info.x);
  float pass=channel(t);
  float nearInk=1.-smoothstep(1.5,4.9,range);
  float veil=smoothstep(3.8,10.5,range);
  // Keep dark nearer folds dense and let the silhouettes behind them
  // show through the suspended, more distant pigment.
  opacity*=1.-pass*(.38*veil+.23*(1.-info.x)*nearInk);
  rgb*=1.-pass*nearInk*info.x*.78;
  rgb+=vec3(.47,.81,1.)*shaft*(.08+.49*d.g+.19*lip)*(1.-.63*nearInk*info.x);
  float value=dot(rgb,vec3(.28,.59,.13));
  vec3 silt=value*mix(vec3(.998,.966,1.),vec3(.68,.685,.92),uNight);
  rgb=mix(rgb,silt,smoothstep(-3.1,-.35,t-strike));
  // Let the actual backlight through distant silt. Keeping its full
  // opacity and tinting it with a second sky would cut silhouettes
  // around distant carvings even beyond the visibility of the water.
  outColor=vec4(rgb,opacity*transmission(range));
}`;


// Air entrained at impact first travels with the jet, then peels
// off the falling head. Larger bubbles lift away sooner. The index
// selects a fixed parcel so a backwards seek retraces the same arc.
export const airV = vs + `
uniform vec4 entry, tip;
uniform vec2 res;
out vec3 bead;
void main(){
  float id=float(gl_VertexID)+tip.w*147.;
  vec4 rnd=fract(vec4(.75487767,.56984029,.43844718,.23606798)*(id+3.));
  rnd=fract(rnd*(14.31+rnd.wxyz*17.2));
  float a=entry.w-.085-.55*rnd.x*rnd.x;
  float size=rnd.w*rnd.w;
  float width=.003+.033*size*size;
  float drift=smoothstep(.03,.78,a);
  float turn=6.2832*rnd.y+drift*(1.28+.39*tip.w);
  float sink=smoothstep(.0,.61,a);
  float spread=(.182+drift*(.51+.82*rnd.z))*smoothstep(.0,.18,a);
  vec3 p=mix(entry.xyz,tip.xyz,sink);
  p.xz+=spread*vec2(cos(turn),sin(turn));
  p.y+=sink*(.09+.27*cos(3.*turn)) + max(0.,a-.51)*(.35+1.42*size+1.3*rnd.z);
  p.x+=drift*.091*cos(8.*a+id);
  gl_Position=project(p);
  float px=width*lens.y*res.y/max(.1,range);
  float blur=1.-smoothstep(.58,2.64,range);
  gl_PointSize=clamp(1.24*px+1.+9.*blur,2.,54.);
  float alpha=smoothstep(.02,.19,a)*(1.-smoothstep(1.08,1.75,a));
  bead=vec3(alpha*smoothstep(.4,1.9,px)*(1.-.87*blur),gl_PointSize,blur);
}`;
export const airF = fs + `
in vec3 bead;
void main(){
  vec2 p=(gl_PointCoord-.5)*2.42;
  float r=length(p);
  float aa=1.1/bead.y+.32*bead.z;
  float edge=(r-.82)/(.13+aa);
  float rim=exp2(-edge*edge);
  float reflection=exp2(-dot(p+.34,p+.34)/(.046+aa*aa));
  float crescent=exp2(-dot(p-vec2(.23,.59),p-vec2(.23,.59))/(.071+aa*aa));
  float cover=1.-smoothstep(1.-aa,1.+aa,r);
  float light=reflection+(.8+.42*p.y)*crescent+rim*max(0.,p.y-.22);
  vec3 tint=mix(vec3(.112,.059,.24),vec3(1.,.98,1.),clamp(.18+light,0.,1.));
  float alpha=.12+.46*rim+.68*reflection+.43*crescent;
  outColor=vec4(tint,bead.x*min(1.,alpha)*cover);
}`;

export const sprayV =
  vs +
  `
uniform float height, strike;
out vec2 mote;
out vec2 stretch;
void main(){
  // Sand squeezed out along both edges of a corner rises highest.
  // The four fans leave the rail together, decelerating through water.
  float seed=fract(67.3*a.z+91.7*n.z);
  float corner=smoothstep(${BED.half}-1.1,${BED.half},min(abs(a.x),abs(a.y)));
  float flight=.23+.59*a.z;
  float q=clamp((t-strike-.075*seed*seed)/flight,0.,1.);
  float speed=${BED.speed}*(.54+.91*n.z);
  float lift=flight*(4.+6.*seed+4.*corner);
  float r=q*(1.35-.35*q)*flight*speed;
  vec2 v=a.xy+n.xy*r;
  float y=q*(1.-q)*flight*lift-${BED.depth};
  gl_Position=project(vec3(v.x,y,v.y));
  // Point the short exposure along the projected ballistic tangent.
  // gl_PointCoord has its origin at the top left of each particle.
  vec2 lateral=n.xy*speed*(1.35-.7*q);
  vec3 vel=vec3(lateral.x,(1.-2.*q)*lift,lateral.y);
  vec2 slope=(gl_Position.xy/max(range,.1)-lens.zw)/lens.xy;
  vec2 motion=vec2(dot(vel,right),dot(vel,up))-slope*dot(vel,fwd);
  stretch=.169*motion.yx;
  gl_PointSize=clamp(height*(.03+.041*seed*seed)*(1.+.61*length(stretch))/max(.1,range),1.3,9.);
  float alpha=smoothstep(0.,.075,q)*(1.-smoothstep(.54,1.,q));
  mote=vec2(alpha*(.29+.71*seed),step(.24,fract(73.21*seed)));
}`;
export const sprayF =
  fs +
  `
in vec2 mote;
in vec2 stretch;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float a=1.-smoothstep(.1,1.,length(vec3(p,dot(stretch,p))));
  // Shadowed flecks scatter some of the same light as the foam.
  vec3 lee=mix(vec3(.348,.238,.54),vec3(.201,.132,.381),uNight);
  vec3 sun=mix(vec3(1.,.982,.938),vec3(.886,.859,1.),uNight);
  outColor=vec4(mix(lee,sun,mote.y),a*mote.x*(.38+.22*mote.y));
}`;
