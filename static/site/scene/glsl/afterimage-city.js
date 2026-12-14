import { BAYS, PACKAGE_VS, PACKAGE_FS, PACKAGES } from './afterimage-blocks.js';
export { PACKAGES };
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
const vec3 ice=vec3(.257,.715,1.);
const vec3 rose=vec3(1.,.206,.222);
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
// One slow wash of backlight behind the bridges. The sky, mist and
// wet edges share the same exposure as the camera clears the roofs.
float storm(){
  return .205*exp(-sq((t-.389)/.042));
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
  // A thin band of violet backlight sits beyond the blue street fog.
  float farBank=smoothstep(21.,66.,path)*(1.-smoothstep(.01,.26,abs(view.y+.044)));
  vec3 sky=mix(vec3(.372,.454,.753),vec3(.196,.226,.427),dusk);
  vec3 fog=mix(sky,vec3(.69,.422,.807),.54*farBank)*(.8+.34*wisp+.15*beam);
  fog+=vec3(.286,.347,.429)*(.44*low*wisp+storm()*(.31+dusk)*(.57+.81*beam));
  // Light from a few open doorways diffuses across the lower strand.
  float coalDust=sin(air.z*.981+.63*air.x)*.5+.5;
  fog+=vec3(.46,.074,.106)*sq(coalDust)*low*smoothstep(2.,5.,abs(air.x));
  float depth=path*(.021+.018*low)*(.87+.24*wisp);
  float density=sat((1.-exp(-depth))*(.83+.17*wisp));
  return mix(surface,fog,density);
}
`;

// Depth fog has settled by the last two blocks. Spend the rest of the
// geometry on the four rotundas, cantilevered signs and suspended cables
// the viewer actually flies past.
const blocks=2*8*23*6, stations=2*16;
const facets=11, levels=8, towers=4*levels*facets;
const signs=5*6, segments=15, bundles=3, cables=bundles*(3*segments+4);
const shopParts=12, quays=10*2*shopParts;
// Six tapered strips along each rib of the lamp, then one hanger.
const ribs=9, lampParts=2*ribs+1, lamps=bundles*4*lampParts;
export const CITY_COUNT=PACKAGES+blocks+stations+towers+signs+cables+quays+lamps;

export const CITY_VS=CITY_COMMON+/* glsl */`
// AFTERIMAGE_CITY
out vec3 vPoint;
out vec2 vWall;
flat out vec3 vSize;
flat out vec4 vId, vHeads;
flat out vec3 vNormal;
flat out float vFace, vMirror;
flat out int vPhoto;
const vec2 corners[6]=vec2[6](vec2(-1,-1),vec2(-1,1),vec2(1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1));
const int blocks=${blocks}, viaduct=${blocks+stations};
const int placards=${blocks+stations+towers}, wires=${blocks+stations+towers+signs};
const int lane=${blocks+stations+towers+signs+cables};
const int lanterns=${blocks+stations+towers+signs+cables+quays};
const vec4 drums[4]=vec4[4](
  vec4(-12.93,15.7,27.4,4.3),vec4(12.85,17.6,53.4,4.55),
  vec4(-11.65,17.9,74.6,4.7),vec4(11.7,34.7,102.,5.45)
);
float copperLine(float x,float h,float cable,float skew){
  return h+skew*x+2.03*x*x/100.+cable*(.12+.57*x*x/100.+.051*x);
}
// All three copper lines, their supports and the lantern hangers refer
// to the same cross sections of the canal (height, distance, slope).
const vec3 span[${bundles}]=vec3[${bundles}](
  vec3(12.4,24.3,.077),vec3(9.61,51.3,-.097),vec3(9.94,78.1,.064)
);
// Left and right negatives on successive waterfront lots. A negative
// index leaves a bay dark. The first six pairs share the processor roofs.
const int prints[20]=int[20](
   1,-1,-1, 2, 0, 6,-1, 6, 2,-1,
   8, 9, 1, 5,-1, 0, 5,-1,-1, 1
);
bool upperStorey(int block){return block<7 || block==10 || block==13;}
float shopHeight(float n,float side){
  return 4.12+1.88*hash(vec2(n,side*19.));
}
void main(){
  vec3 size,origin;
  float yaw=0.,taper=0.,build,lean=0.;
  int index=gl_InstanceID-${PACKAGES};
  int vertex=gl_VertexID%18, face=vertex/6;
  float mirror=gl_VertexID>=18?-1.:1.;
  vec2 uv=corners[vertex%6];
  vMirror=step(mirror,0.);
  vHeads=sources(t);
  vPhoto=-1;
  if(index<0){
    ${PACKAGE_VS}
  }else if(index<blocks){
    int id=index/6, part=index%6;
    float side=id%2==0?-1.:1.;
    float row=float((id/2)%8), col=float(id/16+5);
    vec2 cell=vec2((row+1.)*side,col+1.);
    float a=hash(cell),b=hash(cell+133.),c=hash(cell-7.9);
    float x=side*(11.21+row*6.93+2.4*(b-.5));
    float z=col*7.5-18.+(c-.5)*3.7;
    // Leave the turning copper traces clear. The innermost row starts
    // just beyond the last processors, both facing the same water.
    if(row==0. && z<57.){gl_Position=vec4(2,2,2,1);return;}
    if(row==0.){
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
    float wake=.164+.049*smoothstep(7.,78.,z)+.013*c;
    build=smoothstep(wake,wake+.118+.021*b,t);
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
    build=smoothstep(.188+.011*float(id),.304+.011*float(id),t);
    if(build<.001){gl_Position=vec4(2,2,2,1);return;}
    float a=2.*PI/${facets}.,theta=(panel+.5)*a;
    vec2 dir=vec2(cos(theta),sin(theta));
    vec2 unit=rot(a*.5*uv.x)*dir;
    float y=face==0?.5+.5*uv.y:face==1?1.:0.;
    float len=r*(1.-y*slope)*(face==0?1.:uv.y*.5+.5);
    vec2 plane=drum.xz+len*unit;
    plane.x-=sign(drum.x)*(base+y*h)*build*.122;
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
    int bundle=(index-wires)/${3*segments+4};
    int strand=(index-wires)%${3*segments+4};
    float height=span[bundle].x, z=span[bundle].y, skew=span[bundle].z;
    float material=10.,x,y;
    build=smoothstep(.205,.296,t);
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
      float width=.049-.012*cable;
      size=vec3(dx+.015,width,width);
    }else{
      x=strand<${3*segments+2}?-13.:13.;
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
  }else if(index>=lanterns){
    // Small pairs of lanterns stay high along the banks, leaving
    // the centre of the canal open all the way to the floodgate.
    int lamp=(index-lanterns)/${lampParts}, part=(index-lanterns)%${lampParts};
    int bundle=lamp/4;
    vec3 wire=span[bundle];
    if(wire.y<uEye.z-2. || t<.235){gl_Position=vec4(2,2,2,1);return;}
    float side=lamp%2==0?-1.:1., row=float((lamp%4)/2);
    float seed=hash(vec2(float(lamp),16.2));
    float x=side*(3.03+.86*row+.12*seed);
    float height=copperLine(x,wire.x,0.,wire.z);
    float cord=.2+.39*seed;
    float radius=.152+.069*seed+.022*row;
    float h=radius*(2.64+.61*seed);
    build=smoothstep(.205,.296,t);
    float unfurl=smoothstep(.235,.293,t);
    float swing=.047*sin(12.*t+1.7*x+seed);
    float down, material;
    vec2 radial;
    if(part<${2*ribs}){
      // A spun brass collar and foot support the pleated shade.
      const vec2 profile[7]=vec2[7](
        vec2(.0,.0),vec2(.54,.017),vec2(.57,.109),vec2(1.,.294),
        vec2(.977,.703),vec2(.53,.912),vec2(.0,1.)
      );
      int i=(part%2)*3+face+int(uv.y>0.);
      float u=(float(part/2)+.5+.5*uv.x)/${ribs}.;
      float a=2.*PI*u+seed;
      vec2 axis=vec2(cos(a),sin(a));
      radial=axis*profile[i].x*radius;
      down=cord+h*profile[i].y;
      vWall=vec2(u,profile[i].y);
      material=21.;
    }else{
      // Narrow silk tassel and suspension thread, seen edge-on or below.
      float along=uv.y*.5+.5;
      down=face==0?cord*along:cord+h+.12*(float(face-1)+along*(face==1?1.:2.75));
      float r=face==0?.018:face==1?.022:.025+.04*along;
      radial=normalize(vec2(uEye.z-wire.y,x-uEye.x))*uv.x*r;
      vWall=vec2(uv.x,along);
      material=22.;
    }
    vNormal=vec3(0,0,-1);
    vPoint=vec3(x+unfurl*(radial.x+swing*down),(height-unfurl*down)*build,wire.y+unfurl*radial.y);
    vSize=vec3(1.,1.,unfurl);
    vId=vec4(seed,side,row,material);
    vFace=float(face);
    gl_Position=project(vPoint*vec3(1.,mirror,1.));
    return;
  }else{
    // Unequal recesses between the bridge piers. The walkway,
    // overhanging lintels and small figures have independent parallax.
    int block=(index-lane)/${shopParts},part=(index-lane)%${shopParts};
    // The first bays have a rising processor for an upper storey.
    if(part==9 && block<${2*(BAYS-1)}){gl_Position=vec4(2,2,2,1);return;}
    if(part==(upperStorey(block)?9:1))vPhoto=prints[block];
    float side=block%2==0?-1.:1.;
    float n=float(block/2);
    float a=hash(vec2(n,side*19.)),b=hash(vec2(19.*side,n+17.));
    float height=shopHeight(n,side), inlet=5.79+.87*b;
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
      // Rake the lit upper bays towards the viewer so the peaks
      // are legible for a few metres before we pass beneath them.
      x+=2.3; y=height+3.17;
      size=vec3(4.32,5.25,4.86-1.1*a);
      taper=-.49*b;
      if(vPhoto>=0){
        yaw=side*.39;
        x-=.71;
        z+=.76;
        taper=-.094*b;
      }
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
    float wake=.192+.0045*n+.006*a;
    build=smoothstep(wake,wake+.092,t);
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
  if(index>=0 && index<blocks){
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
flat in int vPhoto;
uniform sampler2D uPrints;
uniform float uAspects[12];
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
const vec3 ink=vec3(.014,.012,.039);
const vec3 slate=vec3(.204,.221,.36);
const vec3 orange=vec3(1.,.245,.169);
const vec3 windowLight=vec3(1.,.416,.246);
const vec3 snow=vec3(.616,.782,1.);
${PACKAGE_FS}
// Brightest through the thin centre of the paper. The pressed ribs,
// lacquered collars and seam fall into silhouette at grazing angles.
vec3 lantern(vec3 view,vec2 px){
  if(vId.w==22.){
    if(vFace==0.)return ink+slate*.19;
    if(vFace==1.)return windowLight*.71;
    return mix(rose*.48,orange,.42*step(.0,vWall.x))*(1.-.39*vWall.y);
  }
  float y=vWall.y;
  float a=2.*PI*vWall.x+vId.x;
  float face=sat(dot(vec2(cos(a),sin(a)),view.xz));
  float centre=exp(-sq((y-.46)*4.6))*(.17+.83*face);
  vec3 fire=mix(vec3(.86,.033,.01),vec3(1.,.14,.017),vId.x);
  vec3 paper=fire*(.54+.48*face)+vec3(.67,.61,.176)*centre;
  float wire=slats(12.*y,.089,12.*px.y);
  float seam=slats(vWall.x*6.,.023,px.x*6.);
  paper*=1.-.42*wire-.38*seam;
  float cap=min(y,1.-y);
  float trim=edgeLight(cap-.067,.012,px.y);
  vec3 brass=ink+fire*(.088+.36*face*trim)+windowLight*.83*trim;
  if(y>.943)brass+=windowLight*.8;
  return mix(brass,paper,smoothstep(.085,.108,cap));
}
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

// Stray light projects enlarged pieces of the contact sheet onto the
// buildings. The walls and the water's virtual city see the same emulsion.
vec3 projection(vec3 wall,int id,vec2 px){
  // Register the projected image to the finished wall, from the top of
  // the awning to the cornice. The roof reveals it without stretching it.
  vec2 frame=vId.w==23.?vId.yz:vec2(0.,vSize.y);
  float height=max(frame.y-frame.x,.1);
  vec2 p=vec2(vWall.x/vSize.x,(vWall.y-frame.x)/height)-.5;
  float side=sign(vPoint.x);
  p*=vec2(-side,-1.);
  // Crop to the bay and leave room inside each cell for its mip filter.
  float aspect=vSize.x/height/max(.01,uAspects[id]);
  vec2 crop=.91*min(vec2(1.),vec2(aspect,1./aspect));
  vec2 film=.5+clamp(p,-.5,.5)*crop;
  vec2 cell=vec2(id%4,id/4);
  float lod=clamp(log2(max(px.x,px.y)*50.),.25,4.);
  vec4 print=textureLod(uPrints,(cell+film)/vec2(4,3),lod);
  float tone=smoothstep(.145,.81,dot(print.rgb,vec3(.28,.61,.11)));
  vec3 tint=side<0.?vec3(.223,.747,1.):vec3(1.,.293,.283);
  float band=slats(vWall.y*6.4,.37,px.y*6.4);
  float mullion=slats(vWall.x*.7,.014,px.x*.7);
  vec3 beam=tint*(.046+.78*tone)+vec3(.254,.286,.334)*tone*tone;
  beam*=(.79+.21*band)*(1.-.59*mullion);
  // Off-centre circles of light spill over the mouldings. Dark film
  // perforations pass through the wash at the edge of the image.
  float radius=length(p-vec2(-.034,.035));
  float circle=1.-smoothstep(.404,.685,radius);
  float aa=max(px.x,px.y)/height;
  float rim=edgeLight(radius-.445,.003,aa);
  float slots=slats(11.*p.y,.278,11.*aa)*edgeLight(abs(p.x)-.435,.022,aa);
  vec3 plate=wall*.16+beam*(1.-.82*slots)+tint*.29*rim;
  return mix(wall,plate,print.a*.98*circle*(1.-smoothstep(.46,.5,abs(p.y))));
}
vec3 quay(vec3 id,vec2 edge,vec2 px){
  float type=vId.w;
  vec2 uv=vWall/vSize.xy;
  vec3 lamp=id.x>.32?orange:snow*.52;
  vec3 strip=(vPoint.x<0.?vec3(.08,.78,1.):vec3(1.,.231,.182))*.57;
  if(type==16.)return passerby(uv,id.x,id.y);
  if(type==14.&&vFace==1.)return doorway(id,edge,px);
  if(type==13.&&vFace==1.){
    // Short spans of luminous glass set in the kerb. Fasteners
    // break up the slivers reflected in the water.
    float cut=smoothstep(.09,.41,edge.x);
    float seam=edgeLight(vWall.y-.351,.047,px.y);
    float teeth=slats(vWall.x*1.34,.054,px.x*1.34);
    return ink+strip*(cut*(.91*seam+.13*exp(-8.*edge.y))*(1.-.8*teeth));
  }
  if(type==13.&&vFace==2.&&vNormal.y>0.){
    float reach=abs(vPoint.x)-3.87;
    float beam=abs((uv.y-.5)*6.43-.51*reach+.72-id.y);
    float cut=step(beam,.68+.33*reach);
    float joint=slats(vWall.y*.61,.034,px.y*.61);
    float shadow=step(beam,.097)*step(.14,reach);
    float edgeGlow=.39*exp(-2.41*reach)+.59*edgeLight(reach-.13,.023,px.x);
    return (slate*(.48+.26*step(reach,.45))+strip*edgeGlow+
      lamp*(.17+.16*reach)*cut*step(.18,id.x))*(1.-.52*joint)*(1.-.81*shadow);
  }
  if(type==15.){
    float front=step(.6,abs(vNormal.x));
    float light=step(0.,vNormal.y);
    float cut=step(.54,uv.y+.29*uv.x);
    float rim=edgeLight(edge.y-.076,.029,px.y)*front;
    return ink+slate*(.088+.66*light)*(.42+.48*cut)+lamp*.14*(1.-light)*(1.-front)
      +strip*(.67*rim+.26*(1.-light)*exp(-edge.x*2.6));
  }
  if(type==17.&&vFace==1.){
    float litPatch=step(.17,edge.x)*step(.047,edge.y);
    float stencils=slats(vWall.x*(.61+id.x*1.7),.13,px.x*1.42);
    return ink+lamp*(.388+.58*id.x)*litPatch*(1.-.51*stencils)*step(.46,id.y);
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
  if(type>=23.){
    col=packageFace(edge,px,lit);
    if(vPhoto>=0 && vFace==1.){
      float expose=smoothstep(.46,.88,vSize.z)*smoothstep(.0,.72,up);
      col=mix(col,projection(col,vPhoto,px),expose);
    }
  }else if(type>=21.){
    col=.57*lantern(view,px);
    o=vec4(streetAir(col,vPoint,view,z),vMirror);
    return;
  }else if(type>12.){
    col=quay(id,edge,px);
    if(vPhoto>=0 && vFace==1.)col=projection(col,vPhoto,px);
  }else if(type==12.){
    if(vFace==0.)col=.64*placard(id.x,edge,px);
    else col+=orange*.3*edgeLight(edge.x-.043,.034,px.x);
  }else if(type==11.){
    col=windowLight*(.69+smoothstep(.02,.09,edge.x));
  }else if(type==10.){
    col+=slate*.17;
  }else if(type==7.&&vFace<1.5){
    float windows=slats(vWall.x*1.75,.377,px.x*1.75)*edgeLight(up-.47,.186,px.y);
    float doors=slats(vWall.x*.51,.04,px.x*.51);
    col+=slate*(.29+.52*step(.41,vWall.y))*(1.-doors);
    col+=windowLight*windows*.52;
    col+=orange*.46*edgeLight(up-.826,.039,px.y);
  }else if(type==6.||type==7.){
    float girder=slats((vWall.x+.45*vWall.y)*.49,.051,(px.x+.45*px.y)*.49);
    col+=slate*shutter*(.246-.14*girder);
    col+=snow*.21*edgeLight(up-.11,.035,px.y);
    col+=orange*.51*slats(vWall.x*.28,.073,px.x*.28)*edgeLight(vWall.y-.083,.048,px.y);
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
  }
  // Carry the light on the pins onto the walls as the two sources
  // lift away. Avoid a second hotspot in the water below them.
  if(type<10. || type>=23.){
    vec4 d=(q.xyxy-vHeads)*vec4(10.,4.,10.,4.);
    float power=type<10.?.16:.24*(1.-vMirror)*smoothstep(.122,.193,t);
    col+=(ice*exp(-dot(d.xy,d.xy))+rose*exp(-dot(d.zw,d.zw)))*power*lit;
  }
  float rim=min(edge.x/px.x,edge.y/px.y);
  float contour=1.-smoothstep(.28,1.49,rim);
  if(type!=10.&&type!=11.&&type!=16.){
    col=mix(col,ink,.74*contour);
    float backlight=smoothstep(2.,12.,vPoint.y)*storm();
    col+=snow*backlight*(.137*lit+.26*exp(-edge.x*5.));
  }
  // Keep the polished roofs crisp in plan view. As the camera levels
  // the same air that veils the far towers reaches the first street.
  float sky=smoothstep(.156,.303,t);
  col=mix(col,streetAir(col,vPoint,view,z),sky);
  // Reserve 1 for reflections, 0 for solid surfaces. The narrow range
  // in between is local coverage while a footprint is still flush.
  float solid=type>=23.?smoothstep(.075,.125,t):smoothstep(.0,.062,vSize.z);
  o=vec4(col,vMirror>.5?1.:.5*(1.-solid));
}
`;
