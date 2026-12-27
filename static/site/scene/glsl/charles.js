import {NOISE} from './common.js';
import {STOCK} from './house.js';
import {ink,vec} from '../plot-palette.js';
import {view} from './fold.js';
import {BRIDGE} from './charles-bridge.js';

export const CHARLES_FS=view+NOISE+/* glsl */`
#define uNight night
#define uView windowPx.zw
uniform vec4 windowPx,beam,lines[4];
${STOCK}
${BRIDGE}
uniform vec3 paper;
uniform float trainShift;
uniform sampler2D scene;
in vec2 screen;
out vec4 color;

vec3 at(vec2 uv){
  return texture(scene,.5+uv*vec2(size.y/size.x,1.)).rgb;
}
vec3 crossRiver(vec2 uv,float tide,float train,float pixel){
  float bank=tide;
  vec2 q=uv;
  float y=q.y-bank;
  vec4 front=texture(scene,.5+uv*vec2(size.y/size.x,1.));
  float enter=beat(13.59,14.54);
  float depth=max(0.,-y);
  float scale=bridgeScale();
  // The bridge moves past more quickly than the distant city.
  float drift=.34*(1.-river)+.036*(1.-beat(14.66,15.6));
  float pier=bank-mix(1.05,.151-.025*phone,river);
  float sunX=sunrise().x;
  vec2 shore=q;
  float wave=0.;
  float grain=0.;
  if(y<0.){
    float speed=min(seconds,15.6)-14.48;
    float inv=1./(.13+depth);
    vec2 p=vec2(q.x*inv,-inv)*vec2(3.,11.);
    float swell=noise(p+vec2(.0,speed*3.));
    float chop=noise(p*vec2(2.8,4.1)+vec2(4.,speed*7.+swell));
    grain=noise(uv*vec2(96.,693.)+vec2(speed*2.,swell*3.-speed*13.));
    wave=.49*swell+.32*chop+.19*grain;
    float amp=.008+.32*depth;
    shore=vec2(q.x+(chop-.5)*amp,bank+depth*.88+(wave-.5)*amp*2.9);
  }
  vec3 c=front.rgb;
  if(y<0.){
    c=at(shore);
    float flood=beat(14.06,15.37);
    float path=1.-smoothstep(-.065,.065,depth+.067-flood*.68);
    float x=q.x-sunX;
    float reflection=gauss((x+(wave-.5)*depth*.95)/(.024+.13*depth));
    float highlights=gauss(x/(.092+.29*depth));
    float glints=smoothstep(.46,.77,wave*.7+grain*.3);
    float glare=reflection*(.45+1.8*glints)+highlights*(glints*.98+.22);
    c=mix(c*(.87-.27*depth),ink+blue*(.38+.73*wave),.24);
    float line=abs(q.x-.031-.16*depth);
    float runway=gauss(line/(.027+.24*depth));
    c=mix(ink+blue*.32+c*.28+gold*runway*glints*.71,c,river);
    // Diffuse skylight remains in the shadows of the far bank.
    float direct=mix(.40,1.,front.a);
    c*=mix(.68,1.,front.a);
    c+=gold*glints*.12+path*(gold*glare+pearl*reflection*glints)*direct;
    if(seconds<14.97){
      // The last glint on the folded sheet breaks into horizontal
      // fragments of light. Catch them on the rising bridge rib.
      float fit=1.-.36*phone;
      vec2 spark=shoreGlint();
      // The swell bends the reflection into the opening just clear
      // of the granite tower as it comes up into view.
      spark-=vec2((.098-.012*phone)*beat(14.18,14.75),(.038+.017*phone)*beat(14.12,14.75));
      float xArc=brGlint();
      vec2 rib=vec2(xArc,brArch(xArc/123.-1.)+1.3)*(.001*scale);
      rib+=vec2(-drift,pier-bank);
      spark=mix(spark,rib,beat(14.67,14.93));
      vec2 delta=(vec2(q.x,y)-spark)/fit;
      float breadth=beat(13.59,14.33)*(1.-beat(14.69,14.9));
      float stripe=delta.y+.014*(wave-.5)*breadth;
      float glint=gauss(delta.x/(.012+.017*breadth))*gauss(stripe/max(.0022,pixel/fit));
      float sheen=gauss(delta.x/.042)*gauss(delta.y/.024);
      float hot=gauss(length(delta)/.008);
      float handoff=1.-beat(14.8,14.97);
      c+=handoff*(gold*sheen*(.28+1.17*glints)+pearl*(.78*hot+1.16*glint));
    }
  }
  if(river>0.){
    // The viaduct is nearer than the far shore. Clear its leading edge
    // before the train arrives, and reflect it about its own footings.
    float dy=q.y-pier;
    vec2 p=vec2(q.x+drift,dy);
    if(dy<0.)p=vec2(shore.x+drift,-dy+(wave-.5)*(.03-dy));
    c+=river*amber*gauss((y+.038)*13.)*(.22+.47*wave)*(.5+.5*gauss((q.x-sunX)*4.));
    vec3 line=bridge(c,p/scale,train,(sunX+drift)/scale,pixel/scale);
    c=mix(c,line,dy<0.?.41:1.);
  }
  return mix(front.rgb,c,enter);
}

// Each line has a separate beam. At the moving cut its tip follows
// measured ink, from the cap to the crossbar to the foot of the glyph.
vec3 burn(vec3 c,vec2 px,vec2 sun){
  vec2 v=px-sun;
  vec2 edge=px-vec2(beam.x,beam.y);
  c+=beam.w*vec3(1.,.65,.28)*.49*gauss(length(v)/(.34*size.y));
  float pixel=max(.6,fwidth(px.x));
  // Only fragments within reach of a ray need to scan the text lines.
  vec2 lo=min(sun,beam.xy)-vec2(52.,28.);
  vec2 hi=max(sun,beam.xz)+vec2(52.,28.);
  if(any(lessThan(px,lo))||any(greaterThan(px,hi)))return c;
  float mist=0., core=0., tips=0., ember=0.;
  for(int i=0;i<16;i++){
    // etch.js packs the local height and the illuminated ink coverage.
    float row=lines[i/4][i%4];
    if(row<=0.)continue;
    float h=floor(row)/16.,heat=fract(row);
    vec2 end=vec2(edge.x,edge.y-h);
    vec2 segment=v-end;
    float span=max(dot(segment,segment),1.);
    float along=clamp(dot(segment,v)/span,0.,1.);
    vec2 d=v-segment*along;
    if(dot(d,d)>2304.)continue;
    // Air above the warm paper bends the fan. Keep the two ends fixed,
    // broaden the light at the sun and bring it to a focus at the ink.
    float phase=beam.x*.023+float(i)*2.4;
    float arch=4.*along*(1.-along);
    float invSpan=inversesqrt(span);
    vec2 normal=vec2(-segment.y,segment.x)*invSpan;
    float bow=min(16.,.016*span*invSpan)*arch;
    float bend=(.78+.47*sin(phase+along*4.))*bow;
    d-=normal*bend;
    float r=dot(d,d);
    float glint=.5+.5*sin(phase-8.*along);
    float weight=i==0?1.:.48+.22*glint;
    float energy=weight*sqrt(heat);
    float width=.43*pixel+.26*weight+1.22*(1.-along);
    float focus=.27+.73*along*along;
    float halo=3.+12.*(1.-along);
    float filament=exp(-r/(width*width));
    // A faint split image in the longest shaft, recombining at the nib.
    if(i==0){
      float split=dot(d,normal)+bow*(.31+.44*glint);
      filament+=.43*arch*gauss(split*1.3);
    }
    core=max(core,energy*focus*(.72+.44*glint)*filament);
    mist=max(mist,energy*(.61*exp(-r/(halo*halo))+.23*exp(-r*.0028)));
    if(abs(end.x)<40. && abs(end.y)<24.){
      float hot=weight*heat;
      float spark=exp(-dot(end,end)*(.36-.19*weight));
      float star=gauss(end.x*.082)*gauss(end.y*1.36)+gauss(end.x*1.52)*gauss(end.y*.15);
      tips=max(tips,hot*(2.15*spark+(.39+glint)*star));
      ember=max(ember,hot*(1.42*exp(-dot(end,end)*.018)+.5*gauss(end.x*.087)*gauss(end.y*.064)));
    }
  }
  // Amber penumbra keeps the hot filament legible even on yellow paper.
  c=mix(c,vec3(1.,.37,.024),beam.w*min(.88,.54*mist+.75*ember));
  return c+beam.w*(amber*.16*mist+pearl*(core+tips));
}
void main(){
  vec2 px=screen*windowPx.zw;
  vec2 local=px-windowPx.xy;
  vec2 uv=field(local/size);
  float pixel=fwidth(uv.y);
  vec2 sun=sunrise();
  vec2 source=windowPx.xy+size*.5+sun*vec2(size.y,-size.y);
  vec3 c;
  if(min(min(local.x,local.y),min(size.x-local.x,size.y-local.y))<0.){
    vec3 stock=mix(${vec(ink.day)},${vec(ink.night)},night);
    c=paper+aboutPaper(px)-stock;
  }else{
    // When the train is halfway across the span, hold that exposure.
    // Ease the last few metres to zero speed. The lead lamp stops at
    // x=726 in the 1000-unit viewBox used by the distance control.
    float brake=max(0.,15.6-seconds);
    float travel=brake<.32?brake*brake/.64:brake-.16;
    float train=.58+(.226*(5./3.)-.144-.311-travel*1.46+trainShift/600.)/2.48;
    c=seconds>13.59?crossRiver(uv,waterline(),train,pixel):at(uv);
    vec2 texel=vec2(1.)/size.y;
    vec3 light=vec3(0.);
    for(int i=0;i<8;i++){
      float a=float(i)*2.39996;
      vec2 offset=texel*vec2(cos(a),sin(a))*(1.8+float(i)*1.24);
      light+=max(at(uv+offset)-vec3(.51,.41,.26),0.);
    }
    vec3 tone=c+light*(.072-.041*shore);
    tone*=1.-min(.39,dot(uv,uv)*.32);
    tone+=.018*(hash(floor(local))-.5);
    c=mix(c,tone,beat(8.5,9.45));
  }
  if(beam.w>0.)c=burn(c,px,source);
  color=vec4(c,1.);
}`;
