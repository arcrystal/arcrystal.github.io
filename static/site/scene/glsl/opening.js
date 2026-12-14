import { CRYSTAL } from './opening-crystal.js';
import { LAKE } from './opening-lake.js';
import { NOISE } from './common.js';

const BASE=/* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;
precision highp sampler2DArray;
uniform float P;
uniform vec2 uView;
uniform sampler2DArray uFilm;
const float PI=3.14159265359;
const float TAU=6.28318530718;
${NOISE}
vec3 paper(vec2 px) {
  float g=noise(px*.9)*.6+noise(px*.23)*.4;
  return vec3(.957,.949,.933)*(.988+.024*(g-.5));
}
vec3 photograph(float index,vec2 uv,float lod) {
  return textureLod(uFilm,vec3(clamp(uv,0.,1.),index),lod).rgb;
}

uniform vec4 uLens,uAim;
vec2 footOfRay(vec2 q) {
  float d=max(.0001,uLens.z*uLens.x+q.y*uLens.w);
  return uLens.y*vec2(q.x*uLens.z,q.y)/d;
}
`;

export const PRINT=BASE+/* glsl */ `
// DIAL_OPENING
uniform vec2 uPixels,uChoice;
uniform vec4 uReel;
uniform sampler2D uStock,uWindow;
out vec4 color;

float box(vec2 q,vec2 ext,float corner) {
  vec2 d=abs(q)-ext+corner;
  return length(max(d,0.))+min(max(d.x,d.y),0.)-corner;
}
vec3 reel(vec2 px) {
  vec2 q=rot(-uReel.w)*(px-uReel.xy)/uReel.z;
  float d=length(q);
  float aa=max(.1,uView.x/uPixels.x/uReel.z);
  float down=smoothstep(.055,.17,P-.023*length((px-uView*.5)/uView));
  vec3 desk=mix(paper(px),vec3(.082,.109,.126),down);
  float shadow=length(px-uReel.xy-vec2(11.,20.)*uReel.z)/uReel.z;
  desk*=1.-.22*(1.-smoothstep(475.,552.,shadow))-.19*(1.-smoothstep(482.,505.,shadow));
  if (d>502.) return desk;
  vec4 card=textureLod(uStock,q*.001+.5,log2(aa*1.8));
  vec3 ink=card.rgb;
  float seed=noise(q*.59)*.52+noise(q*.124)*.48;
  ink+=.053*(seed-.5)+.043*(hash(floor(px))-.5);
  ink*=1.-.12*down;
  float span=TAU/float(textureSize(uFilm,0).z);
  float k=floor(mod(atan(q.x,-q.y),TAU)/span);
  vec2 slot=rot(-(k+.5)*span)*q+vec2(0.,373.5);
  float edge=box(slot,vec2(109.,81.5),3.);
  float preview=uChoice.y*float(abs(uChoice.x-k)<.5)*(1.-smoothstep(0.,.07,P));
  if (edge<aa) {
    vec2 uv=slot/vec2(218.,163.)+.5;
    vec3 image=photograph(k,uv,log2(aa*960./218.));
    if (preview>.001) image=mix(image,texture(uWindow,vec2(uv.x,1.-uv.y)).rgb,preview);
    float rim=1.-smoothstep(0.,5.,-edge);
    float gleam=exp(-abs(uv.x-.4*uv.y+1.22-2.9*smoothstep(.018,.174,P)) * 9.);
    image*=1.-.36*rim;
    image+=vec3(1.,.91,.75)*(.16*gleam+.035*preview);
    ink=mix(ink,image,1.-smoothstep(-aa,aa,edge));
  }
  ink+=vec3(.89,.31,.12)*preview*(1.-smoothstep(1.,4.,abs(edge-5.)));
  return mix(desk,ink,card.a);
}

${CRYSTAL}
${LAKE}

void main() {
  vec2 px=vec2(gl_FragCoord.x,uPixels.y-gl_FragCoord.y)*uView/uPixels;
  float grain=hash(gl_FragCoord.xy)-.5;
  vec3 c=vec3(0.);
  float r=length(px-uReel.xy)/uReel.z;
  // Burnish the spindle and open the label out from the punch hole.
  float boundary=262.*smoothstep(.052,.149,P);
  float enter=smoothstep(-34.,34.,boundary-r)*smoothstep(.046,.077,P);
  float portal=(1.-smoothstep(215.,218.,r))*enter;
  if(P<.216 && portal<1.) c=reel(px);
  if(portal>0.) {
    // The pulse which began at the spindle reaches the surface again.
    // Expand across the last corners faster on long or tall screens.
    float side=min(uView.x,uView.y);
    vec2 q=(px-uView*.5)/side-vec2(.028,-.007);
    float radius=length(q);
    float front=6.12*(P-.739)+175.*sq(max(P-.79,0.))*length(uView)/side;
    float printEdge=front-radius;
    float light=smoothstep(-.084,.086,printEdge);
    vec3 view=vec3(0.);
    if(light<1.) {
      view=lake(px-uReel.xy+.5*uView,grain);
    }
    if(light>0.) view=mix(view,paper(px),light);
    if(P>.65 && P<.89) {
      float rim=smoothstep(.729,.765,P)*(1.-smoothstep(.838,.886,P));
      float water=fbm3(q*12.);
      float d=printEdge+.068*(water-.42);
      float angle=atan(q.y,q.x);
      float rays=fbm3(vec2(cos(angle),sin(angle))*43.);
      float gleam=(.36+.91*rays)*bell((d+.036)*6.)+.85*bell(d*68.);
      gleam+=.28*bell((d+.048)*110.)+.19*bell((d+.076)*202.);
      vec3 tint=mix(vec3(.21,.77,1.),vec3(1.,.54,.13),smoothstep(-.35,.25,q.x+.44*q.y));
      view+=rim*gleam*tint;
      view+=vec3(1.,.74,.48)*star(q,.12)*bell((P-.737)*46.);
    }
    c=mix(c,view,portal);
  }
  if(P<.216) {
    float arclight=exp(-abs(r-218.)*.17)*sin(enter*PI*.91);
    float ring=exp(-abs(r-boundary)*.102)*smoothstep(.051,.084,P)*(1.-smoothstep(.13,.147,P));
    float line=star((px-uReel.xy)/min(uView.x,uView.y),-.15)*bell((P-.074)*66.);
    c+=vec3(1.,.66,.22)*(arclight+.91*ring+line);
  }
  color=vec4(c,1.);
}
`;
