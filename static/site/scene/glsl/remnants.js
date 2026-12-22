// Project each young shell in its own disc's frame. The forward shock travels
// through the star's old wind first, the reverse shock follows it into the arms.
// The coordinates expand with the material, so the filaments are advected
// instead of being resampled from a screen-sized noise texture as it grows.
export const REMNANTS = /* glsl */ `
vec2 snTurn(vec2 p,float a) {
  vec2 u=vec2(cos(a),sin(a));
  return vec2(dot(p,u),dot(p,vec2(-u.y,u.x)));
}
float snLayer(float d,float width) {
  float h=d/width;
  return exp(-h*h);
}
// A different envelope at every ignition, in order of arrival. The first
// four also stand on their own when there are only four giants on a phone.
vec3 snColour(int k) {
  if (k==0) return vec3(.079,.65,1.);
  if (k==1) return vec3(1.,.318,.128);
  if (k==2) return vec3(.34,.30,1.);
  if (k==3) return vec3(.066,.808,.726);
  if (k==4) return vec3(1.,.202,.301);
  if (k==5) return vec3(1.,.535,.087);
  return vec3(.24,.69,1.);
}
// Before the shell resolves, give the light itself the direction of
// the escaping gas. Each core blooms once, with its own rise and decay.
float snDuration(int k) {
  if (k==0 || k==5) return 1.38;
  if (k==2 || k==4) return .86;
  return k==3 ? 1.18 : 1.05;
}
float snBreakout(vec2 p, int k) {
  float r=max(.01,length(p));
  if (k==0) return exp(-r*.60)*(.96+.58*p.y/r);
  if (k==1) return exp(-abs(p.y)/(.09+.19*abs(p.x))-.46*abs(p.x))*1.83;
  if (k==2) return exp(-5.4*abs(p.y)-.33*abs(p.x))+1.25*exp(-9.*abs(p.x+.33*p.y)-.61*abs(p.y));
  if (k==3) return exp(-r*.86)*(.72+.4*sin(3.*atan(p.y,p.x+.0001)+1.84*r));
  if (k==4) return exp(-r*.54)*smoothstep(-.46,.94,(p.x-.36*p.y)/r)*1.8;
  if (k==5) return exp(-r*.77)*(1.+.54*noise(4.*p));
  return exp(-4.3*abs(p.y)-.44*r)+exp(-5.1*abs(p.x+.71*p.y)-.53*r);
}
vec4 snEjecta(vec2 u, float age, int k, vec4 body, vec4 axis, float dir) {
  float turn = dir*(.18*age+.64*age*age);
  vec2 p=snTurn(u,axis.x+turn);
  float seed=body.w*53.;
  float reach=length(p);
  vec2 n=p/max(.002,reach);
  float az=atan(n.y,n.x+.00001);
  // A near and a far sheet. Wrinkles on the two surfaces separate most
  // along the limb. The foreground sheet catches light on its inner face.
  vec2 v=p*3.5+vec2(seed,seed*.64);
  float billow=fbm3(v+.47*age*n);
  float wake=fbm3(OCT*v+vec2(4.,-12.)+billow*2.1);
  float fold=.27*(billow-.43)+.10*(wake-.44);
  float silk=fbm3(v*5.8+vec2(3.*wake,4.*billow));
  float plume, seam, front, knot=0.;
  vec3 hot=snColour(k);
  vec3 back=mix(vec3(1.,.41,.16),vec3(.08,.48,.99),step(.55,hot.r));
  if (k==0) {
    // A blue, torn oxygen shell with a much warmer return shock.
    float h=length(p*vec2(.94,1.16)) + fold + .054*sin(5.*az+seed+4.*fold);
    seam=h-.76;
    plume=.29*snLayer(seam,.245)+.17*snLayer(h-.48,.23);
    front=snLayer(seam,.05)+.43*snLayer(seam+.17+.06*n.y,.025);
    knot=smoothstep(.51,.78,silk)*snLayer(seam,.093);
  } else if (k==1) {
    // Two opposing plumes, their hot waists pinched by a belt of dust.
    float a=abs(p.x-.07*p.y);
    float edge=sqrt(max(.0,a*(1.18-a)))*(.46+.38*a);
    seam=abs(p.y-.09*p.x*p.x)+fold*.72-edge;
    float end=1.-smoothstep(.89,1.22,a);
    plume=end*snLayer(seam,.16)*.58;
    front=end*(snLayer(seam,.041)+.32*snLayer(seam+.105,.033));
    knot=.94*snLayer(p.x,.09)*snLayer(abs(p.y)+fold-.22,.056);
  } else if (k==2) {
    // A near edge-on eruption. The offset bipolar jets pass through
    // a corrugated sheet of hot, fine dust seen across its thin edge.
    float l=p.y+.072*sin(6.*p.x+seed)+fold*.93+.16*p.x*p.x;
    seam=abs(l)-.116*(1.-abs(p.x));
    float beam=p.x+.33*p.y+.22*sin(p.y*5.+seed)*p.y+fold*.87;
    plume=.54*snLayer(l,.235)*exp(-1.27*p.x*p.x);
    front=.84*snLayer(seam,.028)+snLayer(l,.059)*.55;
    float tip=p.y-.13*billow;
    knot=snLayer(beam,.024+.145*abs(tip))*(1.-smoothstep(.05,.81,abs(tip)))*(.4+1.3*silk);
    back=vec3(.13,.89,1.);
  } else if (k==3) {
    // The old wind has broken up into three unequal, curling wakes.
    float h=az+dir*(1.84*log(reach+.19)-1.46*age)+seed;
    float arm=sin(3.*h+1.27*sin(h+seed)+4.*fold);
    seam=reach-.72+.15*arm+1.57*fold-.109*n.x;
    plume=.40*snLayer(seam,.19)+.22*snLayer(arm,.41)*snLayer(reach-.50,.31);
    front=snLayer(seam,.055)*(.74+.43*cos(h));
    knot=snLayer(arm,.24)*smoothstep(.46,.69,silk)*snLayer(reach-.59,.31);
  } else if (k==4) {
    // One side punches clear of a dense bank. A ragged crescent.
    float h=length(p+vec2(.13,-.08))+fold*1.44;
    seam=h-.79;
    float torn=smoothstep(-.67,.33,n.x-.4*n.y+fold*2.);
    plume=snLayer(seam,.34)*.52*torn;
    front=(snLayer(seam,.044)+.84*snLayer(seam+.14+fold,.049))*torn;
    knot=snLayer(seam+.058,.095)*smoothstep(.45,.68,wake)*torn;
  } else if (k==5) {
    // Sun progenitor. Clotted, amber filaments in a hollow volume.
    seam=reach+.073*cos(2.*az+seed)+.039*sin(5.*az+seed)+1.83*fold-.69;
    plume=.37*snLayer(seam,.32);
    front=snLayer(seam,.087)*.59;
    knot=snLayer(silk-.48,.044)*snLayer(seam,.26)*.56;
  } else {
    // A pair of inclined, intersecting shocks closing the sequence.
    seam=length(p*vec2(.96,1.85))+fold-.83;
    float wing=length(snTurn(p,-.97)*vec2(1.18,2.24))+.87*fold-.80;
    plume=.25*(snLayer(seam,.19)+snLayer(wing,.19));
    front=.94*snLayer(seam,.057)+.87*snLayer(wing,.046);
    knot=snLayer(seam,.092)*snLayer(wing,.093);
  }
  // Ragged threads peel back at a different speed from the luminous rim.
  float thread=snLayer(seam+.24*age+.34*(silk-.53),.021);
  front+=thread*plume*1.9;
  knot+=smoothstep(.58,.77,silk)*snLayer(seam+.085,.123)*plume*2.2;
  float energy=(.09+2.36*billow*silk+.38*wake)*(1.-smoothstep(.95,1.27,reach));
  energy*=.55+.66*smoothstep(.21,.57,wake+.27*(silk-.5));
  vec3 shell=mix(hot,back,smoothstep(-.09,.16,-seam)*.78);
  vec3 light=shell*plume+mix(hot,vec3(1.),.28)*front*(.12+.60*silk)
             +knot*mix(vec3(1.),hot,.26)*1.35;
  float smoke=smoothstep(.18,.64,wake)*plume;
  return vec4(light*energy,smoke);
}
`;
