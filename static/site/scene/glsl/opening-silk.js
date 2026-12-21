import { STUDIO } from './opening-flight.js';

export const ROWS=26, COLUMNS=352;
export const SILK_VS=STUDIO+/* glsl */ `
uniform bool uTransmit;
out vec3 vPos,vNormal,vTangent;
out vec2 vST;
flat out float vBand;
vec3 surface(float x,float band,float s){
  return silkSurface(x,band,s,vec2(0.));
}
void main(){
  int n=gl_InstanceID;
  const int rows=${ROWS};
  float band=float(n/rows);
  float s=float(n%rows+gl_VertexID%2)/float(rows)-.5;
  float x=6.*(float(gl_VertexID/2)/float(${COLUMNS})-.5);
  vec3 p=surface(x,band,s);
  gl_Position=project(p);
  vST=vec2(x,s);
  vBand=band;
  if(uTransmit) return;
  vec3 along=surface(x+.002,band,s)-p;
  vec3 across=surface(x,band,s+.003)-p;
  vec3 normal=cross(along,across);
  // The glass comes to a single point at its far end.
  vNormal=normal/max(length(normal),1e-18);
  vTangent=normalize(along);
  vPos=p;
}
`;

export const SILK_FS=STUDIO+/* glsl */ `
uniform bool uTransmit;
in vec3 vPos,vNormal,vTangent;
in vec2 vST;
flat in float vBand;
out vec4 color;
void main(){
  float x=vST.x,s=vST.y,k=vBand;
  vec3 printColor=pigment(k);
  if(uTransmit) {
    // Broad, scattered light. The fine weave belongs to the near face.
    float rim=bell(32.*(.5-abs(s)));
    float weight=.53+.16*sin(3.4*x+.86*k-23.*P)+.17*rim;
    vec3 bounce=mix(vec3(.7,1.,.91),vec3(1.,.61,.26),uNight);
    vec3 tint=mix(printColor,bounce,.23+.31*rim);
    tint*=mix(vec3(1.),vec3(.62,.71,.84),uNight);
    color=vec4(tint*weight,weight);
    return;
  }
  float lift=ramp(.092,.154);
  float travel=ramp(.175,.339);
  float y=label(x)+(k-2.5+s)*26./218.;
  float reveal=ramp(.061,.093);
  float tip=length(vec2(x,y))-1.-2.7*ramp(.113,.169);
  float border=.5-abs(s);
  float aa=max(.0005,fwidth(s));
  float hem=1.-smoothstep(.0,.025+aa,border);
  float alpha=reveal*(1.-smoothstep(-.011,0.,tip));
  // Release only the fibres inside the portion of the nib already
  // made by NIB_FS, so the slot and breather stay open at close range.
  float shaft=shaftPosition(x);
  if(shaft<.968) alpha*=1.-smoothstep(.278,.37,ramp(.304,.371)-.63*shaft);
  // The long yarns catch the light in narrow bands. Filter out the
  // individual crossings once they are smaller than a display pixel.
  float warp=s*119.+.33*sin(x*12.+s*24.);
  float weft=x*440.+.2*sin(71.*s);
  vec2 freq=fwidth(vec2(warp,weft));
  vec2 detail=1.-smoothstep(vec2(.17),vec2(.68),freq);
  float ridge=cos(warp*TAU);
  float thread=detail.x*ridge;
  float grain=(hash(floor(vec2(weft*2.,warp*4.)))-.5)*(.45+.55*detail.x*detail.y);
  float stitch=thread*detail.y*cos(weft*PI+warp*PI);
  float yarn=noise(vec2(x*13.,s*138.))-.5;
  float tension=gather(x);
  if(alpha<.001) discard;
  vec3 n=normalize(vNormal),v=normalize(vPos),t=normalize(vTangent);
  if(dot(n,v)>0.) n=-n;
  float grazing=1.-abs(dot(n,v));
  vec3 beam=normalize(vec3(-.6,-.72,-.34));
  vec3 halfway=normalize(beam-v);
  float ndotl=dot(n,beam);
  float sheen=bell(dot(halfway,t)*4.);
  float glancing=pow(max(0.,grazing),3.);
  float phase=x*3.7+2.3*s+.64*k-29.*P;
  vec3 dye=mix(printColor,vec3(.94,.009,.117),.85*travel*float(k<1.));
  dye=mix(dye,vec3(.044,.108,.85),.94*ramp(.236,.341)*float(k>4.));
  dye=mix(dye,vec3(.067,.519,.532),.86*ramp(.131,.214)*float(k==4.));
  dye=mix(dye,vec3(.114,.107,.82),.84*ramp(.244,.341)*float(k==4.));
  dye=mix(dye,vec3(1.,.093,.406),.61*travel*float(k==3.));
  vec3 shift=.5+.5*cos(vec3(.45,2.,4.1)+phase+grazing*4.);
  dye=mix(dye,shift,.116*travel);
  float surface=.262+.476*abs(ndotl)+.24*max(0.,ndotl)+.20*sin(phase);
  float sparkle=pow(max(0.,grain+.5),12.);
  vec3 reflectance=reflect(v,n);
  float light=dot(reflectance,vec3(-.82,.32,.51));
  float streak=.54*bell(mix(4.3,8.4,uNight)*(light-.32))+.25*bell(16.*(light-.54));
  float fine=.13*thread+.11*stitch+.22*yarn+.09*grain;
  vec3 c=dye*(surface+.08+fine);
  c+=(.43*dye+.134)*sheen*(1.+fine+.51*sparkle);
  c+=(.44*dye+.34)*streak*(.57+.78*sheen+fine+.53*sparkle);
  c+=(vec3(.29,.15,.14)+.63*dye)*glancing;
  float seam=bell((border-.034)/max(aa,.006));
  float gleam=bell((dot(n,normalize(vec3(-.28,.65,-.71)))+.23)*13.);
  float spun=bell((border-.064)/max(aa,.003));
  c+=vec3(1.,.78,.50)*(.15*spun+.36*gleam*(.36+sheen+fine));
  float glint=bell((x+2.2-15.3*(P-.09)-.093*k)*4.);
  c+=vec3(1.,.73,.36)*(hem*(.23+.5*sheen+.62*glint)+seam*(.156+.2*thread));
  c+=vec3(1.,.83,.63)*glint*(.065+.54*sparkle)*(.5+sheen);
  // The lower edge of the third ribbon stays in the depth test.
  // Its highlight passes behind the teal fold with the thread itself.
  float gold=float(k==2.);
  float selvedge=gold*bell((s-.453)/max(aa,.037));
  float chase=bell(4.7*(x-glintPosition()))*ramp(.156,.192);
  // A wide window comes in and out of view as the cloth rolls. At
  // night the brass lamp mostly catches the tight turns and hems.
  float facing=dot(reflectance,vec3(-.74,-.61,-.28));
  float pane=bell(3.1*(facing-.58))+.4*bell(19.*(facing-.26));
  float lamp=bell(15.*(facing-.48));
  float silk=.56+.44*sheen+fine;
  vec3 day=vec3(.51,.96,.99)*pane*silk*(.18+.22*float(k>=4.));
  vec3 night=vec3(1.,.6,.21)*(.41*lamp*silk+.23*hem);
  c*=mix(vec3(1.),vec3(.73,.66,.81),uNight);
  c+=mix(day,night,uNight);
  c+=vec3(1.,.784,.362)*(selvedge*(.48+1.71*chase)+
     gold*chase*(.14+.38*sheen+1.3*hem+.6*sparkle));
  c+=mix(dye,vec3(1.),.16)*bell(8.*(tension-.29))*(.082+.39*sparkle);
  float distanceFade=smoothstep(.13,1.77,vPos.z-uLens.y);
  c*=1.-.66*distanceFade;
  c+=distanceFade*mix(vec3(.035,.097,.113),vec3(.02,.065,.061),uNight);
  // Compress glints before the bright plate so each thread keeps its hue.
  c=max(c,vec3(.0));
  c=c/(1.+.64*max(c-.34,vec3(.0)));
  // At grazing angles the gold warp splits into fine parallel lights.
  float spread=ramp(.118,.176)*(1.-ramp(.263,.331));
  float u=44.*s+.16*sin(1.67*phase+3.*s);
  float comb=cos(u*TAU)*(.5+.5*cos(17.*s+phase))*(1.-smoothstep(.13,.72,fwidth(u)));
  c*=1.-.297*spread;
  c+=spread*(.17+.16*comb)*(.32+.4*sheen)*mix(vec3(1.,.64,.22),dye,.54);
  float filament=max(.0,comb+.49);
  vec3 silkLight=mix(dye,vec3(.99,.81,.45),.22);
  c+=spread*.28*filament*silkLight;
  float chamber=ramp(.148,.222)*(1.-ramp(.291,.342));
  float warm=0.;
  if (chamber>.0) {
    // A moving pool of light skims the inner folds, then the first
    // longitudinal reflections of the polished glass catch the weave.
    vec2 q=uLens.x*vPos.xy/vPos.z;
    float radial=length(q-eyelet());
    warm=bell(3.39*radial);
    float pleat=sin(phase*1.7+s*.54)+.54*sin(7.*s-phase*.75);
    float fringe=.5+.5*cos(4.*s+phase*.66);
    vec3 smoke=mix(vec3(.079,.157,.204),vec3(.026,.026,.083),uNight);
    vec3 sunlight=mix(vec3(.84,1.,.95),vec3(1.,.757,.348),gold);
    vec3 transmitted=mix(dye,mix(sunlight,vec3(1.,.68,.35),uNight),.55);
    float broad=.54+.46*sin(.72*phase+8.15*P-.26*pleat);
    float wick=bell((x-glintPosition())*2.1);
    float column=bell((s-.29+.036*pleat)*22.)+.68*bell((s+.326+.067*fringe)*41.);
    float stripe=bell(9.*(s-.028*pleat))+.44*column;
    vec3 glass=mix(smoke,c,.28+.46*broad);
    glass+=dye*(.15+.44*column+.185*stripe)*(.35+fringe);
    glass+=transmitted*(.142*column+.24*seam+.23*hem);
    glass+=mix(dye,mix(sunlight,vec3(.99,.591,.257),uNight),.64)*warm*(.36+.49*warm+.23*hem);
    glass+=mix(day,night,uNight)*(.47+.51*glancing);
    glass+=vec3(1.,.87,.62)*chase*gold*(.16+.89*selvedge);
    glass+=vec3(.93,.76,.54)*wick*(.018+.37*sparkle+.15*hem);
    // Keep the warp visible where the window crosses the far opening.
    vec3 excess=max(vec3(0.),glass-.713);
    glass-=excess-excess/(1.+3.45*excess);
    c=mix(c,glass,chamber);
    alpha*=1.-chamber*(.19+.13*fringe)*(1.-hem)*(.5+.5*(1.-glancing));
  }
  if(lift<1.) {
    vec3 sealed=printColor+sealReflection(vec2(x,y)*218.)*(1.-.67*printColor);
    c=mix(sealed,c,lift);
  }
  if(tension>.04) {
    // A dark translucent grip with the last six twisted threads under
    // the glass. A window reflection travels across the flutes.
    vec4 pen=penFrame();
    vec2 grip=tipSpace(uLens.x*vPos.xy/vPos.z,pen);
    float y=grip.y/shaftRadius(grip.x);
    float a=clamp(y,-1.,1.);
    float roll=dot(n,normalize(vec3(.63,.42,-.62)));
    float flute=bell(11.*(roll-.71))+.67*bell(18.*(roll-.34));
    float rim=bell((abs(a)-.91)*29.);
    float axis=grip.x;
    float tilt=a+.062*cos(3.8*axis+24.*P);
    float soft=bell(mix(4.4,8.3,uNight)*(tilt+.39))+.36*bell(13.*(tilt-.48));
    float window=bell(mix(17.,31.,uNight)*(tilt+.67))+.48*bell(54.*(tilt+.565));
    float wave=bell(4.*(x+3.33-25.*(P-.323)));
    vec3 tint=mix(dye,pigment(k),.3);
    vec3 pearl=mix(vec3(1.,.881,.621),vec3(1.,.693,.313),uNight);
    vec3 sky=mix(vec3(.69,.987,1.),vec3(.382,.582,.88),uNight);
    float filament=bell(17.*(s+.21))+.63*bell(43.*(s-.09))+.52*bell(32.*(s-.253));
    float spin=bell(8.6*(s+.11))*(.49+.37*sin(axis*2.+k+28.*P));
    vec3 glass=mix(vec3(.008,.026,.037),vec3(.022,.08,.093),.5-.47*a);
    glass+=tint*(.061+.25*flute+.33*spin+.241*filament);
    glass+=pearl*(.493*hem+.37*seam+.42*rim+.113*spin);
    glass+=sky*(.255*soft+.584*window+.269*glancing);
    glass+=uNight*pearl*bell(25.*(tilt-.51))*(.21+.54*rim+.27*flute);
    glass*=1.-.67*bell(8.2*(axis-1.035));
    glass+=wave*pearl*(.171+.35*soft+.36*glancing);
    float set=smoothstep(.42,.995,tension);
    glass+=pearl*selvedge*(.265+.32*soft+1.12*wave+1.19*chase);
    c=mix(c,glass,set);
    c+=vec3(1.,.78,.32)*chase*(.086+gold*(.252+.92*hem+.54*seam))*(1.-ramp(.33,.355));
  }
  if(P>.176 && P<.366 && shaft<1.14) {
    // The polished inner lip of the ferrule grows from the far
    // folds first, so its turned bands are visible from both sides.
    float collar=abs(shaft-.97);
    float ferrule=1.-smoothstep(.112,.17,collar);
    float groove=bell((collar-.085)*121.);
    float theta=(k-2.5+s)*TAU/6.+4.3*P;
    float bright=bell(6.*sin(theta));
    float key=.5+.5*cos(2.*theta-.21);
    vec3 enamel=vec3(.02,.019,.059)+mix(vec3(.38,.54,.61),vec3(.18,.29,.47),uNight)*key*key;
    vec3 goldLight=vec3(1.,.721,.397);
    enamel+=goldLight*(.66*groove+.33*bright+.14*warm);
    enamel+=goldLight*bell(123.*(collar-.112))*(.67+.35*key);
    float inside=ramp(.176,.235)*(1.-ramp(.347,.366));
    // Darken the inside of the nib as its brass walls seal.
    float bore=1.-smoothstep(.65,.974,shaft);
    vec3 nib=vec3(.097,.041,.047)+goldLight*(.15+.36*groove+.4*bright+.21*key);
    c=mix(c,nib,bore*inside*(1.-ramp(.277,.31)));
    c=mix(c,enamel,ferrule*inside);
  }
  color=vec4(c*alpha,alpha);
}
`;

