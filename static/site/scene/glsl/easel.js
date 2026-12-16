// The track is still analytic. Reconstruct the original surface coordinate
// on a timber, including while the curvature of a turn passes through zero.
// The ground shader draws the actual heightfield's paint on the reverse of
// the infield. No images of either the stadium or the easel are sampled.
import { EASEL, EASEL_WORDS } from '../easel-plan.js';

export const EASEL_GLSL = /* glsl */ `
uniform vec4 uEasel[${EASEL_WORDS}];
const float ES_CLOSE = ${EASEL.close};

// Afternoon light from the same upper-left window that reflects in the oil.
// A broad penumbra on limewash, the edge of the floor and three contact
// shadows locate the feet when the spinning field comes to rest.
vec3 esRoom(vec2 q, vec2 px, float t) {
  float sun = smoothstep(.09,.77,t);
  vec3 ice = sun < 1. ? glacierAt(px,0.) : vec3(0.);
  if (sun <= 0.) return ice;
  float board = q.y - .296;
  float plaster = .034*(noise(145.*q)-.5)+.013*(noise(380.*q)-.5)+.064*(fbm3(q*4.)-.5);
  vec3 wall = vec3(.748,.724,.67)+plaster;
  float edge = q.x - q.y*.68;
  float light = smoothstep(-.94,-.76,edge)*(1.-smoothstep(.27,.54,edge));
  light *= .54+.46*smoothstep(.0,.112,abs(edge+.29));
  light *= .52+.48*smoothstep(.0,.09,abs(q.y+.26*q.x+.19));
  wall += light*vec3(.215,.184,.143) + .09*(1.-smoothstep(.0,.68,abs(edge+.33)));
  wall += vec3(.015,.026,.057)*(1.-light);
  wall *= 1.-.085*smoothstep(.0,.72,dot(q,q));
  // A cool, soft-edged shadow of the canvas on the far wall.
  vec2 b = uEasel[2].xy;
  float shade=sdBox(q-vec2(.097,.055),b,.018);
  wall *= 1.-.165*(1.-smoothstep(-.08,.12,shade))*smoothstep(.48,.94,t);
  vec2 floorUV = vec2(q.x*(1.0-board*1.6),board*4.);
  vec3 floorCol = vec3(.751,.666,.55)+vec3(.155,.141,.123)*light+
    .072*(noise(floorUV*vec2(8.,110.))-.5)+plaster*.46;
  float leg = abs(uEasel[8].x)+uEasel[8].z*abs(uEasel[9].x);
  for (int i=0; i<3; ++i) {
    vec2 foot = i==0 ? vec2(.027,.334) : vec2(i==1 ? -leg : leg,.386);
    vec2 d=q-foot;
    float along=clamp(dot(d,vec2(.91,-.415)),0.,.44);
    float w=.012+along*.19;
    vec2 r=(d-vec2(.91,-.415)*along)/vec2(w*1.5,w*.67);
    float umbra=exp(-dot(r,r))*(1.-smoothstep(.0,.4,along));
    vec2 oc=d/vec2(.033,.006);
    floorCol*=1.-(.43*umbra+.4*exp(-dot(oc,oc)))*smoothstep(.61,.87,t);
  }
  vec3 room=mix(wall,floorCol,smoothstep(-.01,.012,board))*(1.-.056*exp(-abs(board)*88.));
  return mix(ice,room,sun);
}

// Constant arc-length coordinate and the signed offset from the middle
// lane. The rational form of the radius difference avoids cancellation
// as the centre of curvature goes to infinity.
vec2 esLocal(vec2 q, vec4 rail, vec4 axis, float side) {
  vec2 v=q-rail.xy;
  vec2 p=vec2(dot(v,axis.xy),dot(v,vec2(-axis.y,axis.x))*side);
  if (axis.z<.0001) return p;
  float k=axis.z/rail.z;
  vec2 r=vec2(1.+k*p.y,k*p.x);
  return vec2(atan(r.y,r.x)/k,(2.*p.y+k*dot(p,p))/(length(r)+1.));
}

// Slotted, slightly domed brass fixing, in the moving board's own frame.
vec3 esBrass(vec3 base,vec2 d,float size,float aa) {
  float r=length(d), rim=(r-size)/aa;
  if(rim>3.)return base;
  vec2 p=d/size;
  float h=sqrt(max(0.,1.-dot(p,p)));
  float gold=clamp(.26+.48*h-dot(p,vec2(.39,.45)),.0,1.);
  vec3 c=mix(vec3(.30,.165,.052),vec3(1.,.82,.42),gold);
  c+=vec3(.82,.82,.66)*exp(-18.*dot(p+.39,p+.39));
  float cut=sdBox(rot(.56)*d,vec2(.68,.092)*size,.04*size);
  c*=1.-.85*(1.-smoothstep(-aa,aa,cut));
  return mix(base*(1.-.72*exp(-abs(rim)*.94)),c,1.-smoothstep(-1.,.66,rim));
}

// Quarter-sawn cherry. Grain, wax highlights and surviving chalk lines
// follow the same varying width and curvature as the lanes they came from.
vec3 esWood(int part,vec2 st,vec2 dim,float aa,float radial) {
  vec2 p=st/dim;
  float id=float(part);
  vec2 g=vec2(8.*st.x,230.*st.y)+id*7.;
  float bend=noise(g*vec2(.68,.31))*1.6+.53*sin(2.9*g.x+id)+noise(g*vec2(2.,.45))*.47;
  float grain=.6*noise(vec2(g.x,g.y+bend))+.4*noise(vec2(g.x*2.,4.*g.y+bend*3.));
  float vein=abs(fract((g.y+bend)*.63)-.5);
  float heart=noise(vec2(g.x*.35,g.y*.3+bend*.07));
  vec3 c=mix(vec3(.42,.197,.095),vec3(.89,.572,.275),.19+.5*heart+.29*grain);
  c+=.067*(grain-.43)-.052*exp(-vein*28.);
  c*=1.-.13*smoothstep(.21,.98,p.y);
  // Chamfered arrises and inset longitudinal grooves.
  float bevel=max(aa,.0017), width=dim.y-abs(st.y);
  c+=vec3(.23,.196,.135)*exp(-width*width/(bevel*bevel))*(p.y<0. ? 1. : -.85);
  c-=.057*exp(-pow(abs(fract(radial)-.5)*6.,2.));
  c*=1.-.18*(1.-smoothstep(.0,bevel,dim.x-abs(st.x)));
  if(part==0) c*=.64;
  if(part==1) {
    float hole=length(vec2(mod(st.x+.012,.024)-.012,st.y));
    c*=.97-.77*(1.-smoothstep(.002,.0037,hole));
  }
  if(part==4||part==5) c=c*.66+vec3(.18,.115,.045)*(1.-smoothstep(.0,.47,abs(p.y)));
  if(part==2||part==3) {
    c*=1.-.38*smoothstep(.915,.927,p.x);
    c=esBrass(c,vec2(st.x-.878*dim.x,st.y),.0034,aa);
  }
  if(part==6||part==7) {
    float x=part==6?.87:.59;
    c=esBrass(c,vec2(abs(st.x)-dim.x*x,st.y),part==6?.0047:.0039,aa);
  }
  if(part==7) {
    // The lip of the shelf, stained by the same lake and maple pigments.
    c+=vec3(.181,.143,.096)*(1.-smoothstep(.03,.14,abs(p.y+.46)));
    c*=1.-.32*smoothstep(.46,.58,p.y);
    vec2 fleck=st*vec2(164.,287.);
    float m=noise(fleck)+.4*noise(fleck*2.6);
    c=mix(c,mix(vec3(.17,.26,.195),vec3(.72,.177,.056),noise(floor(fleck*.2))),.77*smoothstep(1.12,1.24,m));
  }
  if(part==8) {
    c*=1.-.2*step(.78,abs(p.x));
    c=esBrass(c,st,.009,aa);
  }
  return c;
}

const vec2 ES_LANES[9]=vec2[9](vec2(0,3),vec2(3,6),vec2(0,6),vec2(0,6),vec2(6,8),vec2(6,8),vec2(5,8),vec2(0,5),vec2(6,8));
// Transport the lane boundary markings, moving lights and handoff ticks.
vec3 esLane(int i,vec2 p,float radial,float scale,float aa,out float chalk) {
  float radius=TR_IN+radial*TR_LANE;
  float d=abs(radial-round(radial))*TR_LANE;
  float stripe=trStripe(d,.00087,aa);
  if(i<2||i==8) {
    float tick=trStripe(p.x+.019+floor(clamp(radial,.0,7.))*.014,.00118,aa);
    stripe=max(stripe,max(trStripe(p.x-.11,.00185,aa),tick*.78*(1.-smoothstep(.19,.36,abs(fract(radial)-.5)))));
  }
  chalk=stripe;
  float phase=trShapePhase(p,TR_A,radius);
  return mix(trRubber(p,radial,phase,scale),TR_CHALK,stripe*.91)+trFlow(phase,radial,TR_LANE*scale,T);
}

// Intersect a view ray with the solid infield as it rolls toward the viewer.
// The upper face is the turf. The obverse uses the same projected km as
// the mountain camera. Even exactly edge-on, the thick wrapped edge remains.
vec3 esField(vec3 col,vec2 q,float aa,float P,float mapScale,float pitch) {
  vec4 box=uEasel[2], pose=uEasel[3];
  float t=uEasel[1].z, push=uEasel[1].w;
  q.y-=pose.y;
  float c=cos(pose.x),s=sin(pose.x),D=2.25;
  float side=sign(c), z=side*box.w;
  float denom=D*c+q.y*s;
  float k=(D*c-z)/(abs(denom)>.000001?denom:.000001);
  vec2 f=vec2(q.x*k,c*q.y*k+s*D*(1.-k));
  float distanceToFace=sdBox(f,box.xy,box.z);
  float faceAA=aa*mix(1.,1./max(.04,abs(c)),smoothstep(.8,1.,abs(f.y/box.y)));
  float face=(k>.52 && k<1.6 && abs(c)*D>box.w) ? 1.-smoothstep(-faceAA,faceAA,distanceToFace) : 0.;
  if (abs(s)*D>box.y) {
    float ky=(D*s-sign(s)*box.y)/(D*s-q.y*c);
    // The selvage wraps the two semicircular ends as they square up.
    float chord=max(.0,abs(q.x*ky)-box.x+box.z);
    float rim=box.y-box.z+sqrt(max(0.,box.z*box.z-chord*chord));
    ky=(D*s-sign(s)*rim)/(D*s-q.y*c);
    float lz=-s*q.y*ky+c*D*(1.-ky);
    vec2 edge=vec2(q.x*ky,lz);
    float thick=sdBox(edge,vec2(box.x,box.w),.0013);
    if(ky>.5&&ky<1.6&&thick<aa){
      vec3 trim=mix(vec3(.42,.317,.18),vec3(.93,.828,.662),.65-.28*lz/box.w);
      col=mix(col,trim*(.96+.07*noise(edge*531.)),1.-smoothstep(-aa,aa,thick));
    }
  }
  if(face<=0.)return col;
  vec3 surface;
  if(c>=0.) {
    vec2 turf=f*vec2((TR_A+TR_IN)/box.x,TR_IN/box.y);
    float radial=(trRadius(turf)-TR_IN)/TR_LANE;
    surface=trGrass(turf,radial)*(.59+.41*c);
    surface+=.047*(1.-c)*(1.-smoothstep(.0,.008,abs(distanceToFace)));
  } else {
    // At full push, compensate the displacement of the linen from the
    // axis. This makes xz coincide exactly with the first aerial frame.
    float m=pose.z*mapScale/(1.-box.w/D);
    vec2 xz=vec2(.5*PK_SIZE)+f*m;
    vec4 land=pkT(xz);
    float fp=mapScale*pose.z/(R.y*uEasel[1].x);
    surface=dewDisplay(pkTone(ptStudio(xz,P,fp,pitch,land)));
    float edge=1.-smoothstep(.0,max(.0027,aa),abs(distanceToFace));
    // Canvas edge, rolled hems and the contact shadow of the clamp.
    float shade=exp(-max(.0,box.y-f.y)*70.)*(1.-smoothstep(.058,.079,abs(f.x-.005)));
    float lit=.74-.26*c;
    // The gesso has a quieter, coarser tooth even when individual
    // threads are below pixel pitch. The grain lives on the turning face.
    float tooth=noise(390.*f)+.73*noise(f*vec2(91.,690.))+.35*noise(76.*f)-1.04;
    float wash=1.-smoothstep(-.26,.22,f.x-.47*f.y);
    float fold=exp(-abs(distanceToFace)*145.);
    float hem=exp(-abs(distanceToFace+.004)*650.);
    float contact=.24*exp(-max(.0,box.y+f.y)*200.)*smoothstep(.73,.93,t);
    surface*=lit*(1.-(1.-push)*(.045-.092*wash+.094*f.y+.07*f.x+.13*edge+.13*fold-.048*hem
      +contact+.35*shade*smoothstep(.75,.94,t)-.067*tooth));
    surface+=.157*edge*(1.-push)*smoothstep(.65,.85,max(f.y/box.y,-f.x/box.x));
  }
  return mix(col,surface,face);
}

vec3 esStudio(vec2 q,vec2 px,float P,float mapScale,float pitch) {
  vec4 cam=uEasel[0], stage=uEasel[1];
  float t=stage.z, push=stage.w, S=uEasel[3].w;
  float aa=.70/(R.y*uDpr*stage.x);
  vec2 d=mix(px,q,smoothstep(.0,.24,t))-cam.xy*R;
  vec2 v=rot(-cam.z)*d/(R.y*stage.x);
  v.y/=cam.w;
  v/=1.+v.y*stage.y;
  if(t<=0.)return trSurface(glacierAt(px,0.),px,trFrame(R,uCard,1.2),1.,1.,0.,T);
  // When the camera passes inside the canvas only the linen remains.
  bool inner=t>=1. && all(lessThan(abs(v), uEasel[2].xy-.024));
  vec3 col=inner?vec3(.0):esRoom(v,px,t);
  // Draw the rear prop, mast, legs, brace and ledge from back to front.
  // The turf lifts away from the other parts as they pass behind it.
  if(!inner) for(int i=0;i<${EASEL.parts};i++) {
    vec4 b=uEasel[4+2*i], axis=uEasel[5+2*i];
    bool arc=i>=2&&i<=5;
    float signX=(i==2||i==4)?-1.:1.;
    float normal=arc?-signX:(i<2||i==8)?-1.:1.;
    vec2 st=esLocal(v,b,axis,normal);
    float cure=axis.w, edge=sdBox(st,b.zw,min(.0028*cure,b.w*.6));
    if(edge>.029)continue;
    vec2 n=vec2(-axis.y,axis.x)*normal;
    vec2 light=vec2(dot(axis.xy,vec2(.61,.79)),dot(n,vec2(.61,.79)));
    float rising=smoothstep(.025,.27,t);
    float under=sdBox(st-(.006+.005*sin(cure*PI))*light*rising,b.zw,.001*cure);
    col*=1.-(.23+.15*cure)*rising*(1.-smoothstep(-.002,.011,under));
    float edge2=sdBox(st-.004*light*cure,b.zw,.001*cure);
    col=mix(col,vec3(.255,.126,.064),cure*(1.-smoothstep(-aa,aa,edge2)));
    if(edge>aa)continue;
    vec2 uv=clamp(st/b.zw,-1.,1.);
    vec2 lanes=ES_LANES[i];
    float radial=mix(lanes.x,lanes.y,.5+.5*uv.y);
    // A travelling change in material follows the lane, with the white
    // boundaries catching the light before they become grooves in the wood.
    float front=.64*cure+.36*smoothstep(.0,.78,t);
    float progress=1.45*front-.26*(1.-uv.x)-.045*radial;
    float finish=smoothstep(.13,.49,progress);
    vec3 wood=esWood(i,st,b.zw,aa,radial);
    vec3 material=wood;
    if(finish<1.){
      float r=TR_IN+radial*TR_LANE;
      float angle=uv.x*PI*.5;
      vec2 source=arc?vec2(signX*(TR_A+r*cos(angle)),r*sin(angle)):vec2(TR_A*uv.x,normal*r);
      float chalk;
      float pixel=aa*TR_LANE*(lanes.y-lanes.x)*.5/b.w;
      vec3 lanesRGB=esLane(i,source,radial,S*R.y,pixel,chalk);
      material=mix(lanesRGB,wood,finish)+vec3(.22,.145,.043)*exp(-pow(abs(progress-.26)*9.,2.))*(.36+chalk);
    }
    col=mix(col,material,1.-smoothstep(-aa,aa,edge));
  }
  return esField(col,v,aa,P,mapScale,pitch);
}
`;
