import { TRACK, PAINT } from '../track-plan.js';

// The same surface is revealed by the finale and drawn in the resting tile. Display-space colour.
export const TRACK_SURFACE = /* glsl */ `
float trShapePhase(vec2 p,float a,float r) {
 float s;
 if(p.x>a)s=4.0*a+3.14159265359*r+(1.57079632679-atan(p.y,p.x-a))*r;
 else if(p.x<-a){float th=atan(p.y,p.x+a);if(th>0.0)th-=6.28318530718;s=2.0*a+(-1.57079632679-th)*r;}
 else s=p.y<0.0?a-p.x:3.0*a+3.14159265359*r+p.x;
 return fract(s/(4.0*a+6.28318530718*r));
}
// Normalized lane coordinates survive both the optical distortion and the camera lift.
// Pin the granules to the running surface so they travel with it as it settles.
vec3 trRubber(vec2 p,float radial,float phase,float scale){
 float lane=clamp(floor(radial),0.0,7.0);
 float grain=noise(p*605.0)-.5,wear=noise(p*87.0)-.5;
 // The worn channel runs parallel to each lane, with the most use on
 // the inside lanes. Keep the flecks anchored when the bends unroll.
 float groove=fract(radial)-.50+.19*wear;
 float worn=exp(-28.*groove*groove)*(.95-.067*lane);
 float key=1.-smoothstep(-.22,.25,p.x*.49+p.y+.027*wear);
 float rake=exp(-abs(p.x+.31*p.y+.235)*8.);
 vec3 clay=mix(vec3(.538,.185,.139),vec3(.672,.267,.183),.5+.5*sin(lane*2.1));
 clay+=vec3(.178,.155,.12)*key+vec3(.075,.065,.048)*rake;
 clay+=grain*.103+wear*.047-.052*worn;
 clay+=vec3(.157,.115,.071)*smoothstep(.28,.49,grain)*(.3+.7*key);
 // Moulded crowns and recessed edges. Filter the relief away as the
 // grain falls below a pixel, especially on the far side on phones.
 vec2 grid=vec2(phase,radial)*TR_CELLS;
 vec2 cell=floor(grid),f=fract(grid)-trGrainCenter(cell);
 float size=hash(cell+17.5),dist=length(f);
 float bead=1.-smoothstep(.085,.26+.115*size,dist);
 float relief=bead*(.162*(size-.6)-.39*dot(f,vec2(.57,.82)))-.021;
 clay+=relief*smoothstep(145.,650.,scale);
 // A raking pool of stadium light lifts the near bend out of the
 // amber sky. Keep it in material space as the lanes lift off.
 float rakeX=p.x+.41*p.y-.458;
 float light=exp(-81.*rakeX*rakeX)*smoothstep(-.14,.19,p.y);
 clay*=mix(vec3(1.),vec3(.94,.86,.91),uNight);
 clay+=uNight*light*vec3(.092,.15,.206)*(.89+grain*.46+relief);
 return clay*(1.-.18*exp(-abs(radial-.16)*3.));
}
vec3 trGrass(vec2 p,float radial){
 float grain=noise(p*vec2(564.,303.))-.5;
 float cut=smoothstep(-.24,.24,sin(p.x*65.+.048*sin(p.y*29.)+.20*grain));
 float canopy=noise(p*32.);
 float sun=clamp(.54-.75*p.y-.69*p.x+.19*canopy,0.,1.);
 vec3 turf=mix(vec3(.082,.201,.184),vec3(.282,.441,.295),sun);
 turf+=uNight*(vec3(-.063,-.036,.009)+vec3(.033,.090,.106)*smoothstep(.14,.48,p.x+.42*p.y));
 turf+=vec3(.026,.044,.024)*cut+.069*grain+.052*(canopy-.5);
 // A low concrete curb shades the recessed turf.
 return turf*(1.-.49*exp(1.48*min(0.,radial)));
}
// Approximate pixel coverage of a painted boundary, including subpixel phone lanes.
// At a phone's scale the desktop paint would be half a CSS pixel wide
// before tilt. Use the same coat on the orbit, stadium and lifted rails.
float trLineWidth() { return mix(.00158,.00087,smoothstep(400.,660.,R.x)); }
float trTapeWidth() { return trLineWidth()+.00098; }
float trStripe(float dist,float width,float aa) {
 return (1.0-smoothstep(max(width-aa,0.0),width+aa,abs(dist)))*min(1.0,1.38*width/aa);
}
vec3 trChalk(vec2 p) {
 float beam=p.x+.41*p.y-.458;
 float key=exp(-65.*beam*beam)*smoothstep(-.14,.19,p.y);
 return mix(vec3(.978,.953,.882),vec3(.967,.963,.943)+vec3(.063,.21,.34)*key,uNight);
}
// The raised chalk catches light on its left lip and casts a narrow
// shadow into the rubber. The same cross section leaves with the timber.
vec3 trMark(vec3 rubber,float x,float aa,float coat){
 float shadow=trStripe(x-.0031,.0021,aa+.00065);
 float lip=trStripe(x+.0016,.0008,aa);
 return rubber*(1.-.52*coat*shadow)+vec3(.17,.12,.056)*lip*coat;
}
// Keep the reflection running round the disappearing pupil, the first
// paint on the rail and the light crossing the start line on one clock.
const float TR_LAUNCH=${PAINT.ignition};
float trLapAge(float P,float border) {
 return clamp((P-TR_LAUNCH-${PAINT.stagger}*(border/8.))/${PAINT.lap},0.,1.14);
}
float trTravel(float u) { return u*(1.22-.22*u); }
// Each border starts and finishes its lap on the same transverse line.
// The straight stretches out of a point on the top of the hot disc.
vec3 trPaintLap(vec3 col,float phase,float radial,float laneWidth,float aa,float P,float written,float origin,vec2 p){
 float j=clamp(floor(radial+.5),0.,8.);
 float d=abs(radial-j)*laneWidth;
 float u=trLapAge(P,j),travel=trTravel(u);
 // Integrate 1-smoothstep over the last .12 turns. The head stops
 // exactly at one lap while the paint behind it catches up and cures.
 float brake=clamp((travel-.94)/.12,0.,1.);
 float turn=min(travel,1.06)-.12*brake*brake*brake*(1.-.5*brake);
 float arc=fract(phase-origin);
 float lag=fract(turn-arc+.5)-.5;
 float lengthPainted=clamp(travel-${PAINT.delay},0.,1.);
 float distanceToArc=abs(fract(arc-.5*lengthPainted+.5)-.5);
 float cool=(1.-smoothstep(-.025,.025,distanceToArc-.5*lengthPainted))
           *smoothstep(0.,.04,lengthPainted);
 cool=mix(cool,1.,smoothstep(.95,1.,lengthPainted));
 float live=smoothstep(.0,.055,u)*(1.-smoothstep(1.034,1.125,u));
 float head=exp(-lag*lag*1220.)*live;
 float tail=exp(-max(0.,lag)*14.)*smoothstep(-.014,.015,lag)*live;
 float wick=head+.73*tail;
 float hotLine=trStripe(d,mix(max(.0015,trLineWidth()),trLineWidth(),cool),aa);
 float fresh=cool*(1.-smoothstep(1.064,1.126,P));
 float halo=exp(-d/max(1.45*aa,.13*laneWidth));
 // A copper filament remains visible ahead of the tip. Behind it,
 // the luminous core contracts to the actual width of the cured paint.
 vec3 filament=mix(vec3(1.,.556,.248),trChalk(p),cool);
 filament+=fresh*vec3(.068,.145,.194);
 col=mix(col,filament,hotLine*mix(.73,.91,cool)*written);
 col+=halo*vec3(.31,.081,.015)*(1.-cool)*written;
 float spill=(1.-smoothstep(.24,.5,d/laneWidth));
 // After the orbit touches down, sunlight pools on the red rubber
 // by day. At night a cool overhead reflection runs ahead of the ember.
 float lamp=smoothstep(.966,1.033,P);
 vec3 white=mix(vec3(1.,.88,.60),vec3(.70,.93,1.13),uNight*lamp);
 vec3 sheen=mix(vec3(1.,.42,.098),mix(vec3(1.,.56,.19),vec3(.85,.44,.22),uNight),lamp);
 col+=sheen*(1.05*halo+.29*exp(-d/(.40*laneWidth)))*wick*spill;
 // Keep the long reflection but resolve the point where paint meets rubber.
 float tip=exp(-lag*lag*6800.)*live;
 col+=white*(.56*head+.71*tip+.62*tail)*hotLine;
 col+=white*(.13+.10*uNight)*lamp*live*spill*exp(-470.*(lag+.005)*(lag+.005)-5.*(radial-j)*(radial-j));
 // Pick out the crowns of the actual embedded grains one last time.
 // The reflection runs across each lane between its two paint heads,
 // carrying the stardust into the bend and dying at the finish line.
 if(lamp>0. && radial>0. && radial<8. && live>0.){
   float age=trLapAge(P,radial);
   float delta=fract(trTravel(age)-arc+.5)-.5;
   vec2 grid=vec2(phase,radial)*TR_CELLS;
   vec2 cell=floor(grid),off=fract(grid)-trGrainCenter(cell);
   float seed=hash(cell+17.5);
   float light=delta-.19*(seed-.62);
   float glint=exp(-dot(off,off)*18.)*smoothstep(.65,.96,seed);
   float wake=exp(-212.*light*light)*(1.-smoothstep(.96,1.08,age));
   col+=lamp*live*wake*(white*(.05+.72*glint)+.045*sheen);
 }
 return col;
}
vec3 trStadium(vec3 col,vec2 p,float a,float inner,float laneWidth,float scale,float squash,
               float appear,float solid,float energy,float finish,float P){
 vec2 delta=p-vec2(clamp(p.x,-a,a),0.);
 float r=length(delta),edge=r-inner-8.0*laneWidth;
 if(edge>.086)return col;
 // Project the radial gradient through the changing tilt. Derivatives
 // inside the scene branches can leave a diagonal seam across the ice.
 vec2 slope=abs(trRotate(delta/vec2(1.,squash)))/max(.00001,r);
 float aa=max(.66*(slope.x+slope.y)/(uDpr*scale),.00032);
 float outer=1.0-smoothstep(-aa,aa,edge),inside=1.0-smoothstep(inner-aa,inner+aa,r);
 float band=outer*(1.0-inside),radial=(r-inner)/laneWidth;
 float phase=trShapePhase(p,a,max(r,inner));
 vec3 surface=mix(trRubber(p,radial,phase,scale),trGrass(p,radial),inside);
 // A shallow slab, projected from the same stadium in the plane
 // immediately below. It retains thickness through the final dolly.
 float depth=appear*solid*smoothstep(.0,.096,a);
 vec2 rim=vec2(max(abs(p.x)-a,0.),p.y);
 float apron=inner+8.*laneWidth;
 float bottom=length(rim-vec2(.002,.010))-apron;
 float caster=length(rim-vec2(.006,.021))-apron;
 float shade=.29*exp(-max(0.,caster)*65.)+.23*exp(-max(0.,bottom)*210.);
 col*=1.-depth*shade*(1.-smoothstep(.036,.086,edge));
 float foot=1.-smoothstep(-aa,aa,bottom);
 float lip=exp(-abs(edge-.0025)*740.);
 float facing=clamp(.5-p.x+.13*p.y,0.,1.);
 vec3 side=mix(vec3(.148,.044,.039),vec3(.373,.144,.087),facing);
 side+=vec3(.32,.174,.081)*lip;
 float bend=p.x+.41*p.y-.458;
 side+=uNight*vec3(.31,.57,.86)*exp(-65.*bend*bend)*(.15+lip)*smoothstep(0.,.16,p.y);
 col=mix(col,side,foot*depth);
 col=mix(col,surface,appear*mix(.07,1.0,solid)*outer);
 float gutter=trStripe(r-inner+.003,.0016,aa)*depth;
 col=mix(col,vec3(.73,.74,.67)*(.58+.38*facing),gutter);
 float d=abs(radial-clamp(floor(radial+.5),0.0,8.0))*laneWidth;
 float paint=trStripe(d,trLineWidth(),aa);
 float seam=TR_START*(a/TR_A);
 float tape=trStripe(p.x-seam,trTapeWidth(),aa);
 float age=trLapAge(P,clamp(radial,0.,8.));
 float line=P<1.13?trEase((age-.944)/.15):finish;
 float straight=step(p.y,0.)*band;
 col=trMark(col,p.x-seam,aa,straight*line);
 // Short staggered exchange ticks, all on the straight.
 float stagger=.019+floor(clamp(radial,0.0,7.0))*.014;
 float tick=trStripe(p.x+stagger,.00118,aa)*(1.0-smoothstep(.19,.36,abs(fract(radial)-.5)));
 float marks=max(tape*line,tick*.78*finish)*straight;
 if(P<1.13) {
   float origin=(a-seam)/(4.*a+6.28318530718*max(inner,r));
   col=trPaintLap(col,phase,radial,laneWidth,aa,P,1.,origin,p);
   // A single coat at the crossings, identical to the resting surface.
   col=mix(col,trChalk(p),.91*max(0.,marks-paint)/(1.-.91*paint));
   // The nine arrivals leave one transverse stripe. Interpolate their
   // arrival times across the lane so the glint actually travels up it.
   if(straight>0. && age>.92) {
     float flash=exp(-475.*(age-1.023)*(age-1.023))*smoothstep(.92,.96,age)*(1.-smoothstep(1.072,1.125,age));
     float pool=exp(-abs(p.x-seam)/(.72*laneWidth+aa));
     col+=mix(vec3(1.,.74,.35),vec3(.61,.87,1.),uNight)*(.32*pool+.55*tape)*straight*flash;
   }
 } else {
   col=mix(col,trChalk(p),max(paint,marks)*appear*mix(.28,.91,solid));
 }
 if(energy>0.0)col+=vec3(.22,.075,.045)*exp(-d*scale/1.6)*band*energy*appear;
 return col;
}
// One light still running once the track has settled: a warm head and a long tail down the
// middle of a lane, a lap every fourteen seconds, always the way the races go.
float gLap=1.0;
vec3 trRunner(vec3 col,vec2 p,float scale){
 float r=trRadius(p),radial=(r-TR_IN)/TR_LANE;
 if(gLap<=0.0||radial<.0||radial>8.0)return col;
 float d=abs(radial-2.5);
 if(d>2.4)return col;
 float lag=fract(T/14.-trShapePhase(p,TR_A,r));
 float ahead=1.-lag;
 float head=exp(-lag*lag*52000.)+exp(-ahead*ahead*190000.);
 float tail=exp(-lag*17.)*(1.-smoothstep(.93,1.,lag));
 float soft=.7/(uDpr*scale*TR_LANE);
 float core=1.-smoothstep(.07,.13+soft,d*(1.+8.8*lag)); // the tail thins as it falls behind
 float halo=exp(-d*d*2.6);
 vec3 warm=mix(vec3(1.,.56,.16),vec3(1.,.52,.19),uNight);
 col+=gLap*warm*halo*(.34*tail+.75*head);
 return mix(col,vec3(1.,.95,.82),gLap*core*clamp(.72*tail+head,0.,1.));
}
vec3 trSurface(vec3 col,vec2 q,vec3 frame,float appear,float solid,float energy) {
 if(appear<=0.0)return col;
 vec2 p=trLocal(q,frame);
 col=trStadium(col,p,TR_A,TR_IN,TR_LANE,frame.z,${TRACK.squash},appear,solid,energy,solid,1.2);
 return solid<1.0?col:trRunner(col,p,frame.z);
}
`;
