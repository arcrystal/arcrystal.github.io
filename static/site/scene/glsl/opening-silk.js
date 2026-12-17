import { STUDIO } from './opening-flight.js';

export const ROWS=26, COLUMNS=352;
export const SILK_VS=STUDIO+/* glsl */ `
out vec3 vPos,vNormal,vTangent;
out vec2 vST;
flat out float vBand;
vec3 surface(float x,float band,float s){
  // After the last turn seats, the writing pen needs only its own frame.
  vec3 p=vec3(0.);
  if(P<.41) p=camera(cloth(x,band,s));
  return wind(p,x,band,s);
}
void main(){
  int n=gl_InstanceID;
  const int rows=${ROWS};
  float band=float(n/rows);
  float s=float(n%rows+gl_VertexID%2)/float(rows)-.5;
  float x=6.*(float(gl_VertexID/2)/float(${COLUMNS})-.5);
  vec3 p=surface(x,band,s);
  vec3 along=surface(x+.002,band,s)-p;
  vec3 across=surface(x,band,s+.003)-p;
  vec3 normal=cross(along,across);
  // The glass comes to a single point at its far end.
  vNormal=normal/max(length(normal),1e-18);
  vTangent=normalize(along);
  vPos=p;
  vST=vec2(x,s);
  vBand=band;
  gl_Position=project(p);
}
`;

