// A reverse projection onto the window. The metal underneath the enamel
// stays put while the eye tips from plan view into the first city block.
import { LATENT } from './afterimage-print.js';
import { POWER, LIFT, PLATE_END } from '../afterimage-plan.js';
export const BOARD=/* glsl */`
uniform vec3 uTracks[20]; // world XY, distance along the route as a fraction
uniform vec4 uBeacons;
uniform sampler2D uPlateRoom;
uniform sampler2D uCity;
uniform sampler2D uPrints;
${LATENT}
const vec3 nickel=vec3(.544,.575,.768);
const vec3 brass=vec3(.898,.382,.221);
float boxDist(vec2 p,vec2 extent){
  vec2 d=abs(p)-extent;
  return min(0.,max(d.x,d.y))+length(max(d,0.));
}
float stroke(float sd,float px){return 1.-smoothstep(-px,px,sd);}

// Satin-black packages sit over a metallised fan of pins. Vary the number
// of pins with the size of the casing and rake highlights across opposite lips.
vec3 processor(vec2 p,vec3 base,vec3 tint,float px,float power,float gloss,float seed){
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
  base*=1.-.88*plate;
  base+=pin*(mix(brass,nickel,.6)*(.22+.61*bend+.28*gloss)+tint*(.1+.34*power));
  float d=boxDist(p,vec2(.697))-.044;
  float rim=sat(dot(normalize(p+.0001),vec2(-.85,.66))*.5+.5);
  float s=stroke(d,px);
  base*=1.-.8*sharp(d,.069);
  vec3 epoxy=vec3(.018,.022,.042)+nickel*(.033*gloss+.032*rim);
  epoxy+=nickel*(.088+.45*rim)*sharp(d+.028,.012)+tint*.23*sharp(d,.008);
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
    // The sleeping camera. Nine vanes reappear at the end of the bore.
    float r=length(p),a=atan(p.y,p.x+.00001);
    float wake=smoothstep(.068,.113,t);
    float phase=fract(a*1.43239+.98*r-.37*wake);
    float blade=stroke(r-.427,px);
    float rim=stroke(r-.314,px)-stroke(r-.131,px);
    vec3 iron=vec3(.018,.012,.047)+nickel*.15*step(.49,phase);
    vec3 lamp=vec3(1.,.203,.108)*(.27+.75*wake);
    iron+=lamp*rim*(.47+.59*phase);
    iron+=lamp*(sharp(r-.39,.021)*step(.23,phase)+sharp(r-.138,.016));
    iron+=vec3(1.,.78,.51)*sharp(r,.035)*wake;
    iron+=nickel*.76*stroke(boxDist(vec2(p.x+.124,p.y-.12-.38*p.x),vec2(.13,.026)),px);
    epoxy=mix(epoxy,iron,blade);
    epoxy+=.28*nickel*sharp(r-.45,.014);
  }else{
    float cut=stroke(boxDist(p-vec2(.012,.12),vec2(.38,.17)),px);
    float line=sharp(fract(p.y*10.)-.5,.15);
    epoxy+=cut*line*(.06+.23*step(.27,hash(floor(p*vec2(41.,10.)))))*nickel;
  }
  return mix(base,epoxy,s);
}

// Six paired memory cells sit below the power rails. The same stored
// silhouettes will wake again when the camera reaches the mainframe.
vec3 memoryCell(vec2 g,vec3 base,float m,float px,float gloss){
  vec2 grid=vec2(abs(g.x)/m,g.y);
  float col=step(.349,grid.x),row=clamp(floor(grid.y/.294+.5),-1.,1.);
  vec2 point=vec2(mix(.234,.454,col),row*.296+.015*col);
  float scale=m*(.81+.19*m);
  // On narrow boards the outer sockets fold into the gaps between
  // terminals, keeping all six cells on each side of the sensor.
  if(uPixels.x<1.23*uPixels.y){
    row=clamp(floor((grid.y+.018)/.356+.5),-1.,1.);
    // Two contacts above the high rail, two within it, two below.
    float offset=row==0.?-.013:.285*row-.006;
    col=step(offset,grid.y);
    point=vec2(.246,offset+(col-.5)*(row==0.?.186:.083));
    scale=min(.556,m*.884);
  }
  vec2 v=(grid-point)*vec2(m,1.)/scale;
  vec2 u=abs(v);
  if(u.x>.11||u.y>.087)return base;
  int index=int(1.-row)*2+int(1.-col)+(g.x<0.?0:6);
  const float ranks[12]=float[12](0.,2.,3.,4.,5.,1.,10.,9.,11.,8.,7.,6.);
  float id=ranks[index];
  vec3 tint=dye(id);
  float wall=max(max(u.x-.09,u.y-.067),dot(u,vec2(1.))-.144);
  float dp=px/scale;
  float seat=stroke(wall,dp);
  float f=fract(u.y*101.);
  float pins=stroke(u.y-.046,dp)*stroke(abs(u.x-.092)-.016,dp)*step(.48,f);
  float wake=smoothstep(.014,.061,t+row*.008-.014*col);
  float scan=sharp(v.y-.071+.146*fract(t*5.7+.18*row+.09*col),.005);
  vec3 nickelEdge=nickel*(.28+.4*gloss+.12*(v.y-v.x)*8.);
  vec3 c=base+pins*nickelEdge;
  c=mix(c,coal*.43,seat);
  c+=sharp(wall+.002,.00133)*(nickelEdge+.25*tint*scan);
  c+=sharp(wall+.01,.00086)*tint*(.26+.24*gloss);
  vec2 mask=vec2(.072,.048);
  float slab=stroke(boxDist(v,mask),dp);
  vec2 coord=v*vec2(sign(g.x),-1.)/(2.*mask)+.5;
  vec3 etched=latentImage(id,clamp(coord,0.,1.));
  c=mix(c,etched*(.33+.52*wake)+tint*(.026+.08*scan+.06*gloss),slab);
  c+=tint*sharp(length(v-vec2(.059,-.057)),.0028)*wake;
  return mix(base,c,1.-smoothstep(.0038,.008,dp));
}

vec3 motherboard(vec2 g,float px,vec3 tint,float lead,float power){
  float m=min(1.,uPixels.x/uPixels.y);
  float scale=mix(.54,1.,m);
  vec2 p=g/scale;
  float dp=px/scale;
  float gloss=sharp(p.x+p.y*.52+.22*sin(p.y*5.)+.96-7.8*t,.148);
  float fill=sharp(p.x-p.y*.73-.41+2.38*t,.34);
  // Bundles of parallel copper routes. The inner tracks take a shorter
  // dogleg. Rings at the staggered ends are plated through-holes.
  vec2 tile=floor((p+.143)/.286);
  vec2 q=mod(p+.143,.286)-.143;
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
  float along=q.y+.128-.071*k;
  float fade=1.-smoothstep(.002,.009,dp);
  float trace=stroke(width-.00149,dp)*smoothstep(.0,.003,along);
  float via=length(vec2(width,along));
  float solder=stroke(abs(via-.00353)-.0013,dp);
  float stamp=smoothstep(.0015,.0025,via);
  float pulse=sharp(along-.43*fract(k+4.*t),.019);
  float current=step(.87,k)*pulse;
  vec3 enamel=vec3(.009,.017,.028)+tint*(.016+.036*gloss+.024*fill);
  vec3 metal=mix(nickel,brass,step(.76,k)*.89)*(.057+.074*k+.33*gloss);
  vec3 col=enamel*stamp+fade*(trace*(metal+tint*(.051+.59*current))+solder*(brass*.35+nickel*.31*gloss));
  col+=tint*(.01+.1*pulse)*gloss;
  // Tiny capacitors and pairs of polished end caps.
  vec2 r=vec2(q.y+.012,q.x);
  vec2 cell=floor(r/vec2(.038,.057)+.5);
  float small=step(.72,hash(cell+tile*23.))*fade;
  vec2 v=mod(r+vec2(.019,.0285),vec2(.038,.057))-vec2(.019,.0285);
  float d=boxDist(v,vec2(.007,.014))-.0008;
  float caps=smoothstep(.007,.009,abs(v.y));
  vec3 ceramic=mix(vec3(.058,.046,.072),brass*.47,step(.71,k));
  col=mix(col,mix(ceramic,nickel*(.46+.49*gloss),caps),stroke(d,dp)*small);
  col+=small*.19*nickel*sharp(d,.00075);
  // Machined through-bolts with a dark cross cut.
  vec2 bolt=q-vec2(.105,.105);
  float b=length(bolt);
  float room=smoothstep(.021,.046,best);
  vec2 slot=abs(rot(seed*5.)*bolt);
  float notch=stroke(min(slot.x,slot.y)-.0018,dp)*stroke(b-.008,dp);
  col=mix(col,nickel*(.23+.34*gloss+.18*sin(b*520.))*(1.-notch),stroke(b-.014,dp)*room);
  col+=room*(nickel*.5*sharp(b-.015,.0013)+tint*.32*sharp(b-.021,.0011));
  float hero=.135*m;
  if(max(abs(g.x),abs(g.y))<hero*1.035){
    col=processor(g/hero,col,tint,px/hero,power,gloss,2.);
  }else if(seed>.19 && max(abs(q.x),abs(q.y))<.111 && dot(tile,tile)>.5){
    float size=min(.056+.045*seed,(clearPad-.021)/scale*.87);
    if(size>.042)col=processor(q/size,col,tint,dp/size,power,gloss,seed);
  }
  col=memoryCell(g,col,m,px,gloss);
  col+=tint*.148*lead;

  float progress=(t-${POWER})/(${LIFT}-${POWER});
  float pulseAge=progress-distance;
  float charged=smoothstep(-.015,.008,pulseAge);
  float drive=charged*(.31+.94*exp(-max(0.,pulseAge)*4.));
  float level=drive+.74*sharp(pulseAge,.042);
  vec3 hot=g.x<0.?ice:rose;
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
  return col;
}

vec3 traces(vec3 ray,vec3 city,float mirror){
  vec2 g=(uEye.xz+ray.xz*uEye.y/max(.001,-ray.y))/40.;
  float px=max(.00032,.58*max(length(dFdx(g)),length(dFdy(g))));
  if(ray.y>=-.001||t>=.34)return city;
  vec2 st=g*vec2(uPixels.y/uPixels.x,1.)+.5;
  vec2 edge=min(st,1.-st);
  vec4 pane=t<${PLATE_END}?texture(uPlateRoom,st):vec4(0.);
  float guard=mix(1.,smoothstep(-.002,.063,min(edge.x,edge.y)),smoothstep(.035,.083,t));
  // Retire the lead seams once the power front has crossed the board.
  // The glass target can be skipped entirely for the rest of the shot.
  guard*=1.-smoothstep(.068,${PLATE_END},t);
  vec2 delta=vec2(length(g-uBeacons.xy),length(g-uBeacons.zw));
  float d=min(delta.x,delta.y);
  float charge=14.*t-d;
  float power=smoothstep(0.,.03,t)*smoothstep(-.18,.23,charge);
  float wave=sharp(charge-.03,.081);
  vec3 tint=mix(ice,rose,smoothstep(-.16,.16,g.x));
  float wire=guard*exp(-pane.a*15.);
  vec3 base=mix(pane.rgb,coal,1.-guard);
  vec3 board=motherboard(g,px,tint,wire,power);
  vec3 col=mix(base,board,power);
  col+=tint*(wire+.12*guard)*power*1.2*(1.-smoothstep(.02,.095,t));
  col+=wave*(.63*tint+.19)*(.12+1.15*wire)*smoothstep(0.,.02,t);
  float takeover=smoothstep(.21,.269,t);
  float distanceFade=1.-smoothstep(.77,1.7,length(g-uEye.xz/40.));
  float keep=mix(1.,mirror*distanceFade*(1.-smoothstep(.24,.336,t)),takeover);
  return mix(city,col,keep);
}
`;
