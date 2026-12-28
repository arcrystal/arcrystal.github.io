// The emulsion and the submerged wash share a moving surface and clock.
import { CROSSING, leads, ease, mix, compactView } from './passage.js';
import { MOUNTAIN, FUJI, PRINT_FEED, printEdges } from '../../mountain-print.js';

// The physical surface keeps moving above the lens after the visible
// waterline reaches the edge of the viewport.
export const surfaceLevel = t => .92 * (1 - (Math.max(0, t) / CROSSING) ** 2.6358381667684117);
export const waterline = t => Math.max(0, surfaceLevel(t));

// One surface for the plate, its reflection and the submerged pass.
// The long swell carries shorter waves spreading from both impacts.
// Distances are relative to the shorter side of the photographic tray.
export const interfaceWave = `
float dimple(float dx,float age){
  float r=abs(dx),d=r-.23*age;
  float tip=smoothstep(0.,.106,age);
  float offset=r-.037*tip;
  float lip=.0091*exp(-306.*r*r)-.0066*exp(-2000.*offset*offset)*tip;
  float crest=sin(d*114.+.23*sin(48.*d))*.00241/(1.+234.*d*d);
  return tip*(lip+crest);
}
float displacement(float x,float aspect,float time){
  float unit=min(aspect,1.);
  float q=(x-.5)*aspect/unit;
  float wave=sin(10.41*q+2.12*time);
  float c=sin(23.16*q-3.27*time+wave*.68);
  float h=.0047*wave+.00214*c+.00103*sin(38.*q+3.9*time-.78*c)+
          .00054*cos(72.*q-5.3*time+wave);
  h*=smoothstep(.16,1.44,time);
  h+=dimple((x-${leads[0][0]})*aspect/unit,time-${leads[0][1]});
  h+=dimple((x-${leads[1][0]})*aspect/unit,time-${leads[1][1]});
  return unit*h*(1.-smoothstep(1.97,${CROSSING},time));
}
`;

// A continuous film meets the water and opens into a broad, slowly
// undulating inlet. The underwater mesh reads this same cross-section
// at the time each layer passed through the surface.
export function entryRadius(dark, age) {
  const width = dark ? 0.034 : 0.029;
  const phase = dark ? 0.4 : 2.1;
  const surge = 1 + 0.105 * Math.sin(6.2 * age + phase) + 0.04 * Math.sin(11.3 * age - phase);
  return width * surge * ease(0, 0.104, age) * (1 + 0.7 * ease(0, 1, age));
}

const SUNSET = 5; // Presidential Traverse at sunset, directly above the first current.

// Sort each drying line independently. Each sheet feeds the print
// directly below it, including the extra row on portrait screens.
export function filmOrder(prints, tall) {
  const order = PRINT_FEED[tall ? 'tall' : 'wide'];
  const count = tall ? 4 : 6;
  if (prints.length !== order.length) throw Error('The gallery needs all twelve frames');
  const rows = [];
  for (let i = 0; i < order.length; i += count) {
    rows.push(
      order
        .slice(i, i + count)
        .map((id) => ({ ...prints[id] }))
        .sort((a, b) => a.x - b.x),
    );
  }
  const last = rows.at(-1);
  const at = last.findIndex((p) => p.id === SUNSET);
  for (const [i, p] of last.entries()) {
    const col = [at, at + 1, at - 1, at + 2].indexOf(i);
    p.inlet = leads[col];
    p.dark = p.inlet ? p.inlet[4] : p.id !== MOUNTAIN;
  }
  for (let i = rows.length - 2; i >= 0; i--) {
    rows[i].forEach((p, j) => {
      p.next = rows[i + 1][j];
      p.dark = p.next.dark;
    });
  }
  return rows.flat();
}

const vertex = `#version 300 es
uniform vec4 bounds;
uniform vec2 size;
out vec2 pixel;
void main(){
  vec2 corner=vec2(gl_VertexID%2, gl_VertexID/2);
  pixel=mix(bounds.xy,bounds.zw,corner);
  gl_Position=vec4((pixel/size-.5)*vec2(2.,-2.),0.,1.);
}`;

const shared = `#version 300 es
precision highp float;
in vec2 pixel;
uniform vec2 size;
uniform float t,night,line;
uniform sampler2D image;
out vec4 color;
float sq(float x){return x*x;}
float sheen(float x){return 1./sq(1.+x*x);}
float band(float a,float b){return smoothstep(a,b,t);}
`;

