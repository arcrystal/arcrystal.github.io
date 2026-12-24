// One parameter square runs from the first yellow rule to the last
// windows on the Pru. Start with the coordinates printed in plots.mjs.
import {slope, S, DEPTH} from '../fit-plan.js';
import {plotTrace,rulesEnd,ballEnd} from '../fold-plan.js';
import {ink, plots, vec} from '../plot-palette.js';

const trace=plotTrace.map(p=>'vec2('+p.map(x=>x.toFixed(6))+')');

export const SADDLE=/* glsl */`
uniform vec4 frame;
float loss(vec2 v){
  float q=v.x+1., b=v.y-.68*q+.44*q*q;
  return .44*b*b-.235*q*q+${slope}*q-${DEPTH}*exp(-.5*dot(v*v,vec2(1.25,1.))/${S*S});
}
vec3 saddle(vec2 p){
  vec2 xy=p*vec2(1.125,.9);
  // The drawn grid and its relief sag together. As the bead bottoms
  // out, the bowed rim unloading around it becomes the first ripple.
  vec2 delta=(p-(bead+flow)/(1.+bead*flow))*vec2(1.125,.9);
  float load=beat(.12,1.24)*(1.-beat(1.24,1.96));
  float basin=dot(delta,delta)*12.;
  float depth=load*(.14*basin-.11)*exp(-basin);
  return vec3(xy.x,loss(xy-vec2(.38,0.))+depth,-xy.y);
}
// Keep the printed view orthographic until the well starts to lift,
// then pull the vanishing point in from infinity.
vec4 camera(vec3 world){
  vec3 v=project(world);
  vec2 xy=v.xy;
  float depth=v.z;
  if(seconds<3.24){
    float lift=beat(.91,2.66), lens=beat(1.24,3.24);
    vec2 box=mix(frame.zw,size,lift);
    vec2 origin=frame.xy*(1.-lift)+box*vec2(.5,56./120.);
    vec2 centre=(origin-.5*size)*vec2(1.,-1.)/size.y;
    // Follow the bottom of the deepening well within the still-small
    // aperture so the ball clears the lower rim before the lens opens.
    centre.y+=.13*frame.w/size.y*beat(.42,1.1)*(1.-beat(1.38,2.28));
    float magnify=mix(frame.z*(58./180.)/size.y,focal/3.,lift);
    depth=mix(3.,v.z,lens);
    xy=mix(centre,vec2(0.),lens)*depth+v.xy/focal*mix(3.*magnify,focal,lens);
  }
  xy.x+=depth*pan;
  return vec4(2.*xy*vec2(size.y/size.x,1.),.98*depth-.062+.003*(v.z-depth),depth);
}
`;

