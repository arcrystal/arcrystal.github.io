// The two rows nearest the water are physical packages from the moment
// the copper is etched. Each lid, contact and wall has the same footprint
// throughout the shot. The substrate and the reflection remain at y = 0.
export const BAYS=7;
const PARTS=9;
export const PACKAGES=BAYS*4*PARTS;
export const PACKAGE_VS=/* glsl */`
    int site=gl_InstanceID/${PARTS},part=gl_InstanceID%${PARTS};
    float side=site%2==0?-1.:1.;
    bool outer=site>=${2*BAYS};
    int bay=site/2%${BAYS};
    // Two circular stations replace the outer pads behind the screens.
    if(outer && ((side<0. && (bay==2 || bay==3)) || (side>0. && bay==6))){
      gl_Position=vec4(2,2,2,1);return;
    }
    float row=float(bay);
    float seed=hash(vec2(float(site),.43));
    float profile=hash(vec2(float(site),9.5));
    float m=min(1.,uPixels.x/uPixels.y);
    // The first pair straddles the two terminals. Keep its inner face
    // in shot on narrow screens, then fan out to the full-width street.
    float spread=smoothstep(0.,3.37,row);
    float width=outer?4.05+1.19*seed:3.84+.41*seed;
    width*=mix(.59+.41*m,1.,spread);
    float x=outer?12.42+1.24*seed:mix(2.12+4.39*m,7.98+.36*seed,spread);
    float z=(outer?11.48:15.57)+row*6.43+side*(outer?.21:.52);
    float lengthZ=outer?3.62+1.24*profile:4.05+.64*profile;
    // Lead the moving viewpoint by roughly one block. Each successive
    // bank rises as the current reaches it. A little asymmetry gives
    // clear silhouettes without disturbing the line down the canal.
    float start=(outer?.15:.166)+.013*row+.009*profile+.003*side;
    float lift=smoothstep(start,start+.118+.009*seed,t);
    float crown=smoothstep(start+.032,start+.143,t);
    float plate=smoothstep(.069,.122,t);
    float height=outer?9.3+8.1*seed:mix(5.5+2.9*seed,9.3+2.8*seed,smoothstep(0.,1.,row));
    // Each stage clears the next while the storeys stay registered
    // to the copper at the foot of the building.
    float top=.21*plate+height*lift;
    float setback=.057*plate+(.49+seed*(outer?3.9:1.84))*crown;
    vec2 shoulder=vec2(width,lengthZ)*vec2(.53+.23*profile,.68);
    float thickness=.091*plate+.27*lift;
    float y=0.,kind=23.,sill=0.;
    build=lift;
    if(!outer && bay>0){
      int block=site-2;
      // The broad faces over the first few shopfronts become projection
      // screens. Their film is held back until the walls have unrolled.
      bool screen=upperStorey(block) && prints[block]>=0;
      yaw=side*(screen?.293:.044);
      if(part==0 && screen){
        vPhoto=prints[block];
        sill=shopHeight(row-1.,side)+.68;
      }
    }
    if(part==2 || part==8){
      vec2 shift=rot(side*yaw)*vec2((.5-profile)*.77,.39*seed)*crown;
      x+=shift.x;z+=shift.y;
    }
    if(part==0){
      size=vec3(width,top,lengthZ);
      y=.5*top;
    }else if(part==1){
      // The metal package lid becomes a deep, overhanging cornice.
      size=vec3(width+.18,thickness,lengthZ+.18);
      y=top+.5*thickness;
      kind=24.;
    }else if(part==2){
      size=vec3(shoulder.x,setback,shoulder.y);
      taper=.16*step(.67,profile)*crown;
      y=top+thickness+.5*setback;
      kind=25.;
    }else if(part==3){
      // A low plinth keeps the soldered feet fixed to the copper.
      float h=.055*plate+.35*lift;
      size=vec3(width+1.06,h,lengthZ+1.06);
      y=h*.5;
      kind=26.;
    }else if(part<8){
      // Four fingers fold up around the receding glass.
      vec2 end=vec2(part%2==0?-1.:1.,part<6?-1.:1.);
      vec2 corner=rot(side*yaw)*(end*(vec2(width,lengthZ)*.5-.108));
      x+=corner.x;z+=corner.y;
      size=vec3(.32,top,.32);
      y=.5*top;
      kind=27.;
    }else{
      // A second setback clears the roof only after the main lift.
      float h=(outer?1.93:.95)*(.48+profile)*crown;
      size=vec3(shoulder.x*.62,h,shoulder.y*(.3+.38*seed));
      taper=.46*step(.73,seed);
      y=top+thickness+setback+.5*h;
      kind=28.;
    }
    origin=vec3(side*x,y,z);
    vId=vec4(seed,sill,height+.21,kind);
`;

