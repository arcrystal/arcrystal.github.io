import { STOCK } from './house.js';
import { BASE } from './opening-flight.js';

export const PRINT=BASE+/* glsl */ `
// DIAL_OPENING
uniform highp sampler2DArray uFilm;
uniform sampler2D uPaths;
${STOCK}
vec3 paper(vec2 px) {
  float g=noise(px*.9)*.6+noise(px*.23)*.4;
  return seaGlass(px/uView,g);
}
vec3 photograph(float index,vec2 uv,float lod) {
  return textureLod(uFilm,vec3(clamp(uv,0.,1.),index),lod).rgb;
}

uniform vec2 uChoice;
uniform vec4 uReel;
uniform sampler2D uStock,uWindow;
out vec4 color;

float box(vec2 q,vec2 ext,float corner) {
  vec2 d=abs(q)-ext+corner;
  return length(max(d,0.))+min(max(d.x,d.y),0.)-corner;
}
vec3 reel(vec2 px) {
  vec2 q=rot(-uReel.w)*(px-uReel.xy)/uReel.z;
  float d=length(q);
  float aa=max(.1,uView.x/uPixels.x/uReel.z);
  float down=smoothstep(.061,.15,P+.014*(px.y/uView.y-.5));
  vec3 desk=mix(paper(px),vec3(.082,.109,.126),down);
  float shadow=length(px-uReel.xy-vec2(11.,20.)*uReel.z)/uReel.z;
  desk*=1.-.22*(1.-smoothstep(475.,552.,shadow))-.19*(1.-smoothstep(482.,505.,shadow));
  if (d>502.) return desk;
  vec4 card=textureLod(uStock,q*.001+.5,log2(aa*1.8));
  // Lift the original ink out of the label as the silk takes its
  // place. Leave the paper and lettering visible underneath.
  float blank=(1.-smoothstep(215.,218.,d))*(1.-smoothstep(37.,52.,q.y));
  vec3 ink=mix(card.rgb,vec3(.063,.184,.224),blank*ramp(.072,.095));
  float seed=noise(q*.59)*.52+noise(q*.124)*.48;
  ink+=.053*(seed-.5)+.043*(hash(floor(px))-.5);
  ink*=1.-.12*down;
  float span=TAU/float(textureSize(uFilm,0).z);
  float k=floor(mod(atan(q.x,-q.y),TAU)/span);
  vec2 slot=rot(-(k+.5)*span)*q+vec2(0.,373.5);
  float edge=box(slot,vec2(109.,81.5),3.);
  float preview=uChoice.y*float(abs(uChoice.x-k)<.5)*(1.-smoothstep(0.,.07,P));
  if (edge<aa) {
    vec2 uv=slot/vec2(218.,163.)+.5;
    vec3 image=photograph(k,uv,log2(aa*960./218.));
    if (preview>.001) image=mix(image,texture(uWindow,vec2(uv.x,1.-uv.y)).rgb,preview);
    float rim=1.-smoothstep(0.,5.,-edge);
    float gleam=exp(-abs(uv.x-.4*uv.y+1.22-2.9*smoothstep(.018,.174,P)) * 9.);
    image*=1.-.36*rim;
    image+=mix(vec3(.79,.984,.98),vec3(1.,.81,.52),uNight)*(.16*gleam+.035*preview);
    ink=mix(ink,image,1.-smoothstep(-aa,aa,edge));
  }
  ink+=vec3(.89,.31,.12)*preview*(1.-smoothstep(1.,4.,abs(edge-5.)));
  ink+=sealReflection(q)*(1.-.67*ink);
  // A low shadow travels below the lifting bands of the print.
  vec2 r=q/218.;
  float height=ramp(.097,.159);
  float y=abs(r.y-label(r.x-.08*height)-.19*height);
  ink*=1.-.61*(1.-smoothstep(.24,.4+.24*height,y))*height;
  return mix(desk,ink,card.a);
}

// Reconstruct the height of the actual return stroke in the same space
// as TRACE_VS. Its arc samples are nearly uniform in x. Interpolate the
// nearest chord, including the move onto the measured rail.
vec2 flourish(float x) {
  float count=float(textureSize(uPaths,0).x-1)-uFrame.w;
  float spread=ramp(.77,.854);
  vec2 a=texelFetch(uPaths,ivec2(int(uFrame.w),0),0).xy;
  vec2 b=texelFetch(uPaths,ivec2(int(uFrame.w+count),0),0).xy;
  vec2 ends=mix(vec2(a.x,b.x)*uFrame.z,vec2(rail(0.).x,rail(1.).x),spread);
  float t=(x-ends.x)/(ends.y-ends.x);
  float i=clamp(floor(t*count),0.,count-1.);
  int k=int(uFrame.w+i);
  vec2 left=mix(texelFetch(uPaths,ivec2(k,0),0).xy*uFrame.z,rail(i/count),spread);
  vec2 right=mix(texelFetch(uPaths,ivec2(k+1,0),0).xy*uFrame.z,rail((i+1.)/count),spread);
  float f=(x-left.x)/(right.x-left.x);
  float outside=f-clamp(f,0.,1.);
  f=clamp(f,0.,1.)+outside/(1.+.3*abs(outside));
  float head=(uPen.z-uFrame.w)/count;
  float reach=.74*ramp(.724,.816);
  float wet=smoothstep(-.04-reach,.042,t-head)*(1.-smoothstep(.932,1.02+reach,t));
  return vec2(mix(left.y,right.y,f),wet*ramp(.68,.695));
}

vec3 sheet(vec2 q,vec3 desk,vec2 px) {
  vec2 ink=flourish(q.x);
  float depth=q.y-ink.x;
  float dawn=ramp(.727,.827);
  float along=mix(ink.y,1.,ramp(.757,.816));
  vec3 glint=mix(vec3(1.,.776,.312),vec3(1.,.397,.118),uNight);
  // Only the drawn underside of the line catches light at first.
  float lip=bell((depth-.012)/(.007+.031*dawn));
  float pooled=bell((depth-.014)/(.043+.275*dawn));
  desk+=glint*along*(.195*lip+.105*pooled)*(1.-ramp(.78,.838));
  if(P<=.727) return desk;

  // The stripe widens into broken reflections below the ink. As the
  // camera pulls back they gather below the sun in the live engraving.
  float d=depth*side()/uView.y;
  float spread=ramp(.748,.826);
  float water=1.-smoothstep(.47*spread,.141+.86*spread,d);
  float tooth=noise(px*vec2(.026,.49));
  float ripple=noise(vec2(10.*q.x+tooth,d*83.-4.*spread));
  float under=smoothstep(-.01,.031,d);
  float bed=under*along*water*dawn;
  float dx=q.x-rail(.596).x;
  float shaft=bell((dx+.24*(ripple-.5))*(2.21+2.6*uNight));
  float glimmer=smoothstep(.54,.91,.68*ripple+.32*tooth);
  vec3 amber=mix(vec3(.567,.326,.165),vec3(.184,.09,.061),uNight);
  vec3 river=amber+glint*(.034+.13*ripple+.17*shaft);
  river+=vec3(1.,.837,.568)*glimmer*(.168+.51*shaft);
  vec3 c=mix(desk,river,bed);
  if(P<=.78) return c;

  // Let the bright sky reach the top only after the writing has passed.
  float rise=ramp(.797,.895);
  float front=d+.85*rise;
  float cloud=fbm3(vec2(q.x*2.1,front*6.2));
  float wet=front+(cloud-.46)*.113+(tooth-.5)*.016;
  float heat=bell((wet+.033)*5.3)*ramp(.78,.823);
  vec3 cool=mix(vec3(.049,.167,.248),vec3(.24,.132,.215),smoothstep(-.1,.5,q.x));
  c=mix(c,cool,heat*.65)+glint*heat*(.189+.44*cloud+.038*tooth);
  vec3 stock=aboutPaper(px);
  vec3 lit=stock+mix(vec3(.018,-.064,-.184),vec3(.173,.088,.009),uNight)*heat;
  float clear=smoothstep(-.164,.184,wet)*ramp(.788,.851);
  c=mix(c,lit,clear);
  c+=glint*bed*(.083+.29*shaft)*glimmer*clear;
  return mix(c,stock,ramp(.842,.918));
}

void main(){
  vec2 px=vec2(gl_FragCoord.x,uPixels.y-gl_FragCoord.y)*uView/uPixels;
  vec2 q=(px-.5*uView)/side();
  float grain=hash(gl_FragCoord.xy)-.5;
  vec3 c=mix(vec3(.029,.084,.119),vec3(.01,.008,.036),uNight);
  if(P<.194) {
    vec3 print=reel(px);
    vec2 uv=rot(-uReel.w)*(px-uReel.xy)/uReel.z;
    // Let the unprinted margins disappear first. This keeps the outer
    // edge of the reel from leaving two arcs behind the unfurling cloth.
    float night=mix(ramp(.095,.159),ramp(.079,.139),smoothstep(216.,466.,length(uv)));
    c=mix(print,c,night);
  }
  if(P>.101 && P<.918) {
    vec2 fog=q+.14*vec2(sin(14.*P),cos(12.*P));
    float halo=bell(length(fog)*1.29);
    vec3 bounce=mix(vec3(.058,.108,.139),vec3(.041,.059,.119),uNight);
    c+=(bounce*halo+.019*grain)*ramp(.101,.251);
    c+=vec3(.08,.094,.17)*bell(length(fog-vec2(-.42,-.22))*1.87)*ramp(.33,.488);
    c+=vec3(.108,.014,.041)*bell(length(fog-vec2(.47,.08))*2.)*ramp(.339,.507);
    // Hold the writing in the deep blue of the desk. The window grazes
    // the grain below it. At night a smaller pool follows the nib.
    if(P>.264) {
      float stage=ramp(.264,.42);
      float lamp=bell(length(q-vec2(-.16,-.18))*1.43);
      float edge=bell(length(q-vec2(.48,.24))*1.6);
      vec2 low=rot(.31)*(q-vec2(-.46,.33));
      float pane=bell(length(low*vec2(1.34,3.18)));
      vec3 day=vec3(.024,.065,.141)+vec3(.065,.115,.171)*lamp+vec3(.113,.044,.056)*edge;
      day+=vec3(.077,.174,.194)*pane;
      vec3 night=vec3(.009,.013,.037)+vec3(.046,.061,.126)*lamp+vec3(.079,.022,.033)*edge;
      vec3 desk=mix(day,night,uNight);
      desk+=.026*grain+.026*(noise(px*.43)-.5)+(.016+.043*pane*(1.-uNight))*(noise(px*vec2(.24,.7))-.5);
      if(P<.705) {
        vec4 pen=penFrame();
        vec2 t=tipSpace(q,pen);
        vec2 ink=pen.xy;
        float hold=ramp(.33,.417)*(1.-ramp(.665,.702));
        float o=max(0.,t.x);
        float shade=bell((t.y-.05-.32*o-.22*uPen.w)/(.086+.32*o+.21*uPen.w));
        shade*=smoothstep(-.13,.13,t.x)*(1.-smoothstep(1.,5.,t.x));
        float source=hold*(1.-ramp(.666,.684));
        float beam=bell(length((q-ink)*vec2(3.9,5.2)));
        desk+=uNight*vec3(.203,.092,.035)*beam*source;
        desk*=1.-.72*hold*shade;
        desk+=vec3(.113,.083,.035)*bell(length(q-ink)*9.)*source*(1.-uPen.w);
      }
      c=mix(c,desk,stage);
      if(P>.68) c=sheet(q,c,px);
    }
  } else if(P>=.918) c=aboutPaper(px);
  float light=ramp(.123,.209)*(1.-ramp(.322,.405));
  vec2 pt=rot(.35)*(q+vec2(.29,-.2));
  c+=light*mix(vec3(.146,.158,.146),vec3(.096,.044,.034),uNight)*bell(length(pt)*2.23);
  c+=light*vec3(.011,.086,.107)*bell(length(q-vec2(-.388,.21))*1.89);
  float passage=ramp(.135,.21)*(1.-ramp(.22,.33));
  vec2 caustic=q-vec2(.72-1.44*ramp(.148,.304),.08);
  c+=passage*mix(vec3(.16,.236,.204),vec3(.228,.112,.041),uNight)*bell(length(caustic*vec2(2.96,3.87)));
  // A sliver of daylight through the open end of the barrel.
  // When the sixth sheet seats, only the tiny nib reflection survives.
  if(P>.167 && P<.315) {
    float through=ramp(.167,.222)*(1.-ramp(.267,.315));
    vec2 at=rot(.52)*(q-eyelet());
    float rad=length(at);
    vec3 lamp=mix(vec3(.67,.815,.837),vec3(1.,.48,.087),uNight)*bell(rad*mix(4.,6.,uNight))*.53;
    lamp+=vec3(.98,.85,.61)*bell(rad*19.4)*.55;
    lamp+=vec3(1.,1.,.96)*bell(length(at*vec2(52.,121.)));
    c+=lamp*through;
  }
  color=vec4(c,1.);
}
`;
