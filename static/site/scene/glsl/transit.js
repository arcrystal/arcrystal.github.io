// Transit grounds (mode 8): what lies under a seam's flying units. Wherever a point is at rest it is
// its live world, drawn exactly as the band beside it, so the strip has no edges. Only what moves
// or has been torn open reads the half-resolution snapshots (uTexA above, uTexB below). q is the
// point in the strip (CSS px, y down), px the same point on screen (for the worlds), F the front.
import { SHOCK } from './vortex-release.js';
import { FORMATION } from './vortex-formation.js';
export const TRANSIT = SHOCK + FORMATION + /* glsl */ `
vec2 tUV(vec2 q) { return vec2(q.x / uRegion.z, 1.0 - q.y / uRegion.w); }
vec3 texA(vec2 q) { return texture(uTexA, tUV(q)).rgb; }
vec3 texB(vec2 q) { return texture(uTexB, tUV(q)).rgb; }

// Each seam is told apart by its process (flight.js, reach.js): a vortex for Science, crystal
// condensation for Racing, the mountains rising for Outdoors, circles of confusion for Photography, ink
// finding order for Chess. P = transitP(p); uH is p itself.

// About Me → Science. The printed strokes lift from a shallow pressure
// wave on the paper. Darken along the same curved horizon, then look
// through the rising particle cloud onto a sky in soft focus. Reserve
// the live destination for the light front expanding from its own star.
vec3 stormGround(vec2 q, vec2 px, float P) {
  vec2 S=uRegion.zw;
  float U=uStorm.w;
  vec2 uv=q/S;
  vec2 pos=(q-.5*S)/U;
  float d=waveDepth(q);
  float focus=skyFocus(d);
  vec3 echo=lightEcho(q,d);
  vec3 live=focus>.37 ? sceneCosmos(px) : vec3(0.);
  if(focus>=1.)return live+echo;

  float flow=smoothstep(-.20,-.027,P);
  float x=uv.x-.5;
  float bend=.142*sin(5.7*x-.89)*cos(7.*x+P*3.7)+.26*x*x;
  float wave=uv.y-.86+flow*.39+1.46*P-bend+.235*smoothstep(.006,.222,P);
  float night=smoothstep(-.256,.23,wave)*flow;
  float fold=diskFold(P);
  float spin=smoothstep(.21,.455,P)*(1.-fold);
  vec2 pivot=atomicCentre(S,P);
  vec2 rel=(q-pivot)/U;
  float r=length(rel);
  vec2 curved=rot(-.24*spin/(r+.19)-.56*fold)*rel;
  float charge=exp(-abs(d+.036)*16.)*smoothstep(.0,.10,uStorm.z/U);
  vec2 lens=q+mix(vec2(0.),(curved-rel)*.33*U,spin+fold);
  lens+=.097*charge*U*vec2(-rel.y-rel.x,rel.x-rel.y);
  vec3 behind=vortexBlur(uTexB,lens,S,1.-focus);
  // Keep the background continuous across individual star landings.
  float land=smoothstep(.25,.85,P+.19*uv.y);
  vec3 sky=vec3(.009,.021,.046)+behind*(.14+.22*land+.45*fold);
  if(P>-.022) sky+=cosmosStars(px)*smoothstep(-.022,.38,P)*(.25+.43*land);
  if(P<.94){
    // Blurred ionised gas behind the orbits, sheared into two faint arms
    // by differential rotation; the dark centre silhouettes the core.
    float gas=fbm3(6.5*curved+vec2(.031*T,-P*.42));
    float wisps=fbm3(17.*curved+gas*2.);
    float ribbon=abs(curved.y+.13*curved.x+.132*(gas-.5));
    float bank=(.44*gas+.56*wisps)*exp(-4.3*ribbon);
    vec3 blue=vec3(.034,.29,.55);
    vec3 hot=vec3(.64,.246,.058);
    vec3 vapour=mix(blue,hot,smoothstep(-.22,.22,curved.x-.44*curved.y));
    sky+=vapour*bank*bank*(.15+1.31*spin+.52*fold)*(1.-smoothstep(.79,.94,P))*smoothstep(.08,.315,r);
  }
  vec3 col=sky;
  if(night<1.){
    vec3 basePaper=sceneHouse(px);
    vec3 paper=basePaper;
    // A printed resonance passes through the surface just ahead of the
    // shadow. Tiny variations follow the grain rather than a square grid.
    float valley=exp(-8.*abs(wave+.084))*flow;
    float edge=wave*86.+3.*sin(wave*12.)+.68*sin(18.*x);
    paper+=vec3(.19,.16,.135)*valley*(.57*cos(edge)+.43*cos(edge*1.54));
    vec3 glaze=mix(vec3(.11,.34,.46),vec3(.32,.51,.66),uv.x);
    col=mix(paper,sky,night)+glaze*(1.-night)*night*.67;
    // The incoming paper is still clipped by About on a short phone.
    // Keep the first ripples below this edge until it clears the screen.
    float edgeY=uCard.y/S.y;
    float visible=smoothstep(0.,.18,uv.y-edgeY+.20*smoothstep(.06,.125,P));
    col=mix(basePaper,col,visible);
  }
  float bridge=smoothstep(.25,.39,P);
  if(P<.39){
    // Opposed cores of the two funnels collide at the zero crossing.
    float upper=1.-smoothstep(.44,.56,uv.y);
    float power=mix(1.,uFormation.z,upper)*flow*(1.-bridge);
    vec2 a=vec2(pos.x,tipDistance(uv.y)*S.y/U);
    float l=length(a);
    vec3 tint=mix(vec3(.023,.51,1.),vec3(1.,.37,.056),upper);
    col+=power*(tint*(.43*exp(-l*10.)+.86*exp(-l*33.))+vec3(1.)*exp(-l*138.));
    vec2 delta=abs(pos);
    float flash=exp(-abs(P-contactP)*63.);
    col+=flash*vec3(.92,.95,1.)*(1.35*exp(-delta.x*9.-delta.y*277.)+exp(-length(delta)*38.));
  }
  if(P>.226 && P<.882){
    // The point of contact stays visible as the nucleus. Chromatic shells
    // contract around it before the hot photosphere lights in the last act.
    float birth=smoothstep(.226,.297,P)*(1.-smoothstep(.752,.882,P));
    float rad=.024+.011*sin(PI*bridge)+.012*fold;
    float turn=atan(rel.y,rel.x+.00001)-P*12.-.53*T;
    float swirl=noise(vec2(cos(turn),sin(turn))*4.7+r*28.+P);
    float rim=r-rad*(.82+.29*swirl);
    float lobe=abs(r-.065-.012*cos(turn*3.));
    vec3 hot=vec3(1.,.43,.092),cool=vec3(.115,.58,1.);
    vec3 haze=mix(cool,hot,.5+.5*cos(turn*3.+r*17.));
    col+=birth*(haze*(.376*exp(-r*9.)+.26*exp(-lobe*77.)+.78*exp(-abs(rim)*58.))
          +vec3(1.,.976,.89)*(1.42*exp(-r*r/(rad*rad))+.22*exp(-r*24.)));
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

// Photography → Chess: ink, unmixed (glsl/unmix.js groundUnmix).

vec3 transitGround(int a, vec2 q, vec2 px) {
  gCardMix = 0.0;
  float P = transitP(uH);
  if (a == 0) return groundCubes(q, px, P);
  if (a == 3) return groundDew(q, px, P);
  if (a == 2) return groundPeaks(q, px, P);
  if (a == 4) return groundLens(q, px, P);
  return groundUnmix(q, px, P);
}
`;