export const SILK_FS=STUDIO+/* glsl */ `
in vec3 vPos,vNormal,vTangent;
in vec2 vST;
flat in float vBand;
out vec4 color;
void main(){
  float x=vST.x,s=vST.y,k=vBand;
  vec3 printColor=pigment(k);
  float lift=ramp(.085,.16);
  float travel=ramp(.184,.322);
  float y=label(x)+(k-2.5+s)*26./218.;
  float reveal=ramp(.061,.093);
  // Continue the printed curve out of the stamp. Its free ends travel
  // along the grain with a separate, tapered leading edge on each band.
  float left=step(x,0.);
  float run=releaseLength(x,k);
  float reach=smoothstep(0.,.32,run);
  float tip=abs(x)-sqrt(max(.002,1.-y*y))-run;
  tip+=reach*(.48*s*s-.092*s*cos(k*4.+3.*left));
  float border=.5-abs(s);
  float aa=max(.0005,fwidth(s));
  float hem=1.-smoothstep(.0,.025+aa,border);
  float alpha=reveal*(1.-smoothstep(-.014-.018*reach,0.,tip));
  // The long yarns catch the light in narrow bands. Filter out the
  // individual crossings once they are smaller than a display pixel.
  float warp=s*119.+.33*sin(x*12.+s*24.);
  float weft=x*440.+.2*sin(71.*s);
  vec2 freq=fwidth(vec2(warp,weft));
  vec2 detail=1.-smoothstep(vec2(.17),vec2(.68),freq);
  float ridge=cos(warp*TAU);
  float thread=detail.x*ridge;
  float grain=hash(floor(vec2(weft*2.,warp*4.)))-.5;
  float stitch=thread*detail.y*cos(weft*PI+warp*PI);
  float yarn=noise(vec2(x*13.,s*138.))-.5;
  float broken=gather(x,k);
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
  dye=mix(dye,vec3(.044,.108,.85),.94*travel*float(k>4.));
  dye=mix(dye,vec3(.114,.107,.82),.84*travel*float(k==4.));
  dye=mix(dye,vec3(1.,.093,.406),.61*travel*float(k==3.));
  vec3 shift=.5+.5*cos(vec3(.45,2.,4.1)+phase+grazing*4.);
  dye=mix(dye,shift,.116*travel);
  float surface=.262+.476*abs(ndotl)+.24*max(0.,ndotl)+.20*sin(phase);
  float sparkle=pow(max(0.,grain+.5),12.);
  vec3 reflectance=reflect(v,n);
  float light=dot(reflectance,vec3(-.82,.32,.51));
  float streak=.54*bell(5.*(light-.32))+.25*bell(16.*(light-.54));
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
  // A second glimmer runs down the gold selvedge into the nib.
  float chase=bell(3.1*(x-glintPosition()))*ramp(.178,.203);
  c+=vec3(1.,.78,.41)*float(k==2.)*chase*(.14+.38*sheen+1.3*hem+.6*sparkle);
  c+=mix(dye,vec3(1.),.16)*bell(8.*(broken-.29))*(.082+.31*sparkle);
  c*=1.-.66*smoothstep(.13,1.77,vPos.z-uLens.y);
  // Compress glints before the bright plate so each thread keeps its hue.
  c=max(c,vec3(.0));
  c=c/(1.+.64*max(c-.34,vec3(.0)));
  float lip=reach*bell(4.8*(tip+.11));
  c=mix(printColor,c,max(lift,.89*lip));
  c+=vec3(.98,.74,.43)*lip*(.17+.39*bell(61.*(tip+.052)));
  if(broken>.04) {
    // Venetian cane. Each former ribbon is one convex flute, with a
    // coloured core, a pale meniscus and a second reflected softbox.
    vec3 glassTint=mix(dye,pigment(k),.37);
    float h=clamp(dot(n,normalize(vec3(.34,.79,.52))),-1.,1.);
    float roll=dot(n,normalize(vec3(.63,.42,-.62)));
    float sky=bell(6.7*(roll-.78))+.69*bell(20.*(roll-.29));
    float line=bell(26.*(h+.73))+.9*bell(37.*(roll-.95));
    float air=bell(12.*(abs(s)-.37))+.6*bell(20.*(abs(s)-.197));
    float lit=.48+.34*cos(2.7*x+1.7*k+14.*P);
    vec3 glass=glassTint*(.29+.77*lit+.37*air);
    glass+=vec3(1.,.88,.71)*(.39*sky+.66*line+.32*glancing);
    glass+=mix(glassTint,vec3(1.,.84,.6),.41)*(.28*air+.34*hem);
    glass+=vec3(1.,.69,.34)*bell(4.*(x+3.27-28.*(P-.35)))*(.33+.38*sky);
    vec4 pen=penFrame();
    vec2 grip=tipSpace(uLens.x*vPos.xy/vPos.z,pen);
    float v=grip.y/(.171+.101*bell((grip.x-1.57)*2.1)+.049*bell((grip.x-3.9)*.91));
    float tunnel=smoothstep(.72,.97,broken);
    float stripe=bell((v+.38)*5.)+.75*bell((v-.77)*23.);
    glass*=1.-tunnel*(.37+.24*v+.28*bell((grip.x-1.)*5.));
    glass+=tunnel*vec3(.81,.87,1.)*(.24*stripe+.33*bell((v+.82)*29.));
    glass*=1.-.14*ramp(.40,.46);
    c=mix(c,glass,smoothstep(.04,.98,broken));
    c+=vec3(1.,.78,.32)*chase*(.185+.63*hem+.42*seam)*(1.-ramp(.33,.355));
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
  float a=6.2*x+seed*3.6+band*.52-28.*P;
  float air=ramp(.112,.233)*(1.-ramp(.253,.342));
  float pull=air*(.012+.116*seed*seed)*(.61+.39*sin(a));
  vec3 p=cloth(x,band,edge*.5);
  p.yz+=rot(a*.61+.6*band)*vec2(pull*edge,.32*pull);
  return wind(camera(p),x,band,edge*.5);
}
void main(){
  float band=float(gl_InstanceID%6);
  float edge=gl_InstanceID%12<6 ? -1. : 1.;
  float seed=hash(vec2(float(gl_InstanceID),19.8));
  float x=6.*(float(gl_VertexID/2)/float(${COLUMNS})-.5);
  vec3 p=fiber(x,band,edge,seed);
  vec3 t=fiber(x+.002,band,edge,seed)-p;
  vec2 tangent=t.xy*p.z-p.xy*t.z;
  vec2 normal=vec2(-tangent.y,tangent.x)/max(1e-7,length(tangent));
  float across=2.*float(gl_VertexID%2)-1.;
  float px=uView.x/uPixels.x/side();
  gl_Position=project(p);
  gl_Position.xy+=clip(normal*across*1.35*px)*gl_Position.w;
  vAcross=across;
  float shine=bell(7.*(x+1.58-14.*(P-.138)+.25*seed-.09*band));
  float flicker=.5+.5*cos(16.*x+TAU*seed+band+39.*P);
  vec3 gold=vec3(1.,.75,.36);
  vec3 dye=mix(pigment(band),gold,.4*seed);
  float chase=bell(4.7*(x-glintPosition()));
  float lit=.083+.51*flicker*flicker+1.57*shine+1.17*chase*float(band==2.)*ramp(.178,.203);
  float opacity=ramp(.128,.183)*(1.-ramp(.287,.35));
  opacity*=smoothstep(.0,.35,p.z)*(.37+.63*seed);
  vFiber=vec4(mix(dye,vec3(1.,.92,.8),.37+.39*shine)*lit,opacity);
}
`;
export const YARN_FS=STUDIO+/* glsl */ `
in vec4 vFiber;
in float vAcross;
out vec4 color;
void main(){
  float cov=bell(2.37*vAcross)*vFiber.a;
  color=vec4(vFiber.rgb*cov,.23*cov);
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
  float blur=z<19. ? smoothstep(.23,1.04,abs(z-uLens.y)/uLens.y)*close : 0.;
  vec4 c=mix(mid,texture(uSoft,uv),.79*blur);
  c=mix(c,soft,blur*.41);
  vec3 bloom=max(vec3(0.),soft.rgb-vec3(.31,.26,.25)*soft.a);
  c.rgb+=bloom*(.18+.13*close)*ramp(.095,.205)*(1.-.8*ramp(.29,.38));
  color=c*(1.-ramp(.667,.7));
}
`;
