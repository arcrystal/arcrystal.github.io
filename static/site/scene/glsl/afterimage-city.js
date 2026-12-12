// The plate turns into the reflecting plane y=0. The second half of the
// instanced city is its virtual image. Alpha records the visible side of
// that plane so a ripple never distorts a tower in front of the water.
export const CITY_COMMON = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uPixels;
uniform vec4 uEye;     // world x,y,z and focal length (screen heights)
uniform vec4 uBasis;   // cos/sin pitch and roll
uniform vec4 uFocus;   // optical shift, portrait layout and docking progress
uniform vec2 uHeading; // cos/sin yaw
uniform float t;
uniform float uTime; // ambient only, never moves the camera or the two sources
const float PI=3.14159265;
const vec3 ice=vec3(.35,.63,1.);
const vec3 rose=vec3(1.,.235,.16);
const vec3 violet=vec3(.516,.398,.861);
const vec3 coal=vec3(.021,.018,.064);
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float hash(vec2 p){
  vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
float value(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
// One sub-texel position for the lamps, the moving highlight on each
// facade and all the threads of the two exposures.
uniform highp sampler2D uPaths;
vec4 sources(float at){
  float k=sat(at)*float(textureSize(uPaths,0).x-1);
  int i=min(int(k),textureSize(uPaths,0).x-2);
  vec4 p=texelFetch(uPaths,ivec2(i,0),0);
  return mix(p,texelFetch(uPaths,ivec2(i+1,0),0),k-float(i));
}
vec2 unroll(vec2 q){return mat2(uBasis.z,-uBasis.w,uBasis.w,uBasis.z)*q;}
vec3 viewRay(vec2 q){
  vec2 s=unroll(q-uFocus.xy);
  vec3 ray=vec3(s.x,s.y*uBasis.x+uEye.w*uBasis.y,uEye.w*uBasis.x-s.y*uBasis.y);
  ray.xz=mat2(uHeading.x,-uHeading.y,uHeading.y,uHeading.x)*ray.xz;
  return ray;
}
vec4 project(vec3 point){
  vec3 p=point-uEye.xyz;
  p.xz=mat2(uHeading.x,uHeading.y,-uHeading.y,uHeading.x)*p.xz;
  float depth=dot(p.yz,uBasis.yx);
  vec2 q=mat2(uBasis.z,uBasis.w,-uBasis.w,uBasis.z)*vec2(p.x,p.y*uBasis.x-p.z*uBasis.y)*uEye.w;
  return vec4(2.*(q+uFocus.xy*depth)*vec2(uPixels.y/uPixels.x,1.),depth*1.002-.48,depth);
}
// The leader, return stroke and glow on the cloud bank share a clock
// with the rim lights on the trains, glass and traffic. No strobe on pause.
float storm(){
  return .22*exp(-sq((t-.369)/.008))+.98*exp(-sq((t-.389)/.013))
       +.31*exp(-sq((t-.411)/.009));
}
// Low blankets of smoke have a near, cool side and a backlit fold.
// Airflow is sampled in street coordinates, including the reflected
// side below the canal. The nearest corners remain in deep shadow.
vec3 streetAir(vec3 surface,vec3 wall,vec3 view,float distanceToEye){
  float path=distanceToEye;
  float sampleZ=19.*(1.-exp(-.041*path));
  vec3 air=wall+view*(path-sampleZ);
  float drift=t*6.+uTime*.059;
  vec2 deck=vec2(air.x+.63*air.z,air.y-.081*air.x);
  vec2 p=deck*vec2(.121,.39)-vec2(drift,.14*drift);
  float curl=value(.63*p+21.);
  float noise=value(p+1.57*curl);
  float fold=.48*noise+.34*curl+.18*value(p*2.2+.38*noise);
  float wisp=smoothstep(.29,.69,fold)+.19*smoothstep(.617,.675,fold);
  float low=exp(-.29*abs(air.y-1.6+1.53*(curl-.5)));
  float dusk=smoothstep(.0,.56,-view.y);
  float gap=value(vec2(.328*air.x+.16*air.z-.103*air.y,.178*air.z)+.34*curl);
  float beam=.59*smoothstep(.52,.79,gap)+.41*smoothstep(.715,.751,gap);
  vec3 high=vec3(.209,.23,.412), deep=vec3(.422,.477,.736);
  vec3 fog=mix(deep,high,dusk)*(.75+.41*wisp+.14*beam);
  fog+=vec3(.29,.31,.37)*(.52*low*wisp+storm()*(.31+dusk)*(.57+.81*beam));
  // Light from a few open doorways diffuses across the lower strand.
  float coalDust=sin(air.z*.981+.63*air.x)*.5+.5;
  fog+=vec3(.39,.072,.039)*sq(coalDust)*low*smoothstep(2.,5.,abs(air.x));
  float depth=path*(.026+.019*low)*(.87+.24*wisp);
  float density=sat((1.-exp(-depth))*(.83+.17*wisp));
  return mix(surface,fog,density);
}
`;

// Depth fog has settled by the last two blocks. Spend the rest of the
// geometry on the four rotundas, cantilevered signs and suspended cables
// the viewer actually flies past.
const blocks=2*8*28*6, stations=2*16;
const facets=11, levels=8, towers=4*levels*facets;
const signs=5*6, segments=15, cables=5*(3*segments+8);
const shopParts=12, quays=10*2*shopParts;
export const CITY_COUNT=blocks+stations+towers+signs+cables+quays;

export const CITY_VS=CITY_COMMON+/* glsl */`
// AFTERIMAGE_CITY
out vec3 vPoint;
out vec2 vWall;
flat out vec3 vSize;
flat out vec4 vId, vHeads;
flat out vec3 vNormal;
flat out float vFace, vMirror;
const vec2 corners[6]=vec2[6](vec2(-1,-1),vec2(-1,1),vec2(1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1));
const int blocks=${blocks}, viaduct=${blocks+stations};
const int placards=${blocks+stations+towers}, wires=${blocks+stations+towers+signs};
const int lane=${blocks+stations+towers+signs+cables};
const vec4 drums[4]=vec4[4](
  vec4(-11.15,11.7,27.4,4.3),vec4(11.35,15.6,53.4,4.55),
  vec4(-11.65,17.9,74.6,4.7),vec4(11.7,34.7,102.,5.45)
);
float copperLine(float x,float h,float cable,float skew){
  return h+skew*x+2.03*x*x/100.+cable*(.12+.57*x*x/100.+.051*x);
}
void main(){
  vec3 size,origin;
  float yaw=0.,taper=0.,build,lean=0.;
  int index=gl_InstanceID;
  int vertex=gl_VertexID%18, face=vertex/6;
  float mirror=gl_VertexID>=18?-1.:1.;
  vec2 uv=corners[vertex%6];
  vMirror=step(mirror,0.);
  vHeads=sources(t);
  if(index<blocks){
    int id=index/6, part=index%6;
    float side=id%2==0?-1.:1.;
    float row=float((id/2)%8), col=float(id/16);
    vec2 cell=vec2((row+1.)*side,col+1.);
    float a=hash(cell),b=hash(cell+133.),c=hash(cell-7.9);
    float x=side*(11.21+row*6.93+2.4*(b-.5));
    float z=col*7.5-18.+(c-.5)*3.7;
    if(row==0.){
      // Set the low corner wing behind the blue lens sign.
      if(side<0. && abs(z-35.)<4.)x-=2.35;
      for(int i=0;i<4;i++){
        if(side*drums[i].x>0. && abs(z-drums[i].z)<5.65){
          gl_Position=vec4(2,2,2,1);return;
        }
      }
    }
    float h=4.+17.*a*a+4.*c+row*(.87+b*1.65);
    if(row==0.)h*=.79+.84*b;
    if(row==1. && b>.71)h+=13.;
    float w=3.6+2.45*b,d=3.2+3.6*c,base=0.;
    float cap=.48+4.8*a*b;
    yaw=(hash(cell+26.)-.5)*.57;
    size=vec3(w,h,d);
    taper=-.21*a+.27*c-.068;
    // A stepped crown, lightning rod, lift core, cantilever and a
    // second offset volume interrupt the line of each street wall.
    if(part==1){
      size=vec3(w*(.47+.39*c),cap,d*.69);
      x+=w*(a-.5)*.21;
      base=h-.046;
      taper=.36*step(.42,b);
    }else if(part==2){
      size=vec3(.056+.13*b,.36+6.*b*a,.109);
      x+=w*(a-.5)*.21;
      base=h+cap-.094;
      taper=.59;
    }else if(part==3){
      x-=side*(w*.5-.24);
      z+=d*(.23-.52*a);
      size=vec3(1.16+1.24*b,h*(.44+.58*c),d*.44);
      taper=.19*step(.45,b);
    }else if(part==4){
      x-=side*.43;
      base=h*(.21+.66*a);
      size=vec3(w+1.14,.23+.61*b,d+.75);
    }else if(part==5){
      x+=side*w*(.21-.6*c);
      z-=.43*d;
      size=vec3(w*(.21+.51*a),h*(.25+.37*b),1.14+1.39*c);
      taper=.1+.34*b;
    }
    // Every tower starts as a shallow component on the board. The
    // shortest and most distant towers stand up at different times.
    build=.013*smoothstep(.16,.211,t)+.987*smoothstep(.192+.054*c,.304+.052*b,t);
    size.y*=build;
    origin=vec3(x,base*build+size.y*.5,z);
    vId=vec4(a,b,c,part);
  }else if(index<viaduct){
    // Two elevated rail lines cross the canal. A skewed deck, suspended
    // power lines and four moving carriages all have their own depth.
    int part=(index-blocks)%16;
    float line=float((index-blocks)/16), signX=1.-2.*line;
    float s=part%2==0?-1.:1.;
    float h=9.55+line*2.05, x=0., y=h, z=0.;
    float material=6.;
    yaw=signX*.134;
    if(part==0){
      size=vec3(23.,.54,2.04);
    }else if(part<3){
      x=s*7.04; y=.5*(h+2.77);
      size=vec3(.7,h+2.77,2.87);
      taper=.36;
    }else if(part<5){
      x=s*7.04; y=h-.53;
      size=vec3(3.63,.54,2.43);
    }else if(part<7){
      // Solid station blocks receive both ends of the span, including
      // on the side where the neighbouring tower sits lower.
      x=s*9.57; y=.5*(h+4.29+1.3*s);
      size=vec3(4.22,2.*y,3.76);
      material=5.;
    }else if(part<11){
      // Each car emerges from a portal in the tower at the end of
      // the line, then disappears into the opposite platform.
      float passing=.331+.066*line;
      float centre=signX*(t-passing)*139.+(float(part)-8.5)*3.8;
      vec2 ends=clamp(centre+vec2(-1.85,1.85),-10.6,10.6);
      x=.5*(ends.y+ends.x);
      y=h+.84;
      size=vec3(ends.y-ends.x,1.11,1.5);
      taper=.048;
      material=7.;
    }else if(part<13){
      z=.72*s; y=h+2.51;
      size=vec3(22.,.034,.034);
    }else if(part<15){
      z=.53*s; y=h-.375;
      size=vec3(17.,.22,.28);
    }else{
      y=h+2.66;
      size=vec3(21.,.12,1.56);
    }
    build=smoothstep(.205,.308,t);
    size.y*=build;
    origin=vec3(0.,y*build,42.+line*25.5);
    origin.xz+=rot(yaw)*vec2(x,z);
    vId=vec4(.27+.24*line,.5,material==5.?.48:.82,material);
  }else if(index<placards){
    // Radial cross-sections of the four industrial rotundas. A plate
    // and its top and bottom triangles share exact perimeter vertices.
    int slice=(index-viaduct)/${facets};
    int id=slice/${levels}, level=slice%${levels};
    float panel=float((index-viaduct)%${facets});
    vec4 drum=drums[id];
    float height=drum.y,radius=drum.w;
    float base=0.,h=height,r=radius*.81,slope=0.,material=8.;
    if(level==1){
      base=height;h=2.2;r=radius*.7;slope=.45;
    }else if(level==2){
      base=height+2.2;h=4.1+.67*float(id);r=.31;slope=.78;material=2.;
    }else if(level==3){
      base=height+1.05;h=.46;r=radius*.71;material=9.;
    }else if(level>=4){
      float tier=float(level-4);
      base=mix(.93,height-.43,tier/3.);
      h=.51+.43*step(1.5,tier); r=radius*(.967-.074*mod(tier,2.));
      material=9.;
    }
    build=.013*smoothstep(.16,.21,t)+.987*smoothstep(.211,.326,t);
    float a=2.*PI/${facets}.,theta=(panel+.5)*a;
    vec2 dir=vec2(cos(theta),sin(theta));
    vec2 unit=rot(a*.5*uv.x)*dir;
    float y=face==0?.5+.5*uv.y:face==1?1.:0.;
    float len=r*(1.-y*slope)*(face==0?1.:uv.y*.5+.5);
    vec2 plane=drum.xz+len*unit;
    plane.x-=sign(drum.x)*(base+y*h)*.122;
    vPoint=vec3(plane.x,(base+y*h)*build,plane.y);
    vNormal=face==0?vec3(dir.x,0.,dir.y):vec3(0.,face==1?1.:-1.,0.);
    vFace=face==0?0.:2.;
    vSize=vec3(2.*r*sin(.5*a),face==0?h:r,build);
    vWall=(.5+.5*uv)*vSize.xy;
    vId=vec4(panel/${facets}.,.15+.21*float(id),.84,material);
    gl_Position=project(vPoint*vec3(1.,mirror,1.));
    return;
  }else if(index<wires){
    // Blades set at a slight angle to the avenue so the emblems
    // can still be read in the reflection at the foot of each tower.
    int board=(index-placards)/6,part=(index-placards)%6;
    float signX=board%2==0?-1.:1.;
    float z=board==0?31.3:board==1?45.:board==2?55.4:board==3?73.:80.1;
    float y=5.98+.71*float(board%3),x=signX*5.12;
    yaw=-signX*.44;
    size=vec3(1.53,4.41,.354);
    float material=12.;
    if(part>0){
      float top=part%2==0?1.:-1.;
      material=10.;
      if(part<=2){
        y+=2.16*top;
        x+=2.45*signX;z+=.44;
        yaw=0.;size=vec3(6.42,.16,.23);
      }else if(part<=4){
        y+=2.23*top;size=vec3(1.68,.21,.54);
      }else{
        x+=signX*.87;z+=.14;size=vec3(.16,4.43,.51);
      }
    }
    build=smoothstep(.214,.336,t);
    size.y*=build;
    origin=vec3(x,y*build,z);
    vId=vec4(float(board),.5,.72,material);
  }else if(index<lane){
    // Five hanging bundles give silhouette and parallax above the
    // avenue. Amber sodium lamps sit below the lowermost cable.
    int bundle=(index-wires)/${3*segments+8};
    int strand=(index-wires)%${3*segments+8};
    float height=bundle==0?11.65:bundle==3?6.8:7.94;
    float z=bundle==0?24.3:bundle==1?37.8:bundle==2?51.3:bundle==3?63.2:78.1;
    float skew=bundle%2==1?-.194:.135;
    float material=10.,x,y;
    build=smoothstep(.209,.325,t);
    if(strand<${3*segments}){
      float cable=float(strand/${segments}),i=float(strand%${segments});
      float dx=26./${segments}.;
      x=(i+.5)*dx-13.;
      float h0=height;
      if(cable>1.5){
        h0+=1.71;
        skew+=.246;
        z-=1.15;
      }
      float a=copperLine(x-.5*dx,h0,cable,skew);
      float b=copperLine(x+.5*dx,h0,cable,skew);
      y=.5*(a+b);lean=(b-a)*build/dx;
      z+=.27*cable;
      float width=.079-.022*cable;
      size=vec3(dx+.015,width,width);
    }else if(strand<${3*segments+4}){
      x=strand<${3*segments+2}?-2.84:3.92;
      y=copperLine(x,height,0.,skew)-.22;
      size=vec3(.069,.47,.069);
      if(strand%2==1){
        y-=.24;material=11.;size=vec3(.64,.192,.29);taper=.37;
      }
    }else{
      x=strand<${3*segments+6}?-13.:13.;
      z+=.16;
      float tip=copperLine(x,height,2.,skew)+.31;
      if(strand%2==0){
        y=tip*.5;size=vec3(.32,tip,.58);
      }else{
        y=tip;size=vec3(.44,.103,.59);material=11.;
      }
    }
    size.y*=build;
    origin=vec3(x,y*build,z);
    vId=vec4(.2,.5,.6,material);
  }else{
    // Unequal recesses between the bridge piers. The walkway,
    // overhanging lintels and small figures have independent parallax.
    int block=(index-lane)/${shopParts},part=(index-lane)%${shopParts};
    float side=block%2==0?-1.:1.;
    float n=float(block/2);
    float a=hash(vec2(n,side*19.)),b=hash(vec2(19.*side,n+17.));
    float height=4.12+1.88*a, inlet=5.79+.87*b;
    float x=inlet, y=0., z=22.+n*6.43+.52*side;
    float material=18.;
    if(part==0){
      // A half-metre kerb with a dark cut at the waterline.
      x=6.28; y=.28; size=vec3(4.82,.56,6.43);
      material=13.;
    }else if(part==1){
      x+=1.44; y=.54+.5*height;
      size=vec3(2.88,height,5.89);
      material=14.;
    }else if(part<=3){
      x+=.13; y=height*.5+.41; z+=part==2?-2.79:2.79;
      size=vec3(2.41,height+.52,.45);
      taper=-.14*a;
    }else if(part==4){
      // The canopy pitches down into the street. Keep its lip above
      // the nearest traffic, leaving patches of black ceiling between.
      x+=.36; y=height+.44;
      size=vec3(3.82,.47+.54*b,6.26);
      material=15.;
      lean=.17*side;
    }else if(part==5){
      x-=1.45; y=height+.08;
      size=vec3(.27,.43,5.94);
      material=17.;
    }else if(part==6){
      x=5.61; y=2.67+.29*a; z+=.87-.69*b;
      size=vec3(.18,4.93,.26);
    }else if(part==7){
      // A few solitary outlines, their backs turned to the street.
      // Two onlookers lean out over the edge on opposite bends.
      // The camera passes their shoulders just below the awning.
      bool lookout=block==7 || block==14;
      if(!lookout && (block%3==1 || block<3 || block==6 || block==15)){
        gl_Position=vec4(2,2,2,1);return;
      }
      float h=lookout?2.15:1.73+.41*b;
      x=lookout?4.01:4.79+.33*a;
      y=.56+.5*h;
      z+=lookout?.49:-1.31+.41*a;
      size=vec3(lookout?1.62:1.36,h,.016);
      yaw=side*.11; material=16.;
    }else if(part==8){
      x=4.08; y=.84; z-=1.99;
      size=vec3(.32,.68,.44); taper=.25;
    }else if(part==9){
      // A triangular wedge of upper wall, left dark by the eaves.
      x+=2.3; y=height+3.17;
      size=vec3(4.32,5.25,4.86-1.1*a);
      taper=-.49*b;
      material=20.;
    }else if(part==10){
      x=4.41; y=.89; z+=1.87;
      size=vec3(.67,.79*b+.22,1.01);
      material=19.;
    }else{
      x=5.39; y=height-.29; z-=1.3;
      size=vec3(.75,.12,.42);
      material=11.;
    }
    build=smoothstep(.198+.026*a,.296+.023*b,t);
    size.y*=build;
    lean*=build;
    origin=vec3(x*side,y*build,z);
    vId=vec4(a,b,float(block),material);
  }
  if(size.x<.001 || size.y<.012 || origin.z<uEye.z-26.){
    gl_Position=vec4(2,2,2,1);return;
  }
  // Work in each volume's local frame. The virtual eye below the
  // water sees the deck's underside, as does a camera flying under it.
  mat2 basis=rot(yaw);
  vec3 rel=uEye.xyz*vec3(1.,mirror,1.)-origin;
  rel.xz=transpose(basis)*rel.xz;
  vec3 dir=sign(rel);
  vec3 corner=face==0?vec3(uv,dir.z):face==1?vec3(dir.x,uv.y,uv.x):vec3(uv.x,dir.y,uv.y);
  vec3 normal=face==0?vec3(0.,0.,dir.z):face==1?vec3(dir.x,0.,0.):vec3(0.,dir.y,0.);
  vec2 wall=face==0?size.xy:face==1?size.zy:size.xz;
  vec3 p=.5*corner*size;
  p.y+=lean*p.x;
  p.xz=basis*p.xz*(1.-taper*step(0.,p.y));
  normal.xz=basis*normal.xz;
  // Raked upper walls close over the narrow lane.
  if(index<blocks){
    p.x-=sign(origin.x)*(p.y+origin.y)*(.077+.089*vId.z);
    p.z-=(p.y+origin.y)*(.174*vId.y-.063);
  }
  vPoint=p+origin;
  vWall=(uv*.5+.5)*wall;
  vSize=vec3(wall,build);
  vFace=float(face);
  vNormal=normal;
  gl_Position=project(vPoint*vec3(1.,mirror,1.));
}
`;

export const CITY_FS=CITY_COMMON+/* glsl */`
in vec3 vPoint;
in vec2 vWall;
flat in vec3 vSize;
flat in vec4 vId,vHeads;
flat in vec3 vNormal;
flat in float vFace, vMirror;
out vec4 o;

// Average a row of lit panes over the pixel as the tower recedes.
float slats(float x,float halfWidth,float span){
  float v=1.-smoothstep(halfWidth-.5*span,halfWidth+.5*span,abs(fract(x)-.5));
  return mix(v,2.*halfWidth,smoothstep(.32,.96,span));
}
float edgeLight(float d,float width,float px){
  return (1.-smoothstep(width,width+px,abs(d)))*min(1.,2.*width/px);
}
// Sign painters have repeated one motif down the channel, a slashed
// lens and a loose stack of brush stamps. Each is cut from a single
// flat pool of vermilion or cold light behind the ink.
const vec3 ink=vec3(.013,.011,.037);
const vec3 slate=vec3(.203,.205,.344);
const vec3 orange=vec3(1.,.253,.117);
const vec3 windowLight=vec3(1.,.494,.224);
const vec3 snow=vec3(.691,.763,1.);
vec3 placard(float board,vec2 edge,vec2 px){
  vec2 p=vWall/vSize.xy-.5;
  vec2 q=vec2(p.x,p.y*2.88);
  float aa=max(px.x,px.y)/vSize.x;
  float poster=step(.071,min(edge.x,edge.y));
  float blue=step(1.5,board)*step(board,2.5);
  vec3 lamp=mix(orange,snow,blue);
  vec2 eye=q-vec2(0.,.79);
  float d=length(eye);
  float a=mod(atan(eye.y,eye.x+.00001),PI/3.)-.52;
  float iris=step(d,.286)*step(.107,d)*step(.037,abs(a*d+.37*d-.094));
  float emblem=iris+edgeLight(d-.325,.017,aa);
  if(board==1.||board==3.)emblem=step(d,.31)*step(.057,abs(eye.y+.67*eye.x));
  // Mask out irregular blocks at the edges of the print. Keep a
  // single long unbroken diagonal in the bright part of the design.
  float stamp=floor((q.y+.95)*2.52);
  float trail=hash(vec2(stamp,board));
  float x=q.x+.086*q.y;
  float glyph=edgeLight(x-(trail-.5)*.43,.053,aa)*step(q.y,.18)*step(-1.12,q.y);
  glyph+=edgeLight(mod(q.y+.11*x-.14,.394)-.197,.049,aa)*step(abs(x),.21+.16*trail);
  glyph+=edgeLight(mod(q.y-.46*x+.19,.394)-.197,.03,aa)*step(.05,x)*step(x,.244);
  glyph*=step(-1.07,q.y)*step(q.y,.26);
  float masking=step(.49,q.y-.49*q.x);
  float rough=.64+.16*value(q*vec2(9.,4.))+.13*masking;
  float stock=rough*(1.-.64*min(1.,glyph+emblem));
  if(board==0.||board==4.)stock=.056+.85*min(1.,glyph+emblem);
  vec3 c=lamp*stock+windowLight*.248*sat(q.y+.51)*step(blue,.5);
  c*=.64+.36*step(-1.27,q.y+.34*q.x);
  return mix(ink,c,poster);
}

// A hood, turned shoulder and long coat cut out against a doorway.
// Coordinates run from the pavement at zero to the crown at one.
vec3 passerby(vec2 uv,float k,float pose){
  float y=uv.y;
  float x=(uv.x-.5)*.71*(k>.47?1.:-1.);
  x+=.064*(y-.52);
  float leg=abs(abs(x+.005)-(.043+.089*(.36-y)));
  float width=.052+.023*step(y,.051);
  float trousers=max(leg-width,y-.447);
  float hem=.181+.222*k+.23*x;
  float shoulder=.832-.49*abs(x-.025);
  float coat=max(max(hem-y,y-shoulder),abs(x)-(.139-.083*(y-.46)+.024*pose));
  float face=max(abs(x-.042)-.067+.53*max(0.,.896-y),abs(y-.902)-.082);
  float hood=max(abs(x-.013)-.087+.41*max(0.,y-.953),abs(y-.91)-.09);
  float collar=max(abs(y-.796+.184*x)-.062,abs(x)-.119);
  float arm=max(abs(x+.116+.136*(y-.6))-.042,abs(y-.586)-.168);
  float cape=abs(x+.13+.075*(y-.66))-.049;
  cape=max(cape,max(y-.719,.28+.079*x-y));
  float cut=min(min(trousers,coat),min(min(hood,face),min(collar,arm)));
  if(k>.47)cut=min(cut,cape);
  if(cut>0.)discard;
  vec3 fill=ink+slate*(.24*step(.643,y)*step(.036,x)+.14*step(.51,y));
  // Chisel a raised collar out of the dark coat, with a narrow strip
  // of borrowed window light running along just one shoulder.
  float lapel=step(abs(y-.789+.23*x),.032)*step(abs(x),.115);
  fill+=slate*(.76*lapel+.28*step(.713,y+abs(x)*.31)*step(x,.01));
  fill*=1.-.77*step(y,.831)*step(.789,y+.13*x)*step(.007,x);
  fill+=orange*.62*step(-.029,cut)*step(.684,y)*step(.025,x);
  fill+=orange*.71*step(-.015,cut)*step(.48,y)*step(.03,x);
  fill+=snow*.41*step(-.021,cut)*step(x,-.06)*step(.74,y);
  fill+=slate*.37*step(-.022,collar)*step(collar,0.);
  fill+=slate*.33*step(.63,y)*step(.072,x);
  return fill;
}
vec3 doorway(vec3 id,vec2 edge,vec2 px){
  vec2 uv=vWall/vSize.xy;
  float x=vWall.x-.5*vSize.x;
  float y=vWall.y;
  float bright=step(.18,id.x);
  float style=mod(id.z,4.);
  float stall=1.-step(.5,style);
  float narrow=step(2.5,style);
  float offset=(id.y-.5)*1.72;
  x-=offset;
  vec3 lamp=id.x>.32?orange:snow*.66;
  float jamb=max(abs(x)-1.18-.59*stall+.51*narrow,y-3.48+.63*stall);
  if(stall>.5)jamb=max(jamb,.84-y);
  vec3 c=ink+.064*slate;
  // Reveals turn nearly black on the unlit side. Two layers of shadow
  // from the ragged awning cut across the warehouse lights.
  float notch=step(y,2.91+.183*x);
  float band=smoothstep(.34,1.27,y);
  float heat=.32+.53*notch+.19*step(1.7,y-.29*x);
  vec3 room=lamp*heat+windowLight*band*.16*bright;
  room*=.55+.45*step(-.68,x);
  room*=1.-.66*step(.87,x)*step(1.48,y);
  float bar=edgeLight(x-.56,.037,px.x)+.74*edgeLight(y-2.93,.049,px.y);
  float hanging=step(2.14,y)*step(abs(x+.36),.46)*step(y,3.3)*step(style,1.5);
  float strip=slats((x+.24)*2.6,.39,px.x*2.6);
  room*=1.-.55*strip*hanging;
  room=mix(room,ink,sat(bar));
  room*=.71+.29*step(.63,y);
  if(stall>.5){
    float shelves=slats(y*1.56,.083,px.y*1.56);
    float rows=step(fract(y*1.56+.493),.41*hash(vec2(floor(5.*x),floor(y*1.56+.493))));
    room*=1.-.79*max(shelves,rows);
  }else if(narrow>.5){
    room*=.066+.94*step(.42,abs(x))+.37*step(3.09,y);
    room+=orange*.51*edgeLight(y-2.31,.14,px.y);
  }else if(style>1.5){
    float slats=1.-smoothstep(.21,.28,abs(fract(.33*x-.86*y)-.5));
    room*=.47+.53*step(1.96,y);
    room=mix(room,ink,slats*step(2.54,y));
  }
  if(bright<.5)room=slate*(.12+.32*slats(y*5.,.27,px.y*5.));
  c=mix(c,room,step(jamb,0.));
  c+=lamp*(.13*exp(-abs(jamb)*2.3)+.37*edgeLight(jamb-.124,.025,max(px.x,px.y)));
  c+=slate*.24*step(.37,uv.y-.34*uv.x)*smoothstep(.18,.72,jamb);
  return c;
}
vec3 quay(vec3 id,vec2 edge,vec2 px){
  float type=vId.w;
  vec2 uv=vWall/vSize.xy;
  vec3 lamp=id.x>.32?orange:snow*.52;
  if(type==16.)return passerby(uv,id.x,id.y);
  if(type==14.&&vFace==1.)return doorway(id,edge,px);
  if(type==13.&&vFace==2.&&vNormal.y>0.){
    float reach=abs(vPoint.x)-3.87;
    float beam=abs((uv.y-.5)*6.43-.51*reach+.72-id.y);
    float cut=step(beam,.68+.33*reach);
    float joint=slats(vWall.y*.61,.034,px.y*.61);
    float shadow=step(beam,.097)*step(.14,reach);
    return (slate*(.48+.26*step(reach,.45))+
      lamp*(.17+.16*reach)*cut*step(.18,id.x))*(1.-.52*joint)*(1.-.81*shadow);
  }
  if(type==15.){
    float front=step(.6,abs(vNormal.x));
    float light=step(0.,vNormal.y);
    float cut=step(.54,uv.y+.29*uv.x);
    return ink+slate*(.088+.66*light)*(.42+.48*cut)+lamp*.14*(1.-light)*(1.-front);
  }
  if(type==17.&&vFace==1.){
    float litPatch=step(.17,edge.x)*step(.047,edge.y);
    float stencils=slats(vWall.x*(.61+id.x*1.7),.13,px.x*1.42);
    return ink+lamp*(.35+.55*id.x)*litPatch*(1.-.51*stencils)*step(.46,id.y);
  }
  if(type==20.){
    float reveal=step(.17,uv.y)*step(uv.y,.67)*step(.34,uv.x);
    return ink+slate*.27*step(.51,uv.y+.44*uv.x)+lamp*.32*reveal
      *slats(vWall.x*.89,.36,px.x*.89)*step(.51,id.x);
  }
  float rim=step(.62,vNormal.y)*.53+step(.65,abs(vNormal.x))*.14;
  return ink+slate*rim+lamp*.37*step(vFace,1.)*edgeLight(edge.x,.031,px.x);
}
void main(){
  if(vPoint.z>87. && (vMirror>.5 || vPoint.y<10.))discard;
  vec2 q=(gl_FragCoord.xy-uPixels*.5)/uPixels.y;
  vec2 edge=min(vWall,vSize.xy-vWall);
  vec2 px=max(fwidth(vWall),.003);
  vec3 view=uEye.xyz*vec3(1.,1.-2.*vMirror,1.)-vPoint;
  float z=length(view);
  view/=max(.001,z);
  vec3 id=vId.xyz;
  float side=sign(vPoint.x);
  float lit=max(0.,dot(vNormal,vec3(-side*.91,.37,.17)));
  float up=vSize.y-vWall.y;
  float type=vId.w;
  float shutter=.48+.52*step(.44,lit);
  vec3 col=ink;
  if(type>12.){
    col=quay(id,edge,px);
  }else if(type==12.){
    if(vFace==0.)col=placard(id.x,edge,px);
    else col+=orange*.51*edgeLight(edge.x-.043,.034,px.x);
  }else if(type==11.){
    col=windowLight*(.69+smoothstep(.02,.09,edge.x));
  }else if(type==10.){
    if(vSize.y<.1){
      float arc=abs(fract(vPoint.x*.061+vPoint.z*.035+t*24.)-.5);
      col+=snow*exp(-arc*26.)*(.59+1.03*storm());
    }
  }else if(type==7.&&vFace<1.5){
    float windows=slats(vWall.x*1.75,.377,px.x*1.75)*edgeLight(up-.47,.186,px.y);
    float doors=slats(vWall.x*.51,.04,px.x*.51);
    float passing=step(.49,fract(vWall.x*.12-.34*vWall.y+3.3*t));
    col+=slate*(.29+.52*step(.41,vWall.y))*(1.-doors);
    col+=windowLight*windows*(.43+.54*passing);
    col+=orange*edgeLight(up-.826,.039,px.y);
  }else if(type==6.||type==7.){
    float girder=slats((vWall.x+.45*vWall.y)*.49,.051,(px.x+.45*px.y)*.49);
    col+=slate*shutter*(.246-.14*girder);
    float surge=exp(-9.7*abs(fract(vPoint.x*.061-t*19.)-.5));
    col+=snow*(.14+.71*surge)*edgeLight(up-.11,.035,px.y);
    col+=orange*slats(vWall.x*.28,.073,px.x*.28)*edgeLight(vWall.y-.083,.048,px.y);
  }else if(type==2.){
    col+=orange*exp(-up*4.)*(.74+.17*sin(uTime*3.2+id.z*12.));
  }else if(type==4.||type==9.){
    col+=slate*(.12+.21*step(.44,lit)+.23*step(.61,vNormal.y));
    col+=orange*edgeLight(vWall.y-.12,.041,px.y)*step(.61,id.y);
  }else if(vFace==2.){
    col+=slate*step(.6,vNormal.y)*(.37+.18*id.x);
  }else{
    // The tenements are painted as broad overlapping masses. Only
    // scattered bays get light. Hard off-axis cuts model the shadows
    // of buildings leaning over the channel.
    vec2 st=vWall/vSize.xy;
    float plane=.041+.24*step(.31,lit)+.23*step(.83,lit);
    float slice=step(.281+.32*id.z,st.y-.22*st.x);
    float bands=.37+.39*slice+.28*step(.82,st.y+.06*st.x);
    col+=slate*plane*bands;
    if(type==0.||type==8.||type==5.){
      vec2 scale=vec2(.73+.35*id.z,.59);
      vec2 grid=vWall*scale;
      vec2 rc=floor(grid);
      float level=hash(vec2(rc.y,id.y));
      float tenant=hash(rc+id.x*97.);
      vec2 footprint=px*scale;
      float windows=slats(grid.x,.32,footprint.x)*slats(grid.y,.19,footprint.y);
      float bars=windows*smoothstep(.04,.29,edge.x)*smoothstep(.16,.35,edge.y);
      float light=step(.66,level)*step(.46,tenant)*(.33+.55*tenant);
      vec3 bright=level>.855?windowLight:snow*.58;
      col+=bright*bars*(.039+light)*shutter;
      if(type==8.)col*=.49+.51*step(.1,edge.x);
    }
    if(type==3.){
      float slot=slats(vWall.x*1.44,.096,px.x*1.44);
      col+=orange*slot*step(.37,st.y)*step(st.y,.67)*step(.68,id.y);
    }
    vec4 d=(q.xyxy-vHeads)*vec4(10.,4.,10.,4.);
    col+=(ice*exp(-dot(d.xy,d.xy))+rose*exp(-dot(d.zw,d.zw)))*.16*lit;
  }
  float rim=min(edge.x/px.x,edge.y/px.y);
  float contour=1.-smoothstep(.28,1.49,rim);
  if(type!=10.&&type!=11.&&type!=16.){
    col=mix(col,ink,.74*contour);
    float backlight=smoothstep(2.,12.,vPoint.y)*storm();
    col+=snow*backlight*(.137*lit+.26*exp(-edge.x*5.));
  }
  col=streetAir(col,vPoint,view,z);
  // When looking down the first blocks are still the packages and
  // shutter blades of the motherboard. Let their copper plating go
  // dark as the view levels, before rain outlines the actual roofs.
  if(t<.304){
    float dawn=smoothstep(.222,.304,t);
    float socket=step(.5,vNormal.y);
    float raised=edgeLight(min(edge.x,edge.y)-.21,.065,max(px.x,px.y));
    float pin=slats(vWall.x*1.63,.27,px.x*1.63)*step(edge.y,.38);
    vec3 metal=vPoint.x>0.?orange:snow;
    vec3 die=ink+slate*(.06+.31*step(.84,min(edge.x,edge.y)));
    die+=metal*socket*(.31*raised+.51*pin)*step(.71,min(vSize.x,vSize.y));
    col=mix(die,col,dawn);
  }
  o=vec4(col*smoothstep(.0,.019,vSize.z),vMirror);
}
`;