// The outer yarns unwind first. Follow the actual selvedge in 3D so
// these very fine strands disappear behind the folds in the depth pass.
export const YARN_VS=STUDIO+/* glsl */ `
out vec4 vFiber;
out float vAcross;
vec3 fiber(float x, float band, float edge, float seed) {
  float a=2.7*x+seed*.76+band*.57-25.*P;
  float air=ramp(.12,.196)*(1.-ramp(.278,.343));
  float pull=air*smoothstep(-3.,-2.13,x)*seed*(.227+.133*sin(a));
  float drift=sin(1.64*x+band-20.*P);
  vec2 airGap=pull*rot(.91*drift+.62*air-.53)*vec2(edge,.68*seed);
  return silkSurface(x,band,edge*.5,airGap);
}
void main(){
  float band=float(gl_InstanceID%6);
  float edge=gl_InstanceID%12<6 ? -1. : 1.;
  float seed=hash(vec2(float(gl_InstanceID),19.8));
  float x=6.*(float(gl_VertexID/2)/float(${COLUMNS})-.5);
  edge*=.55+.58*seed;
  vec3 p=fiber(x,band,edge,seed);
  vec3 t=fiber(x+.002,band,edge,seed)-p;
  vec2 tangent=t.xy*p.z-p.xy*t.z;
  vec2 normal=vec2(-tangent.y,tangent.x)/max(1e-7,length(tangent));
  float across=2.*float(gl_VertexID%2)-1.;
  float px=uView.x/uPixels.x/side();
  gl_Position=project(p);
  gl_Position.xy+=clip(normal*across*(1.023+.44*seed)*px)*gl_Position.w;
  vAcross=across;
  float shine=bell(3.04*(x-1.68+21.*(P-.143)+.714*seed-.12*band));
  float flicker=.5+.5*cos(7.*x+TAU*seed+band+61.*P);
  vec3 gold=vec3(1.,.641,.184);
  vec3 dye=mix(pigment(band),gold,.23*seed);
  float chase=bell(4.7*(x-glintPosition()-.13*seed))*float(band==2.);
  float lit=.194+.41*flicker*flicker+.85*shine+(.18+.27*seed)*chase;
  float overlap=ramp(.158,.205)*(1.-ramp(.283,.313));
  float opacity=(.73-.075*overlap)*ramp(.128,.178)*(1.-ramp(.307,.349));
  opacity*=smoothstep(.0,.35,p.z)*(.37+.63*seed);
  vec3 reflectColor=mix(vec3(.79,1.,.98),vec3(1.,.725,.361),uNight);
  vFiber=vec4(mix(dye,reflectColor,.068+.51*shine)*lit,opacity);
}
`;
export const YARN_FS=STUDIO+/* glsl */ `
in vec4 vFiber;
in float vAcross;
out vec4 color;
void main(){
  float cov=bell(2.37*vAcross)*vFiber.a;
  color=vec4(vFiber.rgb*cov,.76*cov);
}
`;

