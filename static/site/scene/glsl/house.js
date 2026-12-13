// House paper and live destination previews for the dial.
export const HOUSE = /* glsl */ `
const vec3 PAPER = vec3(0.957, 0.949, 0.933);

vec3 housePaper(vec2 px) {
  float g = noise(px * 0.9) * 0.6 + noise(px * 0.23) * 0.4;
  return PAPER * (0.988 + 0.024 * (g - 0.5));
}

// About Me's world: paper ruled with the AI Power Map's ticks, one of them iridescent.
vec3 aboutWorld(vec2 px) {
  vec3 col = housePaper(px);
  float x = px.x / 7.0;
  float id = floor(x);
  float base = R.y * 0.64;
  float h = 24.0 + 150.0 * pow(hash(vec2(id, 1.0)), 2.0);
  float tick = step(fract(x), 0.26) * step(base - h, px.y) * step(px.y, base);
  float hot = max(step(0.985, hash(vec2(id, 4.0))), step(0.72, hash(vec2(id, 4.0))) * uPtrOn * smoothstep(150.0, 20.0, abs(px.x - PTR.x)));
  col = mix(col, mix(vec3(0.12), spectrum(px.y * 0.004 + T * 0.05) * 0.8, hot), tick * 0.8);
  col = mix(col, vec3(0.08), smoothstep(1.2, 0.0, abs(px.y - base - 3.0)) * 0.4);
  return col;
}

// A moving vermilion El crossing the sun, at the scale of the cover dial.
vec3 bostonRoom(vec2 px) {
  vec2 q = (px - R*.5) / R.y;
  vec3 paper = vec3(1.,.94,.795), red = vec3(.90,.275,.15), ink = vec3(.065,.205,.235);
  vec3 c = mix(paper,vec3(1.,.74,.28),smoothstep(.253,.248,length(q-vec2(.08,-.12))));
  for(int i=0;i<2;i++) {
    float z = float(i);
    float x = (q.x+(.023+.03*z)*T)*(11.-3.*z);
    float h = q.y+.15-.23*z-.34*hash(vec2(floor(x),z));
    vec3 wall = mix(vec3(.42,.71,.64),vec3(.11,.435,.42),z);
    if(h>0.) c = mix(wall,paper,.68*step(.54,fract(x*4.))*step(.6,fract(h*26.)));
  }
  vec2 car = vec2(fract((q.x-T*.28)/.54),q.y+.005);
  if(car.y>0. && car.y<.16 && car.x>.025){
    c = car.y>.11 ? red : paper;
    if(car.y>.018 && car.y<.089 && fract(car.x*8.)>.18) c=ink;
  }
  if(q.y>.16 && (q.y<.205 || abs(fract((q.x+.12*T)*3.)-.5)<.065)) c=ink;
  return c;
}

// One sector per link in destination order.

vec3 sceneRoom(int k, vec2 px) {
  if (k == 0) return aboutWorld(px);
  if (k == 1) return bostonRoom(px);
  if (k == 2) return sceneCosmos(px);
  if (k == 3) return sceneGlacier(px);
  if (k == 4) return sceneFolio(px);
  if (k == 5) return sceneDarkroom(px);
  return sceneInk(px);
}

// Where each sector looks into its world: a point that shows it at its best.
vec2 roomFocus(int k) {
  if (k == 0) return R * vec2(0.5, 0.6);
  if (k == 1) return R * .5;
  if (k == 2) return R * vec2(0.74, 0.34);
  if (k == 3) return R * vec2(0.5, 0.42);
  if (k == 4) return R * vec2(0.14, 0.78);
  if (k == 5) return R * vec2(0.5, 0.82);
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
