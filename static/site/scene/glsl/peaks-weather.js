// A year between the Notch and the Twins. All the fronts move with the flight, including the gust
// and the shadows. Holding, seeking or retracing the route doesn't advance a second weather clock.
// East and north in the DEM, in km. A bend glimpsed over the snowy spur.
export const THAW_REACH = Object.freeze([29.41, 35.12]);
const changes = [
  [.452, .544],   // the first snow works down through the firs
  [.55, .662],    // snowmelt, starting low
  [.563, .671],   // leaves open behind the thaw
  [.645, .699],   // canopy deepens to full summer before the climb
];

export function seasonAt(P) {
  const [freeze, thaw, leaf, summer] = changes.map(([a, b]) => {
    const t = Math.max(0, Math.min(1, (P - a) / (b - a)));
    return t * t * (3 - 2 * t);
  });
  return { freeze, thaw, leaf, summer };
}

export const WEATHER_GLSL = /* glsl */ `
uniform highp sampler3D uClouds;
float pkP, pkFreeze, pkThaw, pkLeafOut, pkSummer, pkWinter, pkSpring, pkBloomLight, pkAir, pkSnowline, pkMelt;
vec3 PK_SUN, pkDay, pkAmbient, pkMist;
vec2 pkGapDirection;
void pkWeather(float P) {
  pkP = P;
  // Hold the break in the left third as the stream comes into view.
  // In portrait the same bank opens a little farther round the ridge.
  // Keep this bearing fixed through the turn so the sky never tracks the lens.
  pkGapDirection = mix(vec2(.8572,.5150),vec2(.744,.668),smoothstep(.43,1.39,R.x/R.y));
  vec4 phase = smoothstep(vec4(${changes.map(c => c[0]).join(', ')}),
                         vec4(${changes.map(c => c[1]).join(', ')}), vec4(P));
  pkFreeze = phase.x; pkThaw = phase.y; pkLeafOut = phase.z; pkSummer = phase.w;
  pkWinter = pkFreeze * (1.0 - pkThaw);
  pkSpring = pkThaw * (1.0 - pkSummer);
  pkBloomLight = smoothstep(.588, .633, P) * (1. - smoothstep(.662, .703, P));
  // Zero at both ends of the existing thaw. All the meltwater, local
  // colour and air below follow the same elevation and weather clock.
  pkMelt = 4. * pkThaw * (1. - pkThaw);
  pkAir = smoothstep(.265, .393, P) * (1.0 - smoothstep(.79, .922, P));

  // Elevation in feet. Spend most of the descent on the shoulder in front of the
  // camera. The valleys fill last, then clear well before the high cirques do.
  pkSnowline = 5500. - 3000. * pkFreeze - 3200. * smoothstep(.508, .55, P)
             + 5100. * pkThaw + 3550. * pkSummer * pkSummer;

  // The light on the canvas turns into amber sidelight along Lincoln. The sky lights the blue
  // sides of the snow cornices. A higher, warmer sun clears the valley in the last leg.
  float az = mix(2.3562, 2.04, smoothstep(.13, .38, P)) + 1.5 * smoothstep(.405, .76, P)
           + .97 * smoothstep(.557, .708, P);
  float el = mix(.625, .235, smoothstep(.19, .425, P)) + .195 * pkFreeze
           + .29 * pkThaw - .34 * smoothstep(.747, 1.0, P);
  PK_SUN = vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az));
  pkDay = mix(vec3(2.35, 1.47, .73), vec3(1.32, 1.35, 1.49), pkFreeze);
  pkDay = mix(pkDay, vec3(2.04, 1.87, 1.4), pkThaw);
  pkDay += vec3(.08, .01, .03) * pkSpring + vec3(.42, .153, .07) * pkSummer;
  pkDay = mix(pkDay, vec3(2.1, 1.53, .94), smoothstep(.76, .96, P));
  pkAmbient = mix(vec3(.25, .29, .42), vec3(.19, .28, .47), pkWinter);
  pkAmbient = mix(pkAmbient, vec3(.245, .254, .415), pkThaw);
  pkAmbient = mix(pkAmbient, vec3(.181, .226, .357), pkSummer);
  pkMist = mix(vec3(.72, .61, .53), vec3(.34, .49, .76), pkFreeze);
  pkMist = mix(pkMist, vec3(.536, .472, .654), pkThaw);
  pkMist = mix(pkMist, vec3(.34, .482, .656), pkSummer);
  if (uNight > .5) {
    // Blue hour. Leave the flight, wind and sun azimuth alone. An
    // attenuated direct beam still gilds the last exposed facets while
    // the sky lights the shaded trees and the high winter snow.
    pkDay = mix(vec3(1.12,.49,.135), vec3(.26,.44,.81), pkFreeze);
    pkDay = mix(pkDay,vec3(1.01,.66,.353),pkThaw);
    pkDay = mix(pkDay,vec3(.89,.693,.403),pkSummer);
    pkAmbient = mix(vec3(.064,.103,.204),vec3(.041,.086,.197),pkWinter);
    pkAmbient = mix(pkAmbient,vec3(.042,.127,.228),pkSummer);
    pkMist = mix(vec3(.18,.131,.19),vec3(.068,.147,.305),pkFreeze);
    pkMist = mix(pkMist,vec3(.08,.145,.256),pkThaw);
    pkMist = mix(pkMist,vec3(.073,.127,.241),pkSummer);
  } else {
    pkDay+=vec3(.42,.19,.016)*pkWinter;
  }
}

// An opening at the north end of the notch. The light stays over
// the valley as the camera turns away and the cold front arrives.
float pkNorthLight(vec3 rd) {
  vec2 d=rd.xz-vec2(.108,.994);
  return exp(-5.7*dot(d,d))*smoothstep(.32,.407,pkP)*(1.-smoothstep(.448,.519,pkP));
}
vec3 pkHorizon(vec3 rd) {
  float facing = max(0.0, dot(rd, PK_SUN));
  if (uNight > .5) {
    // A thin break on the horizon. Its cool reflection in the stream
    // and its warm side on the far range share a direction in space.
    float breakLight=.14 + .24*pkSpring + .175*pkSummer;
    return pkMist + vec3(.78,.34,.185)*breakLight*(1.-.78*pkWinter)
      *exp(-abs(rd.y)*26.) + vec3(.49,.317,.176)*pow(facing,7.);
  }
  vec3 light = mix(vec3(1.25, .75, .34), vec3(.85, .91, .99), pkFreeze);
  return pkMist + light * (.17 - .14 * pkWinter - .105 * pkSummer + .66 * pow(facing, 4.0))
       + vec3(.36, .168, .064) * pkSpring;
}

// Two different cloud decks. Their perspective converges toward the horizon. Sample the same
// periodic turbulence as the land at kilometre scales, with a slant through the lower bank to
// find the sunlit fringes of the cloud and the cooler undersides.
vec2 pkWind() { return (pkP - .42) * vec2(31., 13.); }
float pkVapour(vec2 uv) { return textureLod(uTerrainDetail, uv, 1.).g; }
float pkDeck(vec2 xy) {
  vec2 p = (xy - pkWind()) / vec2(52., 34.);
  return pkVapour(p) + .41 * pkVapour(OCT * p + .37) + .19 * pkVapour(p * 5.2);
}
// Summer towers beyond the Presidentials. Look into the side of the
// same bank visible below the flight in winter. Two broad updrafts carry
// a higher, sunlit shoulder over the right end of the range.
vec3 pkCumulus(vec3 sky, vec3 rd, vec3 origin) {
  vec2 axis = vec2(.9563,.2924), right = vec2(axis.y,-axis.x);
  float face = dot(rd.xz,axis);
  if (face < .42) return sky;
  vec2 delta = origin.xz - vec2(39.95,38.4);
  float depth = (17.8-dot(delta,axis))/face;
  vec2 slope = vec2(dot(rd.xz,right),rd.y)/face;
  vec2 p = vec2(dot(delta+depth*rd.xz,right), origin.y + depth*rd.y - 2.48);
  if (p.y < -1.2 || p.y > 5.2) return sky;
  float limits=smoothstep(-1.2,-.73,p.y)*(1.-smoothstep(4.27,5.2,p.y))*smoothstep(.42,.64,face);
  float wind = (pkP-.72)*10.7;
  p.x += wind;
  // Sculpt the anvil and the broken fringe. The lower deck extends
  // beyond the edge of the frame. A clear gap remains above Washington.
  float wisps = pkVapour((p+vec2(.29,-.18)*wind)/vec2(6.1,3.3));
  float curl = pkVapour(p/vec2(2.08,1.63)+.106*wisps);
  float tuft = wisps+.51*curl;
  p += vec2(.19*tuft,.18*wisps+.092*curl);
  float lift = .68+.32*pkSummer;
  float phase = .14+.72*hash(gl_FragCoord.yx);
  // Stretched fragments linger beyond the summit, behind both banks.
  vec2 low = vec2(dot(rd.xz,right),rd.y-.044);
  vec2 trail=low*vec2(1.13,3.63)+vec2(.027,-.01)*wind;
  float drift=pkVapour(trail)+.51*pkVapour(trail*2.65+.08*tuft);
  float fringe=smoothstep(.096,.427,drift)*exp(-abs(low.y+.016*low.x)*42.);
  sky+=mix(vec3(.61,.59,.54),vec3(.299,.127,.067),uNight)*fringe*pkSummer*limits;
  vec3 base = mix(vec3(.105,.216,.38),vec3(.016,.029,.084),uNight);
  vec3 white = mix(vec3(.97,1.05,1.16),vec3(.162,.146,.236),uNight);
  vec3 sun = mix(vec3(1.44,1.35,1.17),vec3(1.05,.424,.143),uNight);
  float trans=1.;
  vec3 light=vec3(0.);
  for (int i=0; i<22; i++) {
    float f = (float(i)+phase)/22.;
    float z = 3.8*(f-.5);
    vec2 q = p+z*slope;
    float x = q.x+.34*q.y;
    float left = max(.99-.127*(x+4.88)*(x+4.88),1.52-.27*(x+8.91)*(x+8.91));
    left = max(left,.59-.014*(x+8.26)*(x+8.26));
    float rightTop = 3.47-.43*(x-5.21)*(x-5.21);
    float east = max(1.95-.26*(x-8.14)*(x-8.14),1.01-.027*(x-6.3)*(x-6.3));
    east = max(east, 1.33-.73*(x-2.72)*(x-2.72));
    float roof = max(max(left,rightTop),east)+.63*tuft;
    float floorY = -.037-.019*x+.133*tuft;
    if (x<.0) floorY += .236*wisps-.125;
    float h = (q.y-floorY)/lift;
    float hull = min(roof-h-.37*z*z, h+.16-.17*z*z);
    if(hull<-.22) continue;
    vec3 uvw = vec3(.69-x*.105,.11+z*.123+.021*wind,.077+h*.214);
    vec4 v = textureLod(uClouds,uvw,.0);
    float mass = v.r*smoothstep(-.22,.48,hull)*mix(.43,1.,smoothstep(-1.9,1.5,x));
    if(mass<.002) continue;
    float rim = smoothstep(-.13,.59,hull);
    float direct = .76*v.b+.24*v.a;
    float lit = .43*v.g+.31*direct+.09*wisps+.063*curl;
    float edge = mix(1.,direct,rim)*smoothstep(.01,1.08,h);
    float cap = smoothstep(.01,2.78,h);
    vec3 cloud = base + white*(.107+.88*lit+.262*cap) + sun*(.15*lit+.96*edge+.158*cap);
    cloud *= .71+.27*smoothstep(-.17,.65,h+.14*tuft);
    float opacity = 1.-exp(-mass*.521);
    light += trans*opacity*cloud;
    trans *= 1.-opacity;
    if (trans<.018) break;
  }
  float weight = pkSummer*smoothstep(.004,.042,rd.y)*limits;
  return mix(sky,sky*trans+light,.95*weight);
}

// The same narrow opening is visible through the sky, the haze between
// two ridges, and in the water. A ragged cloud edge occludes some rays
// as the beam fans out. Distance to the actual slope limits the path.
float pkSunbreak(){
  return smoothstep(.547,.587,pkP)*(1.-smoothstep(.599,.667,pkP));
}
vec3 pkThawLight(vec3 rd, float distanceToLand) {
  float strength=pkSunbreak();
  if(strength<=0. || distanceToLand<1.2 || dot(rd.xz,pkGapDirection)<.51) return vec3(0.);
  float side=dot(rd.xz,vec2(pkGapDirection.y,-pkGapDirection.x));
  float drop=.106-rd.y;
  vec2 v=vec2(side,drop);
  float d2=dot(v,v);
  float beam=exp(-d2*13.)*smoothstep(1.2,9.,distanceToLand);
  if (beam<.003) return vec3(0.);
  float yaw=(side-.43*drop)/(.057+max(.0,drop));
  float wind=(pkP-.581)*3.3;
  // A gap has width. Resolve its penumbra across the opening so the
  // scattering softens as it falls away into the valley.
  vec2 slit=vec2(.49*yaw-wind,.418+wind*.21);
  float mean=pkVapour(slit);
  float spread=.009+.057*max(0.,drop);
  mean=.39*mean+.305*(pkVapour(slit+vec2(spread,.0))+pkVapour(slit-vec2(spread,.0)));
  float strand=pkVapour(vec2(1.14*yaw-wind*2.31,.717+wind*.48));
  float fan=smoothstep(-.25,.47,mean+.21*strand)*exp(-yaw*yaw*1.53);
  fan*=smoothstep(.009,.117,drop)*(1.-smoothstep(.16,.40,drop));
  float shaft=fan*(.106+.167*smoothstep(3.,14.,distanceToLand));
  float halo=exp(-d2*79.);
  float gap=exp(-side*side*608.-drop*drop*2230.);
  gap*=.59+.69*smoothstep(-.34,.36,pkVapour(v*vec2(1.26,3.6)+wind*.31));
  vec3 light=mix(vec3(1.22,.677,.255),vec3(.66,.302,.096),uNight);
  return light*strength*beam*(.036+shaft+.41*halo+1.81*gap);
}

vec3 pkSky(vec3 rd, vec3 origin) {
  float h = max(rd.y, 0.), s = max(0., dot(rd, PK_SUN));
  vec3 horizon = pkHorizon(rd);
  vec3 zenith = mix(vec3(.039, .135, .34), vec3(.035, .078, .155), pkWinter);
  zenith = mix(zenith, vec3(.058, .179, .41), pkThaw);
  zenith = mix(zenith, vec3(.026, .113, .271), pkSummer);
  zenith = mix(zenith,vec3(.008,.024,.078),uNight);
  vec3 sky = mix(horizon, zenith, 1.0 - exp(-(7.65 + 6.8 * pkSummer) * h));
  if (h > .004) {
    vec2 plane = rd.xz / (h + .042);
    // The flight passes beneath the lower deck. Reflections see that same bank
    // from the surface of the lake, with the high cirrus much farther away.
    vec2 cloud = plane * 2.5 + origin.xz;
    float high = pkVapour(plane * vec2(.067, .145) - pkWind() * .019);
    cloud += vec2(high, pkVapour(plane * .043)) * .49;
    sky += mix(vec3(.54,.56,.62),vec3(.051,.09,.18),uNight) * smoothstep(.07, .52, high) * smoothstep(.0, .22, h) * (1. - .63 * pkWinter - .94 * pkSummer);
    float n = pkDeck(cloud);
    float cover = .19 - .42 * pkWinter - .105 * pkSpring + .058 * pkSummer;
    float sunward = pkDeck(cloud + PK_SUN.xz * .38);
    float rim = smoothstep(-.06, .32, n - sunward);
    vec3 pearl = mix(vec3(1.14, .83, .57), vec3(.98, 1., 1.1), pkFreeze);
    pearl += vec3(.54, .1, .045) * pkSpring;
    vec3 shade = mix(vec3(.48, .45, .49), vec3(.27, .37, .52), pkFreeze);
    shade *= 1. - .42 * pkWinter;
    if (uNight > .5) {
      shade=vec3(.012,.028,.071);
      pearl=mix(vec3(.31,.182,.123),vec3(.162,.283,.55),pkFreeze);
      pearl+=vec3(.25,.06,.014)*pkSpring;
    }
    // Lit scud under the higher bank. Follow the same wind at a
    // different elevation, so the broken edge can slide past the deck.
    float strand=pkVapour((cloud-pkWind()*.46)/vec2(4.93,3.67)+high*.27);
    float tuft=pkVapour((cloud-pkWind()*.61)/vec2(1.85,.97)+strand*.29);
    float veil=strand+.49*tuft;
    float dist=n-cover+.185*veil-.017;
    float c=smoothstep(-.12,.171,dist);
    float skim=exp(-dist*dist*109.)*smoothstep(-.35,.33,veil+.46*rim);
    vec3 bank = mix(shade, pearl, clamp(.71 + .63 * rim - .88 * n - .49 * pkWinter + .28*veil, .08, 1.0));
    bank+=pearl*skim*(.23+.74*pkNorthLight(rd));
    bank += pearl * (.32 + .7 * pow(s, 6.0)) * rim;
    sky = mix(sky, bank, c * smoothstep(.012, .095, h) * (.89 - .72 * pkSummer));
    if (pkSummer > .0) sky = pkCumulus(sky, rd, origin);
    sky += vec3(1.0, .75, .48) * (pow(s, 21.0) * .65 + pow(s, 870.0) * 4.0) * (1.0 - c * .82);
  }
  float notch=pkNorthLight(rd);
  float litGap=exp(-abs(rd.y-.041)*18.);
  vec3 horizonLight=mix(vec3(1.38,.674,.226),vec3(.86,.291,.079),uNight);
  sky+=horizonLight*notch*(.18+.78*litGap+.049*litGap*litGap);
  float storm=smoothstep(.48,.544,pkP)*(1.-smoothstep(.58,.70,pkP));
  float light=smoothstep(.538,.607,pkP)*(1.-smoothstep(.607,.693,pkP));
  float glow=exp(-abs(rd.y-.033)*8.);
  sky*=mix(vec3(1.),vec3(.24,.39,.66),storm);
  float west=smoothstep(.01,.74,rd.z);
  sky*=mix(vec3(1.),vec3(.76,.85,1.),light*(1.-west));
  sky*=mix(vec3(1.),vec3(.58,.68,.84),light*(1.-uNight));
  sky+=mix(vec3(.63,.35,.125)*glow,vec3(.56,.243,.103)*glow*glow,uNight)*light*(.12+.88*west);
  float highSun=exp(-abs(rd.y-.044)*15.)*smoothstep(.0,.96,-rd.z)*pkSummer;
  // Light behind the gliding hawks separates the flight feathers
  // from the deep blue overhead, including at the edge of twilight.
  sky+=vec3(.039,.067,.103)*pkSummer*uNight*exp(-abs(rd.y-.08)*8.);
  sky+=mix(vec3(.137,.097,.066),vec3(.441,.154,.038),uNight)*highSun;
  sky+=pkThawLight(rd,22.);
  return sky;
}

// A pair of hawks banking above the summer ridge. The nearer bird crosses
// the frame first. A few beats of the wings give way to a long glide.
vec3 pkSoar(vec3 sky, vec3 rd, float focal) {
  if (pkP <= .672 || pkP >= .786 || rd.y < .025 || rd.y > .22) return sky;
  vec2 sight = vec2(dot(rd.xz, vec2(.2924, -.9563)), rd.y);
  for (int i = 0; i < 2; i++) {
    float bird = float(i), u = (pkP - .672) / .114;
    float arc = sin(3.14159 * u);
    float pass = arc * arc;
    vec2 pos = vec2(.63 * u - .335 - .087 * bird, .067 + .055 * arc + .046 * bird);
    // The smaller bird climbs for one beat longer. Its bank follows
    // the approaching bird's turn without mirroring the wing stroke.
    float phase = u*(33.4+4.7*bird)+3.26*bird;
    float flap = 1.-smoothstep(.16+.081*bird,.44+.105*bird,u);
    pos.y += .0041*flap*sin(phase-.93) + .006*bird*sin(u*7.2);
    float span = (.011+.026*pass)*(1.-.41*bird);
    vec2 p = (sight-pos)/span;
    if (dot(p,p) > 1.37) continue;
    float bank = .51*sin(5.61*u+1.09*bird);
    p = rot(-bank)*p;
    float edge = .71/(R.y*focal*span);
    float x = abs(p.x)*(1.+.15*bank*sign(p.x));
    float outer = smoothstep(.48,.96,x);
    // Set the inner wing first. The flexible primaries follow the
    // wrist on the upstroke, then open out into a slotted fan.
    float beat = sin(phase-.72*outer)*flap;
    float bow = x*(.39+.33*beat)-x*x*.312+outer*(.139*beat-.067);
    float width = (.081+.031*sin(4.9*x))*(1.-.18*outer);
    float y = p.y-bow;
    float wing = max(abs(y)-width,x-.724);
    vec2 hand = vec2(x-.697,y);
    float spread = .86+.23*beat;
    float finger = clamp(floor(hand.y/(.028+.088*max(.0,hand.x))*spread+.5),-2.,2.);
    float dy = hand.y-finger*(.028+.088*hand.x)/spread;
    float reach = .298-.013*abs(finger)-.013*finger*finger;
    float feather = max(max(abs(dy)-.025+.022*hand.x,hand.x-reach),-hand.x);
    wing = min(wing,feather);
    vec2 body = p-vec2(.031*p.y,.026);
    float chest = length(body*vec2(1.,.45))-.082;
    float head = length((p-vec2(.023,.144))*vec2(1.,1.14))-.061;
    vec2 tail = rot(.49*bank-.13)*p;
    float fan = max(length(tail)-.305+.011*sin(91.*tail.x), abs(tail.x)+.412*tail.y-.013);
    float mask = 1.-smoothstep(-edge,edge,min(min(wing,fan),min(chest,head)));
    vec3 feathers = mix(vec3(.009,.011,.018),vec3(.064,.035,.024),smoothstep(-.03,.081,y));
    float rust = smoothstep(.126,.279,-tail.y)*(1.-smoothstep(.269,.305,-tail.y));
    feathers += vec3(.129,.042,.017)*rust*(1.-step(wing,fan));
    // The warm rim remains visible against both the sky and the cloud.
    float rim = smoothstep(.11,.94,pass)*smoothstep(.002,.094,y);
    feathers += vec3(.341,.137,.043)*rim*(.54+.46*abs(bank))*(.66+.34*sign(p.x));
    sky = mix(sky,feathers,mask*smoothstep(.0,.57,arc)*(.98-.15*bird));
  }
  return sky;
}

// The inversion sits below the peaks. A moving break in the bank admits
// sunlight first on the far side of the basin. Both the illuminated air
// and the ground see this gap in mountain coordinates, including on seek.
float pkInversion, pkBreak, pkFloor;
void pkValleyClock(float P){
  pkInversion=smoothstep(.467,.533,P)*(1.-smoothstep(.656,.732,P));
  pkBreak=smoothstep(.555,.693,P);
  pkFloor=1.347-.57*smoothstep(.562,.675,P);
}
float pkOpening(vec2 xz,float fold){
  vec2 v=xz-vec2(35.,37.);
  float front=dot(v,vec2(.31,.95))+.021*v.x*v.x;
  float slit=front+mix(-6.,10.,pkBreak)+5.1*fold;
  // A lower saddle spills into the mapped tributary below the shoulder.
  vec2 bend=(xz-vec2(${THAW_REACH.map(c=>c.toFixed(3)).join(', ')}))/vec2(2.58,1.34);
  float notch=exp(-dot(bend,bend)) * smoothstep(.535,.587,pkP);
  return max(smoothstep(-2.,2.1,slit),smoothstep(.15,.84,notch));
}
// Both the light ray and the view ray traverse this same moving volume.
vec4 pkFogSample(vec2 xz, float level, out float gap, out float textureLight) {
  vec2 x=xz-pkWind()*1.31-vec2(.39,.24)*level;
  float roll=pkVapour(x/vec2(58.,46.));
  gap=pkOpening(xz,roll);
  textureLight=0.;
  if(gap>.998) return vec4(0.,1.,1.,1.);
  float curl=textureLod(uTerrainDetail,x/vec2(9.31,7.03)+.22*roll,2.).g;
  vec2 advect=x+vec2(.54*roll+.12*curl,-.51*roll+.096*curl);
  float height=level-.47*roll-.12*curl;
  textureLight=.084*curl+.12*roll;
  return textureLod(uClouds,vec3(advect/7.6,.664+height*.63),2.);
}
// See into the fog between the mountains. The view ray stops at the
// first ridge. Integrate the final partial step too, so no layer pops
// into existence as the camera clears the shoulder.
vec3 pkSea(vec3 land,vec3 ro,vec3 rd,float distanceToLand){
  if(pkInversion<=0. || rd.y>=-.012 || ro.y<pkFloor-.64)return land;
  float inv=1./(-rd.y);
  float enter=max(.02,(ro.y-pkFloor-.6)*inv);
  float leave=min(distanceToLand,(ro.y-pkFloor+.66)*inv);
  if(leave<=enter || enter>=20.)return land;
  float dawn=smoothstep(.523,.62,pkP);
  vec3 shade=mix(vec3(.069,.136,.298),vec3(.098,.126,.246),dawn);
  vec3 pearl=mix(vec3(1.13,1.236,1.46),vec3(1.44,1.096,.891),dawn);
  vec3 edge=mix(vec3(1.,.942,.881),vec3(1.54,.67,.235),dawn);
  if(uNight>.5){
    shade=vec3(.013,.034,.093);
    pearl=mix(vec3(.218,.355,.591),vec3(.411,.346,.43),dawn);
    edge=mix(vec3(.217,.389,.678),vec3(.694,.306,.113),dawn);
  }
  float turn=smoothstep(-.34,.66,-PK_SUN.z);
  // At a grazing angle each step can travel several voxels.
  // Prefilter the bank over 240 m and stagger the start of each
  // ray to soften the steps without introducing moving grain.
  float stepKm=min(.36,.065*inv);
  float phase=.22+.56*hash(gl_FragCoord.xy);
  float trans=1.;
  vec3 light=vec3(0.);
  float meanT=0.;
  for(int i=0;i<20;i++){
    float start=enter+float(i)*stepKm;
    float segment=min(leave-start,stepKm);
    if(segment<=.0 || trans<.014) break;
    vec3 p=ro+rd*(start+phase*segment);
    float level=p.y-pkFloor;
    float gap,detail;
    vec4 v=pkFogSample(p.xz,level,gap,detail);
    float mass=v.r*(1.-gap)*smoothstep(-.64,-.38,level)*(1.-smoothstep(.38,.57,level));
    if(mass<.002)continue;
    float direct=mix(v.b,v.a,turn);
    float grazing=smoothstep(.15,.86,direct)*smoothstep(.21,.82,v.g);
    float sky=.39*v.g+detail+.16*gap;
    vec3 cloud=shade+pearl*(.64*direct+sky)*(.57+.4*level)+edge*grazing*(.167+.32*gap);
    float opacity=1.-exp(-mass*segment*3.68);
    meanT+=trans*opacity*(start+phase*segment);
    light+=trans*opacity*cloud;
    trans*=1.-opacity;
  }
  // The fine edges of the updrafts only matter near the visible
  // surface. Look them up once at the optical centre of this ray.
  if(trans<.94){
    vec2 top=ro.xz+rd.xz*(meanT/(1.-trans))-pkWind()*1.31;
    float tuft=pkVapour(top/vec2(9.6,6.1));
    float fleck=pkVapour(top/vec2(3.2,1.92)+.16*tuft);
    light*=1.+smoothstep(.06,.5,1.-trans)*(.152*tuft+.058*fleck);
  }
  float weight=pkInversion*(.946-.28*pkBreak)*(1.-smoothstep(4.4,20.,enter));
  return mix(land,light+trans*land,weight);
}

// A low curl of spindrift downwind of the snow lip. Sample the snow
// source just upwind of this ray, so it only blows off a real crest.
vec3 pkSpindrift(vec3 col,vec3 ro,vec3 rd,float depth){
  float gust=smoothstep(.488,.528,pkP)*(1.-smoothstep(.576,.619,pkP));
  if(gust<=0.||rd.y>.05 || depth<.56)return col;
  vec2 flow=vec2(.44,-.9);
  float wind=(pkP-.5)*26.;
  for(int i=0;i<4;i++){
    float s=float(i)*.49+.56;
    if(depth<s)break;
    vec3 p=ro+s*rd;
    vec2 q=p.xz-flow*.19;
    float h=textureLod(uTerrain,q/PK_SIZE,0.).r*PK_EX;
    float dy=p.y-h;
    if(h<1.36 || abs(dy-.08)>.233)continue;
    // A veil lifts off the lip and tears apart into horizontal threads.
    // The near and far streamers have separate phases along the crest.
    float along=dot(p.xz,flow)-wind;
    float across=dot(p.xz,vec2(-flow.y,flow.x));
    vec2 crosswind=vec2(along,across);
    float wisp=pkVapour(crosswind/vec2(6.3,3.55));
    float roll=pkVapour(vec2(.133*along,.17*across+.61*dy));
    float rise=dy-.12*roll-.068*wisp-.056;
    float plume=exp(-rise*rise*137.);
    vec2 streak=vec2(along-.41*roll,p.y+.11*across+.068*roll+.039*wisp);
    float thread=pkVapour(streak/vec2(4.9,.58))+.61*pkVapour(streak/vec2(1.33,.33));
    float tuft=smoothstep(-.16,.49,thread+.67*wisp);
    float mist=plume*smoothstep(1.36,1.86,h)*tuft*tuft;
    mist*=smoothstep(s,s+.24,depth)*(1.-smoothstep(.034,.05,rd.y));
    col=mix(col,mix(vec3(1.26,1.16,1.05),vec3(.405,.72,1.29),uNight),mist*gust*.34);
  }
  return col;
}

// A moving shadow line crosses the ridge before the snowfall. By summer the sun breaks through
// the last gap in the clouds, first on the near shoulder, then across the valley.
float pkCloud(vec3 p) {
  vec2 xz=p.xz;
  float cloud = pkVapour((xz - pkWind()) / vec2(87., 63.));
  float front = dot(xz, vec2(.76, .65)) - 38.0 - (pkP - .502) * 109.;
  float shade = exp(-front * front / 6.) * smoothstep(.46, .51, pkP) * (1. - smoothstep(.535, .595, pkP));
  float cover = smoothstep(-.12, .36, cloud) * (.65 + .14 * pkWinter);
  if (pkSummer > 0.) {
    float shadow = pkDeck(xz + PK_SUN.xz * 2.6);
    cover = mix(cover, .86 * smoothstep(.025, .365, shadow), pkSummer);
  }
  float frontEdge = 36. + (pkP - .667) * 186.;
  float opening = smoothstep(frontEdge - 3., frontEdge + 2., xz.x + cloud * 4.);
  cover=clamp(cover + .68 * shade + .57 * opening * pkSummer, 0., 1.);
  if(pkInversion>0.){
    vec2 reach=xz+PK_SUN.xz*(max(pkFloor-p.y,.0)/PK_SUN.y);
    float gap,detail;
    vec4 v=pkFogSample(reach,-.13,gap,detail);
    float beam=mix(v.b,v.a,smoothstep(-.34,.66,-PK_SUN.z));
    float high=smoothstep(pkFloor+.04,pkFloor+.49,p.y);
    float low=.94-(.59-.16*cloud)*mix(beam,1.,gap);
    cover=mix(cover,mix(low,.41+.43*cloud,high),pkInversion);
  }
  return cover;
}

// Integral of density exp(-k*y) along the actual ray, finite even looking down from the map.
// The horizontal limit avoids dividing by a vanishing difference of endpoint heights.
float pkDensity(float y0, float y1, float t) {
  float d = .59 * (y1 - y0);
  return abs(d) < .001 ? t * exp(-.295 * (y0 + y1))
                       : t * (exp(-.59 * y0) - exp(-.59 * y1)) / d;
}
vec3 pkAtmosphere(vec3 col, vec3 ro, vec3 rd, vec3 p, float t) {
  if (pkAir <= .0) return col;
  float fog = pkDensity(ro.y, p.y, t) * (.052 + .021 * pkWinter + .004 * pkSpring + .016 * pkSummer);
  float valley = 1.0 - smoothstep(.47, 1.54, p.y + .18 * pkVapour(p.xz / 28.0));
  float wisps = pkVapour(p.xz / vec2(78., 28.) - pkWind() * .021);
  fog += valley * (.16 + .39 * pkSpring - .016 * pkSummer) * smoothstep(-.31, .38, wisps) * smoothstep(.45, 3.8, t);
  // Scattering in slanting curtains of light. Project to a common cloud base from three depths.
  vec3 air = mix(pkMist * vec3(.38, .62, .91), pkHorizon(rd), smoothstep(4., 41., t));
  if (pkMelt > .0) {
    // Cold, clear air over the close shoulder. The denser layer catches
    // peach light in the hollows, then cools again on the back ranges.
    float near = 1. - smoothstep(2., 7., t);
    float middle = smoothstep(3., 7., t) * (1.-smoothstep(11., 21., t));
    float far = smoothstep(13., 26., t);
    float pearl = middle * valley * smoothstep(-.32, .31, wisps);
    fog *= 1. - pkMelt * (.52*near + .25*middle + .16*far);
    air += pkMelt * (vec3(.34,.12,.025)*pearl + vec3(-.106,.008,.146)*far)*(1.-.68*uNight);
  }
  if (t > 1. && pkP < .83) {
    vec2 s = PK_SUN.xz / PK_SUN.y;
    vec2 a = ro.xz + s * (3.4 - ro.y) - pkWind();
    vec2 b = (rd.xz - rd.y * s) * min(11., t);
    float rays = pkVapour((a + b * .25) / 27.) + pkVapour((a + b * .53) / 27.) + pkVapour((a + b * .79) / 27.);
    air += mix(vec3(1.15,.92,.54),vec3(.16,.193,.256),uNight) * smoothstep(.17, .92, rays) * smoothstep(1., 5., t)
         * (1. - .76 * pkSpring * smoothstep(1.05, 1.94, p.y))
         * (1. - smoothstep(.77, .83, pkP)) * (1. - .7 * pkWinter - .61 * pkSummer);
    air += vec3(.66, .23, .05) * (1. - pkFreeze) * valley * (1.-.82*uNight);
  }
  // Clear between the observer and the low bank. Keep the cool far
  // ranges visible behind the illuminated edge of the cloud.
  fog*=1.-pkInversion*(.64-.37*smoothstep(9.,25.,t));
  air=mix(air,mix(vec3(.107,.24,.47),vec3(.028,.082,.209),uNight),pkInversion*.51);
  // Cool the air behind the open spring valley. The last banks of
  // snow cut against it even in the bright daytime palette.
  air*=mix(vec3(1.),vec3(.43,.63,.94),pkSpring*(1.-uNight));
  fog*=1.-.34*pkSpring;
  vec3 view=mix(col,air,pkAir*(1.-exp(-fog)));
  // The last moisture in the long valley silhouettes the next two
  // ridges. Keep the high snow and the nearby petals out of the haze.
  if (pkBloomLight>0.) {
    float haze = smoothstep(3.2,16.,t)*.27 + smoothstep(7.,28.,t)*.33;
    float pool = 1.-smoothstep(.7,2.22,p.y+.14*wisps);
    vec3 blue = mix(vec3(.164,.288,.448),vec3(.039,.077,.172),uNight);
    vec3 rose = mix(vec3(.219,.118,.057),vec3(.088,.038,.019),uNight);
    vec3 distanceLight = blue + rose*pool*smoothstep(-.13,.44,wisps);
    view=mix(view,distanceLight,pkBloomLight*haze*(.436+.55*pool));
  }
  // The sun catches a low ribbon of haze under the autumn canopy.
  // Intersect a band in the valley rather than tinting the foreground.
  if (pkP>.32 && pkP<.544 && t>1.6){
    float autumn=pkNorthLight(rd)*smoothstep(1.6,11.,t);
    float low=1.-smoothstep(.62,1.87,p.y+.42*wisps);
    float graze=exp(-abs(rd.y-.018)*10.);
    float ridge=smoothstep(.61,.92,p.y)*(1.-smoothstep(1.2,1.49,p.y));
    float mist=.13*low+.42*graze+.051*ridge;
    view+=mix(vec3(.92,.409,.146),vec3(.51,.149,.046),uNight)*mist*autumn;
    view+=mix(vec3(.129,.096,.122),vec3(.035,.021,.054),uNight)
         *smoothstep(.35,.405,pkP)*(1.-pkFreeze)*smoothstep(3.,15.,t)*low;
  }
  view+=pkThawLight(rd,t);
  return view;
}

`;
