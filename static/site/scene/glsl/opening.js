import { BASE } from './opening-flight.js';

export const PRINT=BASE+/* glsl */ `
// DIAL_OPENING
uniform highp sampler2DArray uFilm;
vec3 paper(vec2 px) {
  float g=noise(px*.9)*.6+noise(px*.23)*.4;
  return vec3(.957,.949,.933)*(.988+.024*(g-.5));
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
    image+=vec3(1.,.91,.75)*(.16*gleam+.035*preview);
    ink=mix(ink,image,1.-smoothstep(-aa,aa,edge));
  }
  ink+=vec3(.89,.31,.12)*preview*(1.-smoothstep(1.,4.,abs(edge-5.)));
  return mix(desk,ink,card.a);
}

void main(){
  vec2 px=vec2(gl_FragCoord.x,uPixels.y-gl_FragCoord.y)*uView/uPixels;
  vec2 q=(px-.5*uView)/side();
  float grain=hash(gl_FragCoord.xy)-.5;
  vec3 c=vec3(.016,.012,.03);
  if(P<.194) {
    vec3 print=reel(px);
    vec2 uv=rot(-uReel.w)*(px-uReel.xy)/uReel.z;
    float beam=dot(uv,vec2(.87,.48))+270.-600.*ramp(.036,.142);
    float shine=bell(beam*.027)+.46*bell(beam*.14);
    print+=vec3(1.,.73,.31)*.48*shine*exp(-abs(length(uv)-153.)*.008)*ramp(.035,.079);
    // Let the unprinted margins disappear first. This keeps the outer
    // edge of the reel from leaving two arcs behind the unfurling cloth.
    float night=mix(ramp(.096,.187),ramp(.079,.134),smoothstep(216.,466.,length(uv)));
    c=mix(print,c,night);
  }
  if(P>.101 && P<.966) {
    vec2 fog=q+.14*vec2(sin(14.*P),cos(12.*P));
    float halo=bell(length(fog)*1.29);
    c+=(vec3(.068,.031,.061)*halo+.019*grain)*ramp(.101,.251);
    c+=vec3(.08,.094,.17)*bell(length(fog-vec2(-.42,-.22))*1.87)*ramp(.33,.488);
    c+=vec3(.108,.014,.041)*bell(length(fog-vec2(.47,.08))*2.)*ramp(.339,.507);
    if(P>.758) {
      vec2 r=px/uView;
      float e=exposure(r);
      float flare=bell((P-.824)*38.);
      float sweep=r.x*5.-P*29.;
      float curl=r.y-.53+.19*sin(sweep);
      c+=flare*mix(vec3(.06,.16,.35),vec3(.51,.102,.048),r.x)*bell(4.2*curl);
      if(e>.99) c=paper(px);
      else if(e>-.52) {
        // The last threads split the advancing light into fine lines,
        // like reflections on the turned edge of a sheet of gold leaf.
        float strike=fbm3(vec2(r.x*3.,e*12.));
        float rim=e+.038*(strike-.5);
        float fold=r.x*9.4-64.*(P-.894);
        float bend=sin(fold)+.49*sin(1.78*fold+.9);
        float arc=e-.426+.034*bend;
        float focus=.5+.5*cos(fold*2.1);
        float aa=max(.0022,2.6/uPixels.y);
        float cord=bell(arc/aa)+.59*bell((arc-.028*cos(fold))/aa)
                  +.36*bell((arc+.036*bend+.027)/aa);
        vec3 colour=mix(vec3(.52,.13,.4),vec3(.97,.368,.084),.5+.5*sin(fold*.59));
        c+=colour*(.33*bell((rim-.369)*5.)+.24*bell(arc*23.));
        c=mix(c,paper(px),smoothstep(.254,.789,rim));
        c+=vec3(1.,.78,.49)*(.39*bell((rim-.534)*13.)+.38*strike*bell((rim-.494)*6.));
        c+=vec3(1.,.72,.39)*cord*(.27+.5*focus);
        // Steepen the light falloff under the navigation. The ink
        // inverts locally as the bright edge passes behind each link.
        float veil=(1.-smoothstep(36.,100.,px.y))*bell((e-.37)*3.2);
        vec3 backing=mix(vec3(.045,.037,.076),vec3(1.,.958,.86),smoothstep(.35,.388,e));
        c=mix(c,backing,.74*veil);
      }
    }
  } else if(P>=.966) c=paper(px);
  float light=ramp(.123,.209)*(1.-ramp(.322,.405));
  vec2 pt=rot(.35)*(q+vec2(.29,-.2));
  c+=light*vec3(.147,.031,.074)*bell(length(pt)*2.23);
  c+=light*vec3(.014,.085,.128)*bell(length(q-vec2(-.388,.21))*1.89);
  color=vec4(c,1.);
}
`;
