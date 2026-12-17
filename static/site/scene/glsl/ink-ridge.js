// A snow seam on the dark face of p33. The crop stays on the GPU after the
// airborne target is lent back to the water renderer.
import { INK_PLUME_VORTEX_GLSL } from '../ink-tank.js';
import { INK_WAKE_GLSL } from '../ink-wake.js';
import { CLOUD_INTAKE_GLSL } from '../ink-material-config.js';

export const RIDGE_CROP=[.30,.55,.22,.26], RIDGE_TEXTURE_SIZE=224;
export const RIDGE_ROWS=96, RIDGE_COLUMNS=14;
export const RIDGE_DONOR=`
const vec4 ridgeCrop=vec4(${RIDGE_CROP.join(',')});
float ridgeX(float v){return .365+.110*v+.003*sin(9.*v);}
vec2 ridgeUV(vec2 st){return vec2(ridgeX(st.y)+st.x*.036,.594+.185*st.y);}
float ridgeCoverage(vec2 uv){
 float v=(uv.y-.594)/.185,u=(uv.x-ridgeX(v))/.036;
 float taper=sqrt(max(0.,4.*v*(1.-v)));
 float sides=taper*(.87+.09*sin(18.*v)+.04*cos(57.*v));
 return smoothstep(0.,.23,sides-abs(u)) * smoothstep(0.,.055,v)*(1.-smoothstep(.945,1.,v));
}`;

export const RIDGE_PATH=`
${INK_PLUME_VORTEX_GLSL}
${INK_WAKE_GLSL}
${CLOUD_INTAKE_GLSL}
uniform vec4 uRidgeIntake;
uniform float uRidgeTurn;
vec3 ridgeCurve(vec3 a,vec3 b,vec3 c,vec3 d,float t){
 return b+.5*t*(c-a+t*(2.*a-5.*b+4.*c-d+t*(3.*(b-c)+d-a)));
}
// The curved paper, grazing surface film and folded underwater sheet are
// evaluated with the same donor coordinate in both passes. Tank y is down.
vec3 ridgePoint(vec2 st,vec2 origin,vec4 cam,out float station){
 float u=st.x,v=st.y,P=uProgress,aspect=uScreen.x/uScreen.y;
 vec2 uv=ridgeUV(st);
 station=(1.60+1.23*v)*smoothstep(.035-.07*v,.515,P)
        +(.35+.30*v)*smoothstep(.37,.52,P)
        +(2.+.30*v)*smoothstep(.46,.64,P)+2.35*smoothstep(.23,.57,uRain);
 vec4 params=plumeFlowParams(0,uRain,aspect);
 vec2 inlet=inkJetSource[0].xy;
 vec4 pose=plumeLipPose(0,params,aspect);
 float width=params.y*ridgeBloom(P);
 float metric=mix(max(.70,aspect),max(1.,aspect),smoothstep(.69,.82,uRain));
 vec2 mouth=origin+uPrint.zw*vec2(.25+.022*u,1.);
 float poolZ=.296;
 vec2 mouthUV=vec2(mouth.x/uScreen.x,1.-mouth.y/uScreen.y);
 vec3 paper=tankRayPoint(vec2(0.,1.)+(origin+uPrint.zw*frameUV(uv))/uScreen*vec2(1.,-1.),poolZ,cam,aspect);
 vec3 lip=tankRayPoint(mouthUV,poolZ,cam,aspect);
 // p33 is mounted level. Its left stream spills at a quarter of
 // the print width. Keep that point fixed in the tank during the dive.
 vec3 pool=tankRayPoint(mouthUV,poolZ,waterCamera(0.),aspect);
 pool.y=0.;
 vec3 entry=vec3(inlet.x+.012*u/metric,0.,inlet.y+.004*u);
 float flutter=sin(13.*v+1.5*u+.30*sin(uRidgeTurn));
 vec3 marks[9];
 marks[0]=paper;marks[1]=lip;marks[2]=pool;marks[3]=entry;
 // Across the ply, adjacent fibres take slightly different turns. Near the
 // nose the snow faces the glass; farther out the margin goes nearly edge-on.
 for(int i=4;i<=8;i++){
  vec3 q;
  if(i==4)q=vec3(.08+.39*u,.39+.085*u,.64+.11*flutter);
  else if(i==5)q=vec3(.82+.25*u,.13-.17*u,.62+.15*u);
  else if(i==6)q=vec3(1.06+.31*u,-.29+.25*u,.53-.23*u);
  else if(i==7)q=vec3(1.26+.26*u,-.58+.23*u,.40-.33*u);
  else q=vec3(1.68+.23*u,-.39+.32*u,.25-.32*u);
  q+=vec3(.025*flutter,.028*sin(17.*v-3.*u),.038*flutter);
  q=turnInkWake(q,0,uRain+.087*sin(.56*uRidgeTurn)*(1.-smoothstep(.69,.83,uRain)),1.);
  q=plumeTurnVector(q,pose.zw*plumeHeadTilt(params.w,params));
  marks[i]=vec3(pose.x,params.w,pose.y)+width*q/vec3(metric,1.,1.);
 }
 int n=min(7,int(station));float t=station-float(n);
 vec3 a=n==0?2.*paper-lip:marks[max(0,n-1)],d=n==7?2.*marks[8]-marks[7]:marks[min(8,n+2)];
 if(n==1)d.y=marks[1].y;
 if(n==3)a.y=marks[4].y;
 vec3 p=ridgeCurve(a,marks[n],marks[n+1],d,t);
 if(n==2){
  // Keep the resting film against the surface until it tips into the inlet.
  float run=t*t*(3.-2.*t);
  p.y=0.;
  p.xz=course(pool.xz,entry.xz-pool.xz,run,0.);
  float fan=4.*run*(1.-run);
  p.x+=fan*(.037*u+.010*sin(11.*v+3.*u))/metric;
  p.z+=fan*(.013*u+.012*cos(9.*v+3.*u));
 }
 // On the way to the first roll the snow follows the actual bent
 // shaft. Wet fibres wind round its shoulder rather than running in a
 // straight line between the surface and the far side of the cap.
 if(n==3){
  vec4 neck=plumeFlowFrame(p.y,0,params,aspect);
  float wrap=4.*t*(1.-t);
  float a=4.3*t+.73*u+.61*uRidgeTurn;
  vec2 ply=width*(.16+.18*t)*vec2(sin(a)/metric,cos(a));
  p.xz=mix(p.xz,neck.xy+ply,.86*wrap*wrap);
 }
 // The forward skin slows in the water. Corrugations spread across its
 // free margin while the denser middle keeps its downward momentum.
 float soft=smoothstep(3.,3.92,station)*(1.-smoothstep(5.,7.,station));
 float fold=.65*sin(11.*v+2.9*u)+.35*sin(21.*v-4.*u);
 p.x+=soft*(.014+.018*abs(u))*fold/metric;
 p.z+=soft*.022*cos(10.*v+3.2*u);
 float gathered=inkPull(uRidgeIntake.w,uRain);
 vec3 source=vec3(pose.x,params.w,pose.y);
 vec3 delta=p-source;
 delta.x*=metric;
 float angle=gathered*(2.85+.34*u);
 delta.xz=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*delta.xz;
 delta.x/=metric;
 return intakeArc(source,uRidgeIntake.xyz,gathered,inkJetSource[0].z,metric)+delta*(1.-gathered);
}`;
