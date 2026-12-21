import { STOCK } from './house.js';
import { BASE } from './opening-flight.js';

export const PRINT=BASE+/* glsl */ `
// DIAL_OPENING
uniform highp sampler2DArray uFilm;
uniform float uNight;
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
    image+=vec3(1.,.91,.75)*(.16*gleam+.035*preview);
    ink=mix(ink,image,1.-smoothstep(-aa,aa,edge));
  }
  ink+=vec3(.89,.31,.12)*preview*(1.-smoothstep(1.,4.,abs(edge-5.)));
  // A low shadow travels below the lifting bands of the print.
  vec2 r=q/218.;
  float height=ramp(.097,.159);
  float y=abs(r.y-label(r.x-.08*height)-.19*height);
  ink*=1.-.61*(1.-smoothstep(.24,.4+.24*height,y))*height;
  return mix(desk,ink,card.a);
}

// Light travels up the paper from the wet edge. Torn fibres on the
// surface catch the light in little groups parallel to the last stroke.
vec3 sheet(vec2 q, vec3 night, vec2 px) {
  vec2 uv=q*side()/uView;
  float x=uv.x;
  float time=ramp(.774,.901);
  float t=ramp(.766,.808);
  float deck=crossSheet(x);
  float drift=.021*sin(PI*time)*sin(4.*x+time*5.);
  float front=uv.y-deck+drift-.313+1.1*time;
  float tooth=noise(vec2(px.x*.041,px.y*.47));
  float cloud=fbm3(vec2(x*3.1,front*6.2));
  float fibre=hash(floor(px));
  float wet=front+(cloud-.46)*.115+(tooth-.5)*.027;
  float heat=bell((wet-.064)*5.3);
  float light=smoothstep(-.125,.226,wet);
  vec3 cool=mix(vec3(.042,.155,.225),vec3(.24,.135,.242),smoothstep(-.1,.5,x));
  vec3 dye=mix(vec3(1.,.394,.073),vec3(.798,.115,.232),smoothstep(-.44,.02,x));
  dye=mix(dye,vec3(.087,.481,.696),smoothstep(-.044,.327,x));
  float comb=bell(4.*sin(567.*wet+19.*cloud+x*41.));
  vec3 edge=mix(night,cool,heat*.76)+dye*heat*(.187+.31*cloud+.16*comb+.071*fibre);
  edge+=vec3(1.,.759,.414)*bell(wet*28.)*(.32+.35*tooth);
  vec3 stock=aboutPaper(px);
  vec3 wetPaper=stock+mix(vec3(.018,.012,-.06),vec3(.144,.078,.009),uNight)*heat;
  // The last travelling glint leaves the same dry sheet used by the band.
  return mix(mix(night,mix(edge,wetPaper,light),t),stock,ramp(.901,.918));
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
    float night=mix(ramp(.095,.159),ramp(.079,.139),smoothstep(216.,466.,length(uv)));
    c=mix(print,c,night);
  }
  if(P>.101 && P<.918) {
    vec2 fog=q+.14*vec2(sin(14.*P),cos(12.*P));
    float halo=bell(length(fog)*1.29);
    c+=(vec3(.068,.031,.061)*halo+.019*grain)*ramp(.101,.251);
    c+=vec3(.08,.094,.17)*bell(length(fog-vec2(-.42,-.22))*1.87)*ramp(.33,.488);
    c+=vec3(.108,.014,.041)*bell(length(fog-vec2(.47,.08))*2.)*ramp(.339,.507);
    // Warm, matte desk. Soft light travels with the glass and catches the
    // grain on the side nearest the point.
    if(P>.264) {
      float stage=ramp(.264,.42);
      float lamp=bell(length(q-vec2(-.16,-.18))*1.43);
      float edge=bell(length(q-vec2(.48,.24))*1.6);
      vec3 desk=vec3(.018,.031,.066)+vec3(.101,.084,.136)*lamp+vec3(.073,.023,.024)*edge;
      desk+=vec3(.012,.057,.092)*bell(length(q-vec2(-.6,.08))*2.);
      desk+=.026*grain+.026*(noise(px*.43)-.5)+.012*(noise(px*vec2(.24,.7))-.5);
      if(P<.705) {
        vec4 pen=penFrame();
        vec2 t=tipSpace(q,pen);
        vec2 ink=pen.xy;
        float hold=ramp(.33,.417)*(1.-ramp(.665,.702));
        float o=max(0.,t.x);
        float shade=bell((t.y-.05-.32*o-.22*uPen.w)/(.086+.32*o+.21*uPen.w));
        shade*=smoothstep(-.13,.13,t.x)*(1.-smoothstep(1.,5.,t.x));
        desk*=1.-.72*hold*shade;
        desk+=vec3(.11,.064,.031)*bell(length(q-ink)*9.)*hold*(1.-uPen.w);
      }
      c=mix(c,desk,stage);
      if(P>.76) c=sheet(q,c,px);
    }
  } else if(P>=.918) c=aboutPaper(px);
  float light=ramp(.123,.209)*(1.-ramp(.322,.405));
  vec2 pt=rot(.35)*(q+vec2(.29,-.2));
  c+=light*vec3(.138,.065,.036)*bell(length(pt)*2.23);
  c+=light*vec3(.011,.118,.141)*bell(length(q-vec2(-.388,.21))*1.89);
  float passage=ramp(.135,.21)*(1.-ramp(.22,.33));
  vec2 caustic=q-vec2(.72-1.44*ramp(.148,.304),.08);
  c+=passage*vec3(.219,.109,.037)*bell(length(caustic*vec2(2.96,3.87)));
  // A sliver of daylight through the open end of the barrel.
  // When the sixth sheet seats, only the tiny nib reflection survives.
  if(P>.167 && P<.315) {
    float through=ramp(.167,.222)*(1.-ramp(.267,.315));
    vec2 at=rot(.52)*(q-eyelet());
    float rad=length(at);
    vec3 lamp=vec3(1.,.48,.087)*bell(rad*4.9)*.53;
    lamp+=vec3(.98,.85,.61)*bell(rad*19.4)*.55;
    lamp+=vec3(1.,1.,.96)*bell(length(at*vec2(52.,121.)));
    c+=lamp*through;
  }
  color=vec4(c,1.);
}
`;
