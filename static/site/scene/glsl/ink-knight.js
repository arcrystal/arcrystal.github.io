// The eye reflection follows the camera. The moving dye and lacquer read
// the same two pigment fields as the other figures throughout the pass.
export const INK_KNIGHT_LIGHT=/*glsl*/`
uniform float uCameraP;
float knightBump(float x){return exp(-x*x);}
vec3 knightLight(vec3 q,vec3 n,vec3 V,vec3 wood,float theta,float lod,out float alpha){
 vec3 anchor=q/uModel.z;
 float h=anchor.y;
 float nv=clamp(dot(n,V),0.,1.),edge=1.-nv;
 float skylight=smoothstep(-.62,.72,n.y-.54*n.x);
 float rim=edge*edge*skylight;
 vec2 eye=q.xy-vec2(.160,.815);
 eye.y-=eye.x*.26;
 float socket=length(eye*vec2(1.,1.29));
 vec2 snout=q.xy-vec2(.349,.607);
 snout.y+=.48*snout.x;
 float nose=length(snout*vec2(1.,1.46));
 vec3 dye=vec3(0.);
 float transmission=1.,crest=0.,age=0.;
 float start=uDepositionTimes.x,span=uDepositionTimes.y-start;
 float elapsed=(uMaterialP-start)/span;
 if(elapsed<1.065){
  vec3 view=rotateBody(V);
  // The front sheet rolls up the neck and out along the muzzle. A
  // smaller returning current turns about the cheek. Retain the twist
  // through the depth of the fold but let the deeper ink slip behind.
  // A complete turn must give the same pose when a long pause ends.
  float turn=theta+.13*sin(2.*theta);
  float supportWeight=smoothstep(.46,.83,uMassFraction);
  // Before the skin closes, the first occupied surface can be a tiny
  // detached wisp. Anchor the sampling planes on the horse's axis so
  // the whole interior doesn't jump when that wisp crosses the ray.
  vec3 axis=anchor-dot(anchor-vec3(0.,.5,0.),view)*view;
  float moment=0.;
  for(int j=0;j<10;j++){
   float depth=.405-.09*float(j);
   vec3 at=axis+depth*view;
   vec3 local=(at-vec3(0.,.5,0.))*uModel.z;
   float amount=bodyMoments(uBody,local).x;
   if(amount<.00002)continue;
   float support=(1.-exp(-14.*amount))*wetFill(sculptureCoordinates(local));
   if(supportWeight>0.)support*=1.-supportWeight*smoothstep(-.008,.056,shape(3,at*uModel.z));
   vec2 arc=at.xy-vec2(.085,.492);
   vec2 cheek=at.xy-vec2(.068,.69);
   float eddy=exp(-35.*dot(cheek,cheek));
   float sweep=2.15*length(arc)+2.3*at.z+eddy*(1.03*sin(theta-1.)+.42);
   vec2 path=wheel(sweep)*arc;
   vec4 curl=textureLod(uRollVolume,vec3(path,.31*at.z+turn/6.2831853),.42);
   // The crease, optical depth and backlight of each ply come from
   // different channels of the same folded ink study.
   vec2 uv=vec2(.68*path.x,.88*path.y)+.088*(curl.xy-.5);
   uv+=vec2(.078*sin(turn),.14*cos(turn))+.037*curl.zw;
   vec3 ply=textureLod(uWallStudy,uv,lod+.20).rgb-.5;
   vec3 fibre=textureLod(uWallStudy,uv*2.45+.073*ply.rg,lod+.44).rgb-.5;
   float ridge=.79*ply.g+.27*ply.b+.31*fibre.r;
   float billow=smoothstep(-.24,.32,ridge+.27*(curl.a-.5));
   float veil=smoothstep(-.32,.35,ply.r+.42*fibre.g);
   float layer=support*(.52+.28*billow+.19*veil);
   float light=max(0.,.20+1.1*ply.b+.42*ply.r+.51*fibre.b+.32*ridge);
   float film=.56+.44*sin(9.*ply.r+4.*fibre.g+6.*at.z);
   vec3 silk=mix(vec3(.14,.13,.29),vec3(.19,.55,.72),film);
   vec3 tint=mix(vec3(.0008,.0015,.004),vec3(.007,.017,.047),billow*billow);
   float scatter=(.78+.13*at.y+supportWeight*(.46*skylight+.17*edge-.22))*(.26+.74*veil);
   dye+=transmission*layer*(tint+silk*(light*light+.042*billow)*scatter);
   moment+=transmission*layer*depth;
   crest+=transmission*layer*ridge;
   transmission*=1.-layer;
   if(transmission<.012)break;
  }
  vec3 skin=(axis+moment/max(.001,1.-transmission)*view)*uModel.z;
  vec4 pigment=density(skin-vec3(0.,.5*uModel.z,0.));
  vec2 wrap;
  age=settingFront(skin,bodyPhase(pigment.xyz),pigment,wrap);
  // A thin skin returns across the cheek. Its turning edge foreshadows
  // the carved cheekbone that will catch the same light as it seals.
  vec2 radius=skin.xy-vec2(.057,.716);
  radius.y+=.22*radius.x+.031*sin(9.*radius.x-turn);
  float curl=exp(-12.*dot(radius,radius));
  vec2 path=wheel(3.74*curl+.90*sin(turn)+.92*skin.z)*radius;
  vec2 uv=path*vec2(.92,1.25)+vec2(.49+.083*sin(turn),.32+.076*cos(turn));
  vec3 veil=textureLod(uWallStudy,uv,lod).rgb-.5;
  vec3 fringe=textureLod(uWallStudy,uv*1.56+.062*veil.gb,lod+.31).rgb-.5;
  float folds=clamp(.33+veil.b+.64*veil.r+.56*fringe.r,0.,1.);
  float charge=folds*folds*(1.-transmission)*curl;
  vec3 silver=mix(vec3(.19,.14,.38),vec3(.34,.71,.77),smoothstep(-.15,.23,veil.g+.53*fringe.g));
  dye+=silver*charge*(.23+.14*skylight+.08*edge);
  dye/=max(.025,1.-transmission);
  crest+=.32*curl*(folds-.4);
  crest*=1.-smoothstep(.965,1.05,elapsed);
 }
 // Following the last pleats as they stop moving makes the change in
 // reflectivity travel across the face, rather than wiping a straight
 // stripe from head to foot.
 // Age follows the centre of absorption. Hold the horse in moving
 // carbon before the cheek catches light, then let the reflection swim
 // through the collar into the foot. The last wet pocket closes softly.
 float lag=.084*(.58-h)+.036*tanh(2.*(.20-age))+.016*sin(q.x*11.+q.y*5.)+.029*tanh(crest);
 float glaze=smoothstep(.70,.982,elapsed-lag)*smoothstep(.65,.962,uMassFraction);
 glaze=mix(glaze,1.,smoothstep(.982,1.064,elapsed));
 float line=4.*glaze*(1.-glaze);
 vec3 r=reflect(-V,n);
 float band=r.x+.33*r.y+.16-.10*sin(7.*q.y+2.);
 float window=knightBump(6.8*band)*smoothstep(-.24,.9,r.y);
 // The lacquer retains fine, lengthwise striations from the current.
 // A raking source picks out the turned base and the carved mane.
 vec2 grainUV=vec2(q.x+.16*q.z-.39*q.y*q.y,.23*q.y+.04*q.z);
 vec3 grain=textureLod(uWallStudy,grainUV*1.68,lod+.6).rgb-.5;
 float grainLight=.95+.30*grain.r+.09*grain.g;
 vec3 black=wood*vec3(.18,.25,.40)*grainLight+vec3(.0006,.0012,.0034);
 black+=vec3(.24,.47,.64)*(.62*rim+.31*window)*grainLight;
 black+=lamp(n,V,LKEY,KEY,vec3(.036),mix(.30,.14,glaze))*.6;
 float shoulder=knightBump((r.y-.49-.27*r.x+.053*grain.g)/.104);
 black+=vec3(.079,.15,.20)*shoulder*smoothstep(.1,.72,r.z)*(.34+.42*edge);
 vec2 cheek=(q.xy-vec2(.068,.709))/vec2(.114,.133);
 float jaw=length(cheek);
 black+=vec3(.025,.049,.07)*knightBump((jaw-.95)/.28)*smoothstep(.06,.94,-cheek.x+.42*cheek.y);
 float s=max(0.,q.y-.54);
 float mane=q.x+.217-.13*(q.y-.54)-.88*s*s;
 float fall=smoothstep(.31,.55,q.y)*(1.-smoothstep(.78,.94,q.y));
 float brush=knightBump(mane/.052)*fall;
 float bevel=knightBump((mane+.008)/.009)*fall;
 black*=1.-.58*fall*knightBump((mane-.004)/.007);
 black+=vec3(.038,.076,.095)*(.75*bevel+brush*(.42+.72*grain.r));
 // Thin wet margins scatter violet to turquoise. A denser sheet
 // beneath the lacquer turns the same light into a narrow reflection.
 float skin=smoothstep(.29,.76,uMassFraction);
 float film=smoothstep(-.33,.35,crest+.23*sin(8.*h-theta));
 vec3 lustre=mix(vec3(.20,.14,.34),vec3(.23,.56,.68),film);
 dye+=lustre*skin*(.57*rim+.14*window+.13*shoulder*smoothstep(.1,.72,r.z));
 // Light catches the wet cheek before the collar sets. Only the dye
 // already drawn into the face reflects it. Keep transmission intact.
 float cheekSet=smoothstep(.42,.80,uMassFraction-lag)*smoothstep(.41,.74,h);
 float sheen=mix(glaze,1.,.52*cheekSet);
 vec3 c=mix(dye,black,sheen)+vec3(.13,.34,.46)*line*(.029+.52*rim+.21*window+.088*max(0.,crest));
 alpha=mix((1.-transmission)*(.99-.047*smoothstep(-.092,.36,crest)),1.,glaze);
 // Shade the carved recesses, then let a single small reflection pass
 // over the cornea. The inlay stays dark on either side of the glint.
 float eyeSet=max(smoothstep(.72,.91,elapsed),smoothstep(.52,.78,uMassFraction));
 c*=1.-eyeSet*(.98*(1.-smoothstep(.014,.030,socket))+.88*(1.-smoothstep(.008,.024,nose)));
 float lower=smoothstep(-.006,.021,-eye.y);
 float lid=knightBump((socket-.025)/.005)*lower;
 float iris=knightBump((socket-.012)/.004)*lower;
 float brow=knightBump((socket-.035)/.007)*smoothstep(.006,.020,eye.y);
 c+=eyeSet*vec3(.056,.139,.19)*(.80*lid+.28*iris+.31*brow);
 c+=sheen*vec3(.036,.081,.105)*knightBump((nose-.021)/.005)*smoothstep(.003,.017,-snout.y);
 float time=(uCameraP-.818)/.010;
 float pulse=1.-smoothstep(.0,1.,abs(time));
 vec2 ray=eye-vec2(-.006+.013*time,.005);
 float pin=dot(ray,ray);
 vec2 axes=wheel(.43)*ray;
 float star=exp(-360.*abs(axes.x)-58.*abs(axes.y))+exp(-290.*abs(axes.y)-27.*abs(axes.x));
 c+=vec3(.79,.96,1.)*(.028*glaze*exp(-19000.*dot(eye,eye))+
     pulse*(2.1*exp(-11500.*pin)+.15*exp(-640.*pin)+.62*star));
 return c;
}
`;
