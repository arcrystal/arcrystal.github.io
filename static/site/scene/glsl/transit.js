// Transit grounds (mode 8): what lies under a seam's flying units. Wherever a point is at rest it is
// its live world, drawn exactly as the band beside it, so the strip has no edges. Only what moves
// or has been torn open reads the half-resolution snapshots (uTexA above, uTexB below). q is the
// point in the strip (CSS px, y down), px the same point on screen (for the worlds), F the front.
import { BOW_TIME } from './vortex-burst.js';
import { SHOCK } from './vortex-release.js';
import { FORMATION } from './vortex-formation.js';
export const TRANSIT = SHOCK + FORMATION + BOW_TIME + /* glsl */ `
vec2 tUV(vec2 q) { return vec2(q.x / uRegion.z, 1.0 - q.y / uRegion.w); }
vec3 texA(vec2 q) { return texture(uTexA, tUV(q)).rgb; }
vec3 texB(vec2 q) { return texture(uTexB, tUV(q)).rgb; }

// Each seam is told apart by its process (flight.js, reach.js): a vortex for Science, crystal
// condensation for Racing, the mountains rising for Outdoors and circles of confusion for Photography.
// P = transitP(p). The Photography → Chess passage owns its own layers in order/mount.js.

// About Me → Science. Reflections on the engraved river stretch out
// beneath the bridge. As their foreshortening relaxes the dark spaces
// between the glints open into the sky.
uniform vec4 uFieldView; // projected pole centre, scale and arrival at the live instrument
vec3 riverSky(vec2 q, vec2 px, vec3 sky, float P) {
  vec2 uv=q/uView;
  float travel=uRiver.w;
  float lit=smoothstep(.008,.42,travel);
  float water=1.-smoothstep(-.066,.133,P);
  float depth=(q.y-uRiver.y)/uView.y;
  if(depth<0. || lit==0.) return sceneHouse(px);
  float spread=smoothstep(.03,.93,travel);
  // The four cars occupy x=166..726 of the 1000-unit drawing. The
  // nearest ripples pull apart faster as the virtual eye comes down.
  float farBank=uRiver.x+.446*uRiver.z;
  float centre=mix(farBank,.5*uView.x,spread);
  float x=(q.x-centre)/mix(uRiver.z,uView.x,spread);
  // The tide rises with the page, with only a slow slip after the
  // shore passes. Keep the fine glints from racing down the screen.
  float y=uv.y+.024*travel+.049*depth;
  float aspect=clamp(uView.x/uView.y,.5,1.7);
  vec2 p=vec2(x*(5.+5.*aspect),y*112.);
  float roll=noise(p*vec2(.27,.19)+.047*T);
  float ripple=fbm3(p+vec2(2.4*roll,roll*3.-.19*T));
  float glints=noise(p*vec2(2.4,3.44)+vec2(roll,ripple*3.));
  float swell=(roll-.47)*.103+(ripple-.5)*.043;
  float horizon=max(uRiver.y/uView.y+.112,.12-.35*smoothstep(-.01,.153,P));
  // In daylight let the reflected bank turn under the first gold curl.
  // Leave a light margin behind the masthead until the sky takes over.
  float trough=smoothstep(.27,.75,travel)*(1.-smoothstep(.0,.10,P));
  float cover=smoothstep(.04,.16,uv.y+.37*swell);
  horizon-=.139*trough*cover*(1.-uNight);
  float v=uv.y-horizon-.11*x*x+swell;
  float sea=smoothstep(.0,.17,travel)*smoothstep(-.092,.202,v-.56*(1.-smoothstep(.0,.48,travel)));
  sea*=smoothstep(.0,.072,depth);
  // Indigo under the reflection gives the copper a dark shoulder even
  // in daylight. Leave a thin illuminated bank until the gold takes off.
  vec3 blue=mix(vec3(.012,.096,.234),vec3(.003,.022,.063),uNight);
  vec3 river=mix(sky,blue,.78*water);
  vec3 paper=sceneHouse(px);
  vec3 shallow=mix(vec3(.253,.543,.681),vec3(.048,.183,.245),uNight);
  vec3 col=mix(paper,river,sea)+sea*(1.-sea)*(shallow-.23)*1.26;
  float gleam=smoothstep(.485,.91,.66*ripple+.34*glints);
  float edge=exp(-12.*abs(v-.014));
  float run=x+.12*(ripple-.5)+.13*spread*sin(uv.y*6.-travel*3.);
  float gold=exp(-51.*run*run)*(1.-smoothstep(.36,.98,uv.y)*.93);
  vec3 burn=mix(vec3(.028,.29,.63),vec3(1.,.472,.103),gold);
  vec3 dusk=mix(vec3(.12,.296,.42),vec3(.38,.181,.045),gold);
  col+=water*lit*smoothstep(.038,.162,depth)*(
    burn*gleam*(.21+.48*edge+.87*gold)
    +dusk*sea*(.23+.69*gold+.47*edge)*(.14+.68*ripple)
    +vec3(.94,.625,.222)*edge*edge*(.096+.29*gleam));
  return mix(col,sky,smoothstep(.04,.161,P));
}
vec3 windSky(vec3 sky, vec2 q, float P) {
  // Focus travels on the shock. Exposure follows the bank of the camera.
  // The far side catches daylight first on the way out. The shadow over
  // the moving pole gives way to the live aperture as it arrives.
  vec2 v=(q-uFieldView.xy)/uFieldView.z;
  v.y+=.24*v.x;
  float seat=1.-uFieldView.w;
  float nearWind=1./(1.+dot(v,v)*.91);
  float outside=1.-nearWind;
  float pull=smoothstep(.66,1.045,P+.133*outside);
  float close=seat*(1.-pull*outside);
  if(uNight>.5) {
    vec3 reflected=vec3(.006,.043,.054)*outside+vec3(.044,.014,.002)*max(0.,v.x)*nearWind;
    return sky+reflected*close;
  }
  // Remove the broad scattering of the daylight sky under the plasma,
  // keeping its sharp stars and the hot edge of the pressure wave.
  vec3 cold=mix(vec3(.009,.036,.125),vec3(.046,.243,.505),outside);
  vec3 reserve=cold+sky*vec3(.066,.093,.135);
  return mix(sky,reserve,close);
}
vec3 stormGround(vec2 q, vec2 px, float P) {
  // While the light is still confined to the river, nothing above
  // the shoreline sees the lensed sky or the approaching funnels.
  bool beforeLight=P<-.067 && uRiver.w<.665;
  if(beforeLight && q.y<uRiver.y)return sceneHouse(px);
  vec2 S=uRegion.zw;
  float U=uStorm.w;
  vec2 uv=q/S;
  vec2 pos=(q-.5*S)/U;
  float d=waveDepth(q);
  float focus=skyFocus(d);
  vec3 echo=lightEcho(q,d);
  vec3 live=focus>.37 ? windSky(sceneCosmos(px),q,P) : vec3(0.);
  if(focus>=1.)return live+echo;

  float flow=smoothstep(-.20,-.027,P);
  float fold=smoothstep(.35,.75,P);
  // The sky starts to wind into the narrowing gap just before contact.
  float pull=smoothstep(.105,contactP,P)*(1.-smoothstep(.25,.38,P));
  float spin=smoothstep(.21,.455,P)*(1.-fold);
  vec2 pivot=.5*S;
  vec2 rel=(q-pivot)/U;
  float r=length(rel);
  vec2 curved=rot(-(.24*spin+.1*pull)/(r+.19)-.56*fold)*rel;
  float charge=exp(-abs(d+.036)*16.)*smoothstep(.0,.10,uStorm.z/U);
  vec2 lens=q+mix(vec2(0.),(curved-rel)*.33*U,spin+fold+.67*pull);
  lens+=.097*charge*U*vec2(-rel.y-rel.x,rel.x-rel.y);
  vec3 behind=vortexBlur(uTexB,lens,S,1.-focus);
  // Keep the background continuous across individual star landings.
  float land=smoothstep(.25,.85,P+.19*uv.y);
  float scatter=mix(.47+.13*land+.30*fold,.14+.22*land+.45*fold,uNight);
  vec3 sky=vec3(.009,.021,.046)+windSky(behind,q,P)*scatter;
  if(P>-.022) sky+=cosmosStars(px)*smoothstep(-.022,.38,P)*(.25+.43*land);
  if(P<.94){
    // Blurred ionised gas behind the polar wind, sheared into two faint arms
    // by differential rotation; the dark centre silhouettes the core.
    float gas=fbm3(6.5*curved+vec2(.031*T,-P*.42));
    float wisps=fbm3(17.*curved+gas*2.);
    float ribbon=abs(curved.y+.13*curved.x+.132*(gas-.5));
    float bank=(.44*gas+.56*wisps)*exp(-4.3*ribbon);
    vec3 blue=mix(vec3(.067,.345,.68),vec3(.014,.37,.46),uNight);
    vec3 hot=mix(vec3(.55,.305,.132),vec3(.76,.236,.039),uNight);
    vec3 vapour=mix(blue,hot,smoothstep(-.22,.22,curved.x-.44*curved.y));
    // Light the gas above and below the fast ejecta. Dense folds cast
    // broken rays into the thinner, more distant layers of the same sky.
    float age=bowAge(P);
    if(age>0. && age<2.1){
      float fan=bowRadius(age);
      vec2 plane=pos-bowFollow(age)*(uFieldView.xy-.5*S)/U;
      float shift=plane.y+bowSlope(age)*plane.x;
      float steep=bowPitch(age);
      float axial=shift*inversesqrt(.024+.976*steep*steep);
      float height=axial/max(.16,fan);
      float lane=abs(fan-length(vec2(plane.x,axial*2.15)));
      float rim=exp(-abs(length(vec2(plane.x,axial*2.3))-fan*.84)*4.8);
      vec2 dir=pos/max(.025,r);
      float ray=noise(dir*18.+gas+age*.31);
      float scatter=.49*gas+.51*wisps;
      float ridges=exp(-abs(scatter+.19*ray-.64)*16.);
      vec3 heat=mix(vec3(.04,.26,.94),vec3(1.,.33,.072),smoothstep(-.23,.21,height+.43*(scatter-.5)));
      float peak=smoothstep(.0,.18,age)*(1.-smoothstep(.57,2.1,age))*(1.-smoothstep(.05,1.,r-fan));
      float light=rim*(.31+.69*ridges)+.28*ray*exp(-2.*lane);
      sky+=peak*heat*(.81*light+.29*ray*ridges)*exp(-1.45*abs(height))*smoothstep(.01,.31,r);
    }
    sky+=vapour*bank*bank*(.15+.65*pull+1.31*spin+.52*fold)*(1.-smoothstep(.79,.94,P))*smoothstep(.08,.315,r);
  }
  vec3 col=P<.161 ? riverSky(q,px,sky,P) : sky;
  if(beforeLight)return col;
  float bridge=smoothstep(.25,.359,P);
  if(P<.39){
    // Opposed cores of the two funnels collide at the zero crossing.
    float upper=1.-smoothstep(.44,.56,uv.y);
    float lower=max(smoothstep(.665,.878,uRiver.w),smoothstep(-.002,.058,P));
    float power=mix(lower,uFormation.z,upper)*flow*(1.-bridge);
    vec2 a=vec2(pos.x,tipDistance(uv.y)*S.y/U);
    float l=length(a);
    float hold=drawIn(P);
    col*=1.-.52*hold;
    // Focus the broad glow into two needles at the lip. Only the
    // tips themselves cast a sharp shadow across the slit.
    float blur=.00042+.43*abs(a.x);
    float facing=smoothstep(-blur,.00085+blur,a.y);
    power*=1.-.942*hold;
    vec3 cold=vec3(.023,.51,1.),hot=vec3(1.,.37,.056);
    vec3 tint=mix(cold,hot,upper);
    col+=power*(tint*(.43*exp(-l*10.)+.86*exp(-l*33.))+vec3(1.)*exp(-l*138.));
    // Incandescent gas converges on the tips. The short, bright
    // atmospheric bloom is local to the contact, never a white frame.
    float throat=exp(-12.*l);
    col+=power*pull*tint*(.22+1.23*throat)*throat;
    float tip=exp(-abs(a.x)/(.00156+.039*abs(a.y))-abs(a.y)*15.);
    float ember=exp(-abs(a.x)*132.-abs(a.y)*38.);
    vec3 needle=mix(cold,hot,1.-smoothstep(.498,.502,uv.y));
    col+=hold*facing*((vec3(1.32)+needle)*tip*1.75+needle*ember*.88);
    vec2 crosswind=vec2(pos.x,pos.y+.138*pos.x);
    float fire=smoothstep(contactP,.258,P)*(1.-smoothstep(.264,.326,P));
    float line=abs(crosswind.y), along=abs(crosswind.x);
    float spread=smoothstep(contactP,.29,P);
    float bead=smoothstep(contactP-.001,contactP,P)*exp(-abs(P-contactP)*256.-r*152.);
    col+=bead*vec3(2.7,2.49,2.16);
    vec3 flare=mix(vec3(.24,.61,1.),vec3(1.,.52,.17),smoothstep(-.18,.18,pos.x));
    col+=fire*(flare*exp(-line*25.-along*3.6)+vec3(.75,.92,1.)*
      (exp(-line*430.-along*(14.-spread*12.))*1.93+exp(-21.*r)*1.82));
  }
  col+=vec3(.13,.44,.73)*charge*.32;
  return mix(col,live,smoothstep(.41,1.,focus))+echo;
}
vec3 groundCubes(vec2 q, vec2 px, float P) {
  ivec2 n = ivec2(uGrid.xy);
  ivec2 c = clamp(ivec2(floor(q / uGrid.zw)), ivec2(0), n - 1);
  vec2 S = uRegion.zw;
  if (uSimOn > .5) {
    // Align the incoming stars with the overlay even during a fast wheel
    // seek. Restore the world's usual velocity distortion at both ends.
    float fixedSky=smoothstep(-.12,.0,P)*(1.-smoothstep(1.135,1.2,P));
    return stormGround(q,mix(px,q,fixedSky),P);
  }
  vec4 plan = texelFetch(uReach, c, 0);
  vec3 col;
  if (P <= plan.y) col = sceneHouse(px);
  else if (P >= plan.z) {
    float sh = vortexSharp(q, vortexLandNear(uReach, q, uGrid), P, S);
    col = sh < 1.0 ? vortexBlur(uTexB, q, S, 1.0 - sh) : vec3(0.0);
    if (sh > 0.8) col = mix(col, sceneCosmos(px), smoothstep(0.8, 1.0, sh));
  } else {
    vec3 paper = sceneHouse(px);
    vec2 e = abs(fract(q / uGrid.zw) - 0.5) * 2.0;
    col = mix(paper, paper * (0.86 - 0.06 * smoothstep(0.8, 1.0, max(e.x, e.y))), smoothstep(plan.y, plan.y + 0.03, P));
  }
  vec2 band = vortexBand(P, S);
  float amt = smoothstep(band.x - 30.0, band.x + 140.0, q.y) * smoothstep(band.y + 30.0, band.y - 140.0, q.y)
            * smoothstep(0.0, 80.0, band.y - band.x);
  return col + vortexCore(q, S.x * 0.5, -1.0, vortexRc(S), amt);
}

// Science → Racing: dew, then frost, on a cold pane over Science (glsl/dew.js, shared with the click).
vec3 groundDew(vec2 q, vec2 px, float P) { return dewMaterial(q, px, uRegion.zw, P, false, false).rgb; }

// Racing → Outdoors. Three layers of sheets peel from the foot of the screen up (flight.js sheetAt):
// the glacier's ice, then a topographic trail map, then tracing vellum, then the Outdoors page. Here
// is whichever layer still lies at each point: the ice cracking along its sheets' edges as the sweep
// nears, each layer's own face with the seams between its sheets, and under a sheet curling away the
// shade of its fold and the light it focuses, a shimmering caustic net. The sheets that peel and fly
// are units.js sheets.
vec3 underFold(vec3 col, SheetAt a, vec2 q) {
  if (a.u <= 0.0 || a.s <= a.f) return col;
  float L = a.g.w, R = L * 0.12, fly = sheetFly(a.u);
  float past = (a.s - a.f) * L;
  col *= 1.0 - 0.5 * exp(-past / (R * 2.2)) * (1.0 - fly);
  float band = exp(-past / (4.0 * R)) * (1.0 - exp(-past / R)) * (1.0 - fly);
  vec4 cv = voronoi(q * 0.06 + vec2(T * 0.25, -T * 0.18));
  float caus = smoothstep(0.12, 0.0, cv.y - cv.x);
  return col + (vec3(0.85, 0.94, 1.0) * (0.06 + 0.45 * caus) + vec3(1.0, 0.85, 0.55) * 0.08) * band;
}
float sheetSeam(SheetAt a) {
  float e = min(min(a.s, 1.0 - a.s) * a.g.w, min(a.w, 1.0 - a.w) * a.g.z);
  return smoothstep(1.6, 0.0, e);
}
vec3 sheetFace(int k, vec2 q, vec2 px, SheetAt a) {
  if (k == 0) {
    vec3 col = sceneGlacier(px);
    float pre = smoothstep(-0.7, 0.0, a.raw) * step(a.raw, 0.0);
    if (pre > 0.0) {
      float e = min(min(a.s, 1.0 - a.s) * a.g.w, min(a.w, 1.0 - a.w) * a.g.z);
      col = mix(col, vec3(0.42, 0.62, 0.86), smoothstep(1.4, 0.0, e) * pre * 0.4);
      col += vec3(0.9, 0.97, 1.0) * smoothstep(5.0, 2.0, e) * smoothstep(1.2, 2.0, e) * pre * 0.18;
      col += vec3(0.95, 0.98, 1.0) * step(0.985, hash(floor(q * 0.5))) * smoothstep(8.0, 0.0, e) * pre * (0.5 + 0.5 * sin(T * 7.0 + q.x));
    }
    return col;
  }
  vec3 col = k == 1 ? topoMap(q) : vellum(sceneFolio(px), q);
  return col * (1.0 - 0.22 * sheetSeam(a));
}
vec3 groundSheets(vec2 q, vec2 px, float P) {
  vec2 S = uRegion.zw;
  SheetAt above;
  for (int k = 0; k < SHEET_LAYERS; k++) {
    SheetAt a = sheetAt(k, q, S, P);
    if (sheetHere(a)) {
      vec3 col = sheetFace(k, q, px, a);
      return k > 0 ? underFold(col, above, q) : col;
    }
    above = a;
  }
  return underFold(sceneFolio(px), above, q);
}

// Outdoors → Photography: circles of confusion (glsl/lens.js groundLens).


vec3 transitGround(int a, vec2 q, vec2 px) {
  gCardMix = 0.0;
  float P = transitP(uH);
  if (a == 0) return groundCubes(q, px, P);
  if (a == 3) return groundDew(q, px, P);
  if (a == 2) return groundPeaks(q, px, P);
  return groundLens(q, px, P);
}
`;