// Work backwards from the moving film to the original photograph. The
// dye follows one unbroken surface from the print to the water. Its
// trailing edge sweeps down over the exposed fibre of the paper.
const emulsion =
  shared +
  `
uniform vec4 frame;    // centre of bottom edge, width, height
uniform vec4 stock;    // print index, tilt, border, porcelain or carbon
uniform vec4 flow;     // horizontal destination, length, arrival, mouth
uniform bool above;    // the lower edge feeds another print
uniform float sourceX; // offset of the print feeding this one
uniform vec2 cell;     // size of a grid cell in the photographic atlas

// Distance to a liquid bridge where two rounded surfaces meet.
float meld(float a,float b,float radius){
  float w=max(0.,radius-abs(a-b));
  return min(a,b)-.25*w*w/radius;
}
// Reflect a softbox, the wet tray and the bright recess around it.
vec3 pearl(vec2 p,float pale){
  float z=sqrt(max(.001,1.-dot(p,p)));
  vec3 n=vec3(p,z);
  vec3 r=2.*n*z-vec3(0.,0.,1.);
  vec3 col=mix(vec3(.028,.011,.059),vec3(.938,.881,.794),pale)*(.81+.24*z-.14*p.x);
  float fresnel=sq(1.-z);
  float horizon=sheen((r.y-.54+.17*r.x-.53*sq(r.x))*16.);
  float glint=exp(-19.*sq(r.x+.51)-41.*sq(r.y+.62));
  float strip=sheen((p.x-.67-.1*p.y+.25*sq(p.y))*17.);
  vec3 room=mix(vec3(.96,.47,.49),vec3(.44,.16,.29),night);
  col+=fresnel*room*.45+vec3(.098,.082,.151)*(1.-pale)*sq(1.-abs(r.y));
  col-=pale*vec3(.21,.217,.139)*(.37+.63*p.x)*smoothstep(-.75,.58,p.y);
  col+=vec3(.327,.216,.18)*sheen((p.x+.77-.24*sq(p.y))*13.);
  col+=vec3(1.,.937,.846)*(1.36*glint+.74*strip+.13*horizon)*(.27+.73*max(r.z,0.));
  return col;
}
float cover(float d){
  float px=max(.17,.67*fwidth(d));
  return 1.-smoothstep(-px,px,d);
}
vec3 photograph(vec2 uv){
  vec2 origin=vec2(mod(stock.x,4.),floor(stock.x/4.));
  // A small portrait can occupy the same atlas cell as a landscape
  // twice as wide. Keep its dry grain until the first pleats develop.
  float grain=mix(.9,1.62,smoothstep(3.65,6.1,cell.x/frame.z));
  float bias=-grain*(1.-band(.12,.61));
  return texture(image,(origin+clamp(uv,.5/cell,1.-.5/cell))/vec2(4.,3.),bias).rgb;
}

void main(){
  vec2 d=pixel-frame.xy;
  float w=frame.z,h=frame.w;
  float id=stock.x, angle=stock.y, border=stock.z, pale=stock.w;
  float seed=id*5.31;
  float age=t-.068*(1.+sin(1.7*id));
  float melt=smoothstep(.016,.81,age);
  float hot=smoothstep(.12,1.12,age);
  vec2 local=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*d;
  vec2 uv=local/frame.zw+vec2(.5,1.);

  // The dry margin and the soft shadow have the same registration as
  // the twelve prints in the gallery. The paper grows translucent as
  // the colour slips away.
  float wick=smoothstep(.24,.98,age);
  vec2 edgeWave=vec2(sin(5.7*uv.y+seed+age*1.7),cos(11.*uv.x+seed-age*2.));
  vec2 sag=vec2(.173, .231)*wick*(1.+.34*edgeWave);
  vec2 box=abs(local+vec2(0.,(.5-.168*wick)*h))-(.5-sag)*frame.zw;
  float curl=.154*wick*min(w,h);
  float edge=length(max(box+curl,0.))+min(0.,max(box.x,box.y)+curl)-curl;
  float paper=cover(mix(max(box.x,box.y),edge,melt)-border);
  // Match the gallery's 12px offset, 26px blur and -6px spread.
  // Approximate the integrated penumbra along each edge separately.
  float under=abs(local.y+(.5-.168*wick)*h-12.)-(.5-sag.y)*h;
  vec2 margin=vec2(box.x,under)+6.;
  vec2 occlusion=smoothstep(vec2(-28.),vec2(28.),-margin);
  float shadow=.702*occlusion.x*occlusion.y*(1.-smoothstep(.16,.61,age));
  vec4 bed=vec4(.027,.012,.024,1.)*shadow;
  if(id==${FUJI}. && t<.42){
    float r=length((uv-vec2(1.09,.36))/vec2(1.68,.79));
    vec3 lamp=mix(vec3(1.,.97,.84),vec3(1.,.41,.24),night);
    float a=.94*(1.-smoothstep(0.,1.,r))*(1.-band(0.,.42));
    bed=mix(bed,vec4(lamp,1.),a);
  }
  vec3 dry=vec3(.949,.933,.902);
  vec3 original=photograph(uv-sag*(1.+edgeWave));
  vec3 ghost=mix(dry,original,.29+.18*hot);
  float clear=smoothstep(.14,.763,age+.138*wick*(.83+.55*edgeWave.x+.39*edgeWave.y));
  vec3 backing=mix(dry,ghost,cover(edge)*melt);
  bed=mix(bed,vec4(backing,1.),paper*(1.-clear)*(1.-band(.41,.663)));

  // The upper edge remains on the tilted paper. The lower edge turns
  // level as it approaches the horizontal waterline.
  float lengthY=flow.y;
  float depth=clamp(local.y/lengthY,0.,1.);
  float z=mix(local.y,d.y,smoothstep(0.,.56,depth));
  float a=clamp(z/lengthY,0.,1.);
  float fold=smoothstep(0.,.90,a);
  // The outside prints have farther to travel sideways. Let them
  // come over the point of entry before the end of the fall.
  float flank=smoothstep(1.65,2.05,flow.z)*smoothstep(1.,1.81,age);
  float aim=smoothstep(1.65,2.05,flow.z)*smoothstep(.82,1.4,age);
  float pull=smoothstep(.04-.097*aim,.9-.33*aim,z/lengthY);
  float bend=sin(3.141593*a)*(.039*sin(5.*a-2.8*t+seed)+.036*cos(3.*a+seed)
                              +.022*sin(11.4*a-4.8*t+seed));
  float draw=smoothstep(.89,1.88,age);
  float x=mix(local.x,d.x-flow.x,pull)-bend*w*(1.-.69*draw);
  float tail=sin(seed+4.*a-3.1*t);
  float neck=smoothstep(.61,1.61,age);
  float radius=mix(w*(.5-.2*neck-.103*draw),max((.106-.039*draw)*w,flow.w),fold);
  radius=mix(radius,flow.w,smoothstep(.9,1.,a));
  radius+=w*melt*(1.-.61*draw)*(.021*tail*fold*(1.-pull)+.014*sin(seed+8.3*a-4.5*t)*sin(3.141593*a));
  float q=max(0.,(t-.03)/(flow.z-.03));
  float clock=min(q,1.);
  float reach=above ? clock*sqrt(clock)*(1.5-.5*clock) : sq(sq(clock));
  reach*=1.-(.68+.13*sin(seed))*(1.-smoothstep(1.61,2.12,t))*smoothstep(1.63,2.06,flow.z);
  radius*=1.+aim*(.487*sheen((a-reach+.06)*19.)-.57*smoothstep(.235,.62,a));
  radius*=1.-smoothstep(.85,1.36,age)*(.321+.069*tail)*(1.-smoothstep(.1,.64,a));
  // Surface tension gathers the lower edge into a heavy, round
  // drop. The thinning film behind it separates into smaller feeds.
  float poured=smoothstep(.22,1.06,age);
  float unit=min(size.x,size.y);
  float drop=min(.1*w,.061*unit)*(1.+.13*sin(seed))*(.67+.33*smoothstep(.74,1.,clock));
  float tipY=lengthY*reach;
  float stem=w*(.067+.016*sin(seed+a*4.-3.*age)+.007*cos(seed+9.*a-4.3*t));
  float pinch=smoothstep(.58,.97,age);
  float seal=smoothstep(.73,1.,a)*smoothstep(1.,1.14,q);
  float top=1.-smoothstep(.4,.92,a);
  float stress=poured*smoothstep(-.147,.34+.11*aim,z/w);
  float head=above ? 0. : smoothstep(.55,.931,age);
  float loose=sin(3.14159*a);
  if(!above){
    float pressure=.031+.009*sin(seed+5.1*a-4.69*t)+.0032*sin(8.4*a-3.1*t);
    stem=mix(stem,unit*pressure,pinch);
    radius=mix(radius,stem,smoothstep(.48,1.14,age));
    float drift=.018*sin(3.4*a+seed-2.4*t)+.006*sin(7.7*a+seed-4.1*t);
    x=mix(x,d.x-flow.x*pull+unit*loose*drift,head);
  }
  radius=mix(radius,max(.001,stem),stress);
  radius*=1.-.22*poured*top*(1.-stress);
  radius=mix(radius,flow.w,seal);
  float fall=tipY+unit*max(0.,q-1.)*1.47;
  // Follow the incoming print into a narrowing waist. Move the
  // photograph with this shoulder, then draw its lower half out
  // into a rounded, heavy lobe before handing over to the drop.
  float pool=above ? 0. : band(.4,.868)*(1.-band(.916,1.18));
  float bow=clamp((tipY-z)/max(1.,tipY+.51*h),0.,1.);
  float waist=pool*smoothstep(.29,1.,bow);
  x-=waist*(.36*clamp(sourceX,-.63*w,.63*w)+w*.022*sin(6.13*bow+seed+3.*t));
  float crown=smoothstep(.31,.99,bow);
  float arc=sqrt(max(.008,1.-sq(clamp((bow-.37)/.39,-1.,0.))));
  float lobeWidth=.27+.73*arc-.543*crown;
  radius*=mix(1.,lobeWidth*(.83+.093*sin(4.2*bow+seed-5.*age)),pool);
  float gather=smoothstep(.12,.79,a);
  float pressure=1.-smoothstep(.07,.26,q-1.);
  radius*=1.-.64*head*pressure*gather;
  float tipX=flow.x*smoothstep(.04,.61,reach)+unit*sin(seed+3.7*reach-2.4*t)*.011*sin(3.14159*reach);
  x=mix(x,d.x-tipX,head*smoothstep(-3.5*drop,0.,d.y-fall));
  vec2 bulb=vec2(d.x-tipX,(d.y-fall)*(.73+.087*sin(7.*t+seed))+drop)/drop;
  bulb.x*=1.+.124*clamp(-bulb.y,-1.,1.);
  float bead=length(bulb);
  float cap=head*(1.-smoothstep(.74,1.52,bead))*smoothstep(.67,.91,age);
  float u=x/max(radius,.01);
  float side=abs(x)-radius;
  float v=clamp(u,-1.,1.);
  float turn=seed+1.1*sin(2.*v-1.5*t)-1.7*t;
  float ridge=.5+.5*cos(5.4*v+turn+1.4*a);
  float valley=.5+.5*sin(10.*v-turn*.64+1.6*a);
  float lobe=sin(15.*v+1.5*ridge-1.53*t+seed);
  float shear=.58*ridge+.21*valley+.14*sq(v)+.035*lobe+.035;
  float taper=sin(3.141593*reach)*min(.48*h,.84*lengthY*reach);
  float hem=lengthY*reach-taper*shear*(1.-.878*draw)*(1.-.94*aim)+.46*h*smoothstep(1.,1.15,q);
  hem=mix(hem,tipY+.36*h*smoothstep(.98,1.16,q),poured);
  hem=mix(hem,fall-.89*drop,head);
  float toe=hem-z-.565*aim*radius*v*v*(1.-poured);
  float start=h*hot*(.54+.38*shear+.08*sin(4.*v+seed));
  start=mix(start,h*(.288+.18*v*v+.048*sin(6.*v+seed-2.81*t)),.85*pool);
  // The meeting edges round over into a narrower continuous film.
  float join=smoothstep(.693,1.23,age);
  start=mix(start,h*(.745+.18*v*v+.085*sin(seed+3.*v-3.67*age)),join);
  if(!above)start-=.49*lengthY*band(.72,1.25);
  float shoulder=h+z-start;
  float weld=smoothstep(.73,1.21,age)*(1.-smoothstep(.0,.32*h,shoulder));
  // Round the moving corners. At contact the edge turns horizontally
  // into a meniscus, continuous with the neck just under the surface.
  float rolloff=min(.21*h,(.91+.077*flank)*radius)*melt;
  float corner=max(0.,min(rolloff,.23*(h+hem-start)));
  vec2 margins=vec2(side,max(-toe,-shoulder))+corner;
  float profile=length(max(margins,0.))+min(0.,max(margins.x,margins.y))-corner;
  // Gather the leading sheet into a single drop. A few much smaller
  // pearls leave the melting paper and fall back into the stream.
  profile=mix(profile,meld(profile,(bead-1.)*drop,.71*drop),head);
  vec4 runnel=vec4(0.);
  for(int i=0;i<4;i++){
    float s=seed+2.93*float(i);
    float hand=i%2==0 ? -1. : 1.;
    float f=clamp((age-.41-.089*sin(s)-.082*float(i))/(flow.z-.408),0.,1.);
    float path=max(0.,sin(f*3.14159));
    float apex=min(w*.207,.162*unit)*(.76+.47*cos(s));
    float zBead=mix(-.069*h,tipY,f*f);
    float slide=smoothstep(-.03,.87,zBead/lengthY);
    vec2 center=vec2(slide*flow.x+hand*apex*path,zBead);
    float r=min(w*.017,unit*.011)*(.72+.49*sin(s+1.48))*path;
    vec2 p=(d-center)*vec2(1.,.94)/(r+.01);
    float alpha=cover((length(p)-1.)*r)*smoothstep(.02,.31,path);
    if(alpha>runnel.w)runnel=vec4(p,0.,alpha);
  }
  float mask=cover(profile);

  // Viscous shear stretches the actual features of the print along
  // the pleats. Colour stays in the valleys longest.
  float fluid=smoothstep(-.75*h,.12*h,z)*melt;
  float p=clamp(shoulder/max(h+hem-start,1.),0.,1.);
  float eddy=4.26*bow-3.47*t+seed;
  float roll=5.2*v+1.5*tail+seed-1.8*t+2.8*a+pool*(3.2*bow+.6*sin(eddy+2.*v));
  float whorl=sin(1.71*roll-.49*turn+.44*cos(11.*v+3.*a));
  roll+=.19*whorl+.083*sin(22.*v+roll)*cos(4.37*a-2.7*t+seed);
  float vein=sin(roll)+.38*sin(2.37*roll-.76*turn)+.14*sin(26.*v+turn);
  float warp=sin(p*3.14159)*melt;
  vec2 src=vec2(.5+.5*v+.041*vein*(1.-sq(v))*warp,
                p+.143*(ridge-valley)*warp+.071*vein*fluid);
  // The last bands of colour turn with the waist of the stream.
  src+=vec2(.158*sin(eddy+v*1.43)*(1.-v*v),.087*v+.059*cos(eddy+v*4.22))*warp*pool;
  vec3 dye=photograph(src);
  if(id==${MOUNTAIN}. && t<.63){
    vec2 q=(uv-vec2(.53,.17+.91*band(.014,.61)))/vec2(.33,.175);
    dye*=1.-vec3(0.,.38,.59)*exp(-dot(q,q))*band(0.,.147)*(1.-band(.51,.63));
  }
  vec3 ink=mix(vec3(.023,.013,.044),vec3(.95,.892,.826),pale);
  float stain=smoothstep(.02,.89,.86*a+.37*fluid+.18*hot-.10*vein*melt+.23*neck);
  vec3 col=mix(dye,ink,stain);

  // A grazing strip of light follows the ridges of liquid. Roll both
  // margins, and the advancing and receding lips, into the same normal.
  float wet=melt*(.27+.73*smoothstep(-h,.23*h,z))*(1.-.61*weld);
  wet=mix(wet,1.,.81*pool);
  float skirt=smoothstep(0.,1.,min(toe,shoulder)/mix(.097*h,min(.12*h,.84*radius),aim));
  float curvature=cos(roll)+.61*cos(2.37*roll-.76*turn)+.32*cos(26.*v+turn);
  float slope=.89*v-.24*curvature*(1.-.52*abs(v))+.18*pool*vein;
  float meridian=(shoulder<toe?1.:-1.)*(1.-skirt);
  vec3 n=normalize(vec3(slope,meridian,.87));
  float light=.82*n.x+.39*n.y+.61*n.z;
  float rim=1.-n.z;
  float bright=.46*sheen((light-.94)*17.)+.13*sheen((light-.84)*27.);
  bright+=.14*sheen((v+.47+.149*sin(turn+3.8*a))*38.);
  bright+=.63*sheen((n.y-.34)*13.)+.43*(1.-.38*aim)*sheen((n.y+.48)*14.);
  float trace=43.*v+turn*2.+5.2*vein+.51*sin(3.1*roll-3.8*t);
  float filament=sheen(4.3*cos(trace*.5))/(1.+.48*fwidth(trace));
  float frost=sheen((-profile-1.3)*1.16);
  bright+=filament*(.034+.055*whorl*whorl)+.13*sheen((v-.78+.12*whorl)*38.);
  vec3 key=mix(vec3(1.,.84,.71),vec3(.94,.78,.84),night);
  col*=1.+wet*(.145*vein+.098*n.x-.35*rim-.25*pale*abs(n.y)-.064*filament);
  col+=wet*(1.-.39*pale)*(key*(bright+.19*rim+.27*frost)+vec3(.12,.16,.25)*sheen((n.x+.45)*8.));
  // Finer striations turn with the pleats. Filter them as the neck
  // narrows and roll the ivory highlights off before they clip.
  float threads=sin(2.72*trace+.63*whorl+3.77*a-.84*t);
  float marbling=(.7*threads+.3*sin(1.17*trace+turn))/(1.+1.3*fwidth(trace));
  float run=wet*(.55+.45*fluid);
  float reflection=sheen((n.x-.32-.068*whorl)*12.);
  col+=run*(vec3(.029,.047,.113)*reflection-.011*pale*marbling);
  vec3 excess=max(col-.787,vec3(0.));
  col-=pale*run*excess*(1.-.231/(.231+excess));
  col*=1.+run*(-.001+.026*marbling+.091*(1.-pale)*whorl);
  // Where a second print lands on the same river of dye, let the
  // exposed shoulder disappear into the receiving fold.
  float merge=above ? (1.-smoothstep(.55,.964,a))*(1.-smoothstep(.94,1.23,t)) : 1.;
  merge*=1.-.79*weld;
  if(!above)merge*=mix(1.,smoothstep(-.04*h,.29*h,shoulder),max(.94*pool,.66*band(.82,1.45)));

  // Broad window reflection and a narrow grazing return on the
  // rolled shoulder, continuously attached to the moving ridges.
  float wetEdge=1.-smoothstep(.14,1.,1.-abs(v));
  float beadLight=sheen((v-.31+.17*valley-.5*cap)*12.);
  col+=key*(.72-.43*pale)*poured*(.54*beadLight+.43*sq(wetEdge)*(.5+.5*ridge));
  col+=poured*wetEdge*vec3(.057,.051,.082);
  float coil=sheen((v-.54*sin(eddy)-.13*vein)*13.);
  float path=sheen((v+.47*cos(eddy)+.18*whorl)*23.);
  col+=key*pool*(.39*coil+.24*path+.11*filament)*(.74-.55*pale);
  vec3 dropInk=pearl(bulb,pale)*(.95+.06*vein+.04*whorl);
  col=mix(col,dropInk,cap*.978);
  bed=mix(bed,vec4(pearl(runnel.xy,pale),1.),runnel.w);
  color=mix(bed,vec4(col,1.),mask*merge);
}`;

