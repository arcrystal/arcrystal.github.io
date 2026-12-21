// House paper and live destination previews for the dial.
// The opening and the scene both sample the cover and the About sheet.
export const STOCK = /* glsl */ `
vec3 seaGlass(vec2 uv, float grain) {
  float pool = smoothstep(.05, 1.04, .45*uv.x+.53*uv.y+.15*sin(4.*uv.x-1.9*uv.y));
  float glow = max(0.,1.-2.4*dot(uv-vec2(.77,.38),uv-vec2(.77,.38)));
  vec3 day = mix(vec3(.958,.992,.953), vec3(.58,.885,.831), pool);
  vec3 night = mix(vec3(.016,.091,.128),vec3(.027,.229,.248),pool);
  return mix(day,night,uNight) + glow*glow*vec3(.02,.095,.077) + .022*(grain-.5);
}

// Keep the broadest patch of gold behind the skyline. On a narrow view
// the bridge sits below the introduction, so the light falls down the page.
vec3 aboutPaper(vec2 px) {
  vec2 uv = px / uView;
  float wide = smoothstep(.76, 1.21, uView.x / uView.y);
  float wash = smoothstep(.07, .96, mix(uv.y, uv.x, wide));
  vec2 skyline = mix(vec2(.51, .63), vec2(.755, .45), wide);
  vec2 d = (uv - skyline) / mix(vec2(.82, .39), vec2(.43, .68), wide);
  float sun = 1. - smoothstep(.0, 1., dot(d,d));
  vec3 paper = mix(vec3(255.,243.,184.), vec3(36.,29.,9.), uNight);
  vec3 yellow = mix(vec3(255.,226.,116.), vec3(71.,55.,11.), uNight);
  vec3 gold = mix(vec3(255.,208.,65.), vec3(116.,82.,18.), uNight);
  vec3 stock = mix(mix(paper, yellow, wash), gold, .72 * sun * sun);
  float grain = noise(px * .9) * .6 + noise(px * .23) * .4;
  return stock / 255. + .022 * (grain - .5);
}
`;
export const HOUSE = /* glsl */ `
${STOCK}

vec3 housePaper(vec2 px) {
  float g = noise(px * 0.9) * 0.6 + noise(px * 0.23) * 0.4;
  return seaGlass(px/R, g);
}

// A thumbnail of the river crossing. The reel maps its square preview
// texture onto a 4:3 slide, so draw in the proportions of the slide.
vec3 aboutWorld(vec2 px) {
  vec2 q=(px-R*vec2(.5,.6))/R.y*vec2(218./163.,1.);
  q.y+=.0035*(noise(px*.073)-.5);
  vec3 ink=mix(vec3(.122,.176,.202),vec3(1.,.923,.631),uNight);
  vec3 paper=aboutPaper(px);
  vec3 red=vec3(192.,57.,46.)/255.;
  // A pale wash for the far bank and broken reflections on the water.
  float roof=hash(vec2(floor(27.*q.x),4.));
  float skyline=abs(q.x+.33)<.052?-.335:.033-.284*roof*roof;
  if (abs(q.x+.33)<.005) skyline=-.415;
  vec3 col=mix(paper,ink,.17*smoothstep(-.003,.003,q.y-skyline));
  float wash=noise(q*vec2(7.,112.)+vec2(-.48*T,0.));
  float shade=1.-smoothstep(0.,.117,abs(abs(q.x+.02)-.44+.1*(wash-.5)));
  vec3 water=mix(vec3(.31,.511,.578),ink,.57*shade);
  col=mix(col,water,smoothstep(.164,.174,q.y)*(.12+.78*wash));
  // A pair of shallow arches with a masonry tower at the pier.
  float span=mod(q.x+.46,.88)-.44;
  float arch=length(vec2(span/.433,(q.y-.219)/.147))-1.;
  float rib=max(abs(arch)-.114,max(.047-q.y,q.y-.216));
  float tower=abs(q.x-.42);
  float stone=max(tower-.052-.027*q.y,abs(q.y+.029)-.26);
  stone=min(stone,max(tower-.077,abs(q.y+.277)-.019));
  stone=min(stone,max(tower-.06+(-.294-q.y),q.y+.294));
  float beam=min(abs(q.y-.02)-.017,rib*.147);
  float post=max(.01-q.y,max(-arch*.147,q.y-.195));
  beam=min(beam,max(abs(mod(q.x,.044)-.022)-.003,post));
  col=mix(col,ink,1.-smoothstep(-.003,.003,min(beam,stone)));
  col=mix(col,paper,.73*(1.-smoothstep(.021,.028,tower))*step(-.24,q.y)*step(q.y,-.038));
  col=mix(col,paper,.65*(1.-smoothstep(.007,.024,abs(arch+.031)))*step(.068,q.y)*step(q.y,.215));
  // Slide three cream cars into the picture as the window fills.
  float x=q.x+.244*(1.-uE);
  vec2 car=vec2(mod(x+.002,.346)-.173,q.y+.065);
  float body=max(sdBox(car,vec2(.167,.067),.018),abs(x+.173)-.515);
  float window=max(abs(mod(car.x+.035,.07)-.035)-.025,abs(car.y+.012)-.02);
  vec3 enamel=mix(paper,red,smoothstep(.009,.017,car.y));
  enamel=mix(enamel,ink,1.-smoothstep(-.003,.003,min(window,-body-.009)));
  col=mix(col,enamel,1.-smoothstep(-.003,.003,body));
  return col;
}

// One sector per link in destination order.
vec3 sceneRoom(int k, vec2 px) {
  if (k == 0) return aboutWorld(px);
  if (k == 1) return sceneCosmos(px);
  if (k == 2) return sceneGlacier(px);
  if (k == 3) return sceneFolio(px);
  if (k == 4) return sceneDarkroom(px);
  return sceneInk(px);
}

// Where each sector looks into its world: a point that shows it at its best.
vec2 roomFocus(int k) {
  if (k == 0) return R * vec2(0.5, 0.6);
  if (k == 1) return R * vec2(0.74, 0.34);
  if (k == 2) return R * vec2(0.5, 0.42);
  if (k == 3) return R * vec2(0.14, 0.78);
  if (k == 4) return R * vec2(0.5, 0.82);
  return R * vec2(0.62, 0.6);
}

vec3 sceneHouse(vec2 px) { return aboutPaper(px); }

// Mode 7 also draws the plain paper behind the static SVG fallback.
vec3 heroScene(vec2 px) {
  if (uHover < -.5 || uCrystal.z <= 0.) return housePaper(px);
  int k = int(uHover + .5);
  return sceneRoom(k, roomFocus(k) + (px - uCrystal.xy) * (.5 * R.y / uCrystal.z));
}
`;
