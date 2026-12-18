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
 return clay*(1.-.18*exp(-abs(radial-.16)*3.));
}
vec3 trGrass(vec2 p,float radial){
 float grain=noise(p*vec2(564.,303.))-.5;
 float cut=smoothstep(-.24,.24,sin(p.x*65.+.048*sin(p.y*29.)+.20*grain));
 float canopy=noise(p*32.);
 float sun=clamp(.54-.75*p.y-.69*p.x+.19*canopy,0.,1.);
 vec3 turf=mix(vec3(.082,.201,.184),vec3(.282,.441,.295),sun);
 turf+=vec3(.026,.044,.024)*cut+.069*grain+.052*(canopy-.5);
 // A low concrete curb shades the recessed turf.
 return turf*(1.-.49*exp(1.48*min(0.,radial)));
}
// Approximate pixel coverage of a painted boundary, including subpixel phone lanes.
float trStripe(float dist,float width,float aa) {
 return (1.0-smoothstep(max(width-aa,0.0),width+aa,abs(dist)))*min(1.0,1.38*width/aa);
}
const vec3 TR_CHALK=vec3(.978,.953,.882);
// The raised chalk catches light on its left lip and casts a narrow
// shadow into the rubber. The same cross section leaves with the timber.
vec3 trMark(vec3 rubber,float x,float aa,float coat){
 float shadow=trStripe(x-.0031,.0021,aa+.00065);
 float lip=trStripe(x+.0016,.0008,aa);
 return rubber*(1.-.52*coat*shadow)+vec3(.17,.12,.056)*lip*coat;
}
// Each border starts and finishes its lap on the same transverse line.
// The straight stretches out of a point on the top of the hot disc.
vec3 trPaintLap(vec3 col,float phase,float radial,float laneWidth,float aa,float P,float written,float origin){
 float j=clamp(floor(radial+.5),0.,8.);
 float d=abs(radial-j)*laneWidth;
 float k=j/8.;
 float start=${PAINT.ignition}+${PAINT.stagger}*k;
 float u=clamp((P-start)/${PAINT.lap},0.,1.14);
 float travel=u*(1.22-.22*u);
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
 float hotLine=trStripe(d,mix(.0015,.00087,cool),aa);
 float fresh=cool*(1.-smoothstep(1.064,1.126,P));
 float halo=exp(-d/max(1.45*aa,.13*laneWidth));
 // A copper filament remains visible ahead of the tip. Behind it,
 // the luminous core contracts to the actual width of the cured paint.
 vec3 filament=mix(vec3(1.,.556,.248),TR_CHALK,cool);
 filament+=fresh*vec3(.068,.145,.194);
 col=mix(col,filament,hotLine*mix(.73,.91,cool)*written);
 col+=halo*vec3(.31,.081,.015)*(1.-cool)*written;
 float spill=(1.-smoothstep(.24,.5,d/laneWidth));
 col+=vec3(1.,.42,.098)*(1.05*halo+.29*exp(-d/(.40*laneWidth)))*wick*spill;
 col+=vec3(1.,.88,.6)*(.89*head+.62*tail)*hotLine;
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
 col=mix(col,side,foot*depth);
 col=mix(col,surface,appear*mix(.07,1.0,solid)*outer);
 float gutter=trStripe(r-inner+.003,.0016,aa)*depth;
 col=mix(col,vec3(.73,.74,.67)*(.58+.38*facing),gutter);
 float d=abs(radial-clamp(floor(radial+.5),0.0,8.0))*laneWidth;
 float paint=trStripe(d,.00087,aa);
 float seam=TR_START*(a/TR_A);
 float tape=trStripe(p.x-seam,.00185,aa);
 col=trMark(col,p.x-seam,aa,step(p.y,0.)*band*finish);
 // Short staggered exchange ticks, all on the straight.
 float stagger=.019+floor(clamp(radial,0.0,7.0))*.014;
 float tick=trStripe(p.x+stagger,.00118,aa)*(1.0-smoothstep(.19,.36,abs(fract(radial)-.5)));
 float marks=max(tape,tick*.78)*step(p.y,0.0)*band*finish;
 if(P<1.13) {
   float origin=(a-seam)/(4.*a+6.28318530718*max(inner,r));
   col=trPaintLap(col,phase,radial,laneWidth,aa,P,1.,origin);
   // A single coat at the crossings, identical to the resting surface.
   col=mix(col,TR_CHALK,.91*max(0.,marks-paint)/(1.-.91*paint));
 } else {
   col=mix(col,TR_CHALK,max(paint,marks)*appear*mix(.28,.91,solid));
 }
 if(energy>0.0)col+=vec3(.22,.075,.045)*exp(-d*scale/1.6)*band*energy*appear;
 return col;
}
vec3 trSurface(vec3 col,vec2 q,vec3 frame,float appear,float solid,float energy) {
 if(appear<=0.0)return col;
 return trStadium(col,trLocal(q,frame),TR_A,TR_IN,TR_LANE,frame.z,${TRACK.squash},appear,solid,energy,solid,1.2);
}
`;
