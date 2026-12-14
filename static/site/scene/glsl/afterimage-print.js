// Each exposure keeps the same index in the moving gallery and the next
// transition into Chess. Coordinates run down
// the image from its top left, as they do in the browser's image elements.
const LATENT=/* glsl */`
uniform float uAspects[12];
float liftAt(float id,float progress){
  // Free the outer contacts in pairs. The central print finishes on top.
  const float stagger[12]=float[12](0.,.107,.046,.075,.152,.0,.162,.143,.083,.062,0.,.041);
  return clamp((progress-stagger[int(id)])/.712,0.,1.);
}
vec2 printCrop(float id,vec2 at,float aspect){
  float ratio=aspect/max(.001,uAspects[int(id)]);
  return (at-.5)*min(vec2(1.),vec2(ratio,1./ratio))+.5;
}
vec2 printCell(float id,vec2 at){
  return (vec2(mod(id,4.),floor(id*.25))+clamp(at,.003,.997))/vec2(4.,3.);
}
vec3 dye(float id){
  // The two signals arrive from opposite sides and meet in violet.
  const float rank[12]=float[12](.0,.53,.08,.15,.22,.31,.55,.76,.68,.88,1.,.94);
  float k=rank[int(id)];
  return mix(ice,rose,k)+vec3(.04,.065,.255)*sin(k*3.14159);
}
`;

// A fine grid lets a current lift a corner before the paper follows.
// The last vertex positions use the same CSS-pixel rectangles as Chess.
import { CITY_COMMON } from './afterimage-city.js';
import { DAWN, SUNRISE_POSE } from './afterimage-dawn.js';
import { SHUTTER } from '../afterimage-plan.js';
export const PAPER_X=20, PAPER_Y=14;
const FLIGHT=CITY_COMMON+/* glsl */`
uniform sampler2D uPrints;
uniform float uRelease;
uniform vec2 uViewport;
uniform vec4 uFrom[12],uTo[12];
uniform vec3 uPose[12];
uniform bool uSolo;
${SUNRISE_POSE}
${LATENT}
vec2 position(int i,float s){
  vec4 a=uFrom[i],b=uTo[i];
  float id=float(i),swell=sin(PI*s),lane=uPose[i].y;
  float side=sign(b.x+.5*b.z-.5*uViewport.x);
  vec2 centre=mix(a.xy+.5*a.zw,b.xy+.5*b.zw,s);
  float span=min(uViewport.x,uViewport.y);
  float mountain=1.-step(.5,abs(id-1.));
  float across=2.*(b.x+.5*b.z)/uViewport.x-1.;
  // Open a channel between the two ranks for the last exposure.
  // It crosses the empty diagonal, then settles on the left.
  float fan=abs(across)*.048+.011+.004*sin(1.2*id+2.*s);
  bool portrait=uViewport.x<uViewport.y;
  float lift=portrait?.184*lane-.091+.11*mountain:.225*lane-.041-.16*mountain;
  if(portrait && lane==0. && mountain==0.)fan-=.039;
  centre+=span*swell*vec2(side*(fan+.036*mountain),.56*lift);
  return centre;
}
`;

