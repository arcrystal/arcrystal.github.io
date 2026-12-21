import { BASE } from './opening-flight.js';

export const STEPS=6;

const INK=BASE+/* glsl */ `
vec3 lacquer(float x) {
  // Hot vermilion at the first loop, cooler colours where the ink pools.
  vec3 c=mix(vec3(1.,.392,.112),vec3(1.,.786,.293),smoothstep(-.04,.16,x));
  c=mix(c,vec3(1.,.269,.208),smoothstep(.13,.4,x));
  c=mix(c,vec3(.981,.45,.639),smoothstep(.32,.6,x));
  c=mix(c,vec3(.326,.711,.98),smoothstep(.51,.83,x));
  return mix(c,vec3(.211,.997,.787),smoothstep(.72,1.,x));
}
`;

export const TRACE_VS=BASE+/* glsl */ `
uniform sampler2D uPaths;
uniform float uHalo;
out vec4 vEdge;
out vec2 vLocal;
vec2 along(float a) { return vec2(cos(a),sin(a)); }
void main(){
  int i=gl_InstanceID;
  vec4 a=texelFetch(uPaths,ivec2(i,0),0), b=texelFetch(uPaths,ivec2(i+1,0),0);
  // Each stroke is bounded by two zero-pressure anchors. The last
  // stroke returns from the exit of the o, never across the lettering.
  // Compare indices on both sides of the lift. Comparing phase to a
  // second clock can show the entire stroke one frame early.
  bool back=float(i)>=uFrame.w;
  float start=back ? clamp(uPen.z-float(i),0.,1.) : 0.;
  float end=back ? step(uFrame.w,uPen.z) : clamp(uPen.z-float(i),0.,1.);
  if (a.w+b.w<=0. || start>=end) {
    gl_Position=vec4(2.,2.,0.,1.);
    return;
  }
  vec4 letter=inscription();
  if (back && P>.77) {
    // Bend the actual returned stroke, including its pressure and halo.
    // Keep both Hermite tangents on the new rail as it straightens.
    float count=float(textureSize(uPaths,0).x-1)-uFrame.w;
    float t=(float(i)-uFrame.w)/count;
    float spread=ramp(.77,.854);
    letter.xy=vec2(0.);
    vec2 left=rail(t)/letter.z, right=rail(t+1./count)/letter.z;
    vec2 d=right-left;
    float width=.5*uRail.z*.003/(.009*letter.z*side());
    float thin=mix(.48,width,settle());
    a.xy=mix(a.xy,left,spread);
    b.xy=mix(b.xy,right,spread);
    a.zw=mix(a.zw,vec2(atan(d.y,d.x),thin),spread);
    b.zw=mix(b.zw,vec2(atan(d.y,d.x),thin),spread);
  }
  if(uHalo>.5) {
    // Integrate the soft shoulder of the ink along each chord. Inflating
    // the tight turns themselves would invert the inside of the strip.
    vec2 dir=normalize(b.xy-a.xy);
    float len=distance(a.xy,b.xy)*(end-start);
    float width=.009*mix(a.w,b.w,(start+end)*.5);
    float radius=1.68*width+.009;
    float d=(2.*float(gl_VertexID%2)-1.)*radius*2.4;
    float t=mix(-1.65*radius,len+1.65*radius,float(gl_VertexID/2));
    vLocal=mix(a.xy,b.xy,start)+dir*t+vec2(-dir.y,dir.x)*d;
    vEdge=vec4(d,radius,t,len);
    gl_Position=vec4(clip(letter.xy+rot(letter.w)*vLocal*letter.z),0.,1.);
    return;
  }
  float t=mix(start,end,float(gl_VertexID/2)/float(${STEPS})), u=1.-t;
  float chord=distance(a.xy,b.xy);
  vec2 va=chord*along(a.z), vb=chord*along(b.z);
  vec2 pos=mix(a.xy,b.xy,t*t*(3.-2.*t))+t*u*(u*va-t*vb);
  vec2 tangent=normalize(6.*u*t*(b.xy-a.xy)+u*(1.-3.*t)*va+t*(3.*t-2.)*vb);
  float w=.009*mix(a.w,b.w,t);
  float aa=uView.x/(uPixels.x*side()*letter.z);
  float extent=w+aa;
  float offset=extent*(2.*float(gl_VertexID%2)-1.);
  vec2 local=pos+offset*vec2(-tangent.y,tangent.x);
  vec2 q=letter.xy+rot(letter.w)*local*letter.z;
  gl_Position=vec4(clip(q),0.,1.);
  vEdge=vec4(offset,w,aa,float(i)+t);
  vLocal=local;
}
`;

