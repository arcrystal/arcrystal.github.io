// A reverse projection onto the window. The metal underneath the enamel
// stays put while the eye tips from plan view into the first city block.
import { POWER, LIFT, PLATE_END, BOARD_END } from '../afterimage-plan.js';
import { GLASS } from './folio.js';
import { TERRAIN } from '../terrain-plan.js';

// Both the native glass and the painted metal are fixed to this plane.
// Follow the horizontal, vertical and bevelled directions of the lead.
export const ETCH=/* glsl */`
vec2 onBoard(vec3 ray){
  return (uEye.xz+ray.xz*uEye.y/max(.001,-ray.y))/40.;
}
float runLength(vec2 v){
  vec2 a=abs(v)*vec2(min(1.,1.5*uPixels.y/uPixels.x),1.);
  return max(a.x,a.y)+.4142*min(a.x,a.y);
}
float etchAge(vec2 g,vec4 peaks){
  float reach=min(runLength(g-peaks.xy),runLength(g-peaks.zw));
  return t-.055*min(1.,reach/.72);
}
// The sun crosses the pane obliquely, reaching the right-hand summit
// first. Its reflection runs on over the copper after the glass fills in.
float sunAge(vec2 g){
  float across=g.x*min(1.61,1.07*uPixels.y/uPixels.x);
  return t-.05+.079*(across+.62*g.y);
}

// Two jewel cuts catch the sun before the pin lights set off. The long
// gold rays and the shorter blue ones turn together in the same plane.
vec3 summitStar(vec2 offset,float when){
  float scale=sqrt(min(1.,uPixels.x/uPixels.y));
  vec2 v=offset/scale;
  float glow=sharp(t-when,.009);
  float r=length(v);
  vec2 axis=rot(.19-4.5*t)*v;
  float flare=sharp(axis.y,.00119)*exp(-27.*abs(axis.x))+
              sharp(axis.x,.00088)*exp(-62.*abs(axis.y));
  float split=sharp(abs(axis.x)-abs(axis.y),.00113)*exp(-83.*r);
  vec3 light=vec3(1.,.413,.08)*(.29*exp(-21.*r)+.91*exp(-113.*r));
  light+=vec3(1.,.944,.71)*flare+vec3(.44,.89,1.)*.83*split;
  return light*glow;
}

vec3 burnishedGlass(vec2 q,sampler2D glassPane){
  vec2 g=onBoard(viewRay(q));
  vec2 aspect=vec2(uPixels.y/uPixels.x,1.);
  vec4 pane=textureLod(glassPane,.5+g*aspect,0.);
  if(t<=0.)return pane.rgb;
  vec4 peaks=sources(0.);
  float age=etchAge(g,peaks);
  float sun=sunAge(g);
  float light=sharp(sun,.018);
  float glow=smoothstep(-.027,.003,sun)*(1.-smoothstep(.009,.056,sun));
  float warm=smoothstep(0.,.046,t)*(1.-.9*smoothstep(.344,.465,q.y));
  float pulse=sharp(age-.014,.009);
  float trail=smoothstep(-.009,.012,age)*(1.-smoothstep(.028,.077,age));

  // Alpha is distance from the actual came in twelve-pixel units. Its
  // gradient separates the sunward lip from the one in shadow.
  float d=pane.a;
  vec2 slope=vec2(dFdx(d),dFdy(d));
  float lit=dot(slope,vec2(.81,.586))/max(.002,length(slope));
  float crown=sharp(d,.081);
  float bevel=sharp(d-.186,.057);
  float pool=exp(-3.78*d);
  float rim=sharp(d-.337,.108);
  float face=smoothstep(.088,.281,d);

  // Relight the material already in each pane. The pale antique glass
  // transmits a warm sky, with jade and blue left in the forest glass.
  vec3 gold=vec3(1.,.604,.183);
  float leaf=smoothstep(.004,.052,pane.g-pane.r);
  float ember=smoothstep(.046,.18,pane.r-max(pane.g,pane.b));
  vec3 tint=mix(gold,vec3(.091,.533,.509),leaf);
  tint=mix(tint,vec3(1.,.125,.021),ember);
  float cloud=value(g*vec2(6.3,9.4));
  float curl=value(g*vec2(29.,43.)+cloud*2.);
  float grain=.67+.27*cloud+.23*curl;
  float hot=sharp(sun+.004*(curl-.5),.0064);
  vec3 transmitted=(tint*(.3+.7*pool)+pane.rgb*.95)*grain;
  vec3 body=transmitted*face*(.21*glow+.38*light+.32*hot);
  body+=gold*light*(.14+.086*curl)+tint*.106*trail;
  body+=vec3(1.,.218,.032)*ember*(.29*glow+.66*pulse);

  // A moving reflection splits at the cut. The offset follows the local
  // slope so the near and far edges of a pane bend in opposite directions.
  float arc=d-.183-.35*smoothstep(-.012,.019,sun)-.079*lit;
  vec3 split=vec3(sharp(arc-.079,.059),sharp(arc,.053),sharp(arc+.088,.054));
  vec3 wire=mix(vec3(1.,.71,.302),ion(g),smoothstep(.013,.054,age));
  vec3 metal=wire*(.71*crown+.21*pool)*(.87*pulse+.44*light+.28*trail);
  metal+=vec3(1.,.924,.714)*bevel*(.54+.43*lit)*(.27*trail+.88*hot+.38*pulse);
  metal+=split*(.36+.22*lit)*light+vec3(.25,.63,.81)*rim*trail*(.17-.15*lit);

  // Sample each summit's ruby at the centre of its own half-module. Its
  // bright point stays fixed while the surrounding glass rolls under it.
  float span=min(${GLASS.top/GLASS.focal},${TERRAIN.size*.97}*min(1.,aspect.x));
  float cell=${GLASS.module*.5}/span;
  vec2 centre=round(g/cell)*cell;
  vec2 v=(g-centre)/cell;
  vec3 ruby=textureLod(glassPane,.5+centre*aspect,0.).rgb;
  float jewel=smoothstep(.094,.19,ruby.r-max(ruby.g,ruby.b));
  float spark=sharp(sunAge(centre)+.005*(hash(round(g/cell))-.5),.009);
  float cut=max(abs(v.x),abs(v.y));
  float ray=sharp(v.x,.054)+sharp(v.y,.057);
  vec3 glints=jewel*spark*(vec3(.56,.197,.052)+vec3(.712,.837,1.)*ray)*
              (1.-smoothstep(.05,.5,cut));
  glints+=summitStar(g-peaks.zw,.026)+summitStar(g-peaks.xy,.037);
  // Keep the fire in the rubies and a dark bevel between adjacent
  // ridges even where a spark crosses the brightest part of the sun.
  vec3 col=pane.rgb+warm*(body*(.52-.13*pulse)+.6*metal+.68*glints);
  vec3 excess=max(col-.67,0.);
  return col-excess+.34*(1.-exp(-excess/.34));
}
`;
export const BOARD=/* glsl */`
uniform vec3 uTracks[20]; // world XY, distance along the route as a fraction
uniform vec4 uBeacons;
uniform sampler2D uPlateRoom;
uniform sampler2D uCity;
${ETCH}
const vec3 nickel=vec3(.559,.609,.814);
const vec3 brass=vec3(.944,.369,.236);
float boxDist(vec2 p,vec2 extent){
  vec2 d=abs(p)-extent;
  return min(0.,max(d.x,d.y))+length(max(d,0.));
}
float stroke(float sd,float px){return 1.-smoothstep(-px,px,sd);}

// The factory eye in miniature. The slits between its nine blades rotate
// as it focuses. A curved blue reflection crosses the front glass.
vec3 sensor(vec2 p,float px,float gloss){
  float r=length(p);
  float a=atan(p.y,p.x+.00001);
  float wake=smoothstep(.059,.114,t);
  float focus=smoothstep(.108,.18,t);
  float sector=fract(a*9./(2.*PI)+1.86*r-.46*wake+.18*focus);
  float glint=.5+.5*cos(a-.77);
  float hole=.187-.078*wake+.043*focus;
  float slot=stroke(r-.304,px)*(1.-stroke(r-hole,px));
  vec3 oxide=mix(vec3(.198,.017,.052),vec3(1.,.217,.06),.11+.7*sector+.19*glint);
  vec3 red=vec3(1.,.207,.093)*(.32+.71*wake);
  vec3 flare=vec3(1.,.717,.387);
  vec3 c=vec3(.018,.012,.047)+oxide*slot*(.29+.93*wake);
  c+=slot*flare*(.22*sharp(sector-.926,.063)+wake*.72*sharp(r-hole-.011,.014));
  c+=red*(.29*sharp(r-.292,.032)+.19*sharp(r-hole,.023));
  // The last point of light will become the sun in the photograph.
  float rays=sharp(r*sin(9.*a+.11),.006)*exp(-16.*r);
  c+=flare*(sharp(r,.025)+.58*rays)*wake;
  // Concentric rings on the blackened mount catch different reflections.
  float facets=fract(a*9./(2.*PI)+.067+.22*wake);
  c+=red*(sharp(r-.379,.015)*smoothstep(.13,.27,facets)+.42*sharp(r-.337,.009));
  c+=nickel*sharp(r-.435,.011)*(.23+glint*glint+.4*gloss);
  c+=brass*sharp(r-.46,.008)*(.85-.7*glint);
  float strip=p.y-.33*p.x+1.13*sq(p.x)-.197+.041*focus;
  c+=vec3(.78,.86,1.)*stroke(boxDist(vec2(p.x+.155,strip),vec2(.119,.019)),px)*(.47+.43*gloss);
  c+=ice*.44*sharp(strip+.344,.011)*smoothstep(.06,.17,p.x)*stroke(r-.301,px);
  return c;
}

// Satin-black packages sit over a metallised fan of pins. Vary the number
// of pins with the size of the casing and rake highlights across opposite lips.
vec3 processor(vec2 p,vec2 lift,vec3 base,vec3 tint,float px,float age,float gloss,float seed,inout float cover){
  vec2 u=abs(p);
  vec2 q=u.x>u.y?p.xy:p.yx;
  float side=abs(q.x);
  float n=seed>1.?11.:6.;
  float pitch=1.31/(2.*n+1.);
  float v=abs(fract(q.y/pitch+.5)-.5)*pitch;
  float legs=boxDist(vec2(side-.841,v),vec2(.124,pitch*.258));
  float pin=stroke(legs,px)*stroke(abs(q.y)-.664,px);
  float plate=stroke(legs-.017,px)*stroke(abs(q.y)-.685,px);
  float bend=sharp(side-.812,.013)+.96*sharp(side-.938,.012);
  float power=smoothstep(.006,.047,age);
  base*=1.-.88*plate;
  base+=pin*(mix(brass,nickel,.54)*(.16+.84*bend+.34*gloss)+tint*(.1+.34*power));
  // Leave the solder at substrate level. The ceramic lid is on a second
  // plane, so the lip on the near side comes into view as the camera tips.
  float foot=boxDist(p,vec2(.697))-.044;
  base=mix(base,vec3(.014,.012,.031)+tint*.051,stroke(foot,px));
  p+=lift;
  float d=boxDist(p,vec2(.697))-.044;
  float rim=sat(dot(normalize(p+.0001),vec2(-.85,.66))*.5+.5);
  float s=stroke(d,px);
  // The casing closes inwards from the pins, leaving the iris for last.
  float seal=smoothstep(.004,.043,age+.029*min(0.,d));
  cover=mix(cover,seal,max(s,plate));
  base*=1.-.8*sharp(d,.069);
  vec3 epoxy=vec3(.019,.022,.049)+nickel*(.065*gloss+.048*rim);
  epoxy+=nickel*(.091+.59*rim)*sharp(d+.039,.019)+tint*.26*sharp(d,.011);
  epoxy+=brass*(.075+.21*gloss)*sharp(d+.119,.011);
  epoxy+=.18*nickel*sharp(length(p+vec2(.592,-.592))-.031,.01);
  if(seed>1.){
    float die=boxDist(p,vec2(.514))-.017;
    vec2 g=fract((p+.481)*vec2(5.,8.));
    float pads=smoothstep(.032,.078,min(min(g.x,1.-g.x),min(g.y,1.-g.y)));
    float k=hash(floor((p+.481)*vec2(5.,8.)));
    float etch=sharp(fract(13.*p.x)-.52,.21);
    vec3 silicon=vec3(.03,.026,.063)+tint*(.03+(.12+.17*k)*pads*(.3+.7*etch)+.074*power);
    silicon+=vec3(.17,.17,.23)*gloss+brass*.34*sharp(die+.055,.01);
    epoxy=mix(epoxy,silicon,stroke(die+.034,px));
    epoxy+=mix(nickel,brass,.43)*(.92*sharp(die,.006)+.37*sharp(die-.04,.008))*(.57+.57*rim);
    epoxy=mix(epoxy,sensor(p,px,gloss),stroke(length(p)-.477,px));
  }else if(seed>.66){
    // A narrow row of sloped cooling fins on the larger packages.
    float cap=stroke(boxDist(p,vec2(.562,.51)),px);
    float fin=fract(6.1*p.x+.5);
    float fall=.5+.45*p.y;
    vec3 alloy=mix(nickel,tint,.35)*(.29+.31*gloss+.28*fall);
    epoxy=mix(epoxy,alloy*(.16+.69*fin)*smoothstep(.12,.4,fin),cap);
  }else{
    float cut=stroke(boxDist(p+vec2(.012,.28),vec2(.41,.11)),px);
    float line=sharp(fract(p.y*9.)-.5,.15);
    epoxy+=cut*line*(.07+.26*step(.27,hash(floor(p*vec2(41.,9.)))))*nickel;
    float ridge=max(.381-abs(p.x-.064),.253-abs(p.x+.248));
    float mark=stroke(abs(p.y-ridge)-.021,px)*stroke(-p.y,px);
    epoxy+=mark*mix(nickel,tint,.36)*(.43+.46*gloss);
  }
  return mix(base,epoxy,s);
}

// Sink the actual lead of the window into the copper. The two shoulders
// catch the light separately, like the edge of a cut through dark enamel.
// Pane alpha measures distance to the lead in units of twelve CSS pixels.
vec3 engraving(vec4 pane,vec3 tint,float age,float gloss,float trace){
  float d=pane.a;
  float seam=sharp(d,.092);
  float bevel=sharp(d-.205,.062);
  float throat=1.-smoothstep(.14,.27,d);
  float halo=exp(-4.6*d);
  float ruby=smoothstep(.045,.19,pane.r-max(pane.g,pane.b));
  float charge=sharp(age-.036,.014);
  float wave=sharp(age-.065,.013);
  float hold=1.-smoothstep(.134,${BOARD_END},t);
  vec3 copper=vec3(1.,.583,.258);
  vec3 wire=mix(copper,tint,smoothstep(.022,.096,age)*.41);
  // Preserve the coloured glass in the wells. The summit rubies stay hot
  // and the pins flash where a plated trace crosses a mountain contour.
  vec3 light=pane.rgb*vec3(.36,.32,.35)+ruby*vec3(.54,.14,.028);
  light+=wire*((.31+.64*charge+.17*gloss)*seam+.109*bevel);
  light+=wire*(.14*charge+.052)*halo;
  light+=(wire+.19)*wave*(.23*bevel+.68*trace*throat);
  return light*hold;
}

vec4 motherboard(vec2 g,float px,vec3 tint,float age,vec4 pane){
  float m=min(1.,uPixels.x/uPixels.y);
  float scale=mix(.54,1.,m);
  vec2 p=g/scale;
  float dp=px/scale;
  float foil=sharp(sunAge(g)-.048,.013)*(1.-smoothstep(.131,.183,t));
  float gloss=sharp(p.x+p.y*.52+.22*sin(p.y*5.)+.96-7.8*t,.148)+.36*foil;
  float fill=sharp(p.x-p.y*.73-.41+2.38*t,.34);
  // Bundles of parallel copper routes. The inner tracks take a shorter
  // dogleg. Rings at the staggered ends are plated through-holes.
  vec2 tile=floor((p+.143)/.286);
  vec2 localPad=mod(p+.143,.286)-.143;
  vec2 q=localPad;
  // Find the nearest point on the actual path. Both the electric head
  // and the bright wake are registered to this point while the view tilts.
  vec2 centre=tile*.286*scale;
  float clearPad=10.;
  int j=g.x<0.?0:10;
  vec3 prev=uTracks[j];
  float best=10.,distance=0.,joint=10.;
  for(int i=1;i<10;i++){
    vec3 next=uTracks[j+i];
    vec2 d=next.xy-prev.xy;
    float u=sat(dot(g-prev.xy,d)/max(dot(d,d),1.e-10));
    float z=length(g-prev.xy-u*d);
    if(z<best){best=z;distance=mix(prev.z,next.z,u);}
    joint=min(joint,length(g-prev.xy));
    vec2 local=centre-prev.xy;
    float nearPad=sat(dot(local,d)/max(dot(d,d),1.e-10));
    clearPad=min(clearPad,length(local-nearPad*d));
    prev=next;
  }
  float seed=hash(tile+391.);
  if(seed<.46)q=q.yx;
  if(seed<.27||seed>.77)q.x=-q.x;
  float shift=clamp(q.y+.034,0.,.068)-.034;
  float bus=(q.x-shift)/.0162;
  float lane=floor(bus+.5);
  float k=hash(tile*29.+lane);
  float width=abs(bus-lane)*.0162;
  // End each wire on a via before its bevel can meet the next tile.
  float laneX=lane*.0162;
  float lo=laneX<-.095?-.129-laneX:-.128+.065*k;
  float hi=laneX>.095?.129-laneX:.131-.042*fract(k*4.61);
  float along=q.y-lo;
  float fade=1.-smoothstep(.002,.009,dp);
  float trace=stroke(width-.00119,dp)*smoothstep(.0,.003,min(along,hi-q.y));
  float stop=along<hi-q.y?lo:hi;
  float via=length(q-vec2(laneX+clamp(stop,-.034,.034),stop));
  float solder=stroke(abs(via-.00353)-.0013,dp);
  float stamp=smoothstep(.0015,.0025,via);
  float pulse=sharp(along-.43*fract(k+4.*t),.019);
  float current=step(.87,k)*pulse;
  float depth=value(g*4.8+2.5);
  vec3 enamel=vec3(.01,.015,.039)+tint*(.012+.046*gloss+.035*fill+.065*depth*depth);
  vec3 metal=mix(brass,nickel,.08+.43*k)*(.074+.089*k+.39*gloss);
  if(t<${BOARD_END}){
    enamel+=engraving(pane,tint,age,gloss,trace*fade);
    // The reflection lingering on the brass runs from each crossing
    // down the thin copper lines into the raised silver pins.
    metal+=vec3(.97,.584,.292)*(.19+.59*sharp(pane.a,.23))*foil;
  }
  vec3 col=enamel*stamp+fade*(trace*(metal+tint*(.036+.59*current))+solder*(brass*.35+nickel*.31*gloss));
  col+=tint*(.015+.086*pulse)*gloss;
  // Plate thin conductors first. A bright bead travels down each lane
  // and dies out as the enamel fills the space between the traces.
  float cover=1.;
  vec3 copper=vec3(1.,.66,.32);
  if(t<${PLATE_END}){
    float lead=1.-smoothstep(.01,.78,pane.a);
    float ink=age+.012*lead-.007*seed;
    float plate=smoothstep(.013,.088,ink);
    float deposit=smoothstep(.001,.028,ink-.008*k)*smoothstep(.0,.022,t);
    float route=max(trace,solder)*fade*deposit;
    cover=mix(plate,1.,route);
    float rim=sharp(ink-.019-.008*k,.004)*deposit*(1.-plate);
    vec3 gild=mix(copper,tint,smoothstep(.018,.069,age));
    col+=gild*rim*fade*(.68*trace+1.21*solder);
    col+=gild*.31*sharp(ink-.036,.009)*trace*fade*deposit;
  }
  // Tiny capacitors and pairs of polished end caps.
  vec2 r=vec2(q.y+.012,q.x);
  vec2 cell=floor(r/vec2(.038,.057)+.5);
  float small=step(.72,hash(cell+tile*23.))*fade;
  vec2 v=mod(r+vec2(.019,.0285),vec2(.038,.057))-vec2(.019,.0285);
  float d=boxDist(v,vec2(.007,.014))-.0008;
  float caps=smoothstep(.007,.009,abs(v.y));
  vec3 ceramic=mix(vec3(.058,.046,.072),brass*.47,step(.71,k));
  col*=1.-.73*small*stroke(d-.0025,dp*1.61);
  col=mix(col,mix(ceramic,nickel*(.39+.49*gloss+.21*sharp(abs(v.y)-.011,.001)),caps),stroke(d,dp)*small);
  col+=small*.27*nickel*sharp(d,.00075);
  // Machined through-bolts with a dark cross cut.
  vec2 bolt=q-vec2(.105,.105);
  float b=length(bolt);
  float room=smoothstep(.021,.046,best);
  vec2 slot=abs(rot(seed*5.)*bolt);
  float notch=stroke(min(slot.x,slot.y)-.0018,dp)*stroke(b-.008,dp);
  col=mix(col,nickel*(.23+.34*gloss+.18*sin(b*520.))*(1.-notch),stroke(b-.014,dp)*room);
  col+=room*(nickel*.5*sharp(b-.015,.0013)+tint*.32*sharp(b-.021,.0011));
  float hero=.135*m;
  // The central housing stands proud of the board, casting a soft
  // contact shadow across the pins on its unlit side.
  float rise=smoothstep(.026,.077,age)*(1.-smoothstep(.224,.318,t));
  vec2 ray=(uEye.xz/40.-g)/uEye.y;
  vec2 lift=ray*min(6.9,.157/max(.0001,length(ray)))*rise;
  float foot=boxDist(g/hero-vec2(.06,-.087)*rise,vec2(.78));
  col*=.31+.69*smoothstep(-.18,.19+.19*rise,foot);
  if(max(abs(g.x),abs(g.y))<hero*1.035){
    col=processor(g/hero,lift,col,tint,px/hero,age,gloss,2.,cover);
  }else if(seed>.29 && dot(tile,tile)>.5 && (centre.y<.19 || abs(centre.x)>.39)){
    // The central channel is clear. Both banks here use solid packages
    // in the depth pass, including their real metal feet and lids.
    float size=min(.044+.048*seed,(clearPad-.021)/scale*.87);
    if(size>.042){
      vec2 at=localPad/size;
      float shadow=boxDist(at-vec2(.045,-.11)*rise,vec2(.76));
      col*=.24+.76*smoothstep(-.12,.19+.24*rise,shadow);
      if(max(abs(at.x),abs(at.y))<1.07)
        col=processor(at,lift,col,tint,dp/size,age,gloss,seed,cover);
    }
  }
  float progress=(t-${POWER})/(${LIFT}-${POWER});
  float pulseAge=progress-distance;
  float charged=smoothstep(-.015,.008,pulseAge);
  // The terminals cool as the lights leave the board. Keep the last
  // charge in the copper until the water has reached the solder pads.
  float afterglow=1.-smoothstep(${LIFT}-.012,${LIFT}+.044,t);
  float drive=afterglow*charged*(.31+.94*exp(-max(0.,pulseAge)*4.));
  float level=drive+.74*sharp(pulseAge,.042)*afterglow;
  vec3 hot=mix(copper,g.x<0.?ice:rose,smoothstep(.019,.076,t));
  float size=.82+.18*m;
  float side=best/size;
  float lane0=stroke(side-.0024,px);
  float rails=stroke(abs(side-.008)-.00084,px)+.6*stroke(abs(side-.014)-.00078,px);
  float stud=joint/size;
  float ring=stroke(abs(stud-.0105)-.00148,px);
  col*=1.-.88*stroke(side-.017,px);
  col+=(nickel*(.34+.35*gloss)+hot*.24)*(lane0+.58*rails);
  col+=hot*level*(.94*lane0+.24*rails+.55*exp(-side*114.)+.15*exp(-side*22.));
  col+=vec3(.74,.95,1.)*sq(drive)*lane0;
  col=mix(col,vec3(.015,.017,.042)+hot*drive*1.76,stroke(stud-.007,px));
  col+=ring*(brass*.64+hot*level)+hot*.73*drive*sharp(stud-.011,.0038);
  if(t>=${PLATE_END})return vec4(col,1.);

  // Let the two active rails run ahead of the passive traces.
  float live=smoothstep(-.13,.02,pulseAge)*smoothstep(.012,.03,t);
  float rail=max(max(lane0,rails),max(ring,stroke(stud-.008,px)));
  cover=mix(cover,1.,sat(rail)*live);
  vec3 spill=hot*live*level*exp(-side*103.)*(1.-cover)*.43;
  return vec4(col*cover+spill,cover);
}

vec4 traces(vec3 ray,vec3 city,float mirror){
  vec2 g=onBoard(ray);
  float px=max(.00032,.58*max(length(dFdx(g)),length(dFdy(g))));
  if(mirror<.001 || ray.y>=-.001)return vec4(city,1.);
  vec2 st=g*vec2(uPixels.y/uPixels.x,1.)+.5;
  vec4 pane=t<${BOARD_END}?textureLod(uPlateRoom,st,0.):vec4(0.,0.,0.,1.);
  // Do not stretch the last row of ridges onto the distant street.
  float border=max(abs(st.x-.5),abs(st.y-.5));
  pane=mix(pane,vec4(0.,0.,0.,1.),smoothstep(.47,.5,border));
  vec3 tint=mix(ice,rose,smoothstep(-.16,.16,g.x));
  vec4 metal=motherboard(g,px,tint,etchAge(g,uBeacons),pane);
  if(mirror<.99)return mix(vec4(city,1.),metal,sat(mirror*2.));
  // The copper traces carry on beyond the terminals. Water rolls
  // towards the viewer in the channel, reaching the near pads last.
  float m=min(1.,uPixels.x/uPixels.y);
  float channel=abs(g.x)-(.088*m+.016*smoothstep(.29,.63,g.y));
  float wet=t+.052*smoothstep(.27,1.07,g.y)-.033*smoothstep(.0,.14,channel);
  float flood=smoothstep(.225,.301,wet);
  float rail=abs(channel)+max(0.,.305-g.y);
  float current=sharp(g.y-.296-5.6*(t-${LIFT}),.145);
  metal.rgb+=tint*(.23+.69*current)*stroke(rail-.0021,px)*smoothstep(.18,.232,t);
  float horizon=smoothstep(.87,2.2,length(g-uEye.xz/40.))*smoothstep(.16,.213,t);
  return mix(metal,vec4(city,1.),max(flood,horizon));
}
`;
