import { CITY_COMMON } from './afterimage-city.js';

// Three scales of airborne silver. The far grains have diffraction spikes,
// a few nearer, defocused flecks pick up the colour of the emulsion.
export const SILVER_VS=CITY_COMMON+/* glsl */`
out vec2 vLocal;
flat out vec4 vStar;
void main(){
  float id=float(gl_InstanceID);
  float a=hash(vec2(id,4.3)),b=hash(vec2(id,63.7)),c=hash(vec2(id,11.1));
  float layer=hash(vec2(id,9.77));
  float k=hash(vec2(2.,id));
  float ap=uPixels.x/uPixels.y;
  float m=min(1.,ap);
  float phase=6.2832*a+.38*sin(b*33.+t*17.);
  float wake=smoothstep(.467,.64,t),close=smoothstep(.694,.776,t);
  float angle=phase+(.12+.56*layer)*(4.3*wake+3.*close)+.043*uTime*(.44+layer);
  float depth=fract(layer+.31*wake+.35*t);
  float r=(.085+.923*b*b)*(.54+depth*.84);
  r*=.73+.28*sin(phase*2.+17.*b+layer);
  r*=1.+.61*close-.47*sin(close*PI);
  vec2 q=vec2(cos(angle),sin(angle))*r;
  q.y*=.34+.55*c+.24*wake;
  q=rot(.39+1.1*close)*q;
  q.x*=mix(1.,m,.68);
  q.y+=.154*(1.-wake);
  float hold=smoothstep(.212,.394,t)*(1.-.91*smoothstep(.731,.799,t));
  float twinkle=pow(.5+.5*cos(uTime*(1.17+2.*c)+k*64.+t*(27.+62.*b)),5.);
  float on=hold*smoothstep(0.,.13,depth)*(1.-smoothstep(.76,1.,depth));
  on*=.32+.68*wake;
  on*=1.-.77*smoothstep(.527,.61,t)*(1.-smoothstep(.71,.753,t));
  float big=step(.965,c)*smoothstep(.33,.8,depth);
  float size=(.0019+.0026*c+.013*pow(k,21.)+.014*big)*sqrt(m);
  size=max(size,2.46/uPixels.y);
  vec3 tint=mix(ice,rose,smoothstep(-.42,.42,q.x-.25*q.y+.33*sin(a*33.)));
  tint=mix(tint,vec3(.77,.77,1.),.25+.64*twinkle);
  vStar=vec4(tint*on*(.22+1.63*twinkle+.31*c),big);
  vLocal=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;
  q+=size*rot(.23+.5*b+.17*close)*vLocal;
  gl_Position=vec4(2.*q*vec2(1./ap,1.),0.,1.);
}
`;
export const SILVER_FS=CITY_COMMON+/* glsl */`
in vec2 vLocal;
flat in vec4 vStar;
out vec4 o;
void main(){
  float r=length(vLocal);
  // A handful of flat flakes pass the lens, with soft foreground ones.
  float fleck=1.-smoothstep(.33,.49,abs(vLocal.x)+abs(vLocal.y+vLocal.x*.5)*.52);
  float halo=.12*(1.-smoothstep(.13,.85,r));
  o=vec4(vStar.rgb*mix(.42*fleck,halo,vStar.a),0.);
}
`;