export const BREAKER=/* glsl */`
// Lift the sheet onto a 3-sphere by inverse stereographic projection.
// Turn in two orthogonal planes, then project from outside the sphere.
// Phase leads vary across the sheet, but the rate stays positive at
// every point. One revolution is the identity, with no unwind.
vec2 spin(vec2 v,float a){
  return cos(a)*v+sin(a)*vec2(-v.y,v.x);
}
vec3 orbit(vec3 p,vec2 uv,float turn){
  float r2=dot(uv,uv);
  float lead=sin(.5*turn);
  float a=turn+lead*(1.83*exp(-1.4*r2)-.87*r2);
  float b=turn+lead*(1.38*exp(-1.76*r2)-.66*r2+.32*uv.x);
  float scale=.5*(1.+dot(p,p));
  vec4 q=vec4(dot(p,right),dot(p,up),-dot(p,forward),1.-scale);
  q.xy=spin(q.xy,a);
  q.wz=spin(q.wz,b);
  vec3 v=right*q.x+up*q.y-forward*q.z;
  return v*((1.+.545*scale)/(1.545*scale+q.w));
}

// The ripple radiates from the plotted minimum. The ring rolls inside
// the sheet, carrying the grid onto its reverse face and into the wave.
vec3 breaker(vec2 p){
  float t=seconds;
  vec3 surface=saddle(p);
  if(t<1.04)return surface;
  float lift=beat(1.04,3.36);
  vec2 d=p*vec2(1.31,1.)-vec2(.493-.38*lift,.023);
  float rr=dot(d,d);
  float r=sqrt(rr+.0025);
  float az=atan(d.y,d.x+.00001);
  float bell=exp(-rr*1.24);
  float glass=beat(1.34,3.46)*(1.-beat(4.13,6.56));
  float tide=17.*r-5.6*t;
  float petal=3.*az+6.*r-2.32*t;
  float lip=rr/(rr+.006)*(sin(petal)+.215*sin(2.*petal+1.4*cos(5.*r+2.*az)));
  float wake=gauss((r-.52*(t-1.14))*3.4);
  float h=lift*(.18*cos(tide)+.052*sin(2.*tide+.5*lip))*wake;
  h+=glass*bell*(-.54+1.53*rr+.87*r*lip+.13*cos(tide)*r);
  vec3 sheet=vec3(p.x*1.53,h,-p.y);
  sheet.y+=.21*glass*(p.x*p.x-p.y*p.y+.49*sin(6.*p.x+2.*p.y-t));
  vec3 pos=mix(surface,sheet,lift);
  pos.y+=.094*wake*sin(tide)*beat(1.04,1.55)*(1.-lift);
  // The near edge drops as the well opens. It sweeps around the
  // turning rim and tucks behind the far bank on the return pass.
  float edge=smoothstep(-.035,.35,-p.y+.33*(.34-p.x));
  pos.y-=1.25*edge*beat(1.04,1.52)*(1.-beat(1.69,2.38));
  if(t>1.32 && t<6.69){
    // Give the crossing more time as the throat turns towards us.
    float turn=beat(1.32,6.69);
    pos=orbit(pos,p,6.2831853*turn+.45*sin(6.2831853*turn));
    float corner=smoothstep(.52,1.06,-p.x-.44*p.y);
    pos+=forward*(1.12*corner*beat(3.46,4.5)*(1.-beat(4.76,5.85)));
    pos+=right*(.34*edge*beat(2.,2.71)*(1.-beat(2.89,3.78)));
  }
  // The far rim stretches across the field as it faces the camera.
  float bank=beat(1.9,3.32)*(1.-beat(5.53,6.69));
  pos+=bank*(right*(.27*dot(pos,right))-.245*up);
  if(t<4.53)return pos;
  // Phase is measured on the unturned sheet. Otherwise the fast
  // outer rim cuts across many wavelengths while the wave is forming.
  vec2 axis=vec2(-.4146,.91);
  vec2 bed=vec2(1.53*p.x,-p.y);
  float along=dot(bed,vec2(.91,.4146));
  float crest=(t-7.34)*.55-.29*sqrt(along*along+.0025)+.082*sin(4.4*along+.8*t);
  float q=dot(bed,axis)-crest;
  float br=beat(4.53,6.39)*(1.-beat(7.48,9.72));
  float width=.335+.028*cos(5.*along+t)+.09*beat(7.82,9.25);
  float lipWave=gauss(q/width);
  float side=exp(-q*q*1.83);
  float waves=13.*q+1.63*sin(4.2*along-1.5*t);
  float filigree=.063*sin(waves)+.024*sin(1.91*waves+sin(7.*along+t))+.008*cos(35.*q-8.*along+2.*t);
  filigree*=beat(6.25,7.27)*(1.-beat(7.54,8.73));
  float height=.545+.114*cos(along*5.4+.8*t)+.046*sin(10.*along-t);
  height+=.15*gauss(along*2.65)*gauss((t-7.48)*1.8);
  pos.y+=br*(height*lipWave-.139*side+filigree*(1.-.78*lipWave)+.14*sin(4.*along+6.*q-2.*t)*beat(6.15,7.2));
  pos.y-=.16*beat(7.49,8.55)*(1.-beat(8.44,9.72))*smoothstep(.47,.92,-p.y);
  pos.xz+=axis*br*(.349*lipWave+.035*sin(waves)*side);
  return pos;
}
`;