export const TRACE_FS=INK+/* glsl */ `
in vec4 vEdge;
in vec2 vLocal;
uniform float uHalo,uCount;
out vec4 color;
void main(){
  float d=vEdge.x, w=vEdge.y;
  float dry=ramp(.819,.883);
  float x=vLocal.x+.5;
  vec3 hot=lacquer(x+.036*sin(7.*x-13.*P));
  float fresh=bell(length(vLocal-uPen.xy)*12.)*(1.-ramp(.744,.773))*(1.-uPen.w);
  float shine=bell((x+vLocal.y*.4-1.+10.*(P-.717))*6.);
  if(uHalo>.5) {
    float r=w*1.57;
    float chord=smoothstep(-r,r,vEdge.z)-smoothstep(-r,r,vEdge.z-vEdge.w);
    float light=bell(d/w)*smoothstep(.009,.024,w)*chord;
    vec3 halo=mix(hot,vec3(1.,.531,.18),uNight*.19*fresh);
    color=vec4(halo*light*(.079+.26*fresh+.13*shine)*(1.-dry),0.);
    return;
  }
  // Round the live end of the downstroke beneath the nib. It is still
  // wet here, before pressure alone defines the shape of the dry stroke.
  float remaining=.022*abs(vEdge.w-uPen.z);
  float lip=max(0.,w-remaining);
  w=sqrt(max(0.,w*w-lip*lip));
  float aa=vEdge.z, u=d/max(aa*.54,w);
  vec2 edge=clamp(.5+(w+vec2(d,-d))/aa,0.,1.);
  float cov=max(0.,edge.x+edge.y-1.);
  float grain=hash(floor(vLocal*1480.))-.5;
  float lobe=bell((u+.58)*mix(4.5,7.8,uNight))+.46*bell((u-.79)*8.);
  float gloss=.25*lobe+.122*bell(u*2.1)+shine*(.63*lobe+.16);
  vec3 specular=mix(vec3(.842,.969,1.),vec3(1.,.783,.513),uNight);
  vec3 c=hot*(1.025-.29*u*u)+specular*(gloss+.62*fresh+.046*grain);
  if(vEdge.w>=uFrame.w) {
    c+=mix(vec3(1.,.92,.57),vec3(1.,.54,.16),uNight)*bell(5.*(u-.64))*(.21+.51*fresh);
  }
  c=mix(c,mix(vec3(.145,.198,.216),vec3(.913,.706,.345),uNight),dry);
  // Exchange the wet stroke for the engraved top edge of the bridge.
  float xEnd=min(vEdge.w-uFrame.w,uCount-1.-vEdge.w);
  float feather=mix(1.,smoothstep(0.,3.,xEnd),settle());
  float alpha=cov*feather*(1.-ramp(.858,.91));
  color=vec4(c*alpha,alpha);
}
`;

