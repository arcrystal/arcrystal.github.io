import { INK_RECEIVER_LENS } from './ink-pigment-resolve.js';
import { CLOUD_GATHER_GLSL } from '../ink-material-config.js';
import { TANK_GLSL } from '../ink-tank.js';
import { INK_MATERIAL_OPTICS } from './ink-material-optics.js';
import { INK_MATERIAL_VOLUME_SAMPLING } from './ink-material-volume-sampling.js';
import { INK_SMOKE_FLOW } from './ink-material-smoke.js';
import { INK_MATERIAL_WATER_LIGHT } from './ink-material-water-light.js';
import { MEMBRANE_PROFILE_GLSL } from '../ink-material-membrane.js';

// Keep the splat's conservative raster bounds tied to the material's
// actual optical gain. The dye channels are centered 8-bit samples.
const mistGain={dense:2.05,ridge:.53,pocket:1.85,grain:.21};
export const MIST_ALPHA_CUTOFF=.0006;
export const MIST_MAX_GAIN=Math.ceil(1.01*2**(.5*mistGain.dense+mistGain.ridge+mistGain.pocket+.5*mistGain.grain));
// A cell of the transported membrane owns a fixed share of one parcel.
// Its material UV covers exactly [0,1]². Dividing by the *current* area
// Jacobian keeps the optical column tied to that mass as the cell stretches,
// rolls, or gathers. Adjacent cells meet without independent opacity fades.
export const INK_MATERIAL_SHEET_FS=/*glsl*/`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uDepth,uFigures,uHeads;
uniform int uHeadCells,uMistSamples;
uniform bool uNoReceiver;
uniform vec2 uSize;
${INK_RECEIVER_LENS}
uniform float uAspect;
uniform vec4 uCam;
in vec3 vTank,vNormal;
in float vCarriedDepth;
in vec2 vPatch,vGlobalUV;
flat in float vMass,vThickness,vWidth,vWhite,vHeadPhase;
in float vPhase,vMistDepth;
flat in float vMistRadius2;
flat in float vProfileScale,vSheetSeed;
flat in int vDrop;
flat in vec3 vHeadCenter,vHeadHalf;
layout(location=0)out vec4 rear;
layout(location=1)out vec4 front;
${TANK_GLSL}
${INK_MATERIAL_OPTICS}
${INK_MATERIAL_VOLUME_SAMPLING}
${INK_MATERIAL_WATER_LIGHT}
${INK_SMOKE_FLOW}
${MEMBRANE_PROFILE_GLSL}

vec3 sheetView(vec2 uv){
 vec3 ray=tankRayPoint(uv,1.,uCam,uAspect)-tankRayPoint(uv,0.,uCam,uAspect);
 return normalize(ray*vec3(uAspect,1.,1.));
}
float coreTransmission(vec3 p,vec3 physicalDirection){
 vec3 direction=physicalDirection/vec3(uAspect,1.,1.);
 vec3 safeDirection=vec3(direction.x<0.?-1.:1.,direction.y<0.?-1.:1.,direction.z<0.?-1.:1.)*max(abs(direction),vec3(1e-6));
 vec3 a=(vHeadCenter-vHeadHalf-p)/safeDirection,b=(vHeadCenter+vHeadHalf-p)/safeDirection;
 vec3 entry=min(a,b),leave=max(a,b);
 float near=max(0.,max(entry.x,max(entry.y,entry.z))),far=min(leave.x,min(leave.y,leave.z));
 if(far<=near)return 1.;
 float distance=far-near,tau=0.;
 // Three-point Gaussian quadrature over this source's occupied volume. The
 // same bounded integral handles core shadows and a skirt behind the core.
 vec3 scale=.5*float(uHeadCells)/vHeadHalf;
 vec3 first=(p-vHeadCenter+direction*near)*scale+vec3(.5*float(uHeadCells)-.5);
 vec3 span=direction*distance*scale;
 for(int j=0;j<3;j++){
  float at=j==0?.112701665:j==1?.5:.887298335;
  float weight=j==1?.444444444:.277777778;
  vec3 sampleAt=first+at*span;
  // A nearly parallel ray uses the guarded reciprocal above. Retain
  // the exact outside test, even for its grazing half-texel samples.
  if(any(lessThan(sampleAt,vec3(-.5)))||any(greaterThan(sampleAt,vec3(float(uHeadCells)-.5))))continue;
  int z=int(floor(sampleAt.z));
  float a=inkVolumeSlice(uHeads,uHeadCells,vDrop,sampleAt.xy,z);
  float b=inkVolumeSlice(uHeads,uHeadCells,vDrop,sampleAt.xy,z+1);
  tau+=weight*max(0.,mix(a,b,fract(sampleAt.z)));
 }
 tau*=coreInkExtinction(vHeadPhase)*distance;
 return exp(-min(10.,tau));
}
void scatterMist(){
 float r2=dot(vPatch,vPatch);
 vec2 coord=vGlobalUV;
 float turn=plumeRollClock(vDrop,uMaterialP,uJetDrift),seed=vSheetSeed;
 // Carry a sliver of the measured dye field on each side of the rolled
 // sheet. These optical coordinates stay with its material as it billows.
 vec3 dye=texture(uInkEddies,vec3(.42*coord.x,.49*coord.y,.022*turn+.095*vMistDepth)+seed*vec3(.31,.23,.13)).rgb-.5;
 vec2 chart=vec2(.48+.66*(coord.x-.5)+.13*sin(4.6*coord.y+seed),.73*coord.y+.14*coord.x+.47*seed);
 chart+=.19*dye.xy+vMistDepth*vec2(.079,-.037);
 vec2 gx=dFdx(chart),gy=dFdy(chart);
 if(r2>=vMistRadius2||vMass<=0.)discard;
 vec4 measured=textureGrad(uInkFolds,chart,gx,gy);
 float layer=measured.g-.5;
 float other=textureGrad(uInkFolds,chart*vec2(1.46,1.12)+.13*dye.yz+vec2(.14,.67),gx*vec2(1.46,1.12),gy*vec2(1.46,1.12)).g-.5;
 float bulk=textureGrad(uInkFolds,chart,6.*gx,6.*gy).g-.5;
 // Thick strands collect pigment on one side of an eddy and leave
 // water-filled openings on the other. The finer residual belongs to
 // those same strands and crosses the soft thickness of the fold.
 float dense=.72*layer+.28*other;
 float ridge=layer-bulk;
 // A roll can fold a thin patch over the thicker tongue next to it.
 // Moving both banks in material coordinates keeps the hollow attached
 // to the same fan while its near edge lingers in the surrounding water.
 float pocketAt=.50+.16*sin(seed+3.6*coord.x)+.09*dye.z;
 float across=coord.y-pocketAt+.095*sin(5.7*coord.x+seed);
 float split=(exp(-66.*(across+.14)*(across+.14))-exp(-66.*across*across))
             *smoothstep(.06,.28,coord.y)*(.55+.45*sin(seed+3.1*coord.x));
 float fineDye=measured.b-.5;
 float column=vMass*inkMistKernel(r2)*exp2(${mistGain.dense}*dense+${mistGain.ridge}*ridge+${mistGain.pocket}*split+${mistGain.grain}*fineDye);
 float tau=${CLOUD_GATHER_GLSL}*column*freeInkExtinction(vPhase),alpha=1.-exp(-min(16.,tau));
 if(alpha<${MIST_ALPHA_CUTOFF})discard;
 vec2 uv=gl_FragCoord.xy/uSize;
 vec3 V=sheetView(uv),L=normalize(vec3(-.42,-.72,.55));
 alpha*=coreTransmission(vTank,V);
 float light=coreTransmission(vTank,L);
 // Milk scatters in all directions. Carbon absorbs most of this light;
 // a crease turning toward the window has a narrow, neutral-silver face.
 float face=.5+.5*dot(vNormal,L);
 float ply=textureGrad(uInkFolds,chart+vec2(-.026,.018),gx,gy).g-.5;
 float relief=clamp(2.8*(ply-layer)-1.15*ridge,-.76,.71);
 vec3 milk=vec3(.085,.139,.18)+vec3(.65,.59,.47)*(.26+.59*sqrt(light)+.15*face);
 // Near a tangency both shoulders contribute through the packet depth.
 // Their light crosses continuously as the turning curl presents its back.
 float orientation=2.*smoothstep(-.24,.24,dot(vNormal,V))-1.;
 float key=(.28+.72*smoothstep(-.40,.75,orientation*dot(vNormal,L)))*(.32+.68*sqrt(light));
 float shoulder=smoothstep(.026,.24,.53*ply+.47*layer-.40*other);
 float silver=key*(.55*smoothstep(-.008,.23,ply-layer+.28*other)+.83*shoulder);
 vec3 carbon=vec3(.0018,.0041,.012)+vec3(.009,.018,.032)*key
            +vec3(.13,.22,.30)*silver*(.66+.34*exp(-.48*tau));
 vec3 shade=inkDisplay(mix(carbon,milk,vWhite)*exp2(relief-.58*dense-.23*(1.-light)));
 vec4 ink=vec4(shade*alpha,alpha);
 if(uNoReceiver){rear=ink;return;}
 float depth=1.-texture(uDepth,umReceiver(uv)).r,solid=texture(uFigures,umReceiver(uv)).a;
 if(solid>.01&&vCarriedDepth>depth)front=ink;else rear=ink;
}
void main(){
 if(uMistSamples>0){
  rear=vec4(0.);front=vec4(0.);scatterMist();return;
 }
 // Compute derivatives before conditional discard. These are perspective-
 // correct derivatives of the actual tessellated surface, not a flat-card
 // area estimate or a thickness texture pasted onto the plume.
 vec3 physical=vTank*vec3(uAspect,1.,1.);
 vec3 dx=dFdx(physical),dy=dFdy(physical);
 vec2 ux=dFdx(vPatch),uy=dFdy(vPatch);
 float uvArea=abs(ux.x*uy.y-ux.y*uy.x);
 float surfaceArea=length(cross(dx,dy));
 vec2 footprint=fwidth(vGlobalUV);
 rear=vec4(0.);front=vec4(0.);
 if(vMass<=0.||uvArea<1e-12||surfaceArea<1e-14)discard;
 float jacobian=surfaceArea/uvArea;
 // The fixed concentration fringe is normalized by its exact cell integral.
 // It thins the chart's perimeter without discarding any transported mass.
 float column=vMass*inkMembraneProfile(vGlobalUV)*vProfileScale/max(jacobian,1e-10);
 float thickness=max(vThickness,1e-5);
 vec2 uv=gl_FragCoord.xy/uSize;
 vec3 V=sheetView(uv);
 vec3 N=length(vNormal)>1e-6?normalize(vNormal):normalize(cross(dx,dy));
 float facing=dot(N,V),facingPixel=max(.0001,length(vec2(dFdx(facing),dFdy(facing))));
 if(dot(N,V)<0.)N=-N;
 float nv=max(0.,dot(N,V));
 // A finite cell cannot give an infinite grazing path. This smooth width /
 // thickness regularization bounds the path by the cell's physical span.
 // Convolve the finite sheet width with a pixel in tank units. Without
 // this term a nearly edge-on subpixel sheet becomes a dotted bright wire.
 float pixelWidth=tankW(vTank.z,uCam)/max(1.,uSize.y*uCam.z);
 vec4 params=plumeFlowParams(vDrop,uMaterialP,uAspect);
 float suspension=suspendedFolds(params.x,vPhase);
 float donor=1.-smoothstep(.69,.85,uMaterialP);
 float effectiveThickness=length(vec2(thickness,suspension*1.3*pixelWidth));
 float aspect=effectiveThickness/max(vWidth,thickness);
 float viewFactor=sqrt(nv*nv+aspect*aspect+.035*suspension*donor);
 float tau=${CLOUD_GATHER_GLSL}*column*sheetInkExtinction(vPhase,column)/max(viewFactor,1e-4);
 float folds=0.,edgeLight=0.,pocketShadow=0.,filaments=0.;
 if(suspension>.001){
  float roll=plumeRollClock(vDrop,uMaterialP,uJetDrift),seed=inkJetSource[vDrop].z;
  vec3 flow=smokeFlow(vTank,vDrop,params,roll,uAspect);
  float lod=smokeDetailMip(params,uSize.y,vTank.z);
  folds=smokeOptics(flow,seed,lod).x;
  // Rolled seams and the fine film between them travel with the sheet.
  // Crest and pocket are adjacent on this patch, so the same lit margin
  // changes its shape continuously as the surface fans and turns.
  vec2 coord=vGlobalUV;seed=vSheetSeed;
  float seam=.56+.19*sin(4.6*coord.y+seed)+.055*sin(9.*coord.y-seed);
  float collecting=1.-donor;
  vec2 chart=vec2((coord.x-seam)*.70+.095*sin(8.4*coord.y+seed),.86*coord.y+.13*coord.x)+seed*vec2(.37,.71);
  vec3 study=texture(uInkFolds,chart).rgb-.5;
  // The thick part of a curtain has more than one ply. The nearby ply
  // casts a soft interior shadow; only small portions of its crumpled
  // edge face the window at a time.
  float oblique=texture(uInkFolds,chart*vec2(1.8,1.24)+vec2(.11*coord.y,.32)).g-.5;
  // One ply stretches as it flows into the intake. The second catches
  // an intermittent line of reflected light across the turning seam.
  float carried=mix(.76*study.g+.24*oblique,study.r,collecting)+.25*study.b;
  filaments=(1.-.77*collecting)*smoothstep(.04,.31,max(study.g,oblique-.06)+.36*study.b);
  float d=coord.x-seam-.12*carried;
  float exposed=(1.-.34*collecting)*smoothstep(.04,.38,coord.y);
  float vein=exp(-d*d/.009);
  edgeLight=vein*(.88+.59*carried+.65*filaments)*exposed;
  pocketShadow=exp(-(d+.14)*(d+.14)/.014)*exposed*(1.-.66*oblique);
  folds=mix(folds,carried,.82+.18*collecting);
  // Transmission varies across the folds of the same material membrane;
  // the thinnest veils show the water through several overlapping plies.
  // Leave the shoulder concentrated along its curved seam while the
  // flanks thin out. Each sheet retains a distinct luminous leading edge.
  float sheetOptics=exp2(suspension*(1.37*folds+.24*filaments+.53*edgeLight-.44*pocketShadow));
  tau*=mix(1.+.83*folds*suspension,sheetOptics,donor);
  tau*=mix(1.,.42+.76*vein,suspension);
 }
 tau*=ivoryDraw(tau,vWhite);
 float alpha=1.-exp(-min(16.,tau));
 // At grazing incidence the projected film may cover only a fraction
 // of one pixel. Integrate that coverage before lighting its narrow rim.
 // The suspended ink has a diffuse outer skin. Near a projected turn,
 // facing / its screen derivative estimates distance to the silhouette
 // in pixels. Integrate a wider fringe through a quiet veil than a
 // compact crease, instead of leaving a razor line at that tangent.
 float fringeWidth=mix(4.2,2.4,filaments);
 float grazing=smoothstep(.008+.045*(1.-filaments),.34,nv)
               *smoothstep(0.,fringeWidth,nv/facingPixel);
 // A drawn-out sheet can become subpixel even after the stem closes.
 // Keep integrating the footprint until the last ply has been deposited.
 float coverage=inversesqrt(1.+96.*dot(footprint,footprint))*mix(1.,grazing,suspension);
 alpha*=coverage;
 // Transmission can only reduce this alpha. Avoid a shadow march for
 // fragments whose final coverage is already below the discard threshold.
 if(alpha<.0001)discard;
 alpha*=coreTransmission(vTank,V);
 if(alpha<.0001)discard;

 vec3 L=normalize(vec3(-.42,-.72,.55));
 float shadow=coreTransmission(vTank,L);
 float nl=dot(N,L),thin=exp(-.42*tau),cohesion=inkCohesion(vPhase);
 // Thin folds carry cool light through their backs. The pigment itself stays
 // charcoal/pearl, with the same exposure as the occupied cloud and body.
 float transmission=thin*max(0.,-nl);
 vec3 color=inkWaterLight(vWhite,N,V,L,cohesion,tau,shadow);
 color+=mix(vec3(.10,.15,.18),vec3(.09,.12,.13),vWhite)*transmission;
 // A smoky veil scatters light from both sides. Its broad scattered lobe
 // avoids a specular outline on membranes seen almost exactly edge-on.
 float light=.24+.47*sqrt(shadow)+.29*abs(nl);
 vec3 carbon=vec3(.002,.004,.011)+vec3(.008,.019,.042)*light;
 vec3 milk=vec3(.13,.19,.25)+vec3(.79,.72,.58)*light;
 color=mix(color,mix(carbon,milk,vWhite),suspension*.86)*exp2(1.13*folds*suspension);
 // Grazing side light picks out just one turning crease. The cupped
 // reverse holds a soft shadow even in milk, exposing its thickness.
 float key=(.26+.74*abs(nl))*(.36+.64*smoothstep(.04,.52,nv));
 color*=exp2(-1.15*pocketShadow*suspension);
 color+=mix(vec3(.063,.099,.177),vec3(.39,.355,.292),vWhite)
        *(.64*edgeLight+.35*filaments)*key*suspension*(.28+.72*sqrt(shadow))*(.25+.75*thin);
 // Carbon keeps a dark hollow. Only the crease turning toward the side
 // light picks up the cool silver reflection from the surface.
 float facingWindow=smoothstep(-.22,.74,nl)*(.28+.72*sqrt(shadow));
 color+=vec3(.12,.15,.16)*(1.-vWhite)*suspension*donor
        *facingWindow*(.50*edgeLight+.85*filaments)*(.45+.55*thin);
 vec4 material=vec4(inkDisplay(color)*alpha,alpha);
 if(uNoReceiver){rear=material;return;}
 float surface=1.-texture(uDepth,umReceiver(uv)).r,solid=texture(uFigures,umReceiver(uv)).a;
 float opticalDepth=vCarriedDepth;
 if(solid>.01&&opticalDepth>surface)front=material;else rear=material;
}`;