// Small out-of-focus reflections carried in the space between
// adjacent filaments. They share the same moving surface and depth.
export const FLECK_VS=STUDIO+/* glsl */ `
out vec4 vGlint;
void main(){
  vec2 id=vec2(float(gl_VertexID),37.);
  vec2 seed=hash2(id), random=hash2(id.yx+.32);
  float k=float(gl_VertexID%6);
  float x=5.77*(seed.x-.5)-.853*ramp(.137,.28);
  float s=seed.y-.5;
  float air=ramp(.128,.192)*(1.-ramp(.265,.325));
  float loosen=random.x*random.x;
  float a=3.1*x+15.*random.y+14.*P;
  vec2 airGap=air*smoothstep(-2.9,-1.9,x)*vec2(sin(a),cos(a))*(.041+.448*loosen);
  vec3 v=silkSurface(x,k,s,airGap);
  gl_Position=project(v);
  float defocus=smoothstep(.19,.89,abs(v.z-uLens.y));
  float glint=bell(3.08*(x-1.41+17.*(P-.159)-.51*random.y));
  float size=1.38+random.y*1.32+6.*defocus;
  gl_PointSize=size*uPixels.x/uView.x;
  float power=.14+1.24*glint+.435*bell(3.61*sin(a+.83));
  vec3 c=mix(pigment(k),mix(vec3(.795,1.,.96),vec3(1.,.761,.441),uNight),.46);
  vGlint=vec4(c,power*air*(1.-.81*defocus)*smoothstep(-3.,-1.8,x));
}
`;
export const FLECK_FS=STUDIO+/* glsl */ `
in vec4 vGlint;
out vec4 color;
void main(){
  float d=length(gl_PointCoord-.5);
  float cov=(bell(5.63*d)+.22*bell(3.26*d))*vGlint.a;
  color=vec4(cov*vGlint.rgb,.216*cov);
}
`;