// The same plate appears just below the meniscus, reflected through
// moving water. Only soft rings travel out from a new contact.
const surface =
  shared +
  interfaceWave +
  `
uniform vec4 inlets;
vec4 plate(vec2 p){return texture(image,vec2(0.,1.)+vec2(1.,-1.)*p/size);}
// Project the capillary wave back onto the tray. The pressure front
// runs out from the point of contact, leaving smaller waves behind.
vec4 splash(vec4 c,vec2 anchor,float y,float pale){
  float age=t-anchor.y;
  float unit=min(size.x,size.y);
  unit*=1.+.22*(1.-smoothstep(.54,1.38,size.x/size.y));
  vec2 q=vec2(pixel.x-anchor.x,y)/unit;
  if(age<=0.||age>.84||abs(q.y)>.162||abs(q.x)>.51)return c;
  float side=sign(q.x);
  float seed=1.41*side+2.81*pale;
  float x=abs(q.x);
  vec3 key=mix(vec3(1.,.914,.791),vec3(.996,.848,.961),night);
  vec3 tint=mix(vec3(.172,.081,.237),vec3(.782,.663,.829),pale);
  float z=q.y*3.71;
  float r=length(vec2(q.x,z));
  float travel=.028+.54*age/(1.+.48*age);
  float front=r-travel;
  float phase=front*131.+.97*sin(2.81*pale+q.x*39.+z*13.+12.*r);
  phase+=.41*cos(45.*z+19.*q.x);
  float wave=smoothstep(0.,.095,age)*(1.-smoothstep(.19,.83,age));
  float strength=wave*sheen(front*17.)*smoothstep(-.073,.063,z);
  float crease=sin(phase+.34*sin(phase)+.25*sin(1.62*phase));
  float lip=sheen(crease/(.29+115./unit));
  float back=sheen((front+.013)*75.);
  c=mix(c,vec4(tint,1.),strength*(.41*back+.14));
  c=mix(c,vec4(key,1.),strength*(.62*lip+.16+.18*cos(phase)));

  // The thrown sheet opens like a bell. Intersect its near and far
  // walls separately so the back can disappear behind the pouring neck.
  float lift=smoothstep(.0,.138,age)*(1.-smoothstep(.138,.46,age));
  if(lift>0.&&x<.211){
    float foot=.033+.19*age;
    float aa=1./unit;
    for(int i=0;i<2;i++){
      float face=i==0 ? -1. : 1.;
      float h=-q.y;
      float rim=foot;
      float depth=0.;
      for(int k=0;k<2;k++){
        float up=max(0.,h);
        rim=foot+up*(.224+2.38*up);
        depth=face*sqrt(max(0.,rim*rim-q.x*q.x));
        h=.193*depth-q.y;
      }
      float theta=atan(depth,q.x+.00001)+.156*sin(3.2*depth+3.54*age+3.7*pale);
      float n=.78*sin(5.*theta+1.83*pale+2.88*age)+.43*sin(11.*theta-4.72*age+3.16*pale);
      float finger=.5+.5*sin(9.*theta+1.07*n+3.28*pale);
      float high=lift*(.043+.016*n+.021*sq(finger)+.008*cos(3.*theta+4.22*age));
      float curved=abs(depth)/rim;
      float edge=max(max(-h-.003,h-high+.015*sheen(2.43*curved)),x-rim);
      float wet=lift*(1.-smoothstep(-aa,aa,edge));
      if(i==0)wet*=.74*smoothstep(.007,.031,x);
      // Refract the streaks along the flutes. A common phase keeps
      // each specular running up one fold as it climbs the rim.
      float flute=10.*theta+.8*n-39.*h+4.21*age;
      float light=sin(flute+.62*sin(1.82*flute+.84*pale));
      float shine=.39+.51*light+.21*cos(2.7*flute-.81);
      float coat=.22+.46*sheen(2.6*(curved-.18))+.27*finger*finger;
      vec3 w=vec3(.54,.33,.55);
      vec3 liquid=mix(tint,w,.34+.27*light);
      liquid=mix(liquid,key,clamp(shine*.85,0.,1.));
      float lip=sheen(edge/(.00141+aa));
      float shade=sheen((h-.26*high)*156.);
      c=mix(c,vec4(liquid,1.),wet*(.31+.47*coat));
      c=mix(c,vec4(tint,1.),wet*shade*(.09+.14*coat));
      c=mix(c,vec4(key,1.),wet*min(1.,.71*lip+.33*pow(max(0.,shine),4.)));
    }
  }

  // Each primary droplet sheds a finer companion just after the lip
  // breaks. Gravity returns them to widening rings on the tray.
  if(age>.04&&age<.68&&q.y<.029&&x<.278){
    for(int i=0;i<9;i++){
      float a=seed+float(i)*7.26;
      float start=.046+.092*sq(sin(1.94*a));
      float flight=.314+.144*sin(a+.9);
      float s=clamp((age-start)/flight,0.,1.);
      float arc=s*(1.-s);
      float origin=.034+.214*start;
      float u=origin+s*(.063+.108*sq(sin(a)));
      float h=.011*cos(3.7*a)-(.008+.041*sin(6.2*start))*(1.-s)-arc*(.118+.237*sq(sin(a+1.77)));
      vec2 delta=vec2(x-u,q.y-h);
      float radius=(.0013+.0051*sq(cos(a*1.73)))*smoothstep(.0,.085,arc);
      float opacity=(1.-smoothstep(-.86,.86,(length(delta)-radius)*unit))*smoothstep(.0,.066,arc);
      vec2 p=delta/max(.0001,radius);
      float rim=sheen(5.3*(length(p)-.79));
      float light=exp(-13.*dot(p+.35,p+.35));
      vec3 dye=mix(tint,key,.19+.51*rim+.85*light);
      c=mix(c,vec4(dye,1.),opacity*(.52+.36*rim+.12*light));
      float trail=length(delta+arc*vec2(.042,.095*(2.*s-1.)));
      float mate=(1.-smoothstep(-.74,.74,(trail-radius*.39)*unit))*smoothstep(.03,.14,arc);
      c=mix(c,vec4(key,1.),mate*.72);
    }
  }
  return c;
}
void main(){
  float fade=band(.02,.48)*(1.-band(1.25,2.06));
  float height=displacement(pixel.x/size.x,size.x/size.y,t)*size.y;
  float y=pixel.y-line-height;
  vec4 c;
  // The tip refracts across the same ripples in air and underwater.
  float s=pixel.x/min(size.x,size.y);
  float capillary=.75*sin(33.*s+1.32*t)+.4*sin(51.*s-2.9*t)+.27*cos(114.*s-3.7*t);
  float rippleY=capillary*band(.46,1.35)*(1.-band(1.97,2.12));
  if(y<0.)c=plate(pixel-vec2(0.,height*(1.-smoothstep(0.,.14*size.y,-y))));
  else{
    float p=y/(.3*size.y);
    float dx=(5.*sin(.29*y-8.*t)+14.*cos(.127*y+4.*t+.74*capillary))*p+2.6*sin(s*88.+.6*capillary+4.*t)*(1.-exp(-.18*y));
    float dy=.04*y*sin(.108*y+5.*t+1.29*capillary);
    dx*=mix(.65,1.,smoothstep(.56,1.37,size.x/size.y));
    float src=y*(1.+(1.-band(.93,1.5))*8.*y/size.y);
    float k=fade*(.81-.79*band(1.21,1.83))*(1.-smoothstep(.08,1.,p));
    // The wet footprint of each neck crosses into the top of
    // the falling column, behind a bright, moving meniscus.
    float depth=7.+.027*min(size.x,size.y);
    float filmEdge=band(1.15,1.32)*(1.-band(1.99,2.12))*sheen(y/depth);
    float inlet=min(abs(pixel.x-inlets.x),abs(pixel.x-inlets.z));
    filmEdge*=1.-smoothstep(.07,.13,inlet/min(size.x,size.y));
    // The reflected bulb breaks apart when it penetrates the film.
    // Reveal the descending core through the centre of the rings.
    float pierce=(pixel.x-inlets.x)/min(size.x,size.y);
    float other=(pixel.x-inlets.z)/min(size.x,size.y);
    float window=band(1.23,1.36)*sheen(15.*pierce)+band(1.43,1.56)*sheen(16.*other);
    float reflection=mix(k,.92,filmEdge)*(1.-.91*window*smoothstep(5.,depth,y));
    vec4 film=plate(vec2(pixel.x+dx,line-src+dy))*reflection;
    film.rgb*=mix(vec3(1.),vec3(.89,.84,.98),filmEdge);
    vec3 tray=mix(vec3(.97,.78,.81),vec3(.43,.16,.31),night);
    float bloom=.31*fade*(1.-smoothstep(0.,1.24,p));
    c=film+vec4(tray,1.)*bloom*(1.-film.a);
  }
  vec3 glint=mix(vec3(1.,.87,.73),vec3(.87,.74,.84),night);
  c=splash(splash(c,inlets.xy,y,0.),inlets.zw,y,1.);
  float ly=y-.61*rippleY;
  float facet=.5+.5*sin(20.6*s+2.2*t+1.9*capillary);
  float rim=band(.02,.45)*((.54+.38*facet)*sheen(ly*1.11)+.19*sheen((ly-1.6)*.48));
  rim+=.32*facet*sheen((ly+2.4+.5*capillary)*1.8)*band(.63,1.41);
  float trough=band(.3,.86)*(.07+.1*facet)*sheen((ly-3.-rippleY)*.47);
  float gather=band(.47,1.49)*(1.-band(1.98,2.12));
  float wet=smoothstep(-.8,4.,y)*sheen((y-4.)/(8.+6.*gather));
  vec3 pool=mix(vec3(.162,.112,.298),vec3(.067,.039,.118),night);
  c=mix(c,vec4(pool,1.),trough+.337*wet*gather);
  float shard=sin(72.*s+2.68*t+2.07*capillary);
  rim+=.507*sheen((ly-.69*shard+1.1)*.45)*(.27+.73*shard*shard)*gather;
  rim+=.46*sheen((ly-6.-1.95*capillary)*.48)*facet*gather*(.69+.31*shard);
  color=mix(c,vec4(glint,1.),clamp(rim,0.,1.));
  // The gallery rail reflects paper until the header switches to
  // pale type at the dive. At night it casts a shadow throughout.
  float rail=band(.16,.50)*(1.-smoothstep(44.,136.,pixel.y));
  vec3 tint=mix(vec3(.978,.874,.82),vec3(.055,.027,.054),max(night,band(1.44,1.76)));
  color.rgb=mix(color.rgb,tint*color.a,.73*rail);
}`;