// After the printed rules recede, draw the bead twice in one call.
// The first instance is the faint gold transmitted through the enamel.
// The second uses the depth of the actual sphere against the mesh.
export const plotVertex=surface=>surface+/* glsl */`
const vec2 trace[33]=vec2[33](${trace});
out vec3 pen;
out float alpha,weight;
out vec2 offset;
flat out float marker;
flat out vec3 axis,pole,key;
flat out vec2 depths;
vec2 rule(int id,float u){
  float i=float(id%19-9)/9.;
  vec2 p=id<19?vec2(i,u):vec2(u,i);
  if(id==38){
    float j=clamp((u+1.)*16.,0.,32.);
    p=mix(trace[int(j)],trace[min(int(j)+1,32)],fract(j));
  }
  vec4 proj=camera(breaker(p));
  return size*(.5+.5*proj.xy/proj.w*vec2(1.,-1.));
}
void main(){
  int id=gl_InstanceID;
  float u=float(gl_VertexID/2)/18.-1.;
  float edge=float((gl_VertexID%2)*2-1);
  vec2 v;
  // The compact draw starts at vertex 74. Geometry, not a rounded
  // time uniform, distinguishes it from the full 37-pair strip.
  bool compact=gl_VertexID>=74;
  depths=vec2(0.);
  axis=vec3(1.,0.,0.);
  pole=vec3(0.,0.,1.);
  key=pole;
  if(id==39 || compact){
    bool through=compact && id==0;
    marker=through ? 2. : 1.;
    vec3 base,tangent,lift;
    if(seconds<release){
      footing(base,tangent,lift);
    }else{
      // Hold the takeoff frame while the sheet recoils beneath the ball.
      base=tipPosition;
      tangent=vec3(1.,0.,0.);
      lift=vec3(0.,1.,0.);
    }
    vec3 centre=centreBall(base,lift);
    vec4 proj=camera(centre);
    v=size*(.5+.5*proj.xy/proj.w*vec2(1.,-1.));
    float roundness=beat(.36,1.59);
    float radius=radiusBall*size.y*focal/proj.w;
    weight=mix(frame.z/30.,radius,beat(.78,2.58));
    if(seconds>=release){
      v=.5*size+sunrise()*vec2(size.y,-size.y);
      weight=solarRadius()*size.y;
    }
    float x=compact ? float((gl_VertexID-74)/2)*2.-1. : u;
    offset=vec2(x,edge)*(weight*mix(1.18,3.8,beat(release-.30,release+.12))+1.);
    mat3 basis=mat3(right,up,-forward);
    axis=tangent*basis;
    pole=lift*basis;
    key=beadLight(lift)*basis;
    if(compact && !through && seconds<release){
      vec4 front=camera(centre-forward*radiusBall);
      depths=.5+.5*vec2(proj.z/proj.w,front.z/front.w);
    }
    // The bead is white-hot before the towers rise in front of it.
    // The identical disc in the sky now receives their silhouettes.
    pen=vec3(roundness,beat(release-.075,release+.26),beat(release-.045,release+.15));
    alpha=1.-beat(13.54,${ballEnd});
    if(through)alpha=(1.-.79*beat(${rulesEnd},1.88))*(1.-beat(release-.14,release));
  }else{
    marker=0.;
    v=rule(id,u);
    vec2 delta=rule(id,min(1.,u+.018))-rule(id,max(-1.,u-.018));
    vec2 n=normalize(vec2(-delta.y,delta.x)+vec2(1.e-6));
    weight=mix(frame.z/360.*(id==38?1.65:.8),id==38?1.3:.61,beat(.25,1.58));
    offset=n*(weight+1.2)*edge;
    vec3 printed=mix(${vec(ink.paper)},${vec(plots.about[0])},.65);
    pen=id==38?${vec(ink.lemon)}:printed;
    alpha=1.-beat(.43,${rulesEnd});
  }
  gl_Position=vec4(((v+offset)/size-.5)*vec2(2.,-2.),0.,1.);
}`;

