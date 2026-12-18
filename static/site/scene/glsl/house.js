// House paper and live destination previews for the dial.
export const HOUSE = /* glsl */ `
const vec3 PAPER = vec3(0.957, 0.949, 0.933);

vec3 housePaper(vec2 px) {
  float g = noise(px * 0.9) * 0.6 + noise(px * 0.23) * 0.4;
  return PAPER * (0.988 + 0.024 * (g - 0.5));
}

// A thumbnail of the river crossing. The reel maps its square preview
// texture onto a 4:3 slide, so draw in the proportions of the slide.
vec3 aboutWorld(vec2 px) {
  vec2 q=(px-R*vec2(.5,.6))/R.y*vec2(218./163.,1.);
  q.y+=.0035*(noise(px*.073)-.5);
  vec3 ink=vec3(.122,.176,.202), paper=housePaper(px);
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

vec3 sceneHouse(vec2 px) { return housePaper(px); }

// Mode 7 also draws the plain paper behind the static SVG fallback.
vec3 heroScene(vec2 px) {
  if (uHover < -.5 || uCrystal.z <= 0.) return housePaper(px);
  int k = int(uHover + .5);
  return sceneRoom(k, roomFocus(k) + (px - uCrystal.xy) * (.5 * R.y / uCrystal.z));
}
`;