// Four bilinear taps for the bright plate. Blur it on the way back up.
export const SOFT_FS=STUDIO+/* glsl */ `
uniform sampler2D uPlate;
out vec4 color;
void main() {
  vec2 uv=gl_FragCoord.xy/uPixels;
  vec2 d=.24/uPixels;
  vec4 a=texture(uPlate,uv+d)+texture(uPlate,uv-d)+texture(uPlate,uv+vec2(d.x,-d.y))+texture(uPlate,uv+vec2(-d.x,d.y));
  color=a*.25;
}
`;
export const PROOF_FS=STUDIO+/* glsl */ `
uniform sampler2D uPlate,uSoft,uDepth;
out vec4 color;
void main() {
  vec2 uv=gl_FragCoord.xy/uPixels;
  if (P>.417) {
    // The last twist is much narrower than the initial folds. Only
    // reconstruct the bright plate in a strip around the finished pen.
    vec2 q=(vec2(uv.x,1.-uv.y)-.5)*uView/side();
    vec2 local=tipSpace(q,penFrame());
    if(abs(local.y)>.65 || local.x<.62 || local.x>8.96) discard;
  }
  vec4 mid=texture(uPlate,uv);
  // Reconstruct subpixel silhouettes without blurring the texture of
  // the woven faces. The upper and lower lips can be only a pixel apart.
  vec2 halfPx=.58/uPixels;
  vec4 nearMean=.25*(texture(uPlate,uv+halfPx)+texture(uPlate,uv-halfPx)
    +texture(uPlate,uv+vec2(-halfPx.x,halfPx.y))+texture(uPlate,uv+vec2(halfPx.x,-halfPx.y)));
  vec4 difference=abs(nearMean-mid);
  float hard=max(difference.a,dot(difference.rgb,vec3(.28,.57,.15)));
  mid=mix(mid,nearMean,.49*smoothstep(.055,.18,hard));
  float z=.02/max(1e-6,1.001-texture(uDepth,uv).r);
  vec2 d=vec2(1.)/vec2(textureSize(uSoft,0));
  vec4 soft=texture(uSoft,uv)*.14;
  for(int j=0;j<10;j++){
    float a=float(j)*2.4;
    soft+=.086*texture(uSoft,uv+d*sqrt(float(j)+.5)*vec2(cos(a),sin(a)));
  }
  float close=ramp(.127,.22)*(1.-ramp(.256,.376));
  // The light comes from the upper left of the frame. Look a few
  // millimetres up the folds for a second ribbon casting a soft shadow.
  float shade=0.;
  if (mid.a>.5 && close>.001) {
    for(int j=1;j<=6;j++) {
      float stepSize=.68*float(j);
      vec2 offset=d*stepSize*vec2(-.78+.24*sin(stepSize*5.),1.);
      float nearZ=.02/max(1e-6,1.001-texture(uDepth,uv+offset).r);
      float dz=(z-nearZ)/uLens.y;
      shade+=smoothstep(.012*stepSize,.048*stepSize,dz)*(1.-smoothstep(.32,.72,dz));
    }
  }
  mid.rgb*=1.-.058*close*shade;
  // Empty space in the depth buffer can still carry a foreground yarn.
  float blur=z<19. ? smoothstep(.41,1.29,abs(z-uLens.y)/uLens.y)*close : 0.;
  vec4 c=mix(mid,texture(uSoft,uv),.79*blur);
  c=mix(c,soft,blur*.41);
  vec3 bloom=max(vec3(0.),soft.rgb-vec3(.31,.26,.25)*soft.a);
  c.rgb+=bloom*(.18+.13*close)*ramp(.095,.205)*(1.-.8*ramp(.29,.38));
  color=c*(1.-ramp(.667,.7));
}
`;
