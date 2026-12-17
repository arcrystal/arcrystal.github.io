import { INK_RECEIVER_LENS } from './ink-pigment-resolve.js';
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
layout(location=4) in vec4 aFoot; // projected world centre and current scale, optical depth
layout(location=5) in vec4 aBasis; // elevation and bank, sine/cosine pairs
uniform float uAspect;
uniform vec4 uCam, uBox;
uniform vec4 uBoardBasis;
uniform vec3 uEye;
uniform vec2 uBoardTan;
uniform vec2 uScreen;
${TANK_GLSL}
${INK_RECEIVER_LENS}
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
`;

export const INK_TILE_VERTEX=/* glsl */`#version 300 es
${tileFrame}
uniform float uPhase;
out vec2 vLocal, vChart, vBoardUv, vScreenUv;
out float vPerimeter, vLevel, vFace;
flat out vec4 vFinish;
flat out vec2 vCell, vStream;
flat out vec3 vFilm;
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
 float gather=smoothstep(.20,.93,mass),ragged=loose*(1.-.53*gather);
 float peel=4.*flight*(1.-flight);
 vec2 chart=.5*radius*unit*mix(1.,1./max(abs(unit.x),abs(unit.y)),shape);
 // The two margins turn at different rates as the charge peels off,
 // then unfurl into a liquid spiral on contact.
 float hand=sin(3.71*seed)<0.?-1.:1.;
 // One or two turns per held cycle. The current coasts through the
 // approach, then spends its last turn on the corners as it spreads.
 float rate=sin(2.68*seed)<0.?1.:2.;
 float stroke=seed+hand*(rate*uPhase+2.13*flight+.84*spread)+.35*sin(seed+uPhase);
 vStream=vec2(stroke,hand);
 vChart=chart;
 float stretch=mix(.54,1.,gather);
 float coil=hand*loose*(.83+.47*sin(stroke)+.82*peel+.71*spread);
 vec2 local=rotate2(chart*vec2(stretch,1./stretch),coil*(1.-radius));
 // Stretch the outer film into two long, unequal lobes. The clear
 // water between their coiling strands lives inside this same mesh.
 float sweep=angle-stroke+hand*(1.8*radius-.38*sin(2.*angle+seed));
 float lip=.15*cos(2.*sweep)+.097*sin(3.*sweep+seed)+.11*cos(angle+seed);
 local*=1.+loose*(1.-.76*flight)*radius*(.40+lip);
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
  float pull=.62*peel*(1.-.96*shape)*smoothstep(.001,max(1.,aFoot.z),len);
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
 // A partly set sheet still floats on edge. Turn the square about
 // its normal while the current takes it towards the final plane.
 float drift=.84*sin(1.28*seed)+.34*sin(uPhase+2.4*seed+2.7*flight);
 local=rotate2(local,drift*(1.-flight));
 local*=aState.x;
 float wrinkle=ragged*aState.x*radius*(.15*sin(9.*chart.x+bend)+.10*sin(7.*chart.y-4.*chart.x-seed));
 wrinkle+=loose*radius*(.12*sin(sweep)+.048*cos(2.*sweep+stroke));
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
 vec2 offset=foot*aFoot.z/uScreen;
 vec2 point=aFoot.xy/uScreen+offset;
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
 // The eye already sees the moving centre in three dimensions. Turn
 // only its local chart into board perspective as the film touches down.
 vec2 centreUv=.5+.5*boardView(vec2(0.),.053*(1.-cure)).xy;
 vec2 centre=(vec2(uBox.x,uScreen.y-uBox.y-uBox.w)+centreUv*uBox.zw)/uScreen;
 float seat=smoothstep(.48,1.,flight);
 vec2 screen=wet.xy+seat*(landed-centre-offset);
 if(flight>=1.)screen=landed;
 vec2 projected=umReceiver(screen);
 // Open edges sit below the core. The last film slips under the base
 // before indexing its own surface in the seated board.
 float recede=.065*(1.-vOpen)+.12*loose*smoothstep(.47,1.,radius);
 // Near the lens the two skins can project onto the same pixels.
 // Keep the underside behind the curling lip until it meets the board.
 if(!top)recede+=.027*(1.-flight);
 float depth=mix(wet.z-recede,.018+.022*planeHeight,smoothstep(.14,1.,flight));
 gl_Position=vec4(projected*2.-1.,1.-2.*clamp(depth,.006,.992),1.);
 // Final square coordinates follow the material from its source. A fiber
 // which settles into one dark pore stays attached to that pore in flight.
 vLocal=.5*radius*unit/max(abs(unit.x),abs(unit.y));
 vBoardUv=(boardView(vLocal,0.).xy*.5+.5+${MARGIN})/(1.+2.*${MARGIN});
 vec2 boxPoint=(vec2(screen.x,1.-screen.y)*uScreen-uBox.xy)/uBox.zw;
 vScreenUv=(vec2(boxPoint.x,1.-boxPoint.y)+${MARGIN})/(1.+2.*${MARGIN});
 vPerimeter=radius;vLevel=top?1.:0.;vFace=side?2.:top?0.:1.;
 int col=gl_InstanceID%8,row=gl_InstanceID/8;
 vFinish=vec4(float((col+row)%2==0),mass,flight,aState.w);
 vCell=vec2(col,row);vFilm=aFilm.xyz;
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
in vec2 vLocal,vChart,vBoardUv,vScreenUv;
in float vPerimeter,vLevel,vFace;
flat in vec4 vFinish;
flat in vec2 vCell,vStream;
flat in vec3 vFilm;
flat in float vOpen;
uniform sampler2D uBoard,uFolds,uGeometry;
out vec4 o;
${BOARD_NOISE}
${BOARD_PAPER}
${INK_WET_SEAM}
void main(){
 float white=vFinish.x,mass=vFinish.y,flight=vFinish.z,seed=vFinish.w;
 float spread=vFilm.x,cure=vFilm.y,shape=vFilm.z;
 vec2 q=vLocal,p=vCell-3.5+q;
 float tooth=paperTooth(p),blot=washBlot(p,vCell),sediment=washGranules(p);
 // Circulation pulls a lamella around the thick center and along the wet
 // corners. The same spot in the paper catches it throughout absorption.
 float wave=vStream.x,hand=vStream.y;
 vec2 center=(1.-.62*shape)*vec2(.10*sin(seed)+.056*cos(wave),.09*cos(1.7*seed)+.049*sin(wave));
 vec2 eddy=vChart-center;
 // Backtrace the loose folds away from the eye. As the sheet receives
 // dye, a given fleck moves towards the eye and tightens around it. The
 // square's own paper chart stays fixed below this travelling film.
 float gathered=.32*mass+.46*shape+.22*flight;
 float inward=hand*(wave-seed)+2.38*gathered;
 float current=sin(wave+5.*eddy.y+.8*sin(4.*eddy.x-seed));
 vec2 curl=vec2(-eddy.y,eddy.x)*exp(-3.4*dot(eddy,eddy));
 vec2 drift=curl*(.43*current+.18*sin(2.*wave-6.*eddy.x));
 drift+=.03*vec2(cos(2.*wave+7.*vChart.y),sin(wave-5.*vChart.x));
 vec2 carried=vChart+(1.-cure)*(drift+.51*gathered*eddy);
 vec2 uv=carried*vec2(.63+.18*cos(seed),.58+.18*sin(seed))+
   vec2(.37*seed,.29*seed-.22*mass-.36*flight);
 float roll=sin(8.*carried.y+seed+.55*current);
 uv+=(1.-cure)*(.10*vec2(roll,cos(6.*carried.x-seed))+.044*sin(13.*uv.yx+seed));
 float fold=texture(uFolds,uv).r,second=texture(uFolds,.64*uv.yx+vec2(.31,-.42)).r;
 float ridge=.76*fold+.24*second;
 float centerMass=exp(-6.*dot(eddy,eddy));
 float corners=smoothstep(.16,.47,min(abs(q.x),abs(q.y)));
 float edge=1.-smoothstep(.50,1.,vPerimeter);
 float sheet=smoothstep(.26,.69,ridge+.12*edge);
 // Wind a loaded tongue and a thinner trailing ribbon around the same
 // moving eye. Their pitch changes across the film. A pair of narrow
 // strands peels off the lip and runs back into the neighbouring pleat.
 vec2 core=eddy+.47*(1.-cure)*drift;
 float radius=length(core);
 vec2 radial=core/max(.033,radius);
 float foldRate=sin(3.37*seed+.82*sin(wave+seed));
 float twist=(11.2+6.6*foldRate)*radius/(1.+.93*radius);
 float phase=seed+hand*(inward+twist-2.61)+1.45*(ridge-.5)+.55*roll+.39*current;
 vec2 axis=vec2(cos(phase),sin(phase));
 float scroll=dot(radial,axis);
 float crossFlow=hand*dot(radial,vec2(-axis.y,axis.x));
 float exposed=smoothstep(.024,.145,radius);
 float lipLine=crossFlow+.16*sin(26.*radius+inward)+.31*(second-.5);
 float filaments=exp(-42.*lipLine*lipLine)+.73*exp(-83.*(lipLine-.46)*(lipLine-.46));
 float vein=exposed*smoothstep(.16,.98,scroll);
 float recoil=.5+.5*cos(2.1*seed+inward+6.3*radius);
 float companion=exposed*smoothstep(.24,.99,-scroll+.41*current)*(.26+.74*recoil);
 float strand=filaments*(vein+companion);
 float reach=.39*(ridge-.5)+.22*vein+.14*companion+.13*strand;
 float landing=smoothstep(.74,1.,flight);
 float sheetFront=.31+.14*flight+.18*landing+.65*spread;
 sheetFront+=(1.-spread)*shape*(.94-.12*flight-.15*landing);
 float front=mass*sheetFront+reach*(1.-spread)-.97*vPerimeter;
 float filled=smoothstep(-.13,.19,front);
 float optical=(.04+1.6*sheet*sheet+1.19*vein)*smoothstep(0.,.63,edge+.43*(ridge-.51));
 optical+=filled*(.43+1.16*sheet+.72*vein);
 optical+=flight*(.055+.38*centerMass)+spread*(.48+.62*corners);
 optical+=shape*(.63+1.43*filled);
 // Leave clear water between the moving arms until they press into
 // one another. The root fills first, the long ends feed the corners.
 float root=1.-smoothstep(.065,.42,radius+.064*current-.08*foldRate);
 float arm=vein+.89*companion;
 // Narrow streaks in the diffuse ends turn into raised veins. Follow
 // the two arms so no circular wave runs through the clear water.
 float pull=smoothstep(.21,.72,mass)*(1.-smoothstep(.37,.98,flight));
 float running=.5+.5*cos(inward+5.64*gathered+12.7*radius+1.17*lipLine+.68*roll);
 float foldLoad=pull*(.64*arm+.36*strand)*(.24+.76*running);
 float through=min(1.,root+arm+.53*strand);
 float pressing=smoothstep(.41,.98,shape+.12*landing);
 optical+=1.05*arm+1.43*strand+.50*foldLoad;
 optical*=mix(.22+.78*through,1.,pressing);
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
             +(1.-spread)*(.034*arm+.012*strand+.009*foldLoad)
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
 float glint=silver*(.066+.13*rim+.17*corners)*(.50+.50*ridge)
   +(.08+.23*silver)*bead+.12*leading+(.12*arm*edge+.17*strand)*(1.-.79*shape)
   +.060*foldLoad;
 float lip=smoothstep(.31,.79,fold);
 vec3 carbon=mix(vec3(.011,.023,.049),vec3(.15,.24,.32),lip*(.49+.50*second));
 vec3 pearl=mix(vec3(.46,.56,.65),vec3(1.,.961,.86),.73*lip+.27*second);
 vec3 grain=texture(uBoard,vBoardUv).rgb;
 // Material UV can already point behind a seated figure even when
 // the incoming curl is still in open water. Carry no painted image
 // of that figure into a neighbouring cell.
 float hidden=smoothstep(.002,.015,texture(uGeometry,vBoardUv).r);
 // The final paper's actual raised fibers take ink first. Broad puddles and
 // deep pores absorb later. Their gradients stay registered to the grain.
 float fiber=clamp(.50*tooth+.29*(1.-blot)+.21*sediment,0.,1.);
 float wick=.34*(1.-fiber)+.23*vPerimeter;
 float soak=.21*smoothstep(.35,1.,flight)*(1.-hidden*(1.-spread))+.40*spread+.39*cure;
 float localCure=smoothstep(.63*wick,.68+.50*wick,soak);
 float pooled=spread*(.42*corners+.24*centerMass+.32*blot);
 // The ragged feed turns into a smooth, reflective pool before
 // resolving into paper. Keep a slender highlight around its wet rim.
 vec3 pooledColor=mix(vec3(.063,.110,.127),vec3(.704,.814,.81),white);
 vec3 liquid=mix(mix(carbon,pearl,white),pooledColor,.39*filled)*(1.-.26*pooled);
 liquid=mix(liquid,grain,(1.-hidden)*(.19*smoothstep(.54,1.,flight)+.31*spread*filled));
 liquid*=1.-.20*centerMass*smoothstep(.54,.97,mass);
 vec2 lightAxis=normalize(vec2(.55*sin(1.28*seed),1.));
 float band=dot(q,lightAxis)+.14*roll+.095*ridge;
 float sheen=exp(-30.*band*band)*(.24+.76*key);
 liquid+=shape*(1.-spread)*mix(vec3(.086,.165,.206),vec3(.17,.16,.13),white)*sheen;
 liquid*=1.-(1.-pressing)*(.21+.12*white)*(1.-through);
 liquid+=mix(vec3(.51,.80,1.),vec3(.58,.64,.67),white)*(glint+.045*(tooth-.5)+.08*bead);
 // The thin moving perimeter transmits water between its lobes.
 float fringe=smoothstep(.54,.98,vPerimeter)*(1.-filled);
 float submerged=min(1.,.52+.27*sheet+.23*through+.29*flight);
 // Thin oblique stretches lose coverage before they alias into
 // broken segments. Only the fully opened outline has a hard edge.
 float width=max(.46-.25*through-.12*shape,min(1.,2.*fwidth(vPerimeter)));
 float feather=smoothstep(0.,width,1.-vPerimeter);
 float coverage=mix(submerged*(1.-.68*fringe*(1.-through)),1.,pressing);
 float meniscus=mix(feather,.56+.44*feather,smoothstep(.72,.96,shape));
 alpha*=vOpen*smoothstep(.15,.76,mass)*coverage*mix(meniscus,1.,smoothstep(.27,1.,spread));
 // Dissolve the loose pleats into their own wisps. The perimeter
 // fills progressively as the moving corners take up more pigment.
 float vapor=1.-smoothstep(.18,.79,shape);
 float border=smoothstep(.24,.89,vPerimeter+.28*(.5-ridge));
 alpha*=1.-vapor*border*(.90-.32*through-.22*foldLoad);
 // Occlude the closing sheet at its projected location, which can
 // differ from its eventual square by several files during flight.
 float height=texture(uGeometry,vScreenUv).r;
 alpha*=1.-smoothstep(.61,.93,flight)*smoothstep(.003,.015,height);
 float foot=vFace>1.5?mix(.76,.93,vLevel):(vFace>.5?.89:1.);
 vec3 color=mix(liquid*foot,grain+inkWetSeam(q,0.),localCure);
 if(alpha<.044)discard;
 o=vec4(color*alpha,alpha);
}`;
