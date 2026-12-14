import {TANK_GLSL} from '../ink-tank.js';
import {MARGIN} from '../staunton.js';
import {TILE_SEGMENTS} from '../ink-tiles-plan.js';
import {BOARD_NOISE,BOARD_PAPER} from './board3d.js';

// The suspended membrane and its finished wafer share one material chart.
// Local z follows the board's row order from rank 8 towards the viewer.
const tileFrame = /* glsl */`
precision highp float;
precision highp int;
layout(location=0) in vec4 aBirth; // tank xyz, wet square width in tank height units
layout(location=1) in vec4 aState; // area scale, mean thickness, flight, roll
layout(location=2) in vec4 aFeed; // deposited fraction and live source parcel
layout(location=3) in vec4 aFilm; // spread, absorption, outline and signed visibility
layout(location=4) in vec4 aFoot; // projected control point and local scale, optical depth
layout(location=5) in vec4 aBasis; // elevation and bank, sine/cosine pairs
uniform float uAspect;
uniform vec4 uCam, uBox;
uniform vec4 uBoardBasis;
uniform vec3 uEye;
uniform vec2 uBoardTan;
uniform vec2 uScreen;
${TANK_GLSL}
const float TAU=6.28318530718;
vec2 rotate2(vec2 p,float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c)*p;}
float turn(){return .68*sin(aState.w)+.32*cos(2.*aState.w);}
float pitch(){return 1.08+.28*sin(3.17*aState.w)-.36*aFeed.x;}
vec3 suspended(vec2 materialPoint,float height){
 vec2 p=rotate2(materialPoint,turn());float b=pitch();
 vec3 offset=vec3(p.x, p.y*sin(b)-height*cos(b), p.y*cos(b)+height*sin(b));
 offset.xy=rotate2(offset.xy,.29*sin(.7*aState.w));
 return aBirth.xyz+aBirth.w*offset*vec3(1./uAspect,1.,1.32);
}
vec2 tileFileRow(){int id=gl_InstanceID;return vec2(id%8,id/8);}
vec3 boardView(vec2 local,float height){
 vec2 b=tileFileRow()-3.5+local;
 vec3 v=vec3(b.x,height,b.y)-uEye;
 float depth=dot(v.yz,uBoardBasis.zw);
 vec2 ndc=vec2(v.x,dot(v.yz,uBoardBasis.xy))/(uBoardTan*depth);
 return vec3(ndc,depth);
}
vec4 clipAt(vec3 screen){return vec4(screen.xy*2.-1.,1.-2.*clamp(screen.z,.006,.992),1.);}
`;

