// Each exposure has the same address on the copper, inside the submerged
// processor and on the print that detaches from it. Coordinates run down
// the image from its top left, as they do in the browser's image elements.
export const LATENT=/* glsl */`
uniform float uAspects[12];
float liftAt(float id,float progress){
  // Free the outer contacts in pairs. The Patagonian peak leaves last.
  const float stagger[12]=float[12](0.,.21,.053,.075,.105,.146,.142,.151,.092,.067,0.,.047);
  return clamp((progress-stagger[int(id)])/.684,0.,1.);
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
  return mix(vec3(.028,.86,1.),vec3(1.,.08,.48),k)+vec3(.12,.02,.38)*sin(k*3.14159);
}
vec3 latentImage(float id,vec2 at){
  vec2 count=id==1.?vec2(78.,52.):vec2(44.,30.);
  vec2 cell=floor(at*count);
  vec2 uv=printCrop(id,(cell+.5)/count,1.5);
  vec4 pixel=textureLod(uPrints,printCell(id,uv),id==1.?2.:3.);
  float tone=dot(pixel.rgb,vec3(.28,.61,.11));
  // A stepped emulsion curve keeps silhouettes distinct on the little panes.
  float dither=fract(dot(cell,vec2(.754878,.56984)))-.5;
  float value=floor(5.*smoothstep(.105,.855,tone)+.5+.82*dither)*.2;
  float bars=.84+.16*smoothstep(.04,.23,fract(at.y*count.y));
  float line=1.-smoothstep(.0,.10,abs(at.y-fract(t*5.3+.239*id)));
  vec3 tint=dye(id);
  return vec3(.009,.014,.052)+tint*(.046+line*.13)+
    pixel.a*bars*(tint*value*(.86+.11*line)+vec3(.156,.16,.18)*value*value*value);
}
`;

// A fine grid lets a current lift a corner before the paper follows.
// The last vertex positions use the same CSS-pixel rectangles as Chess.
import { CITY_COMMON } from './afterimage-city.js';
import { ARC_STEPS, LEADER } from './afterimage-current.js';
export const PAPER_X=20, PAPER_Y=14;
const FLIGHT=CITY_COMMON+/* glsl */`
uniform sampler2D uPrints;
uniform float uRelease;
uniform vec2 uViewport;
uniform vec4 uFrom[12],uTo[12];
uniform vec3 uPose[12];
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
  float fan=abs(across)*.084+.012+.007*sin(1.2*id+2.*s);
  bool portrait=uViewport.x<uViewport.y;
  float lift=portrait?.184*lane-.091+.11*mountain:.225*lane-.041-.16*mountain;
  if(portrait && lane==0. && mountain==0.)fan-=.039;
  centre+=span*swell*vec2(side*(fan+.061*mountain),lift);
  return centre;
}
`;

