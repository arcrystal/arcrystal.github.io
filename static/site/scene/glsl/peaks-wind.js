// The same crosswind lifts the last maples, blows snow through the pass
// and catches the petals in the thaw. Motion is a function of the flight
// alone. Looking back down the valley retraces every drift and turn.
export const WIND_GLSL = /* glsl */ `
// Project three depths of air. As the camera gains on a group of flakes
// they spread apart. Within a group the larger flakes settle more quickly.
vec3 pkSnowfall(vec3 col, vec2 sight, float focal) {
  float flurry = smoothstep(.473, .526, pkP) * (1. - smoothstep(.555, .602, pkP));
  if (flurry <= 0.) return col;
  float t = pkP - .529;
  float scatter = 0.;
  for (int k = 0; k < 3; k++) {
    float layer = float(k);
    float depth = (k == 0 ? 2.31 : k == 1 ? 1.45 : .74) - 3.51*t;
    float pulse = 59.*t + layer*2.3;
    vec2 drift = vec2(4.7, -5.12)*t + vec2(.033*sin(pulse), .017*cos(.79*pulse));
    vec2 air = sight*depth - drift;
    float curl = sin(air.y*8.6 + pulse) + .36*cos(air.x*21. - pulse);
    air += vec2(.023*curl, .014*sin(16.*air.x+curl+1.92*layer));
    vec2 q = rot(.73*layer+.32)*air*14.1;
    vec2 cell = floor(q) + 47.61*layer;
    vec2 seed = hash2(cell+9.2);
    vec2 d = fract(q)-.18-.64*seed;
    // An open lane through each gust reveals the far side of the pass.
    float gust = sin(6.1*air.x + 9.8*air.y + curl*.37 + 2.*layer);
    float pack = .52 + .22*gust;
    vec2 size = hash2(cell.yx - 27.4);
    if (size.y > pack+.09 || dot(d,d) > .048) continue;
    float phase = seed.y*TAU + pulse*1.58;
    d += vec2(.038*cos(phase), .064*(size.x-.5)*t*12.+.027*sin(.79*phase));
    d = rot(-(.73*layer+.32)) * d;
    vec2 fall = normalize(vec2(1. + .26*curl + .24*sin(phase), -.82-.71*size.x));
    float pixel = depth*14.1/(focal*R.y);
    float radius = .013+.033*size.x*size.x+.009*seed.x;
    float blur = .009*(1.-smoothstep(.55,1.,depth));
    float width = sqrt(radius*radius + .37*pixel*pixel) + blur;
    vec2 e = vec2(dot(fall,d),dot(vec2(-fall.y,fall.x),d));
    e /= vec2(width + .017 + .014*seed.x,width);
    float weight = (1.-smoothstep(pack-.08,pack+.09,size.y)) * radius/width;
    float twirl = .74 + .26*sin(phase + 2.2*size.x);
    scatter += weight*twirl*(.31+.54*seed.x)*exp(-dot(e,e));
  }
  // Reflected sky on the small crystals, lit warm from one side at dawn.
  vec3 ice = mix(vec3(.98,1.24,1.73),vec3(1.76,1.26,.98),smoothstep(.538,.592,pkP));
  return mix(col,ice,min(.93,scatter*flurry*.96));
}

// One spear of a sugar maple, in coordinates along a main vein. The
// lower teeth are broader. The fine veins divide again at each tooth.
vec2 pkLobe(vec2 p, float span, float width, float edge) {
  float y = p.y/span;
  float x = abs(p.x);
  float tip = clamp(1.-y,0.,1.);
  float tooth = 4.73*y - 1.34*x;
  float saw = abs(fract(tooth+.16)-.34)*1.6;
  float side = width*min(1.,.09+2.65*max(y,0.))*sqrt(tip)*(.83+.37*tip);
  float blade = max(x-side*(1.-.43*saw),max(-p.y,p.y-span));
  float rib = x+.019*max(.0,y);
  float branch = abs(fract(tooth+.53)-.5)*.145 + .047*x;
  float veins = min(rib,branch+.009);
  return vec2(blade, 1.-smoothstep(.002,.021+edge*.36,veins));
}
vec4 pkMaple(vec2 p, float edge, float tone, float turn) {
  float back = sin(turn), wide = .15+.85*abs(back);
  // The two halves hinge round a bent midrib. One plane catches the
  // light as the other turns away. The slender petiole trails behind.
  p.x += .12*p.y*p.y*cos(.69*turn);
  float wing = cos(turn)*.26;
  p.x /= wide*max(.52, 1.+wing*sign(p.x));
  p.y += .14*cos(turn)*abs(p.x);
  vec2 u = vec2(abs(p.x), p.y+.33);
  vec2 tip = pkLobe(u,1.36,.33,edge);
  vec2 side = pkLobe(rot(.917)*u,1.075,.296,edge);
  vec2 low = pkLobe(rot(1.766)*u,.638,.228,edge);
  vec2 lobe = (tip.x < side.x) ? tip : side;
  if (low.x < lobe.x) lobe = low;
  float stem = max(abs(p.x+.085*(p.y+.33)*(p.y+.33))-.018,abs(p.y+.716)-.397);
  float sharp = min(lobe.x,stem);
  float blur = edge*(.83+.26/wide);
  float alpha = 1.-smoothstep(-blur,blur,sharp);
  float amber = .45*tone + .49*smoothstep(-.92,.57,p.y+abs(p.x)*.54);
  vec3 maple = mix(vec3(.415,.012,.005),vec3(1.51,.435,.009),amber);
  maple = mix(maple,vec3(1.6,.813,.043),smoothstep(.64,1.,tone)*amber);
  float fold = smoothstep(-.04,.05,p.x)*2.-1.;
  float bent = .87+.27*back+.39*fold*cos(turn)+.12*lobe.y;
  float rim = exp(-abs(lobe.x)*31.)*smoothstep(.06,.69,p.y-p.x);
  vec3 blade = maple*bent + vec3(.59,.225,.016)*(.68*lobe.y+rim);
  blade *= mix(vec3(1.),vec3(.71,.46,.19),uNight);
  if (stem < lobe.x) blade = mix(vec3(.16,.026,.004),vec3(.51,.154,.01),.5+.5*back);
  return vec4(blade,alpha);
}

// A loose petal has a cupped base, translucent lip and a small cleft.
// Occasionally a whole flower comes away with it.
vec4 pkPetal(vec2 p, float edge, float tone, float turn, bool whole) {
  float tilt = sin(turn);
  p.x /= .22+.78*abs(tilt);
  float centre = length(p);
  if (whole) {
    float a = mod(atan(p.x,p.y)+.62832,1.25664)-.62832;
    p = vec2(sin(a),cos(a))*centre*1.85 - vec2(0.,.91);
    edge *= 1.71;
  } else {
    p.x += .33*p.y*p.y*cos(turn);
    p.y -= .18*abs(p.x)*tilt;
  }
  float x = p.x+.079*sin(p.y*3.+tone*TAU);
  float fold = smoothstep(-.13,.26,x);
  float dent = .143*exp(-17.*abs(p.x))*smoothstep(.39,.91,p.y);
  float lip = length(p*vec2(1.71-.53*p.y,1.))-1.+dent;
  float alpha = 1.-smoothstep(-edge,edge,lip);
  float tip = smoothstep(-.86,.93,p.y+.64*abs(x));
  float filament = .5+.5*cos(43.*x/(1.73+p.y)+tone);
  vec3 satin = mix(vec3(.71,.041,.115), vec3(1.57,1.21,1.12),tip);
  satin *= .73+.31*fold+.23*tilt+.12*filament;
  satin += vec3(.63,.31,.26)*exp(-abs(lip)*16.)*tip;
  satin *= mix(vec3(1.),mix(vec3(.34,.2,.29),vec3(.95,.58,.64),tip),uNight);
  if (whole) {
    float heart = 1.-smoothstep(.062,.228,centre);
    satin = mix(satin,vec3(1.05,.35,.021),heart);
    alpha = max(alpha,heart);
  }
  return vec4(satin,alpha);
}

vec3 pkGust(vec3 col, vec2 uv, float focal, float distanceToLand) {
  vec2 sight = uv/focal;
  col = pkSnowfall(col,sight,focal);
  bool spring = pkP > .56;
  float gust = spring ? smoothstep(.607,.639,pkP)*(1.-smoothstep(.651,.688,pkP))
                      : smoothstep(.394,.432,pkP)*(1.-smoothstep(.469,.512,pkP));
  if (gust <= 0.) return col;
  float t = pkP - (spring ? .634 : .435);
  float pixel = 1./(R.y*focal);
  for (int k=0;k<2;k++) {
    float depth = (k==0 ? 1.77 : 1.) - 2.85*t;
    float gustPhase = t*49.+float(k)*2.67;
    vec2 wind = vec2(5.93, spring ? 2.19 : 1.38)*t;
    wind += vec2(.025*sin(gustPhase),.054*cos(.82*gustPhase));
    vec2 air = sight*depth-wind;
    air += .021*vec2(sin(air.y*11.+gustPhase),cos(air.x*9.-gustPhase));
    float freq = spring ? 4.79 : 3.58;
    vec2 q = air*freq;
    vec2 cell = floor(q) + (spring ? 73.1 : 29.1)*float(k+1);
    vec2 r = hash2(cell);
    vec2 extra = hash2(cell.yx-11.);
    vec2 d = fract(q)-.213-.574*r;
    if (extra.y > (spring ? .52 : .38) || dot(d,d)>.071) continue;
    float phase = t*(34.+37.*r.y) + extra.x*TAU;
    d -= vec2(.045*cos(phase),.071*sin(phase));
    float radius = spring ? .018+.057*r.x*r.x : .019+.041*r.x;
    float angle = phase+.49*sin(1.57*phase);
    vec2 p = rot(angle)*d/radius;
    if (dot(p,p)>1.9) continue;
    float edge = pixel*depth*freq/radius+.019+.097*(depth-1.);
    float turn = 1.29*phase+r.y*TAU;
    vec4 blade = spring ? pkPetal(p,edge,r.y,turn,extra.x<.075) : pkMaple(p,edge,r.y,turn);
    col = mix(col,blade.rgb,blade.a*gust*(k==0 ? .72 : .94));
  }
  // One close pass shows the fold. The maple climbs away from the
  // canopy, then turns edge-on into the snow. In May a petal on the
  // same wind rises out of the flowering trees.
  float u = spring ? (pkP-.608)/.082 : (pkP-.397)/.112;
  float angle = u*(spring ? 5.24 : 5.93);
  float across = mix(.32,.69,smoothstep(.46,1.37,R.x/R.y));
  vec2 pos = spring
    ? vec2((1.36*u-.73)*across,-.33+.55*u+.065*sin(1.74*angle))
    : vec2((1.42*u-.71)*across,-.41+.66*u+.113*sin(1.09*angle));
  float span = spring ? .021 : .034;
  span *= .38+.67*sin(PI*clamp(u,0.,1.));
  vec2 local = (sight-pos)/span;
  if (dot(local,local)<1.9) {
    vec2 p = rot(.66+.57*sin(angle*1.9)+angle)*local;
    float turn = 1.63*angle+.34*sin(2.21*angle)-.13;
    float edge = .74*pixel/span+.016;
    vec4 blade = spring ? pkPetal(p,edge,.8,turn,false) : pkMaple(p,edge,.39,turn);
    col = mix(col,blade.rgb,blade.a*gust*smoothstep(.02,.13,distanceToLand));
  }
  return col;
}
`;