export const INK_TILE_VERTEX=/* glsl */`#version 300 es
${tileFrame}
uniform float uPhase;
out vec2 vLocal, vBoardUv, vScreenUv;
out float vPerimeter, vLevel, vFace;
flat out vec4 vFinish;
flat out vec2 vCell,vFilm;
flat out float vOpen;
void main(){
 float mass=aFeed.x,flight=aState.z;
 if(aState.x<=0. || aFilm.y>=1. || abs(aFilm.w)<.002){
  gl_Position=vec4(3.,3.,3.,1.);return;
 }
 // Four concentric rings resolve the turning folds in the sheet. Top and
 // underside meet at the same thin perimeter while the corners open out.
 const int faceCount=21;
 int vertex=gl_VertexID%48,sector=gl_VertexID/48;
 bool side=vertex>=2*faceCount;
 int faceVertex=vertex%faceCount,wall=vertex-2*faceCount;
 bool top=side?(wall==0||wall==3||wall==4):vertex<faceCount;
 float radius;
 bool next;
 if(side){
  radius=1.;next=wall==2||wall==4||wall==5;
 }else if(faceVertex<3){
  radius=faceVertex==0?0.:.25;next=faceVertex==2;
 }else{
  int annulus=(faceVertex-3)/6,corner=(faceVertex-3)%6;
  bool outer=corner==1||corner==2||corner==4;
  radius=.25*float(1+annulus+(outer?1:0));
  next=corner==2||corner==4||corner==5;
 }
 float angle=TAU*float((sector+(next?1:0))%${TILE_SEGMENTS})/${TILE_SEGMENTS}.;
 vec2 unit=vec2(cos(angle),sin(angle));
 bool footing=aFilm.w>0.;
 float spread=aFilm.x,cure=aFilm.y,seed=aState.w;
 float shape=aFilm.z,loose=1.-shape;
 float gather=smoothstep(.20,.93,mass),ragged=loose*(1.-.76*gather);
 float peel=4.*flight*(1.-flight);
 vec2 chart=.5*radius*unit*mix(1.,1./max(abs(unit.x),abs(unit.y)),shape);
 // The two margins turn at different rates as the charge peels off,
 // then unfurl into a liquid spiral on contact.
 float hand=sin(3.71*seed)<0.?-1.:1.;
 float stroke=seed+uPhase+hand*(4.25*flight+2.2*spread);
 float stretch=mix(.54,1.,gather);
 float coil=hand*loose*(.38+.31*sin(stroke)+1.23*peel+.71*spread);
 vec2 local=rotate2(chart*vec2(stretch,1./stretch),coil*(1.-radius));
 float bend=seed+5.*chart.y-1.5*mass;
 local.x+=ragged*chart.y*(.56*sin(bend)+.28*sin(2.*bend+.8*seed));
 local.x+=loose*local.y*(.25+.28*peel)*sin(stroke+5.*local.y);
 local.y+=loose*local.x*.18*cos(6.*local.x-stroke);
 if(peel>0.){
  vec2 target=.5+.5*boardView(vec2(0),0.).xy;
  vec2 arm=uBox.xy+uBox.zw*vec2(target.x,1.-target.y)-vec2(aFoot.x,uScreen.y-aFoot.y);
  // Turn an area-preserving stretch into the path of travel. Short
  // glides near home round off before their heading can flip.
  float len=length(arm);
  vec2 axis=arm/max(.001,len);
  vec2 lateral=vec2(-axis.y,axis.x);
  float pull=peel*smoothstep(.001,max(1.,aFoot.z),len);
  float elongate=1.+pull*((footing?.68:.90)+.24*sin(seed));
  float down=dot(local,axis),across=dot(local,lateral);
  // The derivative of down/taper is 1/taper², balancing the widening nose.
  float taper=1.+.36*pull*down;
  float width=taper*taper/elongate;
  float furl=.48*down*sin(5.*down+stroke);
  local+=axis*down*(elongate/taper-1.)+lateral*(across*(width-1.)+pull*furl);
 }
 // One pair of edges wets first. A volume-preserving stretch transfers
 // that lead to the crosswise corners before the perimeter comes to rest.
 float pulse=4.*spread*(1.-spread);
 float bias=.085*pulse*sin(seed+2.1*spread);
 local*=vec2(exp(bias),exp(-bias));
 local.y+=.08*pulse*local.x*cos(1.6*seed);
 local*=aState.x;
 float wrinkle=ragged*aState.x*radius*(.15*sin(9.*chart.x+bend)+.10*sin(7.*chart.y-4.*chart.x-seed));
 wrinkle+=loose*radius*(.017+.094*peel)*sin(4.*chart.y+2.*chart.x+stroke);
 // The lower skin rolls back up to the lip instead of ending in a wall.
 float thickness=aState.y*mix(1.96-1.92*radius*radius,1.,shape);
 float height=wrinkle+aState.y*radius*(.36*ragged-.23*loose*gather*radius);
 if(!top)height-=thickness*mix(.35,.42,shape);
 // The narrow end of each sheet peels out of the donor. The advancing
 // edge travels farther; the disparity relaxes before the face becomes flat.
 float tail=smoothstep(.02,.48,-chart.y);
 float attachment=tail*(1.-smoothstep(.30,.98,mass));
 vec3 freePoint=suspended(local,height);
 vec3 wet=tankPoint(mix(freePoint,aFeed.yzw,attachment*.96),uCam,uAspect);
 // The membrane first peels from a real parcel. The far end of each
 // sheet reaches the base first. The tail follows the feeding vortex.
 vOpen=abs(aFilm.w);
 float coupling=smoothstep(.018,.83,mass);
 vec2 bank=vec2(local.x*aBasis.w+height*aBasis.z,
                height*aBasis.w-local.x*aBasis.z);
 vec2 foot=vec2(bank.x,bank.y*aBasis.y-local.y*aBasis.x);
 float forward=bank.y*aBasis.x+local.y*aBasis.y;
 vec2 point=(aFoot.xy+foot*aFoot.z*(footing?1.:.77))/uScreen;
 // A donor of opposite colour can be several files away in projection.
 // Advect the whole pool along that path. Leave only a short curling end
 // in its wake, so the membrane cannot become a screen-length triangle.
 vec3 receiver=vec3(point,aFoot.w+.021*forward);
 vec2 span=(wet.xy-point)*uScreen;
 float donorDistance=length(span)/max(aFoot.z,1.);
 float delay=.42*attachment*inversesqrt(1.+donorDistance*donorDistance);
 float reach=coupling*(1.-delay);
 wet=mix(wet,receiver,reach);
 float flow=4.*reach*(1.-reach);
 vec2 axis=span/max(1.,length(span));
 float eddy=sin(aState.w+reach*4.6)*.19;
 wet.xy+=vec2(-axis.y,axis.x)*flow*(eddy+.08*chart.y)*aFoot.z/uScreen;
 // Keep the curling front in local units. Using a step along the
 // entire path would stretch a distant sheet across several squares.
 wet.y+=.12*tail*flight*(1.-flight)*aFoot.z/uScreen.y;
 // The top edge docks precisely on y=0. The underside tucks into the slab.
 float corners=pow(abs(2.*unit.x*unit.y),3.)*radius*radius;
 float crown=.009+.044*exp(-5.*radius*radius)+.024*corners;
 float relief=(1.-cure)*crown*flight;
 float planeHeight=height*(1.-flight)+(top?relief:0.);
 vec3 board=boardView(local,planeHeight);
 vec2 normalized=board.xy*.5+.5;
 vec2 px=uBox.xy+vec2(normalized.x,1.-normalized.y)*uBox.zw;
 vec2 landed=vec2(px.x/uScreen.x,1.-px.y/uScreen.y);
 // The curved path ends at the board before the first wick of the
 // spreading film. Its incoming grain remains in that cell throughout.
 vec2 screen=mix(wet.xy,landed,flight);
 // The translucent sheets share a depth buffer with the figures drawn
 // over them. Pack the two streams behind the figures, preserving depth
 // within each, so a loose edge never punches a hole in a passing crown.
 float depth=(footing?.040:.014)+.028*wet.z;
 gl_Position=clipAt(vec3(screen,mix(depth,.067+.020*planeHeight,flight)));
 // Final square coordinates follow the material from its source. A fiber
 // which settles into one dark pore stays attached to that pore in flight.
 vLocal=.5*radius*unit/max(abs(unit.x),abs(unit.y));
 vBoardUv=(boardView(vLocal,0.).xy*.5+.5+${MARGIN})/(1.+2.*${MARGIN});
 vec2 boxPoint=(vec2(screen.x,1.-screen.y)*uScreen-uBox.xy)/uBox.zw;
 vScreenUv=(vec2(boxPoint.x,1.-boxPoint.y)+${MARGIN})/(1.+2.*${MARGIN});
 vPerimeter=radius;vLevel=top?1.:0.;vFace=side?2.:top?0.:1.;
 int col=gl_InstanceID%8,row=gl_InstanceID/8;
 vFinish=vec4(float((col+row)%2==0),mass,flight,aState.w);
 vCell=vec2(col,row);vFilm=aFilm.xy;
}`;