// Each chip stays tethered to the paper by a fine discharge. The
// connection burns through as the developing light crosses the image.
export const TETHER_VS=FLIGHT+LEADER+/* glsl */`
void main(){
  int i=gl_InstanceID;
  vec4 box=uFrom[i];
  float id=float(i),p=liftAt(id,uRelease);
  float u=float(gl_VertexID/2)/${ARC_STEPS}.;
  float cycle=p*8.3+id*.367;
  float a=fract(cycle);
  vec2 start=box.xy+.5*box.zw;
  vec2 end=position(i,smoothstep(0.,1.,p));
  vec2 v=end-start;
  float dist=length(v);
  vec2 dir=v/max(1.,dist);
  start+=.39*box.zw*dir;
  vec2 q=leader(start,end,u,19.*id+floor(cycle));
  crossArc=float(gl_VertexID%2)*2.-1.;
  q+=vec2(-dir.y,dir.x)*crossArc*(3.2-1.56*u);
  float strength=smoothstep(.058,.296,p)*(1.-smoothstep(.424,.721,p));
  energy=(dye(id)+.14)*strength*pow(sin(PI*a),2.)*(1.-u);
  gl_Position=vec4((q*2./uViewport-1.)*vec2(1.,-1.),0.,1.);
}
`;
export const PRINT_VS=FLIGHT+/* glsl */`
out vec2 vUV;
out float vFlex;
flat out vec4 vImage;
void main(){
  // Draw the mountain on top until it reaches its place in the lower row.
  int i=gl_InstanceID/${PAPER_Y};
  i=i==11?1:i==1?11:i;
  float id=float(i),p=liftAt(id,uRelease);
  vec4 a=uFrom[i],b=uTo[i];
  float s=p*p*(3.-2.*p),swell=sin(PI*s);
  float side=sign(b.x+.5*b.z-.5*uViewport.x);
  float roll=swell*side;
  vec2 centre=position(i,s);
  float span=min(uViewport.x,uViewport.y);
  vec2 size=mix(a.zw,b.zw,s)*(1.+.113*swell);
  vec2 uv=vec2(float(gl_VertexID/2)/${PAPER_X}.,
               float(gl_InstanceID%${PAPER_Y}+gl_VertexID%2)/${PAPER_Y}.);
  float apron=12.;
  vec2 q=(uv-.5)*(size+apron*2.);
  vUV=q/size+.5;
  float wave=(vUV.x-.5)*side+.3*vUV.y+.78*p;
  float bend=sin(wave*4.34)*swell;
  float yaw=roll*(.53+.23*cos(id*5.));
  float pitch=swell*(.31+.24*sin(id));
  float z=-q.x*sin(yaw)+q.y*sin(pitch)+.091*size.x*bend;
  q.x*=cos(yaw);
  q.y=q.y*cos(pitch)+.034*size.y*bend;
  q=rot(uPose[i].x*s+roll*(.11+.18*sin(id*2.37+3.*p)))*q;
  float angle=uPose[i].z*(1.-s);
  float slope=angle*(2.*vUV.x-1.);
  q+=vec2(.5*size.x*angle,(.5*uViewport.y-centre.y)*slope);
  float depth=max(.48,1.+slope-z/(span*.78));
  vec2 ndc=2.*(centre*depth+q)/uViewport-depth;
  gl_Position=vec4(ndc.x,-ndc.y,0.,depth);
  vFlex=bend;
  vImage=vec4(id,p,size);
}
`;
export const PRINT_FS=CITY_COMMON+/* glsl */`
uniform sampler2D uPrints;
${LATENT}
in vec2 vUV;
in float vFlex;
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
  // A slanted travelling line restores finer detail and the true colours
  // beneath the coarse phosphor image. It travels in opposite directions
  // on the two halves of the array.
  vec2 at=clamp(vUV,0.,1.);
  vec2 cell=printCell(id,printCrop(id,at,size.x/size.y));
  vec4 print=texture(uPrints,cell);
  float slope=mix(at.x,1.-at.x,step(5.5,id));
  float line=p*1.94-.43-(.69*at.y+.31*slope+.058*vFlex);
  float colour=smoothstep(-.119,.12,line);
  vec3 col=mix(latentImage(id,at),print.rgb,colour);
  float develop=sin(p*PI);
  float beam=exp(-abs(line)*49.)+.39*exp(-abs(line)*10.);
  float rim=exp(-abs(d+width)*.48);
  vec3 edge=mix(tint*1.3+.27,vec3(.949,.933,.902),smoothstep(.31,.86,p));
  col=mix(edge,col,smoothstep(-.53,.53,d));
  col*=1.+.103*vFlex;
  col+=develop*(tint+.39)*(.81*beam+.22*rim);
  float gate=smoothstep(-.62,.62,d+width);
  float shadow=.26*smoothstep(-12.,0.,d)*smoothstep(.38,.71,p);
  float alpha=smoothstep(.0,.028,p);
  vec3 spark=tint*(rim*.7+.08)*develop*exp(min(0.,d)*.23);
  o=vec4((col*gate+spark*(1.-gate))*alpha,alpha*mix(shadow,1.,gate));
}
`;
