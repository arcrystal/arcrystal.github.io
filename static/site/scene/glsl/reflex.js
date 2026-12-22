import {GATE} from '../sidereal-motion.js';
import {PATH} from './reel.js';

export const ROOM=PATH+/* glsl */`
// Invert the projection of each row at this column. The wave follows
// the bent stock left to right and back, including the third phone row.
// Interpolate between the rows in their actual sagging coordinates.
float roomCoverage(vec2 q){
 if(clock<.783)return 1.;
 if(clock>=.941)return 0.;
 float exposed=0., previous=0.;
 for(int i=0;i<3;i++){
   if(i==2&&!tall())break;
   float row=float(i);
   vec2 ends=laneEnds(row);
   float u=sat((q.x-ends.x)/(ends.y-ends.x));
   float s=row*(cols()+1.)+cols()*(i==1?1.-u:u);
   float level=lane(row,u).y;
   float lift=paperLift(s/lengthFilm());
   // Behind the passing emulsion leave a broad penumbra. It opens
   // only as the physical paper at this pitch lifts clear.
   float front=beamPosition()-s+1.9*lift;
   float spill=smoothstep(-.86,3.24,front)*smoothstep(.0,.76,lift);
   if(i==0)exposed=spill;
   else exposed=mix(spill,exposed,smoothstep(level-.02,previous+.02,q.y));
   previous=level;
 }
 return 1.-exposed;
}
`;
// The darkroom picks up the same band of light reflected by the glass.
// Bring its red safelight in behind the paper, ahead of the live page.
export const STUDIO=ROOM+/* glsl */`
uniform sampler2D uGalaxy;
out vec4 o;
void main(){
 vec2 q=(gl_FragCoord.xy-uPixels*.5)/uPixels.y;
 vec2 p=q/vec2(max(.78,aspect()*.81),1.);
 // First the emulsion, then the reverse of the returning strip,
 // finally the wall. Each row uncovers its own part of that wall.
 float red=mix(at(.684,.895),at(.592,.89),uNight);
 float outwards=at(.388,.735);
 vec2 b=rot(-.394-.16*(1.-outwards))*(p+vec2(.08,0.));
 vec2 uv=vec2(.5,.5)+b*vec2(.47,.295)/(1.31+.52*outwards);
 float lane=textureLod(uGalaxy,uv,5.1).g;
 float haze=smoothstep(.088,.39,lane);
 float beam=exp(-abs(b.y-.065*b.x)*4.15)*(.51+.54*haze);
 vec3 violet=mix(vec3(.086,.194,.294),vec3(.348,.072,.173),red);
 vec3 blue=mix(vec3(.033,.192,.203),vec3(.12,.113,.218),red);
 vec3 silk=mix(blue,violet,smoothstep(-.63,.48,b.x+.073));
 vec3 col=mix(vec3(.008,.016,.041),vec3(.068,.016,.033),red)+silk*(.118+.42*beam+.23*haze);
 // The reflected strip of sky widens in the daylight studio and
 // warms where the reverse of the film catches the gallery wall.
 vec3 wall=mix(vec3(.053,.105,.163),vec3(.335,.123,.106),red);
 vec3 windowLight=mix(vec3(.21,.297,.371),vec3(.379,.296,.244),red);
 col=mix(wall+windowLight*(.142+.513*beam+.19*haze),col,uNight);
 // The sky lingers out of focus on the glass, then goes dark as
 // the first grains become visible in the strip itself.
 vec2 field=skyUV(q/(1.+.63*outwards));
 vec3 cloud=textureLod(uGalaxy,field,.81+3.26*outwards).rgb;
 col+=nightPrint(cloud)*trimSky(field)*.58*(1.-at(.371,.434));
 col+=vec3(.349,.048,.079)*red*exp(-3.*length(p-vec2(.34,.332)));
 col+=vec3(.091,.143,.25)*exp(-length(p+vec2(.4,-.31))*3.6)*(1.-red);
 col*=1.-.35*smoothstep(.23,.826,length(p));
 // Gentle occlusion behind the camera rather than a pasted silhouette.
 vec2 pos=rot(-uLens.y)*(q-uLens.zw)/(uLens.x*7.529412);
 col*=1.-.67*exp(-3.8*length((pos+vec2(.0,.066))*vec2(1.1,1.76)))*(1.-at(.786,.874));
 float opacity=roomCoverage(q);
 o=vec4(col*opacity,opacity);
}`;