// At the handoff both the last mesh and the first board sample see the
// same meniscus. The small ring then travels out through the seated ink.
export const INK_WET_SEAM=/* glsl */`
vec3 inkWetSeam(vec2 local,float age){
 float edge=max(0.,.5-max(abs(local.x),abs(local.y)));
 float wave=exp(-abs(length(local)-age*23.)*17.);
 float lip=exp(-edge*31.)*(1.-smoothstep(0.,.043,age));
 return vec3(.78,.946,1.)*(.038*wave+.12*lip);
}
`;

export const INK_TILE_FRAGMENT=/* glsl */`#version 300 es
precision highp float;
in vec2 vLocal,vBoardUv,vScreenUv;
in float vPerimeter,vLevel,vFace;
flat in vec4 vFinish;
flat in vec2 vCell,vFilm;
flat in float vOpen;
uniform sampler2D uBoard,uFolds,uGeometry;
uniform float uPhase;
out vec4 o;
${BOARD_NOISE}
${BOARD_PAPER}
${INK_WET_SEAM}
void main(){
 float white=vFinish.x,mass=vFinish.y,flight=vFinish.z,seed=vFinish.w;
 float spread=vFilm.x,cure=vFilm.y;
 vec2 q=vLocal,p=vCell-3.5+q;
 float tooth=paperTooth(p),blot=washBlot(p,vCell),sediment=washGranules(p);
 // Circulation pulls a lamella around the thick center and along the wet
 // corners. The same spot in the paper catches it throughout absorption.
 vec2 center=vec2(.10*sin(seed),.09*cos(1.7*seed));
 vec2 eddy=q-center;
 float hand=sin(3.71*seed)<0.?-1.:1.;
 float wave=uPhase+seed+hand*(4.25*flight+2.2*spread);
 float current=sin(wave+5.*eddy.y+.8*sin(4.*eddy.x-seed));
 vec2 curl=vec2(-eddy.y,eddy.x)*exp(-3.4*dot(eddy,eddy));
 vec2 drift=curl*(.49*current+.18*sin(2.*wave-6.*eddy.x));
 drift+=.03*vec2(cos(2.*wave+7.*q.y),sin(wave-5.*q.x));
 vec2 carried=q+(1.-cure)*drift;
 vec2 uv=carried*vec2(.68,.64)+vec2(.37*seed,.29*seed-.22*mass-.36*flight);
 float roll=sin(8.*carried.y+seed+.55*current);
 uv+=(1.-cure)*(.10*vec2(roll,cos(6.*carried.x-seed))+.044*sin(13.*uv.yx+seed));
 float fold=texture(uFolds,uv).r,second=texture(uFolds,.64*uv.yx+vec2(.31,-.42)).r;
 float ridge=.76*fold+.24*second;
 float centerMass=exp(-6.*dot(eddy,eddy));
 float corners=smoothstep(.16,.47,min(abs(q.x),abs(q.y)));
 float edge=1.-smoothstep(.50,1.,vPerimeter);
 float sheet=smoothstep(.26,.69,ridge+.12*edge);
 // A rolling filament leads the spreading pool. Faster eddies in its
 // middle give way to four uneven fingers as the outer rim wicks.
 float radius=length(q);
 vec2 radial=carried/max(.08,length(carried));
 float phase=wave-7.2*hand*radius+2.*(ridge-.5);
 float scroll=dot(radial,vec2(cos(phase),sin(phase)));
 float vein=smoothstep(.52,.99,scroll)*smoothstep(.04,.26,radius);
 float veinlet=cos(2.9*phase+5.*q.x-.7*current);
 float reach=.42*(ridge-.5)+.16*vein+.08*veinlet;
 float landing=smoothstep(.74,1.,flight);
 float front=mass*(.31+.14*flight+.18*landing+.65*spread)+reach*(1.-spread)-.97*vPerimeter;
 float filled=smoothstep(-.13,.19,front);
 float optical=(.04+1.6*sheet*sheet+1.19*vein)*smoothstep(0.,.63,edge+.43*(ridge-.51));
 optical+=filled*(.43+1.16*sheet+.72*vein);
 optical+=flight*(.055+.38*centerMass)+spread*(.48+.62*corners);
 // A thin return current follows the rim. Let the water show through
 // the hollow between it and the advancing arm of the spiral.
 float companion=smoothstep(.36,.98,-scroll+.29*veinlet)*edge;
 float through=smoothstep(.09,.82,abs(scroll+.22*veinlet));
 optical*=mix(.24+.76*through,1.,.32*landing+.68*spread);
 // Loose dye has a porous perimeter. Only the veins that carry
 // pigment acquire opacity as they wet the corners.
 float bloom=smoothstep(.09,.69,mass);
 optical*=mix(.12+.19*sheet,bloom+.22,bloom);
 float alpha=mix(1.-exp(-optical),1.,spread);
 // A single light rakes the central mound and the raised meniscus. The
 // broad reflected strip follows the normal as the current banks the rim.
 float rimDistance=(vPerimeter-.88)*9.;
 float rim=exp(-rimDistance*rimDistance);
 float relief=.054*centerMass+.035*rim+.042*corners*(.65+.35*blot)
             +(.022*ridge+.010*roll)*(.65+centerMass);
 vec2 dx=dFdx(q),dy=dFdy(q);float determinant=dx.x*dy.y-dx.y*dy.x;
 vec2 slope=(abs(determinant)>1e-8)?
   (vec2(dy.y,-dy.x)*dFdx(relief)+vec2(-dx.y,dx.x)*dFdy(relief))/determinant:vec2(0.);
 vec3 n=normalize(vec3(-clamp(slope.x,-1.,1.),1.,-clamp(slope.y,-1.,1.)));
 float key=dot(n,normalize(vec3(-.45,.84,.30)));
 float reflection=(n.x+.19+.26*n.z)*5.8;
 float silver=exp(-reflection*reflection)*smoothstep(.67,.96,key);
 float leading=exp(-abs(front)*21.)*smoothstep(.09,.28,mass);
 float bead=exp(-abs(vPerimeter-.965)*36.)*filled;
 float glint=silver*(.07+.18*rim+.17*corners)*(.50+.50*ridge)
   +(.08+.23*silver)*bead+.29*leading+.34*vein*edge+.16*companion;
 float lip=smoothstep(.31,.79,fold);
 vec3 carbon=mix(vec3(.011,.019,.057),vec3(.17,.277,.375),lip*(.54+.46*second));
 vec3 pearl=mix(vec3(.30,.43,.61),vec3(1.,.963,.86),.73*lip+.27*second);
 vec3 grain=texture(uBoard,vBoardUv).rgb;
 // Material UV can already point behind a seated figure even when
 // the incoming curl is still in open water. Carry no painted image
 // of that figure into a neighbouring cell.
 float hidden=smoothstep(.002,.015,texture(uGeometry,vBoardUv).r);
 // The final paper's actual raised fibers take ink first. Broad puddles and
 // deep pores absorb later. Their gradients stay registered to the grain.
 float fiber=clamp(.50*tooth+.29*(1.-blot)+.21*sediment,0.,1.);
 float wick=.34*(1.-fiber)+.23*vPerimeter;
 float localCure=smoothstep(.63*wick,.68+.50*wick,.46*spread+.54*cure);
 float pooled=spread*(.42*corners+.24*centerMass+.32*blot);
 // The ragged feed turns into a smooth, reflective pool before
 // resolving into paper. Keep a slender highlight around its wet rim.
 vec3 pooledColor=mix(vec3(.063,.110,.127),vec3(.704,.814,.81),white);
 vec3 liquid=mix(mix(carbon,pearl,white),pooledColor,.39*filled)*(1.-.26*pooled);
 liquid=mix(liquid,grain,(1.-hidden)*(.24*smoothstep(.54,1.,flight)+.38*spread*filled));
 liquid*=1.-.32*centerMass*smoothstep(.54,.97,mass);
 liquid+=mix(vec3(.46,.76,1.),vec3(.87,.96,1.),white)*(glint+.045*(tooth-.5)+.08*bead);
 liquid+=(1.-white)*vec3(.145,.078,.234)*companion;
 // The thin moving perimeter transmits water between its lobes.
 float fringe=smoothstep(.54,.98,vPerimeter)*(1.-filled);
 float submerged=mix(.32+.26*sheet,.61+.34*sheet,smoothstep(0.,.64,flight));
 // Thin oblique stretches lose coverage before they alias into
 // broken segments. Only the fully opened outline has a hard edge.
 float width=max(.32,min(1.,2.*fwidth(vPerimeter)));
 float feather=smoothstep(0.,width,1.-vPerimeter);
 float coverage=mix(submerged*(1.-.68*fringe),1.,.18*landing+.82*spread);
 alpha*=vOpen*smoothstep(.15,.76,mass)*coverage*mix(feather,1.,smoothstep(.27,1.,spread));
 // Occlude the closing sheet at its projected location, which can
 // differ from its eventual square by several files during flight.
 float height=texture(uGeometry,vScreenUv).r;
 alpha*=1.-smoothstep(.61,.93,flight)*smoothstep(.003,.015,height);
 float foot=vFace>1.5?mix(.62,.93,vLevel):(vFace>.5?.78:1.);
 vec3 color=mix(liquid*foot,grain+inkWetSeam(q,0.),localCure);
 if(alpha<.012)discard;
 o=vec4(color*alpha,alpha);
}`;