// A package is lit by the cold sky on one side and borrowed copper
// light on the other. Intervening floors are exposed from the bottom,
// at a constant storey height even when the building is very short.
export const PACKAGE_FS=/* glsl */`
vec3 packageFace(vec2 edge,vec2 px,float lit){
  float kind=vId.w,seed=vId.x;
  float lift=vSize.z;
  vec2 uv=vWall/vSize.xy;
  float top=step(.5,vNormal.y),front=step(vFace,1.);
  float rim=min(edge.x,edge.y),aa=max(px.x,px.y);
  float height=vWall.y;
  float below=vSize.y-height;
  vec3 copper=vec3(1.,.227,.275);
  vec3 tin=mix(vec3(.304,.693,1.),copper,.105+.836*step(0.,vPoint.x));
  vec3 enamel=vec3(.036,.035,.086);
  float rake=clamp(.5+.5*uv.x-.4*uv.y,0.,1.);
  vec3 steel=enamel+slate*(.069+.31*lit+.13*seed);
  float power=smoothstep(.002,.21,lift)*(1.-smoothstep(.48,.98,lift));
  // A reflection travels from the leads to the rising cornice.
  float chase=power*exp(-sq((uv.y-.03-1.32*lift)*5.));
  vec3 light=mix(ice,rose,step(0.,vPoint.x));
  if(kind==26.){
    // The same repeated pitch on the pins and the facade mullions.
    if(top<.5)return steel*.39;
    vec2 pitch=(vWall-.53)/(vSize.xy-1.06);
    vec2 dp=px/(vSize.xy-1.06);
    float pin=edge.x<edge.y?slats(pitch.y*11.,.29,dp.y*11.):slats(pitch.x*11.,.29,dp.x*11.);
    float cut=smoothstep(.48,.61,max(edge.x,edge.y))*step(.039,rim);
    float fold=.23+.76*exp(-sq((rim-.17)*14.))+.41*exp(-sq((rim-.4)*26.));
    return ink+tin*pin*cut*fold*(.78+.62*power);
  }
  if(kind==27.){
    float band=edgeLight(edge.x-.063,.025,px.x);
    return steel*.53+tin*front*(.14+.33*band)*(.65+.68*lit+.42*power)
      +light*chase*(.15+.59*band);
  }
  if(kind==24.){
    float burnish=edgeLight(rim-.05,.021,aa)+.42*edgeLight(rim-.22,.021,aa);
    // The raised heat sink casts a short shadow on the polished lid.
    float shade=1.-smoothstep(.18,.39,max(abs(uv.x-.5),abs(uv.y-.462)));
    vec3 roof=steel*(.82-.51*shade)+tin*burnish*(.23+.64*rake);
    float highlight=edgeLight(height-.06,.037,px.y);
    roof+=light*burnish*.37*power;
    return mix(ink+tin*(.18+.39*highlight)+light*power*(.45+.57*highlight),roof,top);
  }
  if(kind==25.||kind==28.){
    float groove=slats(vWall.x*3.8,.22,px.x*3.8);
    if(seed>.55 && top>.5)groove=slats(vWall.y*3.8,.22,px.y*3.8);
    float lip=edgeLight(rim-.08,.029,aa);
    vec3 cap=steel*.62+tin*(lip*.26+groove*(.11+.32*rake)*smoothstep(.11,.22,rim));
    return mix(steel*(.37+.57*groove)+tin*.29*edgeLight(below-.105,.058,px.y),cap,top);
  }
  float rail=slats(uv.x*11.,.091,px.x*11./vSize.x);
  float bay=slats(uv.x*11.,.334,px.x*11./vSize.x);
  float floorY=height*.864;
  float floorPx=px.y*.864;
  float level=floor(floorY);
  float cell=floor(uv.x*11.);
  float sill=slats(floorY+.35,.054,floorPx);
  float window=slats(floorY,.235,floorPx)*bay;
  float windowSeed=hash(vec2(floor(cell*(.32+.23*seed))+seed,level+vFace*13.));
  float on=smoothstep(.58,.78,windowSeed);
  float edgeFade=smoothstep(.095,.42,edge.x);
  float gleam=exp(-sq((uv.x-.43-.016*height)*2.9));
  float litFloor=smoothstep(.12,.84,below);
  vec3 glass=steel*(.2+.48*gleam+.28*window);
  glass+=tin*rail*(.073+.17*lit+.19*power)*(.45+.55*gleam);
  glass+=light*(.084+.57*rail)*chase;
  glass+=tin*(.06+.19*lit)*sill;
  // The two moving signals share their colour with the lit floors.
  vec3 room=mix(tin,vec3(.787,.836,1.),.48*smoothstep(.78,1.,windowSeed));
  glass+=room*window*edgeFade*litFloor*on*(.45+.34*lit+.06*power);
  glass*=.54+.46*smoothstep(.053,.61,min(below,edge.x));
  glass+=tin*(.15+.58*power)*edgeLight(below-.13,.04,px.y);
  return mix(steel,glass,front);
}
`;
