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
layout(location=3) in vec4 aFilm; // spread, absorption, outline and layer (+foot / -inner)
layout(location=4) in vec4 aFoot; // projected plinth and local scale, optical depth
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
out vec2 vLocal, vBoardUv;
out float vPerimeter, vLevel, vFace;
flat out vec4 vFinish;
flat out vec2 vCell,vFilm;
flat out float vFooting;
void main(){
 float mass=aFeed.x,flight=aState.z;
 if(aState.x<=0. || aFilm.y>=1.){gl_Position=vec4(3.,3.,3.,1.);return;}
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
 float spread=aFilm.x,cure=aFilm.y;
 float shape=aFilm.z,loose=1.-shape;
 vec2 chart=.5*radius*unit*mix(1.,1./max(abs(unit.x),abs(unit.y)),shape);
 // The gathering ink is elongated along its trailing fold. An area-
 // preserving shear turns the rim around the feed, then straightens it.
 float stretch=mix(.48,1.,shape);
 vec2 local=chart*vec2(stretch,1./stretch);
 float bend=aState.w+5.*chart.y-1.5*mass;
 local.x+=loose*(.21*sin(bend)+.11*sin(2.*bend+.8*aState.w));
 // One pair of edges wets first. A volume-preserving stretch transfers
 // that lead to the crosswise corners before the perimeter comes to rest.
 float pulse=4.*spread*(1.-spread);
 float bias=.20*pulse*sin(aState.w+2.1*spread);
 local*=vec2(exp(bias),exp(-bias));
 local.y+=.18*pulse*local.x*cos(1.6*aState.w);
 local*=aState.x;
 float wrinkle=loose*aState.x*(.15*sin(9.*chart.x+bend)+.10*sin(7.*chart.y-4.*chart.x-aState.w));
 float thickness=aState.y*mix(1.48-.72*radius,1.,shape);
 float height=wrinkle+thickness*(.48*loose-(top?0.:mix(1.,.42,shape)));
 // The narrow end of each sheet peels out of the donor. The advancing
 // edge travels farther; the disparity relaxes before the face becomes flat.
 float tail=smoothstep(.02,.48,-chart.y);
 float attachment=tail*(1.-smoothstep(.30,.98,mass));
 vec3 freePoint=suspended(local,height);
 vec3 wet=tankPoint(mix(freePoint,aFeed.yzw,attachment*.96),uCam,uAspect);
 // The membrane first peels from a real parcel. The far end of each
 // sheet reaches the base first. The tail follows the feeding vortex.
 bool footing=aFilm.w>0.;
 vFooting=footing?1.:0.;
 float coupling=abs(aFilm.w)*smoothstep(.018,.83,mass);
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
 float travel=flight;
 wet.y+=.09*tail*flight*(1.-flight)*aFoot.z/uScreen.y;
 // The top edge docks precisely on y=0. The underside tucks into the slab.
 float corners=pow(abs(2.*unit.x*unit.y),3.)*radius*radius;
 float crown=.009+.044*exp(-5.*radius*radius)+.024*corners;
 float relief=(1.-cure)*crown*flight;
 float planeHeight=height*(1.-flight)+(top?relief:0.);
 vec3 board=boardView(local,planeHeight);
 vec2 normalized=board.xy*.5+.5;
 vec2 px=uBox.xy+vec2(normalized.x,1.-normalized.y)*uBox.zw;
 vec2 landed=vec2(px.x/uScreen.x,1.-px.y/uScreen.y);
 // The inside leaf opens ahead of its mate and slides into the
 // middle ranks. The footing only releases to seat the final corners.
 if(footing)travel=smoothstep(.96,1.,flight);
 // Let the underleaf open down its own file before sharing the
 // horizontal contraction. It should not fly across a neighbouring pawn.
 vec2 screen=mix(wet.xy,landed,vec2(footing?travel:smoothstep(.32,1.,travel),travel));
 gl_Position=clipAt(vec3(screen,mix(wet.z,.079+.025*planeHeight,travel)));
 // Final square coordinates follow the material from its source. A fiber
 // which settles into one dark pore stays attached to that pore in flight.
 vLocal=.5*radius*unit/max(abs(unit.x),abs(unit.y));
 vBoardUv=(boardView(vLocal,0.).xy*.5+.5+${MARGIN})/(1.+2.*${MARGIN});
 vPerimeter=radius;vLevel=top?1.:0.;vFace=side?2.:top?0.:1.;
 int col=gl_InstanceID%8,row=gl_InstanceID/8;
 vFinish=vec4(float((col+row)%2==0),mass,flight,aState.w);
 vCell=vec2(col,row);vFilm=aFilm.xy;
}`;

export const INK_TILE_FRAGMENT=/* glsl */`#version 300 es
precision highp float;
in vec2 vLocal,vBoardUv;
in float vPerimeter,vLevel,vFace;
flat in vec4 vFinish;
flat in vec2 vCell,vFilm;
flat in float vFooting;
uniform sampler2D uBoard,uFolds;
uniform float uPhase;
out vec4 o;
${BOARD_NOISE}
${BOARD_PAPER}
void main(){
 float white=vFinish.x,mass=vFinish.y,flight=vFinish.z,seed=vFinish.w;
 float spread=vFilm.x,cure=vFilm.y;
 vec2 q=vLocal,p=vCell-3.5+q;
 float tooth=paperTooth(p),blot=washBlot(p,vCell),sediment=washGranules(p);
 // Circulation pulls a lamella around the thick center and along the wet
 // corners. The same spot in the paper catches it throughout absorption.
 vec2 center=vec2(.10*sin(seed),.09*cos(1.7*seed));
 vec2 eddy=q-center;
 float wave=uPhase+seed;
 float current=sin(wave+5.*eddy.y+.8*sin(4.*eddy.x-seed));
 vec2 curl=vec2(-eddy.y,eddy.x)*exp(-3.4*dot(eddy,eddy));
 vec2 drift=curl*(.32*current+.11*sin(2.*wave-6.*eddy.x));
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
 // A vein splits across the surface. Its reaching branches describe
 // the four corners before a rectangular silhouette is solid.
 float radius=length(q);
 float channel=abs(abs(q.x)-abs(q.y));
 float vein=exp(-22.*channel)*smoothstep(.12,.38,radius);
 float front=mass*1.26+.32*(ridge-.5)+.10*vein-.86*vPerimeter;
 float filled=smoothstep(-.12,.19,front);
 float optical=(.09+2.65*sheet*sheet)*smoothstep(0.,.63,edge+.43*(ridge-.51));
 optical+=filled*(1.25+1.6*sheet+.42*vein);
 optical+=flight*(.18+.68*centerMass)+spread*(.28+.62*corners);
 // Loose dye has a porous perimeter. Only the veins that carry
 // pigment acquire opacity as they wet the corners.
 float bloom=smoothstep(.09,.69,mass);
 optical*=mix(.12+.19*sheet,bloom+.22,bloom);
 float alpha=mix(1.-exp(-optical),1.,.89*spread+.11*cure);
 // A single light rakes the central mound and the raised meniscus. The
 // broad reflected strip follows the normal as the current banks the rim.
 float rim=exp(-pow((vPerimeter-.88)*9.,2.));
 float relief=.054*centerMass+.035*rim+.042*corners*(.65+.35*blot)
             +(.022*ridge+.010*roll)*(.65+centerMass);
 vec2 dx=dFdx(q),dy=dFdy(q);float determinant=dx.x*dy.y-dx.y*dy.x;
 vec2 slope=(abs(determinant)>1e-8)?
   (vec2(dy.y,-dy.x)*dFdx(relief)+vec2(-dx.y,dx.x)*dFdy(relief))/determinant:vec2(0.);
 vec3 n=normalize(vec3(-clamp(slope.x,-1.,1.),1.,-clamp(slope.y,-1.,1.)));
 float key=dot(n,normalize(vec3(-.45,.84,.30)));
 float silver=exp(-pow((n.x+.19+.26*n.z)*5.8,2.))*smoothstep(.67,.96,key);
 float leading=exp(-abs(front)*21.)*smoothstep(.09,.28,mass);
 float bead=exp(-abs(vPerimeter-.965)*36.)*filled;
 float glint=silver*(.07+.22*rim+.17*corners)*(.50+.50*ridge)
   +(.12+.27*silver)*bead+.27*leading;
 float lip=smoothstep(.31,.79,fold);
 vec3 carbon=mix(vec3(.037,.063,.076),vec3(.21,.285,.31),lip*(.54+.46*second));
 vec3 pearl=mix(vec3(.27,.40,.45),vec3(.94,.96,.90),.73*lip+.27*second);
 vec3 grain=texture(uBoard,vBoardUv).rgb;
 // The final paper's actual raised fibers take ink first. Broad puddles and
 // deep pores absorb later. Their gradients stay registered to the grain.
 float fiber=clamp(.50*tooth+.29*(1.-blot)+.21*sediment,0.,1.);
 float localCure=smoothstep(.23*(1.-fiber),1.-.23*fiber,cure);
 float pooled=spread*(.42*corners+.24*centerMass+.32*blot);
 // The ragged feed turns into a smooth, reflective pool before
 // resolving into paper. Keep a slender highlight around its wet rim.
 vec3 pooledColor=mix(vec3(.063,.110,.127),vec3(.704,.814,.81),white);
 vec3 liquid=mix(mix(carbon,pearl,white),pooledColor,.57*filled)*(1.-.26*pooled);
 liquid=mix(liquid,grain,flight*(.13+.27*spread));
 liquid*=1.-.32*centerMass*smoothstep(.54,.97,mass);
 liquid+=vec3(.87,.96,1.)*(glint+.045*(tooth-.5)+.17*bead);
 // The reflected underleaf is thin until it opens toward the centre
 // of the board. Keep the unbound lip translucent as it takes its seat.
 float open=mix(.27+.73*smoothstep(.08,.87,flight),1.,vFooting);
 alpha*=open*smoothstep(.21,.80,mass);
 float rail=exp(-abs(vPerimeter-.966)*42.)*(1.-cure);
 liquid+=vec3(.57,.83,.88)*rail*(.30+.14*silver);
 float foot=vFace>1.5?mix(.62,.93,vLevel):(vFace>.5?.78:1.);
 vec3 color=mix(liquid*foot,grain,localCure);
 if(alpha<.012)discard;
 o=vec4(color*alpha,alpha);
}`;