export const REFLEX=PATH+/* glsl */`
uniform sampler2D uView,uBody,uEdge;
out vec4 o;
const float stepAngle=tau/9.;
float band(float x,float width){return exp(-abs(x)/width);}
// Project the returning blades in front of the actual sheet. The iris
// carries the eye inside the camera while the stock travels past its gate.
float aperture=1.;
float lobe(float angle,float sharpness){return pow(.5+.5*cos(angle),sharpness);}
vec3 optics(vec2 v,float r,float a,float aa,vec3 sky,vec3 mirror){
 float catchLight=at(.275,.337);
 float shut=at(.302,.364);
 float open=at(.371,.411);
 float pupil=1.026*(1.-shut)+.664*open;
 float wheel=uSky.y-.095*shut+.119*open;
 float angle=a-wheel;
 float gap=r*cos(mod(angle+.5*stepAngle,stepAngle)-.5*stepAngle)-pupil;
 // The trailing edge of every leaf meets a corner of the pupil.
 // Curve the outer section towards the retaining ring.
 float outer=max(0.,r-pupil/cos(.5*stepAngle));
 float offset=acos(clamp(pupil/max(.0001,r),0.,cos(.5*stepAngle)));
 float phase=(angle+offset+.173*outer*outer)/stepAngle;
 float u=fract(phase);
 float blade=floor(phase)*stepAngle+wheel;
 float seam=u*r*stepAngle;
 float rim=(1.-u)*r*stepAngle;
 float grazing=lobe(blade-2.28+.42*outer,mix(3.8,9.,uNight));
 float fill=lobe(blade+.787,3.);
 float ray=.56+.44*cos(8.12*r-2.*a+blade);
 // A soft brush on each blade. Its grain travels with the metal.
 vec2 grain=rot(-blade)*v;
 float brush=noise(grain*vec2(124.,714.))-.5;
 vec3 metal=mix(vec3(.093,.132,.165),vec3(.021,.034,.068),uNight);
 metal+=mix(vec3(.462,.506,.527),vec3(.151,.232,.351),uNight)*grazing;
 metal+=mix(vec3(.236,.239,.245),vec3(.074,.085,.135),uNight)*fill;
 metal*=.75+.52*u+.16*r+.124*brush;
 metal+=vec3(.051,.076,.112)*ray*ray;
 metal+=mirror*(.163+.334*(1.-shut))*(.27+.73*r);
 metal*=1.-.62*band(seam,.026);
 metal+=mix(pearl,iceBlue,uNight)*(.164+.65*grazing)*band(rim,aa+mix(.005,.00158,uNight));
 metal*=1.-.86*smoothstep(.703,.905,r);
 metal+=mix(vec3(.37,.43,.482),vec3(.145,.297,.509),uNight)*band(gap,.0028+aa);
 float mask=smoothstep(-aa,aa,gap);
 if(clock>${GATE.open} && clock<${GATE.through})aperture=mask;
 vec3 col=mix(sky,metal,mask);
 // Light glances across the retaining ring as the lens takes focus.
 float lead=at(.253,.327)*(1.-at(.327,.38));
 float clocking=angle+.56*r;
 float thread=band(r-.842,.0019+aa)+.31*band(r-.826,.004+aa)+.13*band(r-.801,.014);
 float sheen=lobe(clocking-1.82,4.)+.69*lobe(clocking+1.36,7.);
 col+=vec3(.549,.736,.945)*thread*lead*(.23+.92*sheen);
 float glint=band(r-.843,.051)*lobe(clocking-1.87,26.);
 col+=pearl*glint*lead*.46;
 // Sunset on the lower bevel breaks into individual returns from
 // brushed metal. Keep the tracked stars clear right to closure.
 vec3 copper=mix(vec3(1.,.64,.337),vec3(.87,.297,.238),uNight);
 float low=lobe(a+.857,8.);
 float facet=lobe(blade+.857+outer*.61,6.);
 float sunset=at(.285,.341)*(1.-at(.377,.42));
 col+=copper*sunset*(.48*band(r-.838,.022)*low+
      mask*facet*(.238+.465*band(rim,.011))*smoothstep(.09,.48,r));
 float fresnel=at(.321,.447);
 float grooves=.5+.5*cos(516.*r)*(1.-smoothstep(.004,.016,aa));
 float key=lobe(a-2.16+.17*open,7.);
 float bounce=lobe(a+.83,5.);
 vec3 ring=vec3(.012,.021,.048)+.168*pearl*grooves*(.16+.85*key+.69*bounce);
 col=mix(col,ring,catchLight*smoothstep(.879,.887+aa,r));
 col+=pearl*(.051+.36*key)*band(r-.885,.002+aa)*catchLight;
 vec3 coat=vec3(.14,.506,.691)*key+vec3(.161,.313,.408)*bounce;
 col+=coat*catchLight*(.212*band(r-.799,.037)+.34*band(r-.968,.011)+.316*r*r);
 // Two internal reflections on separate elements of the convex glass.
 float caustic=length(v+vec2(.136,-.294)-open*vec2(.142,.006));
 col+=vec3(.239,.356,.498)*band(caustic-1.138,.024)*key*fresnel;
 float window=length((v+vec2(.733,-1.21))*vec2(.879,.947));
 col+=vec3(.094,.134,.165)*band(window-.801,.089)*open*key;
 col+=vec3(.143,.116,.207)*band(r-.643,.015)*bounce*open;
 col*=1.-.46*bell(.368,.014)*exp(-1.22*r);
 return col;
}
void main(){
 vec2 q=(gl_FragCoord.xy-.5*uPixels)/uPixels.y;
 // Until the iris clears all four corners we see the emulsion through
 // the aperture. Beyond it we are on the film side of the gate and
 // pick up the camera's shoulder again at the existing feed position.
 bool through=clock<${GATE.through};
 vec2 v=(q-uGate.zw)/uGate.x;
 // Swing past the shoulder as the shutter reopens. The perspective
 // pivot keeps the slot registered to the film throughout the move.
 vec2 p=rot(-uLens.y)*v;
 float yaw=through?0.:.068*at(.368,.483)*(1.-at(.616,.749));
 float perspective=1.+yaw*(p.x-2.54);
 if(perspective<=.1)discard;
 p.x/=perspective;
 p.y=(p.y+.381)*(1.-yaw*p.x)-.381;
 v=rot(uLens.y)*p;
 float r=length(p);
 vec2 uv=.5+p*vec2(425./3200.,-425./2100.);
 vec4 silver=texture(uBody,uv);
 vec3 mid=texture(uEdge,uv).rgb;
 if(any(greaterThan(abs(uv-.5),vec2(.5)))||silver.a<.001)discard;
 // Let the maker's mark stay in shade. A narrow strip of skylight
 // picks out the winding mechanism where the stock exits.
 float shoulder=smoothstep(.49,2.87,p.x);
 float light=at(.349,.451)*(.166+.391*shoulder)*(1.-.49*at(.489,.727));
 vec3 col=mix(mid,silver.rgb,light);
 col+=silver.rgb*mix(vec3(.293,.328,.367),vec3(.192,.047,.029),uNight)
     *shoulder*at(.439,.523);
 if(r<1.02){
   float aa=.986/(uGate.x*uPixels.y);
   float a=atan(v.y,v.x);
   float reveal=at(.268,.346);
   vec2 ray=mix(q,v*(.496-.083*sq(r))*span(),at(.332,.392));
   vec3 sky=textureLod(uView,.5+ray/screen(),0.).rgb;
   vec3 reflection=textureLod(uView,.5+rot(.196)*ray*.66/screen(),0.).rgb;
   float focus=at(.365,.489);
   sky*=mix(vec3(1.),vec3(.373,.49,.618),focus)*(1.-.32*focus*r*r);
   vec3 glass=mix(sky,optics(v,r,a,aa,sky,reflection),reveal);
   col=mix(glass,col,smoothstep(.986,1.005,r));
 }
 float slot=band(p.x-2.536,.111)*band(p.y+.381,.64);
 col+=vec3(.113,.242,.277)*slot*bell(.474,.044);
 col*=1.-(.26+.24*(1.-shoulder))*at(.408,.549)*(1.-.27*at(.61,.726));
 // The first peeled edge passes the exit slot and clears the shoulder
 // before the room brightens underneath. Leave the rest of the camera
 // fully opaque until the returning reflection reaches that part.
 float slotToBack=clamp((2.536-p.x+.36*p.y)/6.2,0.,1.);
 float clear=at(.775,.811)*smoothstep(-.91,.79,beamPosition()-.23-2.36*slotToBack);
 float opacity=aperture*silver.a*(1.-clear);
 o=vec4(col*opacity,opacity);
}`;
