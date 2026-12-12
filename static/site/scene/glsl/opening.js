import { LIGHT } from './palace-light.js';
import { DIAL, VAULT } from './astrolabe.js';
import { SUN_CLOCK } from './calendar.js';

export const GROUND = LIGHT + /* glsl */ `
// DIAL_OPENING
uniform sampler2D uCourt, uRooms;
uniform vec3 uDial, uCursor;
uniform float uFill;
out vec4 color;
${DIAL}
${VAULT}
${SUN_CLOCK}

// The lower pass is an upside-down copy of the colonnade, never a
// flipped screenshot. Perturb only those rays that actually hit water.
vec3 pool(vec2 px) {
  vec2 st=vec2(px.x,uView.y-px.y)/uView;
  vec4 raw=texture(uCourt,st);
  vec3 c=raw.rgb;
  if(px.y>uEye.w && raw.a>.01){
    vec2 q=vec2((px.x-.5*uView.x)/uLens.y,px.y-uEye.w);
    float slope=q.y/uLens.x;
    float z=min(120.,uEye.y/slope);
    vec2 plane=vec2(q.x*z/uLens.x+uEye.x,z+uEye.z);
    float clock=uTime*.57;
    float chop=noise(plane*vec2(.77,2.8)+vec2(.34,-.44)*clock);
    vec2 v=plane*vec2(2.95,11.6)+vec2(-.28,.79)*clock+chop;
    float h=noise(v)+.44*noise(v*2.93+clock)+.17*noise(v*7.19-clock);
    float ripple=h-.795;
    float amount=smoothstep(0.,.09,slope);
    vec2 bend=vec2((chop-.5)*.014,ripple*.083)*amount;
    vec4 wave=texture(uCourt,st+bend);
    vec3 echo=mix(c,wave.rgb,wave.a);
    float sheen=pow(1.-sat(slope),4.);
    vec3 lake=mix(vec3(.252,.016,.097),vec3(.886,.194,.142),sheen);
    vec3 reflection=mix(lake,echo,.75+.18*sheen);
    float x=(px.x-uLens.z)/uSun;
    float path=exp(-sq(x+2.3*ripple)/(1.08+.64*chop));
    float spark=smoothstep(.2,.48,abs(ripple))*smoothstep(0.,.16,slope);
    reflection+=gold*path*(.142+spark*.95);
    reflection+=cream*pow(sat(.4+.6*sin(plane.y*3.7+h*14.)),17.)*path*.41;
    c=mix(c,reflection,raw.a);
  }
  return c;
}
void main(){
  vec2 px=pixels(gl_FragCoord.xy);
  vec3 sheet=paper(px);
  vec3 col=sheet;
  if(P>.302 && P<.893)col=pool(px);
  if(P>.57 && P<.922){
    vec2 q=(px-uLens.zw)/small();
    float r=length(q);
    float a=atan(q.y,q.x);
    float scale=length(uView)/small();
    float sweep=smoothstep(.756,.886,P)*scale*.95;
    float edge=sweep-r*(.92+.072*cos(a*12.+P*17.));
    float gleam=during(.723,.794,.825,.894);
    if(P>.754)col=mix(col,engraving(q,a,sheet),smoothstep(.754,.776,P)*smoothstep(-.053,.056,edge));
    col+=vec3(1.,.57,.13)*gleam*hair(edge,9.7)*(.49+.2*cos(72.*a));
    col=sunClock(px,col);
  }
  if(P>.119 && P<.476)col=mix(col,vault(px,col),1.-smoothstep(.416,.476,P));
  if(P<.245){
    vec2 q=(px-uView*.5)/small();
    float opening=smoothstep(.122,.248,P);
    float shape=.116*abs(sin(6.*atan(q.y,q.x)+P*17.));
    float edge=opening*length(uView)/small()-(1.+shape)*length(q);
    vec3 field=mix(sheet,plum*.71,smoothstep(.045,.194,P));
    float amount=smoothstep(-.013,.013,edge)*smoothstep(.122,.133,P);
    if(amount<1.)col=mix(dialFace(px,field),col,amount);
    col+=gold*hair(edge,89.)*during(.122,.15,.209,.244);
  }
  color=vec4(col,1.);
}`;

export const FINISH=LIGHT + /* glsl */ `
uniform vec2 uCanvas;
uniform sampler2D uLayer;
out vec4 color;
void main(){
  vec2 uv=gl_FragCoord.xy/uCanvas;
  vec3 c=texture(uLayer,uv).rgb;
  float light=during(.055,.176,.753,.881);
  if(light>0.){
    vec3 glow=vec3(0.);
    for(int i=0;i<10;i++){
      float r=float(i)+.5;
      vec2 d=vec2(cos(r*2.4),sin(r*2.4))*r*r*.22/uPixels;
      vec3 tap=texture(uLayer,uv+d).rgb;
      glow+=tap*smoothstep(.51,.97,dot(tap,vec3(.27,.62,.11)));
    }
    float vig=smoothstep(.25,.74,length((uv-.5)*vec2(1.,1.16)));
    c+=light*(glow*.019*(1.-c*.64)-.46*c*vig*vig);
    c+=light*.036*(hash(gl_FragCoord.xy)-.5);
  }
  color=vec4(c,1.);
}`;