export function createPrints(canvas, frames) {
  // A paused plate must still be available after the browser composites it.
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, preserveDrawingBuffer: true });
  if (!gl) throw Error('Gallery film unavailable');
  const release = [];
  function resource(type) {
    const obj = gl['create' + type]();
    if (!obj) throw Error('Cannot create gallery ' + type);
    release.push(() => gl['delete' + type](obj));
    return obj;
  }
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  function program(frag) {
    const id = resource('Program');
    for (const [kind, src] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, frag],
    ]) {
      const sh = gl.createShader(kind);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      gl.attachShader(id, sh);
      gl.deleteShader(sh);
    }
    gl.linkProgram(id);
    return { id };
  }
  function locate(p) {
    const { id } = p;
    if (!gl.getProgramParameter(id, gl.LINK_STATUS))
      throw Error(
        gl.getProgramInfoLog(id) +
          gl
            .getAttachedShaders(id)
            .map((sh) => gl.getShaderInfoLog(sh))
            .join('\n'),
      );
    const U = {};
    const count = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const key = gl.getActiveUniform(id, i).name;
      U[key] = gl.getUniformLocation(id, key);
    }
    p.U = U;
  }
  function texture() {
    const tex = resource('Texture');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }
  let prints = [],
    lead;
  let film, reflection, sheet, plate, buffer;
  let cropW = 0,
    cropH = 0;
  function dispose() {
    gl.useProgram(null);
    for (const fn of release.splice(0)) fn();
    prints = [];
    lead = null;
    canvas.width = canvas.height = 0;
  }
  try {
    film = program(emulsion);
    reflection = program(surface);
    gl.flush();
    sheet = texture();
    plate = texture();
    buffer = resource('Framebuffer');
  } catch (error) {
    dispose();
    throw error;
  }

  function resize(w, h) {
    // Two high-resolution seconds, with no multisample or depth buffers.
    // Match the dry paper at phone and laptop scale, cap larger displays.
    const pixels = 5200000 - 2100000 * compactView(w, h);
    const dpr = Math.min(devicePixelRatio || 1, 3, Math.sqrt(pixels / (w * h)));
    const cw = Math.round(dpr * w),
      ch = Math.round(dpr * h);
    if (!cw || !ch || (canvas.width === cw && canvas.height === ch && cropW)) return;
    canvas.width = cw;
    canvas.height = ch;
    gl.viewport(0, 0, cw, ch);
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.bindTexture(gl.TEXTURE_2D, plate);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cw, ch, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, plate, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error('Gallery reflection unavailable');
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // Bake the same crops as the live contact sheet once per layout.
  async function measure(layout, sheetWidth) {
    prints = frames.map((el, id) => {
      const img = el.querySelector('img');
      const { rect, tilt } = layout?.[id] ?? {
        rect: ['left', 'top', 'width', 'height'].map((key) => parseFloat(el.style[key])),
        tilt: parseFloat(el.style.rotate) || 0,
      };
      const [left, top, width, height] = rect;
      return {
        id,
        img,
        tilt,
        width,
        height,
        x: left + width * 0.5,
        y: top + height,
        border: Math.max(2, Math.min(5, Math.min(width, height) * 0.034)),
      };
    });
    lead = prints[SUNSET];
    if (!lead) return;
    const tall = sheetWidth < innerHeight;
    prints = filmOrder(prints, tall);
    if (gl.isContextLost()) return;
    const batch = prints;
    // Give both gallery shaders time to link while the separate
    // underwater context is preparing its fields.
    if (!film.U) {
      const linking = p => !gl.getProgramParameter(p.id, parallel.COMPLETION_STATUS_KHR);
      do {
        await new Promise(resolve => requestAnimationFrame(resolve));
        if (prints !== batch || gl.isContextLost()) return false;
        if (!parallel) break;
      } while (linking(film) || linking(reflection));
      locate(film);
      locate(reflection);
    }
    const cold = !cropW;
    resize(sheetWidth, innerHeight);
    const density = tall ? 3.75 : 3;
    cropW = Math.min(512, Math.ceil(Math.max(...prints.map((p) => p.width)) * density));
    cropH = Math.min(448, Math.ceil(Math.max(...prints.map((p) => p.height)) * density));
    // The browser can evict all twelve decoded photos during a long tour.
    // Stage one crop per frame on first use. Keep only one tile in CPU
    // memory, and never read a full canvas back from the GPU.
    const tile = document.createElement('canvas');
    tile.width = cropW;
    tile.height = cropH;
    const ctx = tile.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#f2eee6';
    gl.bindTexture(gl.TEXTURE_2D, sheet);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cropW * 4, cropH * 3, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const { img, id, width, height } of batch) {
      if (cold) {
        await new Promise(resolve => requestAnimationFrame(resolve));
        // A resize replaces the batch. Disposal clears it altogether.
        if (prints !== batch || gl.isContextLost()) return false;
      }
      ctx.fillRect(0, 0, cropW, cropH);
      if (img.naturalWidth && width && height) {
        // object-fit: cover also snaps the larger, uncropped image.
        // Odd overflow leaves one more pixel on the right or bottom.
        const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
        const w = scale * img.naturalWidth, h = scale * img.naturalHeight;
        const [x, y, sw, sh] = printEdges([(width-w)/2, (height-h)/2, w, h]);
        const u = img.naturalWidth / sw, v = img.naturalHeight / sh;
        ctx.drawImage(img, -x * u, -y * v, width * u, height * v, 0, 0, cropW, cropH);
      }
      gl.bindTexture(gl.TEXTURE_2D, sheet);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, (id % 4) * cropW, Math.floor(id / 4) * cropH,
        gl.RGBA, gl.UNSIGNED_BYTE, tile);
    }
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    tile.width = tile.height = 0;
    return true;
  }

  function draw(t, w, h, night) {
    if (gl.isContextLost()) return;
    if (t < 0 || t >= CROSSING || !lead?.width) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      return;
    }
    resize(w, h);
    const line = waterline(t) * h;
    const zoom = mix(0.83, 1.55, ease(.64, 1.68, w/h));
    const scale = 1 + .24*t + zoom * (1.27 * ease(.19, 1.54, t) + .39 * t ** 2);
    const [impactX, contact] = leads[0];
    const anchor = mix(lead.x, impactX * w, ease(0, contact, t)) - .046*w*ease(.16,.8,t)*ease(1.49,.78,t);
    const base = lead.y - (lead.y - 0.176 * h) * ((0.32 * t) / contact + 0.68 * (t / contact) ** 1.7);
    function use({ id, U }, tex) {
      gl.useProgram(id);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform2f(U.size, w, h);
      gl.uniform1f(U.t, t);
      gl.uniform1f(U.night, +night);
      gl.uniform1f(U.line, line);
      return U;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const U = use(film, sheet);
    gl.uniform2f(U.cell, cropW, cropH);
    // Gravity straightens the falling film. Carry the join between
    // the upper and lower sheets with it as the camera descends.
    function shoulder(p) {
      const x = anchor + (p.x - lead.x - Math.sin(p.tilt) * p.height * 0.5) * scale;
      if (!p.inlet) return x;
      const side = p.inlet[1] > CROSSING;
      return mix(x, p.inlet[0] * w, side ? 0.92 * ease(1.47, 2.12, t) : 0.94 * ease(0.43, 1.37, t));
    }
    const feed = new Map();
    for (const p of prints) {
      const angle = p.tilt;
      const x = shoulder(p);
      const y = base + (p.y - lead.y + (Math.cos(angle) - 1) * p.height * 0.5) * scale;
      const a = p.width * scale,
        b = p.height * scale;
      const { next, inlet, dark } = p;
      if (next) feed.set(next, x);
      const arrival = next ? (next.next ? 0.82 : 0.94) : (inlet?.[1] ?? 1.68);
      const dx = next ? shoulder(next) - x : inlet ? inlet[0] * w - x : 0;
      const len = next ? (next.y - p.y + 0.26 * next.height) * scale : Math.max(1, line - y);
      const mouth = next
        ? (0.24 - 0.136 * ease(0.82, 1.47, t)) * next.width * scale
        : Math.min(w, h) * entryRadius(dark, t - arrival);
      const pad = 0.63 * a + 0.12 * b + 40;
      const x1 = x + Math.min(0, dx) - pad,
        x2 = x + Math.max(0, dx) + pad;
      const y1 = y - b - 44,
        y2 = Math.min(line + 1, y + len + 44);
      if (x2 <= 0 || x1 >= w || y1 >= line || y2 <= 0) continue;
      gl.uniform4f(U.frame, x, y, a, b);
      gl.uniform4f(U.stock, p.id, p.tilt, p.border * scale, +!dark);
      gl.uniform4f(U.flow, dx, len, arrival, mouth);
      gl.uniform1f(U.sourceX, (feed.get(p) ?? x) - x);
      gl.uniform1i(U.above, +!!next);
      gl.uniform4f(U.bounds, x1, y1, x2, y2);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const R = use(reflection, plate);
    gl.uniform4f(R.inlets, impactX * w, contact, leads[1][0] * w, leads[1][1]);
    gl.uniform4f(R.bounds, 0, 0, w, h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  // Exercise the actual texture, reflection and blend formats once
  // behind the gallery. A quick seek can skip this layer entirely.
  function warm(w, h) {
    draw(0, w, h, false);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.flush();
  }
  return { measure, draw, warm, dispose, waterline };
}
