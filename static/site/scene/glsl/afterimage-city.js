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
const vec3 ice=vec3(.025,.865,1.);
const vec3 rose=vec3(1.,.043,.42);
const vec3 violet=vec3(.436,.21,1.);
const vec3 coal=vec3(.008,.009,.043);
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
// Integrate the river fog along the line of sight. Sample the suspended
// drizzle near the middle of the visible column, so it slips between the
// towers with parallax. The same column runs up from the virtual camera
// below the water for both the cars and their reflections.
vec3 streetAir(vec3 surface,vec3 wall,vec3 view,float distanceToEye){
  float path=distanceToEye;
  float sampleZ=19.*(1.-exp(-.031*path));
  vec3 air=wall+view*(path-sampleZ);
  float drift=t*5.+uTime*.051;
  vec2 deck=vec2(air.x+.57*air.z,air.y-.041*air.x);
  vec2 p=deck*vec2(.113,.44)-vec2(drift,.14*drift);
  float curl=value(p*.53+19.);
  float falling=value(vec2(.328*air.x+.133*air.z-.059*air.y,.157*air.z)+.45*curl);
  float wisp=.53*value(p+2.1*curl)+.27*value(p*2.38-.51*drift)+.2*curl;
  // A cyan cloud deck above the brighter magenta canal vapour. Leave
  // the near towers almost black so the far side reads in silhouette.
  float low=exp(-.28*abs(air.y-.8+1.7*(curl-.5)));
  float distanceFog=1.-exp(-path*(.022+.014*low));
  float sky=smoothstep(.08,.56,-view.y);
  float mist=smoothstep(.195,.817,wisp);
  float tint=smoothstep(-.51,.57,-view.x+.34*curl-.28);
  vec3 river=mix(vec3(.041,.309,.456),vec3(.39,.089,.37),tint);
  vec3 night=mix(vec3(.07,.168,.36),vec3(.223,.131,.37),tint);
  vec3 light=mix(night,river,.78*low);
  float above=storm();
  // Shafts shear through gaps between roofs. The second, narrow band
  // is the hard edge of a cloud illuminated from behind.
  float slot=falling+.23*curl;
  float shaft=smoothstep(.4,.86,slot)+.38*smoothstep(.775,.809,slot);
  float skyLight=(.194+.52*sky+.395*above)*(.29+.62*mist+.4*shaft);
  light+=mix(vec3(.26,.64,1.),vec3(.57,.48,.94),tint)*skyLight;
  light*=.66+.58*mist;
  float density=sat(distanceFog*(.78+.32*mist)+.15*low*mist*smoothstep(2.,17.,path));
  return mix(surface,light,density);
}
`;

// Depth fog has settled by the last two blocks. Spend the rest of the
// geometry on the four rotundas, cantilevered signs and suspended cables
// the viewer actually flies past.
const blocks=2*8*28*6, stations=2*16;
const facets=20, levels=8, towers=4*levels*facets;
const signs=4*6, segments=16, cables=3*(3*segments+8);
export const CITY_COUNT=blocks+stations+towers+signs+cables;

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
const vec4 drums[4]=vec4[4](
  vec4(-10.1,11.7,27.4,4.3),vec4(10.45,15.6,53.4,4.55),
  vec4(-10.3,17.9,74.6,4.7),vec4(11.7,34.7,102.,5.45)
);
float copperLine(float x,float h,float cable,float skew){
  return h+skew*x+2.13*x*x/100.+cable*(.21+.31*x*x/100.);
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
    float x=side*(9.55+row*7.33+2.75*(b-.5));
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
    if(row==0.)h*=.49+.71*b;
    if(row==1. && b>.71)h+=13.;
    float w=3.6+2.45*b,d=3.2+3.6*c,base=0.;
    float cap=.48+4.8*a*b;
    yaw=(hash(cell+26.)-.5)*.57;
    size=vec3(w,h,d);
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
      x-=side*(w*.5+.15);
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
    float z=board==0?35.1:board==1?47.:board==2?59.:76.;
    float y=5.38+.73*float(board%3),x=signX*5.92;
    yaw=-signX*.32;
    size=vec3(1.78,4.93,.254);
    float material=12.;
    if(part>0){
      float top=part%2==0?1.:-1.;
      material=10.;
      if(part<=2){
        y+=2.29*top;
        x+=2.45*signX;z+=.44;
        yaw=0.;size=vec3(6.42,.16,.23);
      }else if(part<=4){
        y+=2.53*top;size=vec3(1.94,.17,.4);
      }else{
        x+=signX*.96;z+=.14;size=vec3(.16,5.22,.31);
      }
    }
    build=smoothstep(.214,.336,t);
    size.y*=build;
    origin=vec3(x,y*build,z);
    vId=vec4(float(board),.5,.72,material);
  }else{
    // Three hanging bundles give silhouette and parallax above the
    // avenue. Amber sodium lamps sit below the lowermost cable.
    int bundle=(index-wires)/${3*segments+8};
    int strand=(index-wires)%${3*segments+8};
    float height=bundle==0?11.43:10.66;
    float z=bundle==0?31.8:bundle==1?51.3:76.5;
    float skew=bundle==1?-.123:.077;
    float material=10.,x,y;
    build=smoothstep(.209,.325,t);
    if(strand<${3*segments}){
      float cable=float(strand/${segments}),i=float(strand%${segments});
      float dx=26./${segments}.;
      x=(i+.5)*dx-13.;
      float a=copperLine(x-.5*dx,height,cable,skew);
      float b=copperLine(x+.5*dx,height,cable,skew);
      y=.5*(a+b);lean=(b-a)*build/dx;
      z+=.16*cable;
      float width=.084-.023*cable;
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
// Emblems on the sign blades use the same aperture and film marks
// as the later exposure. Their shapes are in the plane of the sign.
vec3 placard(float board,vec2 edge,vec2 px){
  vec2 p=vWall-.5*vSize.xy;
  float aa=max(px.x,px.y);
  vec3 lamp=board==0.?vec3(.28,.94,1.):board==1.?vec3(1.,.26,.117):
            board==2.?vec3(1.,.75,.38):vec3(1.,.16,.49);
  vec2 eye=p-vec2(0.,1.37);
  float d=length(eye);
  float r=atan(eye.y,eye.x+.00001)+.076*t;
  float a=mod(r,PI/3.)-.52;
  float hub=edgeLight(d-.538,.039,aa);
  float iris=step(d,.465)*(1.-step(d,.176))*smoothstep(.05,.05+aa,abs(a*d+.31*d-.11));
  float shutters=hub+iris;
  // Alternate pierced diaphragms with a rising disk cut by negative space.
  if(board==1. || board==2.){
    float slash=abs(abs(eye.x)-eye.y*.88-.12);
    shutters=hub+step(d,.48)*smoothstep(.058,.058+aa,slash)*step(-.34,eye.y);
    shutters*=mix(1.,slats(eye.y*9.,.26,aa*9.),step(eye.y,-.032));
  }
  float rail=edgeLight(min(edge.x,edge.y)-.096,.025,aa);
  float gates=slats(vWall.y*5.3,.29,5.3*px.y)*edgeLight(edge.x-.187,.034,px.x);
  float gap=slats(p.y*2.5,.31,2.5*px.y)*edgeLight(p.x,.47,px.x);
  vec2 stripe=vec2(p.x,p.y-.48);
  float tooth=edgeLight(mod(stripe.y-.42*abs(p.x)+.86,.66)-.33,.092,aa);
  float arrow=tooth*step(abs(p.x),.46)*step(-1.51,p.y)*step(p.y,.41);
  float label=slats(p.x*6.2,.32,6.2*px.x)*edgeLight(p.y+1.938,.139,px.y)*step(abs(p.x),.5);
  float sweep=exp(-sq((mod(vWall.y+t*14.+1.2*board,6.)-3.)/.45));
  float print=(board==2.?gap*step(abs(p.y+.55),1.):arrow)+label;
  float glow=rail+.63*gates+shutters+print*(.78+.35*sweep);
  vec3 dark=vec3(.014,.011,.035);
  if(board==1.){
    float mask=smoothstep(.154,.154+aa,min(edge.x,edge.y));
    float bands=slats(vWall.y*8.8,.39,px.y*8.8);
    glow=mix(glow,.66+.081*bands+.16*sweep-.76*glow,mask);
  }
  // Top-clipped negative stock with fasteners and hard skyline shadows.
  glow*=.79+.21*step(.38,p.x*.47+vWall.y*.31);
  glow*=smoothstep(.023,.023+aa,length(edge-.095));
  return dark+lamp*(.065+.23*exp(-abs(d-.39)*4.)+glow);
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
  vec3 tint=mix(vec3(.025,.72,1.),vec3(.99,.088,.52),.5+.5*side);
  vec3 neon=mix(tint,vec3(.5,.31,1.),.8*step(.69,id.x));
  if(id.z<.12)neon=vec3(1.,.49,.23);
  float litSide=max(0.,dot(vNormal,vec3(-side*.91,.37,.17)));
  float fresnel=sq(1.-sat(dot(view,vNormal)));
  float up=vSize.y-vWall.y;
  float bounce=exp(-vPoint.y*.38);
  vec3 col=vec3(.006,.008,.022)+tint*(.008+.054*litSide+.031*bounce);
  col+=(tint+.07)*(.097*litSide+.033)*exp(-edge.x*3.2);
  float light=0.;
  if(vId.w==2.){
    float beacon=exp(-up*5.)*(.67+.33*sin(uTime*3.2+id.z*12.));
    col+=neon*.21+vec3(1.,.19,.21)*beacon*2.;
  }else if(vId.w==12.){
    if(vFace==0.)col=placard(id.x,edge,px);
    else col=mix(col,tint*.37,edgeLight(edge.x-.043,.023,px.x));
  }else if(vId.w==11.){
    col=vec3(1.,.48,.12)*(.63+smoothstep(.02,.09,edge.x));
  }else if(vId.w==10.){
    col=vec3(.006,.009,.024)+.019*neon*litSide;
    if(vSize.x>2.)col+=.12*tint*edgeLight(edge.y,.014,px.y);
    else if(vSize.y<.1){
      // Current travels along the catenaries, underlighting individual
      // strands before a charged pulse leaps to the next railway.
      float phase=vPoint.x*.069+vPoint.z*.035+t*24.;
      float arc=abs(fract(phase)-.5);
      float surge=exp(-arc*26.)*(.78+1.77*storm());
      col+=(vec3(.34,.54,.93)+tint*.44)*surge;
    }
  }else if(vId.w==9.){
    // Faceted decks, service trusses and the rings of reflected light.
    float stripe=slats(vWall.x*6.4,.34,px.x*6.4);
    float face=step(vFace,1.);
    float brace=edgeLight(abs(vWall.x/vSize.x-.5)-.5*vWall.y/vSize.y,.052,
                         px.x/vSize.x+px.y/vSize.y);
    float band=edgeLight(up-.08,.048,px.y)+.67*edgeLight(vWall.y-.07,.024,px.y);
    neon=mix(tint,vec3(1.,.46,.24),step(.64,id.y));
    col=vec3(.013,.012,.035)+neon*(.028+.046*stripe+.08*litSide);
    col+=face*neon*((.09+.29*stripe)*brace+.55*band);
    col+=.15*tint*edgeLight(up,.053,px.y);
  }else if(vId.w==8.){
    float s=dot(vNormal,normalize(vec3(-side,.17,.73)));
    float cell=hash(vec2(floor(vWall.y*2.1),id.x));
    float shaft=slats(vWall.x*3.,.32,px.x*3.)*slats(vWall.y*2.1,.35,px.y*2.1);
    float sheen=.092*step(.0,s)+.072*step(.64,s)+.19*step(.97,s);
    col=vec3(.008,.014,.043)+tint*(.039+sheen);
    col*=.68+.32*step(.08,edge.x);
    // Ceramic cladding masks a few glass bays. Standing ribs, vents
    // and the oblique cut of the overhanging deck break up each drum.
    float rib=slats(vWall.x*3.,.048,px.x*3.);
    float canopy=step(.49,fract(vWall.y*.212+vWall.x*.061));
    float fins=slats(vWall.y*12.6,.23,px.y*12.6);
    shaft*=1.-.96*rib;
    float blind=step(.75,hash(vec2(floor(vWall.x*3.),id.x*89.)));
    col+=shaft*(tint+.26)*(.055+.67*step(.74,cell))*(.46+.54*canopy)*(1.-blind*(.94-.51*fins));
    col+=.28*tint*edgeLight(edge.x-.046,.016,px.x);
    col+=.26*(tint+.42)*slats(vWall.y*.77,.018,px.y*.77);
  }else if(vId.w>=6.){
    vec3 train=mix(vec3(.26,.7,1.),vec3(1.,.28,.55),id.x);
    neon=train;
    if(vId.w==7. && vFace<1.5){
      float windows=slats(vWall.x*2.17,.34,px.x*2.17)*edgeLight(up-.47,.18,px.y);
      windows*=smoothstep(.13,.36,edge.x);
      vec2 uv=vWall/vSize.xy;
      float bay=fract(uv.x*4.);
      float seam=edgeLight(bay-.5,.032,px.x*4./vSize.x);
      float topTrim=edgeLight(up-.16,.013,px.y);
      vec3 brass=mix(vec3(1.,.39,.18),vec3(.83,.82,.51),step(.4,id.x));
      col+=train*(.15+.11*step(.63,uv.y))*(1.-seam)+brass*topTrim;
      // Angled reflections slide down the doors of passing carriages.
      float glare=step(.66,fract(uv.x-.083*uv.y+1.74*t));
      float shade=.51+.41*hash(vec2(floor(vWall.x*2.17),id.x));
      col+=windows*vec3(.88,.82,.64)*shade*(.84+.4*glare);
      light=.65*edgeLight(up-.82,.031,px.y)+.32*edgeLight(up-.92,.017,px.y);
      col+=brass*edgeLight(edge.x-.1,.017,px.x);
    }else{
      float crossTie=slats(vWall.x*1.48,.033,px.x*1.48);
      col+=train*(.04+.06*crossTie+.035*sin(vWall.y*18.));
      float marker=slats(vWall.x*.59,.141,px.x*.59);
      light=.61*edgeLight(edge.y,.023,px.y)+marker*.65*edgeLight(vWall.y-.16,.048,px.y);
      if(vSize.x<3.)light=.43*edgeLight(edge.x,.034,px.x);
      else{
        float f=fract((vWall.x+.52*vWall.y)*.84);
        float girder=edgeLight(f-.5,.034,px.x+.52*px.y);
        col*=1.-.61*girder;
        float surge=exp(-7.7*abs(fract(vPoint.x*.061-t*19.)-.5));
        col+=(train+.31)*surge*edgeLight(vWall.y-.049,.026,px.y);
      }
    }
  }else if(vFace>1.5){
    vec2 uv=vWall/vSize.xy;
    float seams=slats(vWall.x*1.35,.46,px.x*1.35)*slats(vWall.y*1.41,.46,px.y*1.41);
    col+=tint*((.023+.083*id.z)*seams+.08*abs(uv.x-.5));
    light=.34*edgeLight(min(edge.x,edge.y),.038,max(px.x,px.y));
  }else if(vId.w==4.){
    // Service floors catch the street's wet edge light.
    float bay=slats(vWall.x*3.1,.33,px.x*3.1);
    light=.13*bay+.76*edgeLight(up,.04,px.y)+.4*edgeLight(vWall.y,.022,px.y);
  }else{
    // Obsidian curtain wall. A few towers use tall vertical panes,
    // others have ribbons of offices separated by dark service floors.
    float spines=step(.62,id.z);
    vec2 scale=mix(vec2(2.7+floor(id.z*3.),1.75+floor(2.*id.y)),vec2(4.5,1.24),spines);
    vec2 grid=vWall*scale;
    vec2 rc=floor(grid);
    float run=hash(vec2(rc.y,id.y));
    float tenant=hash(rc+id.x*97.);
    vec2 footprint=px*scale;
    float windows=slats(grid.x,mix(.403,.225,spines),footprint.x)
      *slats(grid.y,mix(.182,.384,spines),footprint.y);
    float bars=windows*smoothstep(.09,.23,edge.x)*smoothstep(.03,.27,edge.y);
    float lit=smoothstep(.589,.91,tenant+.34*run+.21*id.y-.18)*step(.12,run);
    lit=mix(lit,.21,smoothstep(.55,1.5,max(footprint.x,footprint.y)));
    vec3 office=mix(neon,vec3(.38,.64,.93),step(.45,run));
    if(tenant>.955 && id.y>.48)office=vec3(1.,.61,.34);
    // Hard facets and larger areas of interrupted light let towers read
    // against one another even under the narrow pools of street glow.
    float shadow=.32+.34*step(.4,litSide)+.36*step(.9,litSide);
    float split=step(.37,vWall.y/vSize.y-.33*vWall.x/vSize.x);
    col+=tint*(.12*split+.045)*step(.8,litSide)*step(.43,id.x);
    if(vId.w==0. && id.y>.54){
      float bay=slats(grid.y*.14,.13,.14*footprint.y);
      vec3 sodium=mix(tint,vec3(1.,.52,.23),step(.72,id.y));
      col+=sodium*(.064+.34*bars)*bay;
    }
    // Vary how much of a block has power, from unlit service floors to
    // bands of flooded offices. Skylight falls in long, slanted cuts.
    float vane=slats(grid.x*.5,.048,footprint.x*.5);
    float pitch=slats(grid.y*4.,.121,footprint.y*4.);
    float darkBay=step(.63,hash(vec2(floor(rc.x*.23),id.x*53.)));
    float occlusion=step(.56,fract(grid.y*.079+grid.x*.011+.82*id.z));
    float blind=1.-darkBay*(.92-.66*pitch);
    col+=office*bars*(.018+lit*(.45+.36*run)*shadow)*blind*(.62+.38*occlusion);
    col*=1.-.62*vane*step(.41,id.y);
    // Narrow images of neighboring towers run down the glass. Their
    // parallax follows the actual view vector and yaw of this wall.
    vec3 refl=reflect(-view,vNormal);
    float stripe=abs(fract(refl.z*3.1+refl.x*.71+.084*refl.y+id.y)-.5);
    float highlight=(.34+1.12*fresnel)*(.15+bars*.85);
    col+=highlight*(tint+.09)*(.046+.28*exp(-stripe*18.));
    vec2 pane=vWall/vSize.xy;
    float gleam=fract(refl.y*.81+id.x*.71+pane.x*.087);
    float cut=step(.733,gleam)-step(.887,gleam);
    col+=vec3(.117,.24,.38)*cut*bars*(.11+.84*litSide);
    vec4 d=(q.xyxy-vHeads)*vec4(10.,4.,10.,4.);
    vec3 reflected=ice*exp(-dot(d.xy,d.xy))+rose*exp(-dot(d.zw,d.zw));
    col+=reflected*(.097+.59*bars)*(.27+.73*litSide);
    // Recessed light rails, intermittent vertical piers, crown lights.
    float rail=abs(vWall.x-(.24+.62*id.z));
    float line=edgeLight(rail,.028,px.x)+.16*exp(-rail*6.);
    light+=line*step(.4,id.x)*(.52+.46*litSide);
    light+=.62*edgeLight(up,.042,px.y)*step(.29,id.y);
    light+=.26*slats(vWall.x*.55,.016,px.x*.55)*spines;
    if(vId.w==3. && litSide>.6){
      vec2 panel=vWall/vSize.xy;
      vec2 b=abs(panel-.5)-vec2(.335,.375);
      float signEdge=max(b.x,b.y);
      vec2 st=vec2(vWall.x*8.,vWall.y*7.-t*34.-uTime*.4);
      float code=step(.53,hash(floor(st)+id.xy))*slats(st.y,.31,px.y*7.);
      float scan=.45+.32*sin(panel.y*9.+id.x*4.-t*28.);
      float glyph=(.08+.58*code)*scan;
      col=mix(col,neon*glyph+vec3(.013,.007,.047),1.-smoothstep(-.002,.005,signEdge));
      light+=.31*exp(-abs(signEdge)*64.);
    }
  }
  col+=neon*light*(.51+.57*id.z);
  // The film has a few broad ink values. Deepen unlit planes and let
  // the wet, sloping crowns catch a sharp sliver of blue from the storm.
  float rim=min(edge.x/px.x,edge.y/px.y);
  float outline=1.-smoothstep(.13,1.18,rim);
  float backlight=smoothstep(2.,15.,vPoint.y)*storm();
  float wet=edgeLight(edge.x-.036,.012,px.x)+edgeLight(up-.032,.012,px.y);
  float inShadow=.18+.4*step(.4,litSide)+.42*step(.85,litSide);
  if(vId.w<10. && vId.w!=2.){
    col*=.56+.12*inShadow+.32*smoothstep(.25,.89,max(col.r,max(col.g,col.b)));
    col*=1.-outline*.69;
    col+=mix(tint,vec3(.51,.78,1.),.57)*wet*(.012+.065*inShadow+.29*backlight);
    col+=vec3(.142,.26,.46)*backlight*(.21*litSide+.31*fresnel+.39*exp(-edge.x*5.));
  }
  col=streetAir(col,vPoint,view,z);
  o=vec4(col*smoothstep(.0,.019,vSize.z),vMirror);
}
`;
