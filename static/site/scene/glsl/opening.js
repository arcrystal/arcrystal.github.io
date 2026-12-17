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
  // Contact shadow left on the paper as the stripe ends lift away.
  if(P>.085 && P<.164) {
    vec2 r=q/218.;
    float height=ramp(.085,.151);
    float spread=.01+.18*height;
    float y=abs(r.y-label(r.x-.08*height)-.178*height);
    float shade=1.-smoothstep(.35-spread,.35+spread,y);
    float extent=1.+1.4*ramp(.085,.151);
    shade*=1.-smoothstep(extent-.2,extent+.1,length(r));
    ink*=1.-.46*shade*ramp(.085,.108)*(1.-ramp(.108,.164));
  }
  return mix(desk,ink,card.a);
}

// Laid stock under a raking light. The watermark, folded side flaps and
// border slip down together while the letter lifts free of the pocket.
float inside(float d,float aa) { return 1.-smoothstep(-aa,aa,d); }
float sealHeight(vec2 q) {
  float a=atan(q.y,q.x);
  float d=length(q);
  float edge=d+.027*sin(5.*a)+.053*cos(3.*a+.47)+.015*cos(11.*a);
  float wax=.99-edge;
  float rim=.18*bell((edge-.83)*8.)+.033*bell((d-.68)*26.);
  float mark=box(rot(.27)*q,vec2(.366),.094);
  float stroke=min(abs(mark),max(abs(q.x*.87+q.y*.49),mark));
  return smoothstep(-.04,.145,wax)*(.195+rim+.068*bell(stroke*23.)+.047*bell((d-.604)*54.));
}
vec3 seal(vec3 bg,vec2 p,float aa) {
  if (dot(p,p)>2.55) return bg;
  float h=sealHeight(p);
  float d=length(p-vec2(.041,.11));
  vec3 c=bg*(1.-.44*inside(d-.96,.234)-.21*inside(d-.96,.45));
  if(h==0.) return c;
  float e=max(.006,.62*aa);
  vec2 tilt=vec2(sealHeight(p+vec2(e,0.)),sealHeight(p+vec2(0.,e)))-h;
  vec3 n=normalize(vec3(-tilt,.93*e));
  float lit=max(0.,dot(n,normalize(vec3(-.63,-.76,.68))));
  float gloss=max(0.,dot(n,normalize(vec3(-.32,-.42,1.))));
  vec3 wax=vec3(.42,.026,.036)+lit*vec3(.49,.118,.058);
  wax*=.82+.18*(.4*p.x+p.y)+.32*h;
  wax+=vec3(1.,.72,.39)*(.34*pow(gloss,12.)+.31*pow(gloss,61.));
  wax+=vec3(.26,.063,.024)*smoothstep(.95,1.06,length(p));
  return mix(c,wax,smoothstep(.0,.056+aa,h));
}
vec3 post(vec2 q,vec3 stage,float grain,vec2 px) {
  float pull=pullBack(), open=openNote();
  float visible=ramp(.774,.812)*(1.-ramp(.895,.903));
  vec4 word=inscription();
  vec2 local=rot(-word.w)*(q-word.xy)/word.z;
  vec2 screen=uView/side();
  float pixel=screen.x/uPixels.x;
  float size=postSize();
  float scale=mix(uFrame.z/.529,size,pull);
  float drop=ramp(.851,.903);
  // The camera pulls high enough to see the envelope is already open.
  vec2 offset=rot(word.w)*vec2(0.,.174*scale*(1.-pull)+drop*(screen.y*.54+.24));
  vec2 env=rot(-word.w+.085*drop)*(q-offset)/scale;
  float aa=pixel/scale;
  float d=box(env-vec2(0.,.142),vec2(.5,.252),.008);
  float shade=box(env-vec2(.019,.176),vec2(.508,.264),.026);
  vec3 desk=stage*(1.-visible*(.72*inside(shade,.058)+.16*inside(d-.011,.024)));
  float u=abs(env.x);
  float flap=env.y-.189+.599*u;
  // Inside of the envelope, behind the letter.
  vec3 lining=vec3(.319,.077,.052)*(.8+env.y+.12*env.x+.18*grain);
  desk=mix(desk,lining,visible*inside(d,aa));
  vec2 centre=rot(word.w)*vec2(0.,(.174*(1.-pull)-.035)*scale);
  centre.y-=.052*sin(PI*liftNote())*size;
  centre=mix(centre,vec2(0.),open);
  vec2 extent=mix(vec2(.456,.341)*scale,screen*.64,open);
  vec2 st=rot(-word.w)*(q-centre);
  float edge=box(st,extent,.004*size);
  float depth=box(st-vec2(.026,.024)*size,extent,.006*size);
  desk*=1.-visible*(.3+.27*open)*inside(depth,.024+.049*open);
  vec2 paperUV=st/(2.*extent);
  float fiber=noise(paperUV*vec2(565.,682.))-.5;
  float laid=sin(1348.*paperUV.y)*.003+sin(227.*paperUV.x)*.002;
  vec3 cream=vec3(1.,.946,.831)-vec3(.088,.107,.136)*(.43+.46*paperUV.x+.7*paperUV.y);
  cream+=.051*grain+.04*fiber+laid;
  // Fine ruled border. It is drawn on the same plane as the ink.
  float rule=abs(edge+.022*size);
  float lines=inside(rule-.00082*size,pixel)+.6*inside(abs(rule-.005*size)-.00047*size,pixel);
  cream*=1.-vec3(.26,.41,.53)*lines;
  float curl=bell((paperUV.y+.43-.96*open)*5.)*sin(PI*open);
  cream+=vec3(.096,.094,.081)*curl;
  float openPaper=ramp(.879,.939);
  cream=mix(cream,paper(px),openPaper);
  // Let colour run along the grain from the last stroke.
  float bleed=wick(local);
  if (P<.834) {
    float fibres=fbm3(local*17.)-.47;
    float wet=bleed+.057*fibres+.011*grain;
    float capillary=bell((wet+.027)*15.);
    float edgeLight=bell((wet-.024)*42.);
    vec3 tint=mix(vec3(.72,.228,.208),vec3(.2,.315,.758),smoothstep(-.37,.42,local.x));
    tint+=vec3(.18,.19,.06)*bell((local.x+.2)*6.);
    vec3 wetPaper=mix(stage,cream,smoothstep(-.092,.12,wet));
    wetPaper+=tint*capillary*.33+vec3(.125,.105,.083)*edgeLight;
    cream=mix(wetPaper,cream,ramp(.795,.831));
  }
  float sheet=inside(edge+.00069*fiber,pixel);
  vec3 c=mix(desk,cream,sheet);
  if(visible==0.) return c;
  float fold=env.y-(.12+.62*sqrt(env.x*env.x+.002));
  float lip=min(-d,flap);
  float castShadow=bell((lip+.005)/.023);
  c*=1.-visible*(.23*castShadow+.16*bell((lip+.015)/.068))*(1.-smoothstep(.46,.53,u));
  vec2 stamp=(env-vec2(0.,.219))/.07;
  if (lip<-aa && dot(stamp,stamp)>2.55) return c;
  vec3 front=vec3(.92,.837,.715)*(.98-.118*env.x+.12*env.y);
  front+=.049*grain+.052*fiber;
  front+=vec3(.068,.075,.082)*inside(-fold,aa);
  front*=1.-.18*bell((fold+.008)*95.)-.12*bell((fold+.019)*40.);
  front+=vec3(.12,.11,.08)*bell((fold-.002)/max(.0015,aa));
  front+=vec3(.15,.13,.12)*bell((lip-.003)/max(.0018,aa));
  float margin=-d;
  float stripe=mod(env.x+.81*env.y,.112);
  float coral=inside(abs(stripe-.021)-.015,aa);
  float indigo=inside(abs(stripe-.077)-.015,aa);
  float trim=inside(abs(margin-.021)-.012,aa);
  vec3 dye=vec3(.78,.16,.117)*coral+vec3(.095,.281,.416)*indigo;
  front=mix(front,dye,.91*trim*(coral+indigo));
  front*=1.-.2*inside(abs(margin-.04)-.0009,aa);
  vec3 face=mix(c,front,inside(-lip,aa));
  return mix(c,seal(face,stamp,aa/.07),visible);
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
    // Warm, matte desk. Soft light travels with the glass and catches the
    // grain on the side nearest the point.
    if(P>.264) {
      float stage=ramp(.264,.42);
      float lamp=bell(length(q-vec2(-.16,-.18))*1.43);
      float edge=bell(length(q-vec2(.48,.24))*1.6);
      vec3 desk=vec3(.062,.023,.055)+vec3(.157,.071,.072)*lamp+vec3(.119,.016,.014)*edge;
      desk+=vec3(.021,.047,.114)*bell(length(q-vec2(-.6,.08))*2.);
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
        desk+=vec3(.273,.088,.019)*bell(length(q-ink)*7.)*hold*(1.-uPen.w);
      }
      c=mix(c,desk,stage);
      if(P>.735) c=post(q,c,grain,px);
    }
  } else if(P>=.966) c=paper(px);
  float light=ramp(.123,.209)*(1.-ramp(.322,.405));
  vec2 pt=rot(.35)*(q+vec2(.29,-.2));
  c+=light*vec3(.147,.031,.074)*bell(length(pt)*2.23);
  c+=light*vec3(.014,.085,.128)*bell(length(q-vec2(-.388,.21))*1.89);
  color=vec4(c,1.);
}
`;
