// One parameter square runs from the first yellow rule to the last
// windows on the Pru. Start with the coordinates printed in plots.mjs.
import {slope, S, DEPTH} from '../fit-plan.js';
import {plotTrace,rulesEnd,ballEnd} from '../fold-plan.js';
import {ink, plots, vec} from '../plot-palette.js';

const literal=p=>'vec2('+p.map(x=>x.toFixed(6))+')';
const trace=plotTrace.map(literal);

export const SADDLE=/* glsl */`
uniform vec4 frame;
float loss(vec2 v){
  float q=v.x+1., b=v.y-.68*q+.44*q*q;
  return .44*b*b-.235*q*q+${slope}*q-${DEPTH}*exp(-.5*dot(v*v,vec2(1.25,1.))/${S*S});
}
vec3 saddle(vec2 p){
  vec2 xy=p*vec2(1.125,.9);
  return vec3(xy.x,loss(xy-vec2(.38,0.)),-xy.y);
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
  return vec4(2.*xy*vec2(size.y/size.x,1.),.98*depth-.062+.003*(v.z-depth),depth);
}
`;

// Once the printed rules recede, draw a single depth-tested bead.
// Its front hemisphere and the supporting sheet share the same camera.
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
  vec4 proj=camera(graph(.5+.5*p));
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
    marker=1.;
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
    if(compact && seconds<release){
      vec4 front=camera(centre-forward*radiusBall);
      depths=.5+.5*vec2(proj.z/proj.w,front.z/front.w);
    }
    // The bead is white-hot before the towers rise in front of it.
    // The identical disc in the sky now receives their silhouettes.
    pen=vec3(roundness,beat(release-.035,release+.42),beat(release-.025,release+.38));
    alpha=1.-beat(13.54,${ballEnd});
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
    float mark=smoothstep(.60,.99,lit);
    float aa=max(.035,.84/weight);
    float seam=dot(local,vec3(.242,-.008,.970))-.17;
    float band=1.-smoothstep(.142-aa,.142+aa,abs(seam));
    float glint=1.-smoothstep(.039-aa,.039+aa,abs(seam+.134));
    float stud=1.-smoothstep(.126-aa,.126+aa,length(local-vec3(.910,.411,-.046)));

    // The film of lacquer sees two things the rotating brass does
    // not carry with it: the overhead softbox and the passing grid.
    vec3 reflected=2.*z*surface-vec3(axis.z,cross(pole,axis).z,pole.z);
    float below=smoothstep(.05,.8,-reflected.z);
    float sky=1.-below;
    float edge=pow(1.-z,3.);
    float light=smoothstep(-.52,.94,dot(n,key));
    float shade=smoothstep(.06,.96,-surface.z);
    // The horizon wraps around the lacquer. Place the dark half
    // below the equator to keep the rolling brass legible at the crest.
    vec3 shell=mix(vec3(.37,.092,.012),vec3(1.,.73,.15),light);
    float horizon=smoothstep(-.23,.13,reflected.z);
    shell*=.68+.32*horizon;
    shell+=vec3(.23,.12,.04)*exp(-14.*abs(reflected.z-.1));
    shell=mix(shell,vec3(.39,.079,.014)+vec3(.42,.315,.058)*light,band*.84*mark);
    shell=mix(shell,vec3(1.,.93,.58),max(glint,stud)*mark*(.26+.51*light));
    shell=mix(shell,vec3(.24,.048,.016),shade*.88);
    float window=smoothstep(.62,.98,dot(reflected,vec3(-.35,.46,.814)));
    float stripe=exp(-49.*abs(reflected.z+.22));
    vec3 bounce=mix(vec3(.15,.61,.84),vec3(1.,.51,.12),fire);
    shell+=bounce*(.056*below+.20*stripe+.61*edge)*(1.-.86*shade);
    shell+=vec3(.23,.265,.32)*sky*(window+.64*edge);
    float shine=max(0.,dot(n,normalize(key+vec3(0.,0.,1.))));
    shell+=vec3(.22,.34,.58)*(.65*pow(shine,9.)+1.73*pow(shine,105.));
    ball=mix(yellow,shell,lit);
    // Heat the curved rim and brass first. The last turn of the inlay
    // is still visible as the disc begins illuminating the river.
    float heat=smoothstep(.0,1.,fire*(1.+.61*(1.-z)+.52*band));
    ball=mix(ball,vec3(1.,1.,.93),heat);
  }
  // Keep the original printed stroke and let the corona return at dawn.
  float rim=1.-smoothstep(.0,1.,abs(distancePx)-max(.0,.071*weight-.42));
  rim*=1.-lit+fire;
  float a=max(disc,rim);
  vec3 c=mix(ball,vec3(1.,1.,.87),rim);
  vec3 halo=vec3(1.,.42,.045)*pen.z*1.05*exp(-r2*.39);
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
