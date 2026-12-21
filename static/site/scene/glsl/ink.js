// Each depth has its own line of slip. The falling pigment, the moving
// seabed and the final print all use these coordinates (origin top left).
export const RIDGES = /* glsl */ `
float sandCrest(float x, int bank, float aspect) {
  float tall = 1. - smoothstep(.6, 1.35, aspect);
  // On a narrow sheet keep a broad sweep across the page. Squeezing a
  // whole landscape into the width of the phone makes the slopes too steep.
  float s = mix(x,.19+.56*x,tall);
  if (bank == 0) return .553 - .178*s + .046*tall
    + .055*sin(5.6*s+.54) - .027*sin(10.4*s-.9) + .008*cos(18.*s);
  if (bank == 1) return .666 - .087*s + .026*tall
    - .054*sin(6.8*s-.3) + .018*sin(12.*s+.3) - .009*cos(17.6*s);
  if (bank == 2) return .713 + .049*s + .052*tall
    + .056*sin(6.6*s-1.02) + .023*sin(11.8*s+1.7) + .009*cos(20.*s);
  return .878 - .024*s + .054*tall
    - .063*cos(6.45*s-.3) - .034*sin(12.25*s-1.) + .009*sin(19.6*s);
}

// The leading fold lifts a lip of wet sand. The pigment behind it
// overshoots, then beds down over the next few tenths of a second.
float rollingCrest(float x, int bank, float aspect, float age) {
  float k = float(bank);
  float loose = 1. - smoothstep(-.06,.43,age);
  float curl = smoothstep(-.06,.23,age)*loose;
  float drift = loose*(.033*sin(8.*x+k*2.3) + .019*cos(19.*x-6.*age));
  return sandCrest(x+drift,bank,aspect) + .084*loose - .106*curl;
}
`;

export const DUNES = RIDGES + /* glsl */ `
const vec3 INK_PAPER = vec3(.953,.933,.890);

// Use the same grain size on the two differently scaled canvases.
float sandGrain(vec2 px) {
  vec3 p = fract(floor(px.xyx*1.4)*vec3(.1031,.103,.0973));
  p += dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z)-.5;
}

// Backlit sand. A silver edge turns into a steep charcoal slip face.
// Its fine wind marks follow the slope and get closer near the skyline.
vec3 sandPrint(vec2 uv, float aspect, float age, float fleck, float cloud) {
  vec3 col = INK_PAPER*(.99 + .025*fleck + .022*cloud);
  float wet = 1.-smoothstep(.04,.46,age);
  float aa = max(.0005, fwidth(uv.y));
  for (int i=0; i<4; i++) {
    float k = float(i);
    float y = rollingCrest(uv.x,i,aspect,age);
    float h = uv.y-y;
    if (h < -.02) continue;
    float v = max(h,0.);
    float x = uv.x + .45*v*sin(5.4*uv.x+2.7*k) + .008*cloud;
    float slope = (sandCrest(x+.002,i,aspect)-sandCrest(x-.002,i,aspect))/(.004*aspect);
    float light = smoothstep(-.43,.49,slope);
    float edge = exp(-v*(11.4-1.55*k));
    float fold = sin(10.6*x+2.4*k + 3.7*sqrt(v+.001) + .66*sin(6.8*x+2.*k));
    float trough = smoothstep(-.65,.96,fold-.91*light+.54*cloud);
    float density = (.251+.155*k)*(.72+.39*trough+.24*edge-.36*light);
    density *= (.67+.33*edge)*exp(-v*(4.6-.92*k));
    // Narrow ridges of blown sand catch the raking light.
    float lines = 235.*log(1.+4.5*v)+15.*sin(8.*x+k)+6.*cloud;
    float ripple = sin(lines+.65*sin(.57*lines))*smoothstep(.004,.032,v)*trough;
    float grain = fleck*(.122+.045*k) + .093*cloud + .019*ripple;
    float sheen = exp(-v*197.)*(.08+.29*light);
    float grey = .946-density + grain*(.62+.55*edge) + sheen;
    grey -= wet*(.12+.16*edge)*(.8+cloud);
    float ink = smoothstep(-aa,aa,h+(.001+.018*wet)*fleck);
    col = mix(col, vec3(grey)+vec3(.008,.004,0.),ink);
  }
  // Silver sand takes on the colour of the sky. At night only the
  // windward crests still catch the high pale light.
  float depth = (.943-col.r);
  vec3 dawn = vec3(.929,.903,.994) - depth*vec3(.84,.93,.63);
  vec3 dusk = vec3(.102,.082,.183) + depth*vec3(.40,.24,.59)
            + max(0.,-depth)*vec3(1.42,1.18,1.64);
  return mix(dawn,dusk,uNight);
}
`;

export const INK = DUNES + /* glsl */ `
vec3 sceneInk(vec2 px) {
  vec2 uv = px/R;
  float grit = sandGrain(px);
  float drift = fbm3(uv*vec2(8.,10.)-vec2(.017*T,0.))-.43;
  float part = uPtrOn*exp(-dot(px-PTR,px-PTR)/45000.);
  return sandPrint(uv,R.x/R.y,1.,grit,drift+.32*part);
}
`;