export const PLOT_FS=/* glsl */`#version 300 es
precision highp float;
uniform vec4 attitude;
in vec3 pen;
in float alpha,weight;
in vec2 offset;
flat in float marker;
flat in vec3 axis,pole,key;
flat in vec2 depths;
out vec4 color;
void main(){
  gl_FragDepth=0.;
  float distancePx=length(offset)-weight;
  float disc=1.-smoothstep(-.55,.55,distancePx);
  if(marker<.5){
    color=vec4(pen,1.)*(alpha*disc);
    return;
  }
  vec2 p=offset/weight;
  float r2=dot(p,p);
  float lit=pen.x, fire=pen.y;
  vec3 yellow=${vec(ink.lemon)};
  // Transport the rolling inlay in the grid's own tangent frame.
  // The highlights stay with the key, the dark underside with the fold.
  vec3 ball=yellow;
  if(disc>0.){
    float z=sqrt(max(0.,1.-r2));
    gl_FragDepth=mix(depths.x,depths.y,z);
    vec3 n=vec3(p.x,-p.y,z);
    vec3 surface=n*mat3(axis,cross(pole,axis),pole);
    vec3 q=-attitude.xyz;
    vec3 local=surface+2.*cross(q,cross(q,surface)+attitude.w*surface);
    // A single off-centre lacquer seam and its small brass stud rotate
    // with the ball. Keep the tiny, fast-moving printed dot unmarked.
    float mark=marker>1.5?0.:smoothstep(.60,.99,lit);
    float aa=max(.024,.78/weight);
    float seam=dot(local,vec3(.242,-.008,.970))-.17;
    float band=1.-smoothstep(.142-aa,.142+aa,abs(seam));
    float glint=1.-smoothstep(.039-aa,.039+aa,abs(seam+.134));
    float stud=1.-smoothstep(.126-aa,.126+aa,length(local-vec3(.910,.411,-.046)));

    float light=smoothstep(-.45,.92,dot(n,key));
    float shade=smoothstep(.15,.96,-surface.z);
    vec3 shell=mix(vec3(.75,.19,.012),yellow,light);
    shell=mix(shell,vec3(.49,.118,.009)+vec3(.35,.25,.02)*light,band*.73*mark);
    shell=mix(shell,vec3(1.,.87,.46),max(glint,stud)*mark*(.29+.42*light));
    shell+=vec3(.17,.27,.43)*exp(-5.*z);
    shell+=vec3(.08,.24,.34)*(1.-light)*smoothstep(.44,.95,1.-z);
    shell=mix(shell,vec3(.26,.054,.015),shade*.92);
    float shine=max(0.,dot(n,normalize(key+vec3(0.,0.,1.))));
    shell+=vec3(.22,.34,.58)*(pow(shine,9.)+1.28*pow(shine,68.));
    ball=mix(yellow,shell,lit);
    ball=mix(ball,vec3(1.,1.,.93),fire);
  }
  // Keep the original printed stroke and let the corona return at dawn.
  float rim=1.-smoothstep(.0,1.,abs(distancePx)-max(.0,.071*weight-.42));
  rim*=1.-lit+fire;
  float a=max(disc,rim);
  vec3 c=mix(ball,vec3(1.,1.,.87),rim);
  vec3 halo=marker>1.5?vec3(0.):vec3(1.,.42,.045)*pen.z*1.05*exp(-r2*.39);
  color=alpha*vec4(c*a+halo*(1.-a),a);
}`;

export const PANEL_VS=/* glsl */`#version 300 es
precision highp float;
out vec2 screen;
void main(){
  vec2 q=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  screen=vec2(q.x,1.-q.y);
  gl_Position=vec4(q*2.-1.,0.,1.);
}`;
