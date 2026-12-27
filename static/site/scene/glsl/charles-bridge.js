// Longfellow Bridge in side elevation. Sample the same geometry above
// the water and in the river's displaced reflection. One unit = 1/1000
// of the bridge projection, with the track 100 units above the river.
export const BRIDGE = /* glsl */ `
const vec3 brInk=vec3(.005,.012,.032);
const vec3 brBlue=vec3(.037,.094,.18);
const vec3 brGold=vec3(1.,.69,.27);
float brCover(float d,float aa){return 1.-smoothstep(-aa,aa,d);}
float brBox(vec2 p,vec2 extent){
  vec2 d=abs(p)-extent;
  return max(d.x,d.y);
}
// The right springing of the first span catches the reflection. The
// moving highlight meets the headlight above the crown at 15.26 s.
float brGlint(){return mix(209.,50.,beat(14.87,15.59));}
float brArch(float a){return 73.-65.*a*a;}

// Four cars, three pairs of doors per car, as in the About Me print.
// The windows travel with the train. The band of light passing through
// them stays fixed in the world under the sun.
vec3 brTrain(vec3 c,float x,float y,float flare,float aa){
  if(abs(x)>416.||y< -6.||y>53.)return c;
  float local=mod(x,156.)-78., u=abs(local);
  float nose=x-311.;
  if(abs(x)<312.){
    float side=u-75.5;
    if(x>298.)side=nose+max(0.,y-15.)*.18;
    float car=max(max(side,abs(y-25.)-18.),side+y-39.);
    float bogie=brBox(vec2(u-50.,y-5.),vec2(13.,5.));
    float vent=brBox(vec2(u-31.,y-44.),vec2(19.,2.));
    float under=min(bogie,max(abs(y-9.)-2.,abs(x)-303.));
    c=mix(c,brInk,brCover(min(vent,under),aa));

    float door=min(u,abs(u-47.));
    float panel=brCover(brBox(vec2(door,y-24.),vec2(8.,14.)),aa);
    float stripe=brCover(abs(y-17.)-5.2,aa);
    vec3 paint=brBlue*(.57+.52*panel);
    paint+=vec3(.82,.083,.047)*stripe*(1.-panel)*(.63+.47*flare);
    paint+=brGold*brCover(abs(y-42.)-.85,aa)*(.32+.74*flare);
    paint*=1.-.75*brCover(door-.76,aa);
    float panes=brBox(vec2(abs(u-23.5)-7.,y-29.),vec2(5.7,5.7));
    float cab=brBox(vec2(u-65.,y-29.),vec2(7.,6.3));
    float doors=brBox(vec2(door-3.6,y-29.),vec2(2.6,5.));
    float glass=brCover(min(min(panes,cab),doors),aa);
    float variation=fract(floor((x+312.)/11.75)*.618);
    paint+=glass*mix(brGold,vec3(1.,.97,.78),flare)*(.19+.34*variation+.8*flare);
    c=mix(c,paint,brCover(car,aa));
  }
  vec2 d=vec2(nose,y-17.);
  float beam=exp(-abs(d.x)*.046-abs(d.y)*.52);
  float lamp=exp(-dot(d,d)*.028);
  return c+vec3(1.,.86,.47)*(beam+1.4*lamp);
}

// Battered granite shafts with a projecting cornice, arched openings
// and a faceted cap. Only the side facing the sunrise catches a rim.
vec3 brTower(vec3 c,float x,float y,float aa){
  float u=abs(x);
  if(u>39.)return c;
  float foot=31.-.18*y;
  float shaft=23.-.052*y;
  float drum=15.-.04*(y-150.);
  float cap=16.-.72*(y-179.);
  float width=y<39.?foot:y<148.?shaft:y<179.?drum:y<196.?cap:1.3;
  float ledge=min(abs(y-146.)-4.,abs(y-94.)-2.);
  float sill=min(brBox(vec2(u,y-36.),vec2(27.,3.)),max(u-20.,ledge));
  sill=min(sill,brBox(vec2(u,y-177.),vec2(16.,2.)));
  sill=min(sill,brBox(vec2(u,y-195.),vec2(4.,2.)));
  float wall=min(max(u-width,y-205.),sill);
  float sunny=smoothstep(-2.,1.,x);
  vec3 stone=brInk+brBlue*(.16+.35*sunny+.19*step(7.,x));
  stone*=1.-.71*brCover(sill,aa);
  float cornice=brCover(min(abs(y-150.),abs(y-179.))-.8,aa);
  stone+=brGold*sunny*(.56*brCover(abs(wall)-1.1,aa)+.24*cornice);
  float slit=min(u,abs(u-9.));
  float opening=max(154.-y,length(vec2(slit,max(0.,y-167.)))-2.25);
  stone=mix(stone,mix(brGold,c,.44),brCover(opening,aa)*.78);
  return mix(c,stone,brCover(wall,aa));
}

vec3 bridge(vec3 behind,vec2 p,float train,float sunX,float pixel){
  if(p.y<0.||p.y>.21)return behind;
  float aa=clamp(640.*pixel,.3,3.);
  float x=1000.*p.x, y=1000.*p.y;
  float dx=x-1000.*sunX, flare=exp(-dx*dx*.000079);
  vec3 c=behind;
  float span=246.;
  float pier=mod(x+.5*span,span)-.5*span;
  if(y<105.){
    // The deck sits on open steel spandrels above curved arch ribs.
    float a=1.-abs(pier)*2./span;
    float rib=y-brArch(a);
    float post=abs(mod(x+10.25,20.5)-10.25);
    float brace=abs(mod(x+.52*y,20.5)-10.25);
    float web=max(max(-rib,y-89.),min(post-1.1,brace-.78));
    float arch=min(web,abs(rib-3.8)-4.4);
    float base=abs(pier)-(13.-.081*y);
    float cap=brBox(vec2(pier,y-50.),vec2(14.,3.));
    float frame=min(min(arch,max(base,y-51.)),cap);
    frame=min(frame,abs(y-93.)-7.);
    vec3 steel=brInk+brBlue*(.22+.64*brCover(abs(y-92.)-1.3,aa));
    steel+=brGold*(.12+.64*flare)*(brCover(abs(y-99.)-.75,aa)
           +.52*brCover(abs(rib-.55)-.86,aa)*smoothstep(12.,20.,abs(pier)));
    c=mix(c,steel,brCover(frame,aa));
    if(seconds>14.8 && seconds<15.39 && x>0. && x<span){
      float across=x-brGlint();
      float hot=gauss(across/12.);
      float tail=gauss(across/67.)*smoothstep(-22.,9.,across);
      float light=beat(14.8,14.94)*(1.-beat(15.23,15.39));
      // Follow the steel itself, including the foreshortened lower
      // edge close to the pier. The river samples the same stroke.
      float d=(rib-1.3)*inversesqrt(1.+1.12*a*a);
      float edge=gauss(d/max(1.62,1.62*aa));
      vec3 stroke=brGold*(.50*hot+.28*tail)*gauss(d/6.);
      stroke+=mix(brGold,pearl,hot)*edge*(1.32*hot+1.04*tail);
      c+=light*(stroke+amber*.31*hot*gauss(d/17.));
    }
  }
  c=brTrain(c,dx-2480.*(train-.58),y-100.,flare,aa);
  // Foreground lamps pass in front of the train and behind the towers.
  float lampX=abs(pier)-.25*span;
  vec2 lamp=vec2(lampX,y-139.);
  float pole=brBox(lamp+vec2(0.,21.),vec2(.94,20.));
  float housing=max(abs(lamp.x)-4.2,abs(lamp.y)-5.);
  c=mix(c,brInk,brCover(min(pole,housing),aa));
  c+=brGold*(brCover(length(lamp)-2.4,aa)+.27*exp(-dot(lamp,lamp)*.014));
  return brTower(c,span-abs(x),y,aa);
}
`;
