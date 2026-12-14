// Two lengths of 35mm stock lead from the floodgate to the exposure chamber.
// The camera, bulkheads, wires and both strips share the same depth buffer.
import { CITY_COMMON } from './afterimage-city.js';
import { MOUTH, EXIT, boreY } from '../afterimage-plan.js';

export const REEL_STEPS=480;
export const REEL_VS=CITY_COMMON+/* glsl */`
out vec2 vStock;
out vec3 vWorld;
out float vFlash;
flat out int vStrip;
void main(){
  vStrip=gl_InstanceID;
  float second=float(vStrip);
  float u=float(gl_VertexID/2)/${REEL_STEPS}.;
  float across=float(gl_VertexID%2);
  float z=${MOUTH}.+u*66.;
  // Level off on the same bend as the camera. Spread the free ends in
  // the cavern. The tape uncurls just enough to catch the light on exit.
  float exitZ=${EXIT}.;
  float uBend=sat((z-exitZ+3.5)/7.);
  float turn=smoothstep(0.,1.,uBend);
  float open=smoothstep(exitZ,153.,z);
  float pitch=-.55*(1.-turn);
  // Integrate the pitch through the last narrow collar. Keep the
  // normal and position continuous on both sides of the bend.
  float rise=7.*uBend*uBend*uBend*(1.-.5*uBend)+max(0.,z-exitZ-3.5);
  float level=${boreY(EXIT)}+.55*(exitZ-z+rise);
  // Less than a quarter turn over the full passage. Keep the centre
  // open and lead both edges towards the iris as the barrel widens.
  float phase=.031*(z-110.)-.76*open+second*PI;
  float radius=2.7+10.2*open+1.4*(1.-smoothstep(87.,95.,z));
  vec3 axis=normalize(vec3(0.,pitch,1.));
  vec3 up=vec3(0.,axis.z,-axis.y);
  vec3 radial=vec3(cos(phase),0.,0.)+up*sin(phase);
  vec3 tangent=cross(axis,radial);
  vec3 transverse=normalize(tangent-.086*axis);
  float twist=.56+.14*sin(.087*z+second*2.)+.34*turn;
  vec3 width=radial*sin(twist)+transverse*cos(twist);
  vec3 normal=normalize(cross(width,axis+.086*tangent));
  vec3 p=vec3(0.,level,z)+radial*radius+(across-.5)*width*(1.5+2.65*open);
  vWorld=p;
  // A travelling reflection runs across the curved emulsion.
  vec3 eye=normalize(uEye.xyz-p);
  vec3 lamp=normalize(vec3(.54,.66,-.5));
  vFlash=pow(abs(dot(normal,normalize(eye+lamp))),24.);
  // Let the stock travel with the camera. Each frame holds as the
  // camera draws alongside, then disappears into the soft foreground.
  float advance=(z-87.)*.36-.199*(uEye.z-87.);
  vStock=vec2(advance+second*.6,across);
  gl_Position=project(p);
}
`;

export const REEL_FS=CITY_COMMON+/* glsl */`
uniform sampler2D uPrints;
uniform float uAspects[12];
in vec2 vStock;
in vec3 vWorld;
in float vFlash;
flat in int vStrip;
out vec4 o;
void main(){
  vec2 f=vec2(fract(vStock.x),vStock.y);
  vec2 edge=min(f,1.-f);
  vec2 px=max(vec2(.0005),fwidth(vStock));
  float z=vWorld.z;
  float reach=z-uEye.z;
  float fade=smoothstep(1.5,5.2,reach)*(1.-smoothstep(17.,37.,reach));
  fade*=smoothstep(87.,92.,z)*(1.-smoothstep(140.,153.,z));
  float warm=1.-float(vStrip);
  vec3 dye=mix(vec3(.21,.701,1.),vec3(1.,.24,.213),warm);
  // The perforations are clear all the way through to the barrel. The
  // exposed area, film base and two fine rails are separately backlit.
  vec2 hole=vec2((fract(f.x*8.)-.5)*.16,edge.y-.075);
  float d=length(max(abs(hole)-vec2(.022,.025),0.))-.014;
  float aa=min(.065,max(1.24*px.x,px.y)*.72);
  float mask=smoothstep(-aa,aa,d);
  float rails=1.-smoothstep(.004,.012+aa,abs(edge.y-.021));
  float frame=min((edge.x-.032)*1.25,edge.y-.144);
  float window=smoothstep(-aa,aa,frame);
  int id=(int(floor(vStock.x))+5*vStrip+24)%12;
  float ratio=1.48/uAspects[id];
  vec2 uv=vec2((f.x-.5)/.936,(.5-f.y)/.712);
  uv=clamp(.5+uv*min(vec2(1.),vec2(ratio,1./ratio)),.014,.986);
  vec2 cell=(uv+vec2(id%4,id/4))/vec2(4.,3.);
  float lod=clamp(log2(max(px.x,px.y)*379.),0.,3.6);
  vec4 print=textureLod(uPrints,cell,lod);
  float tone=dot(print.rgb,vec3(.28,.61,.11));
  float flash=exp(-sq((reach-8.-warm*2.)/5.));
  float leak=.5+.5*sin(1.38*vStock.x+float(vStrip)*2.+t*34.);
  vec3 ink=vec3(.028,.018,.059)+dye*(.095+.078*leak);
  vec3 light=mix(dye,vec3(1.,.88,.74),.32+.28*flash);
  vec3 slide=mix(print.rgb,light*smoothstep(.04,.78,tone),.54);
  slide*=.65+.19*flash+.08*leak;
  vec3 col=mix(ink,slide+.078*dye,window*print.a);
  col+=dye*(.32*rails+.087/(1.+sq(frame/.012))+.18/(1.+sq(d/.008)));
  col+=light*(.16*vFlash+.047*flash)+dye*.28*exp(-22.*edge.y);
  float op=mask*fade*(.76+.11*window);
  vec3 sprocket=dye*(1.-mask)*fade*(.09+.19*flash);
  o=vec4(col*op+sprocket,op);
}
`;