// The photograph begins cropped to fill, centred on the solar disk.
// A perspective pullback first reveals the paper edges, then the
// entire sheet tips into its place among the companion prints.
export const PRINT_VS=FLIGHT+/* glsl */`
out vec2 vUV;
out float vFlex;
out vec2 vShade;
flat out vec4 vImage;
void main(){
  // Draw the sunrise last so the other prints fan out from behind it.
  int i=gl_InstanceID/${PAPER_Y};
  i=uSolo||i==11?dawnIndex:(i==dawnIndex?11:i);
  float id=float(i),p=liftAt(id,uRelease);
  vec4 a=uFrom[i],b=uTo[i];
  float s=p*p*(3.-2.*p),swell=sin(PI*s);
  float side=sign(b.x+.5*b.z-.5*uViewport.x);
  float roll=swell*side*.52;
  vec2 centre=position(i,s);
  float span=min(uViewport.x,uViewport.y);
  vec2 size=mix(a.zw,b.zw,s)*(1.+.113*swell);
  vec2 uv=vec2(float(gl_VertexID/2)/${PAPER_X}.,
               float(gl_InstanceID%${PAPER_Y}+gl_VertexID%2)/${PAPER_Y}.);
  bool hero=i==dawnIndex;
  // All the sheets see the same first exposure. Its four edges cast
  // moving shadows as it rises above the rest of the paper.
  vec4 target=uTo[dawnIndex];
  float H=max(.5*uViewport.y/sun.y,.5*uViewport.x/((1.-sun.x)*4./3.))*1.042;
  float zoom=1.+.14*(1.-smoothstep(${SHUTTER.stop},.773,t));
  vec2 original=H*vec2(4./3.,1.)*zoom;
  // Ease in square-root dimensions. This limits the screen velocity
  // of the top edge on portrait while keeping the pullback continuous.
  float rise=smoothstep(.116,.888,uRelease);
  float pan=smoothstep(.239,.874,uRelease);
  vec2 spanRoot=mix(sqrt(original),sqrt(target.zw),rise);
  vec2 sheet=spanRoot*spanRoot;
  vec2 centreSun=mix(.5*uViewport,target.xy+.5*target.zw,pan);
  vec2 origin=centreSun+(.5-sun)*sheet*(1.-pan);
  float arc=sin(PI*pan);
  float bank=sign(target.x+.5*target.z-.5*uViewport.x)*arc*.23;
  if(hero){
    size=sheet;
    centre=origin;
    p=rise;
    s=rise;
    swell=arc;
    roll=bank;
  }
  float apron=mix(12.,34.,smoothstep(.54,.91,p));
  vec2 q=(uv-.5)*(size+apron*2.);
  vUV=q/size+.5;
  float wave=(vUV.x-.5)*side+.3*vUV.y+.78*p;
  float bend=sin(wave*4.34)*swell;
  float yaw=roll*(.53+.23*cos(id*5.));
  float pitch=swell*(.18+.14*sin(id));
  float z=-q.x*sin(yaw)+q.y*sin(pitch)+(hero?.021:.057)*size.x*bend;
  q.x*=cos(yaw);
  q.y=q.y*cos(pitch)+.023*size.y*bend;
  q=rot(uPose[i].x*s+roll*(.11+.18*sin(id*2.37+3.*p)))*q;
  float angle=hero?0.:uPose[i].z*(1.-s);
  float slope=angle*(2.*vUV.x-1.);
  q+=vec2(.5*size.x*angle,(.5*uViewport.y-centre.y)*slope);
  float depth=max(.48,1.+slope-z/(span*.78));
  vec2 ndc=2.*(centre*depth+q)/uViewport-depth;
  gl_Position=vec4(ndc.x,-ndc.y,0.,depth);
  vShade=vec2(0.);
  if(!hero){
    // Invert the projected plane of the large sheet at each vertex.
    // Only the curled edge departs slightly from the plane.
    float angle=uPose[dawnIndex].x*rise+bank*(.11+.18*sin(float(dawnIndex)*2.37+3.*rise));
    vec2 tilt=vec2(bank*(.53+.23*cos(float(dawnIndex)*5.)),arc*(.18+.14*sin(float(dawnIndex))));
    vec2 ray=rot(-angle)*(centre+q/depth-origin);
    vec2 at=ray/cos(tilt);
    float zScale=max(.4,1.-dot(at,vec2(1.,-1.)*sin(tilt))/(.78*span));
    vShade=(abs(at/zScale)-.5*sheet)/span;
  }
  vFlex=bend;
  vImage=vec4(id,p,size);
}
`;
export const PRINT_FS=CITY_COMMON+/* glsl */`
uniform sampler2D uPrints;
uniform float uPrinted;
uniform float uRelease;
${LATENT}
${DAWN}
in vec2 vUV;
in float vFlex;
in vec2 vShade;
flat in vec4 vImage;
out vec4 o;
void main(){
  float id=vImage.x,p=vImage.y;
  vec2 size=vImage.zw;
  vec2 margin=min(vUV,1.-vUV)*size;
  float d=min(margin.x,margin.y);
  float frame=clamp(.034*min(size.x,size.y),2.,5.);
  float width=mix(.7,frame,smoothstep(.23,.76,p));
  vec3 tint=dye(id);
  // The same warm edge restores the original colours on the other sheets.
  vec2 at=clamp(vUV,0.,1.);
  vec2 cell=printCell(id,printCrop(id,at,size.x/size.y));
  bool hero=int(id)==dawnIndex;
  // Recover fine detail as the motion stops, before the browser paints
  // the full-density images. Keep the mip filter during the flight.
  float bias=-.78*smoothstep(.58,.95,p);
  vec3 photo=hero?sunrise(printCrop(id,at,size.x/size.y),bias):texture(uPrints,cell,bias).rgb;
  if(hero && t<${SHUTTER.developed}){
    o=darkSlide(photo,at);
    return;
  }
  float dist=length(max(vShade,0.))+min(max(vShade.x,vShade.y),0.);
  float finish=smoothstep(.61,.818,uRelease);
  // A soft, warm bounce from the first print lifts off its neighbours
  // as they come out of its shadow.
  float colour=smoothstep(-.08,.23,dist+.26*finish);
  float silver=dot(photo,vec3(.28,.61,.11));
  vec3 proof=mix(photo,(.51+.51*tint)*silver,.47);
  vec3 col=hero?photo:mix(proof,photo,colour);
  float develop=hero?sin(p*PI):smoothstep(.06,.29,p)*(1.-finish);
  float beam=.088*exp(-sq(dist/.116));
  vec3 edge=vec3(.949,.933,.902);
  if(hero){
    width=mix(8.,frame,smoothstep(.16,.91,p));
    float sheen=at.x-.36*at.y+1.7*p-1.+.036*vFlex;
    beam=.078*exp(-sq(sheen/.32));
    tint=vec3(1.,.65,.28);
  }else{
    col*=1.-.43*(1.-smoothstep(.015,.174,dist))*(1.-finish);
    tint=vec3(1.,.52,.24);
  }
  float rim=exp(-abs(d+width)*.48);
  col=mix(edge,col,smoothstep(-.53,.53,d));
  col*=1.+.103*vFlex;
  col+=develop*(tint+.39)*(.66*beam+.18*rim);
  float gate=smoothstep(-.62,.62,d+width);
  float shadow=(hero?.46:.27)*smoothstep(-12.,0.,d)*smoothstep(.19,.52,p);
  // Match the live prints' shadow (0 12px 26px -6px) in local paper
  // coordinates. As the link fades in, subtract its share of the shadow.
  vec2 edgeDist=.5*size-6.-abs((vUV-.5)*size-vec2(0.,12.));
  vec2 soft=smoothstep(vec2(-26.),vec2(26.),edgeDist);
  shadow=mix(shadow,.702*soft.x*soft.y,smoothstep(.54,.91,p));
  shadow*=(1.-uPrinted)/(1.-uPrinted*shadow);
  float alpha=hero?1.:smoothstep(.0,.23,p);
  // Retire the last subpixel of the paper border underneath the live edge.
  alpha*=1.-smoothstep(.86,1.,uPrinted)*(1.-smoothstep(-width,-width+1.2,d));
  vec3 spark=tint*(rim*.24+.029)*develop*exp(min(0.,d)*.23);
  vec3 shade=vec3(7.,3.,6.)/255.*shadow;
  o=vec4(mix(spark+shade,col,gate)*alpha,alpha*mix(shadow,1.,gate));
}
`;