// A split nib with a round breather, chased borders and the little
// square-and-slash mark from Alex's masthead struck into its shoulder.
export const NIB_FS=INK+/* glsl */ `
out vec4 color;
float line(float d,float w,float aa) { return 1.-smoothstep(w-aa,w+aa,abs(d)); }
float hallmark(vec2 p) {
  vec2 b=abs(p)-.054;
  float box=length(max(b,0.))+min(max(b.x,b.y),0.)-.021;
  return min(abs(box),max(abs(p.y+p.x)*.707,box));
}
float breadth(float x) {
  float taper=.008+.169*x+.289*x*x;
  return mix(taper,.213-.062*smoothstep(.621,.916,x),smoothstep(.541,.686,x));
}
void main() {
  vec2 q=(vec2(gl_FragCoord.x,uPixels.y-gl_FragCoord.y)/uPixels-.5)*uView/side();
  vec4 pen=penFrame();
  if(P<.339) pen.xy=eyelet();
  vec2 p=tipSpace(q,pen);
  float start=ramp(.304,.371);
  float outOfFrame=ramp(.667,.699);
  float wet=ramp(.424,.439)*(1.-uPen.w)*(1.-ramp(.741,.757));
  vec4 mark=inscription();
  vec2 tip=q-mark.xy-uPen.xy*mark.z;
  float spot=length(tip)/mark.z;
  vec3 ink=lacquer(uPen.x+.5);
  float glow=bell(spot/.032)*.211+bell(spot/.007)*.82;
  float lamp=wet*glow;
  float fire=(.11*bell(length(p)*5.2)+.84*bell(length(p)*43.))*(.18+.77*bell((P-.352)*73.));
  vec3 keyLight=mix(vec3(.83,.936,1.),vec3(1.,.597,.221),uNight);
  vec3 light=mix(keyLight,ink,ramp(.386,.434))*(1.-outOfFrame)*fire;
  light+=mix(ink,vec3(1.,.92,.74),.44)*lamp;
  if(p.x<-.1||p.x>1.42||abs(p.y)>.41||P>.7) {
    color=vec4(light*start,0.);
    return;
  }
  float aa=max(.0007,uView.x/(side()*pen.z*uPixels.x));
  float x=p.x, y=p.y;
  float w=breadth(x);
  float bore=length(p-vec2(.455,0.));
  float slit=max(abs(y)-.0029,.0-x);
  float gap=min(bore-.029,max(slit,x-.46));
  float d=max(max(-x,x-.975),abs(y)-w);
  d=max(d,-gap);
  float nib=1.-smoothstep(-aa,aa,d);
  // A shallow cylindrical die carries a warm key and a reflected
  // cool strip of sky. Engraved lines catch the opposite light.
  float v=y/.217;
  float source=.094*sin(4.*x+P*23.)+.19*cos(32.*P);
  float a=v+source+.24*x;
  float brush=noise(p*vec2(8.,773.))-.5;
  float satin=bell((a+.32)*mix(2.,3.2,uNight))+.43*bell((a-.73)*3.8);
  float gloss=bell((a+.45)*mix(8.,16.,uNight))+.41*bell((a-.568)*23.);
  float dark=bell((a-.079)*10.);
  vec3 brass=mix(vec3(.131,.061,.028),vec3(.901,.656,.325),satin);
  brass*=1.-.79*dark;
  vec3 sky=mix(vec3(.58,.832,.94),vec3(.297,.418,.649),uNight);
  brass+=sky*(.61*bell((a-.34)*6.8)+.23*bell((a+.896)*11.));
  brass+=vec3(1.,.919,.741)*(.39*gloss+.13*brush+.038);
  float border=abs(abs(y)-w+.016);
  float border2=abs(abs(y)-w+.022);
  float arc=abs(length(p-vec2(.455,0.))-.042);
  float accent=abs(abs(y)-.124*smoothstep(.151,.655,x)+.03*smoothstep(.63,.86,x));
  float emblem=hallmark(rot(.05)*(p-vec2(.692,0.))*1.13);
  float deco=min(min(border,border2),min(emblem,min(arc,max(accent,.252-x))));
  float stamp=line(deco,.0021,aa)*smoothstep(.181,.297,x);
  brass*=1.-.69*stamp;
  brass+=vec3(1.,.868,.539)*line(deco-.0038,.0016,aa)*smoothstep(.19,.4,x)*.443;
  brass+=vec3(1.,.895,.631)*line(d+.005,.0034,aa)*.58;
  brass+=vec3(.91,.758,.53)*bell(x*11.)*.472;
  brass*=1.-.71*smoothstep(.766,.888,x);
  // A dark enamel collar with narrow turned bands.
  float band=abs(x-.97);
  float ferrule=max(band-.119,abs(y)-.209+.018*smoothstep(.087,.124,band));
  float cuff=1.-smoothstep(-aa,aa,ferrule);
  float rim=min(abs(band-.104),abs(band-.072));
  float stripes=line(rim,.008,aa);
  float key=bell((v+.42)*mix(3.8,6.9,uNight))+.71*bell((v-.58)*8.);
  vec3 obsidian=vec3(.009,.021,.038)+sky*(.185*key+.271*bell((v+.64)*25.));
  vec3 gold=vec3(.26,.131,.048)+vec3(1.,.784,.458)*key+vec3(1.,.91,.66)*(.5*gloss+.43*bell((rim-.006)*206.));
  vec3 alloy=mix(obsidian,gold,stripes);
  alloy+=vec3(.786,.58,.337)*line(band,.0023,aa)*.88;
  // Chased edges reach out to meet the glint leaving the silk.
  float trace=line(border2,.005,aa)*smoothstep(.035,.2,x)*(1.-cuff);
  float front=start-.63*x;
  float made=smoothstep(.0,.30,front+.113*trace*ramp(.304,.327));
  float alpha=max(nib,cuff)*made*(1.-outOfFrame);
  vec3 surface=mix(brass,alloy,cuff);
  surface+=vec3(1.,.82,.51)*bell(10.*(front-.047))*(.45+.69*trace);
  float point=shaftPosition(glintPosition());
  float thread=bell((x-point)*mix(6.,10.,uNight))*bell((abs(y)-.008)*mix(54.,149.,uNight));
  float ring=bell((point-.455)*8.)*bell(72.*(bore-.04));
  surface+=vec3(1.,.778,.361)*(.86*thread+.57*ring)*(1.-ramp(.345,.359));
  // Follow each prong as the light comes to rest behind the point.
  float split=bell((x-.095)*20.)*bell((abs(y)-.012)*193.);
  surface+=uNight*vec3(1.,.741,.397)*split*bell((P-.344)*39.);
  color=vec4(surface*alpha+light*start,alpha);
}
`;
