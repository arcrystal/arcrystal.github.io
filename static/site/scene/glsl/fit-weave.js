import {plots,vec} from '../plot-palette.js';
import {RIDGES} from './fit-print.js';
import {FIT} from './fit-math.js';
export const ROWS=144;
export const RUN=240;
export const WARP=43;
const surface=FIT+`
// The near hem folds back on itself. Its two sides have a shared selvage.
vec3 sheet(vec2 pos,int layer){
  float d=length(pos-bead.xy);
  float puff=s(.29,.433)*(1.-s(.501,.56));
  float lift=.048*sin(pos.x*11.+pos.y*7.+t*13.)+.026*sin(pos.y*18.+pos.x*4.+1.);
  float z=pressed(pos)+puff*lift*smoothstep(.018,.25,d);
  if(layer==1){
    float u=pos.y+.3*pos.x;
    z+=.28+.15*cos(u*7.+2.)+.095*sin(pos.x*5.+t*17.);
    pos.xy=fitRot(.17)*pos.xy;
  }
  return vec3(pos,z);
}
vec4 film(vec2 pos,int layer) {
  vec3 w=sheet(pos,layer);
  return project(w.xy,w.z);
}
float extent(){return 1.+.78*s(.118,.24)+.56*s(.499,.612);}
`;
export const GROUND_VS=surface+`
out vec2 uv;
out vec3 wp;
uniform int layer;
void main(){
  vec2 v=vec2(gl_VertexID/2,gl_InstanceID+(gl_VertexID%2))/${ROWS}.;
  uv=vec2(-.38,0.)*(1.-s(.16,.26))+(v*2.-1.)*vec2(1.125,.9)*extent();
  wp=sheet(uv,layer);
  gl_Position=project(wp.xy,wp.z);
}`;
const lighting=`
float shine(float x){return exp(-x*x);}
float cutoff(vec2 uv, int layer){
  float hem=uv.x+.22*uv.y+.084*sin(7.*uv.y);
  return layer==0?1.:1.-smoothstep(-.28,.08,abs(hem-(t-.445)*8.+.14)-.29);
}
vec3 shade(vec2 p,vec3 wp){
  vec2 v=fitRot(.57)*p;
  float lean=mix(-1.5,1.5,s(.34,.52));
  float f=13.*v.y+1.7*sin(6.*v.x+2.3)+.85*sin(11.*v.x+v.y*3.+1.2);
  float fil=f*.5+1.5*sin(v.x*7.-v.y*8.+t*8.);
  float ripple=.61*cos(f)+.32*cos(f*1.7+fil)+.17*sin(f*2.8-.2);
  float rate=clamp(1.-fwidth(f)*1.36,0.,1.);
  float light=shine((v.x+.18*v.y-lean*.42)*4.);
  float broad=.5+.5*ripple*rate;
  float glint=shine((ripple-.69)*4.5)*rate;
  float dart=shine((ripple-.83)*16.)*rate;
  vec2 grain=(p+vec2(.006*sin(13.*p.y),.004*sin(8.*p.x)))*vec2(232.,206.);
  vec2 fine=1.-smoothstep(vec2(.13),vec2(.69),fwidth(grain));
  vec2 threads2=sin(grain*tau);
  float fiber=dot(fine*threads2,vec2(.19,.11))+.1*threads2.x*threads2.y*fine.x*fine.y;
  float rim=shine((length(p-bead.xy)-.092)*32.);
  vec3 cloth=mix(ink_deep*.33,ink_field,broad*broad);
  cloth+=mix(ink_mint,ink_cyan,.34)*(.30*glint+.26*dart+.18*light*broad);
  cloth+=ink_lime*(.25*light*glint+.37*rim);
  return cloth*(1.+fiber)*(1.-.32*night);

}
`;
export const GROUND_FS=FIT+lighting+RIDGES+`
in vec2 uv;
in vec3 wp;
uniform int layer;
out vec4 color;
void main(){
  float cloth=s(.278,.4)*(1.-s(.537,.607));
  vec3 base=mix(${vec(plots.about[3])},green(),s(.059,.165));
  vec3 c=base;
  if(cloth>0.)c=mix(base,shade(uv,wp),cloth);
  float h=landscape(uv,coeff)/lambda;
  float aa=max(fwidth(h),.001);
  float iso=abs(fract(h/3.+.5)-.5)*3./aa;
  float mark=(1.-smoothstep(.1,.95,iso))*(1.-smoothstep(.65,2.,aa));
  float pulse=abs(length(uv-bead.xy)-2.05*s(.526,.648));
  c=mix(c,gold(),mark*.68*s(.137,.207)*(1.-cloth*.92));
  c+=ink_lime*.35*shine(pulse*46.)*s(.526,.546);
  float weave=sin(uv.x*124.)*sin(uv.y*124.);
  float alpha=layer==0?1.:cutoff(uv,layer)*(.44+.21*weave)*s(.398,.447)*(1.-s(.458,.5));
  if(layer==1)c+=ink_cyan*(.10+.11*weave);
  if(t>.535){
    vec2 px=vec2(gl_FragCoord.x*units.x,size.y-gl_FragCoord.y*units.y);
    vec2 paperPoint=mix(uv,printMap(px),s(.548,.623));
    c=mix(c,engraving(paperPoint,px,green()),s(.535,.614));
  }
  color=vec4(c*alpha,alpha);
}`;
export const WIRE_VS=surface+`
uniform int layer;
uniform int pins;
out float edge,dist,widthPx;
flat out float reach;
out vec2 uv;
flat out int pigment;
flat out int dir;
vec2 cable(float u) {
  int id=gl_InstanceID;
  float span=extent();
  float base=float(id%${WARP}-${(WARP-1)/2});
  vec2 p=(dir==0?vec2(base/9.,u*span):vec2(u*span,base/9.))*vec2(1.125,.9);
  p.x-=.38;
  if(id==${2*WARP}){
    float i=(u*.5+.5)*256.;
    vec2 q=texelFetch(route,ivec2(int(i),0),0).xy;
    p=mix(q,texelFetch(route,ivec2(min(256,int(i)+1),0),0).xy,fract(i));
  }
  return p;
}
void main(){
  int id=gl_InstanceID;
  dir=id/${WARP};
  float u=float(gl_VertexID/2)/${RUN}.*2.-1.;
  pigment=dir==1 && id%${WARP}>=15 && id%${WARP}<=27 && (id%${WARP}-15)%3==0 ? (id%${WARP}-15)/3:-1;
  if(pins==1){
    // Normal of z=H(x,y). Small dotted pins lift just ahead of
    // contact and settle into the wake, in order along the route.
    dir=3;
    int sampleID=40+id*9;
    vec2 a=texelFetch(route,ivec2(sampleID,0),0).xy;
    a.y+=.084*float(2*(id%2)-1);
    float z=pressed(a),e=.001;
    vec2 grad=vec2(pressed(a+vec2(e,0.))-z,pressed(a+vec2(0.,e))-z)/e;
    vec3 n=normalize(vec3(-grad,1.));
    float age=pow(s(.023,.546),1.55)-float(sampleID)/256.;
    float lift=smoothstep(-.15,-.028,age)*(1.-smoothstep(.015,.15,age))*s(.156,.193)*(1.-s(.318,.359));
    vec4 root=project(a,z),tip=project(a+n.xy*.148*lift,z+n.z*.148*lift);
    vec4 point=gl_VertexID<2?root:tip;
    vec2 axis=(tip.xy/tip.w-root.xy/root.w)*size;
    vec2 side=normalize(vec2(-axis.y,axis.x)+vec2(1.e-7));
    edge=float((gl_VertexID%2)*2-1);
    widthPx=1.6; dist=gl_VertexID<2?0.:length(axis)*.5;
    point.xy+=side*edge*(widthPx+1.8)/size*point.w;
    point.z-=.024*point.w;
    gl_Position=point;
    return;
  }
  uv=cable(u);
  float bound=abs(float(id%${WARP}-${(WARP-1)/2}));
  // Additional rows grow across the horizon instead of popping in.
  reach=dir==2?1.:smoothstep(0.,1.,10.+11.*s(.125,.216)-bound);
  if(reach<=0. || (layer==1&&dir==2)){
    gl_Position=vec4(2.,2.,2.,1.);return;
  }
  vec4 v=film(uv,layer);
  vec4 a=film(cable(max(-1.,u-.009)),layer), b=film(cable(min(1.,u+.009)),layer);
  vec2 diff=(b.xy/b.w-a.xy/a.w)*size;
  vec2 normal=normalize(vec2(-diff.y,diff.x)+vec2(1.e-7));
  // Project a glass yarn of constant diameter. Sub-resolution plies
  // carry only their combined centre line until the raking light.
  float diameter=.016*center.w/v.w;
  float px=max(1.,diameter*mix(.31,1.,smoothstep(5.,19.,diameter)));
  widthPx=px*(dir==2?1.64:pigment>=0?1.27:1.);
  edge=float((gl_VertexID%2)*2-1);
  dist=u;
  v.xy+=normal*edge*(widthPx+1.8)/size*v.w;
  v.z-=(dir==2?.029:.018)*v.w;
  gl_Position=v;
}`;
export const WIRE_FS=FIT+lighting+`
in float edge,dist,widthPx;
flat in float reach;
in vec2 uv;
uniform int layer;
flat in int pigment,dir;
out vec4 color;
void main(){
  if(dir==3){
    float alpha=(1.-smoothstep(.25,.76,abs(edge)))*(1.-smoothstep(.05,.21,abs(fract(dist/6.)-.5)));
    color=vec4(ink_lime*alpha,alpha);return;
  }
  float glass=smoothstep(2.4,12.,widthPx)*s(.286,.368);
  float along=dir==1?uv.x:uv.y;
  float twist=along*91.+float(dir)*3.14;
  float strand=edge*(1.+1.8/widthPx);
  float bright=.5+.5*sin(17.*along-t*45.);
  vec3 col=mix(ink_paper,ink_mint,.24);
  float lit=s(.072,.181);
  if(pigment>=0) col=mix(col,threads[pigment],lit);
  if(dir==2) col=gold();
  if(glass>0.) {
    float ply=cos(twist), side=strand-.38*ply;
    float sel=.25+.6*shine((strand+.68)*9.)+.85*shine((side+.13)*12.)+.42*shine((strand-.74)*21.);
    float crossWeave=.45+.55*smoothstep(-.98,-.72,cos((dir==1?(uv.x+.38)*8.:uv.y*10.)*tau));
    float hot=shine((uv.x+.42*uv.y-(t-.45)*7.)*4.);
    vec3 lo=mix(ink_cyan,ink_lime,smoothstep(-.45,.47,strand));
    float twist2=strand+.38*ply;
    // Twist advances 91 radians per world unit. Use the projected
    // yarn diameter to filter it, even across a partial fragment quad.
    float spin=clamp(1.-(91.*.016*.72)/widthPx,0.,1.);
    vec3 dye=pigment<0?mix(lo*.54,col,.24):col;
    float ribs=.14*sin(46.*strand+twist)*smoothstep(12.,36.,widthPx);
    vec3 fiber=dye*(sel*.78+ribs+.51*bright*shine(side*4.)+.24*spin*shine(twist2*5.));
    fiber+=lo*.38*spin*shine((twist2-.11)*14.);
    if(pigment>=0)fiber+=col*.45;
    fiber+=ink_glass*(hot*sel*.85+.25*shine((strand-.42*ply)*26.));
    fiber*=crossWeave;
    col=mix(col,fiber,glass);
  }
  float alpha=1.-smoothstep(1.-1./widthPx,1.+1./widthPx,abs(strand));
  if(dir==2) {
    float ahead=smoothstep(.006,.034,dist*.5+.5-pow(s(.023,.546),1.55));
    alpha*=1.-ahead*s(.033,.113);
    col=mix(ink_lemon,col,s(.049,.152));
  }
  if(layer==1) alpha*=.64*cutoff(uv,1)*s(.398,.447)*(1.-s(.458,.5))*.78;
  if(pigment<0 && dir!=2)alpha*=.88;
  if(dir!=2)alpha*=1.-s(.12,.21)*smoothstep(.78,1.,abs(dist));
  alpha*=reach*(1.-s(.525,.599));
  color=vec4(col*alpha,alpha);
}`;
