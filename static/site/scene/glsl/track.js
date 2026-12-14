// The same surface is revealed by the finale and drawn in the resting tile. Display-space colour.
export const TRACK_SURFACE = /* glsl */ `
float trShapePhase(vec2 p,float a,float r) {
 float s;
 if(p.x>a)s=4.0*a+3.14159265359*r+(1.57079632679-atan(p.y,p.x-a))*r;
 else if(p.x<-a){float th=atan(p.y,p.x+a);if(th>0.0)th-=6.28318530718;s=2.0*a+(-1.57079632679-th)*r;}
 else s=p.y<0.0?a-p.x:3.0*a+3.14159265359*r+p.x;
 return fract(s/(4.0*a+6.28318530718*r));
}
// Three traveling highlights. Only the nearest lane can contribute at this scale.
vec3 trFlow(vec2 p,float a,float r,float radial,float spacing,float clock,float heat) {
 if(clock<0.0||radial<0.0||radial>8.0)return vec3(0.0);
 float i=step(2.5,radial)+step(5.0,radial);
 float dr=(radial-1.5-floor(i*2.5))*spacing;
 if(abs(dr)>4.6+heat*12.0)return vec3(0.0);
 // Carry the last three filaments into the lap lights. Their speed, width
 // and length settle together, without changing the phase of the live laps.
 float phase=clock*(.055+i*.006)+i*.317-heat*(.83-.09*i);
 float behind=fract(phase-trShapePhase(p,a,r)),delta=min(behind,1.0-behind)/(.0035+.004*heat);
 float head=exp(-delta*delta),wake=exp(-behind/(.025+.081*heat));
 float streak=exp(-dr*dr/(2.4+heat*5.0));
 float glow=exp(-dr*dr/55.0)*heat;
 return (streak+.42*glow)*(vec3(.8,.64,.38)*head+vec3(.41,.18,.052)*wake*(1.0-head));
}
// Normalized lane coordinates survive both the optical distortion and the camera lift.
// Pin the granules to the running surface so they travel with it as it settles.
vec3 trRubber(vec2 p,float radial){
 float lane=clamp(floor(radial),0.0,7.0);
 float grain=noise(p*805.0)-.5,wear=noise(p*87.0)-.5;
 float centre=smoothstep(.0,.45,abs(fract(radial)-.5));
 vec3 clay=mix(vec3(.605,.266,.201),vec3(.72,.358,.268),.5+.5*sin(lane*2.1));
 return clay+grain*.061+wear*.023+.034*p.y+.018*centre;
}
vec3 trGrass(vec2 p,float radial){
 float cut=.5+.5*sin(p.x*75.0+.12*sin(p.y*29.0));
 float blades=(noise(p*520.0)-.5)*.041+(noise(p*68.0)-.5)*.025;
 return vec3(.228,.329,.262)+blades+vec3(.016,.024,.013)*cut-.075*exp(2.8*min(0.0,radial));
}
// Approximate pixel coverage of a painted boundary, including subpixel phone lanes.
float trStripe(float dist,float width,float aa) {
 return (1.0-smoothstep(max(width-aa,0.0),width+aa,abs(dist)))*min(1.0,1.38*width/aa);
}
const vec3 TR_CHALK=vec3(.978,.953,.882);
vec3 trStadium(vec3 col,vec2 p,float a,float inner,float laneWidth,float scale,
               float appear,float solid,float energy,float clock,float finish,float heat){
 float r=length(vec2(max(abs(p.x)-a,0.0),p.y));
 float aa=max(fwidth(r)*.66,.00032),edge=r-inner-8.0*laneWidth;
 if(edge>.04)return col;
 float outer=1.0-smoothstep(-aa,aa,edge),inside=1.0-smoothstep(inner-aa,inner+aa,r);
 float band=outer*(1.0-inside),radial=(r-inner)/laneWidth;
 vec3 surface=mix(trRubber(p,radial),trGrass(p,radial),inside);
 col=mix(col,surface,appear*mix(.07,1.0,solid)*outer);
 col*=1.0-appear*solid*.21*exp(-max(edge,0.0)*scale/5.0)*(1.0-outer);
 float d=abs(radial-clamp(floor(radial+.5),0.0,8.0))*laneWidth;
 float paint=trStripe(d,.00087,aa);
 float tape=trStripe(p.x-.11,.00185,aa);
 // Short staggered exchange ticks, all on the straight.
 float stagger=.019+floor(clamp(radial,0.0,7.0))*.014;
 float tick=trStripe(p.x+stagger,.00118,aa)*(1.0-smoothstep(.19,.36,abs(fract(radial)-.5)));
 paint=max(paint,max(tape,tick*.78)*step(p.y,0.0)*band*finish);
 col=mix(col,TR_CHALK,paint*appear*mix(.28,.91,solid));
 if(energy>0.0)col+=vec3(.22,.075,.045)*exp(-d*scale/1.6)*band*energy*appear;
 if(solid>.99)col+=trFlow(p,a,r,radial,laneWidth*scale,clock,heat)*appear;
 return col;
}
vec3 trSurface(vec3 col,vec2 q,vec3 frame,float appear,float solid,float energy,float clock) {
 if(appear<=0.0)return col;
 return trStadium(col,trLocal(q,frame),TR_A,TR_IN,TR_LANE,frame.z,appear,solid,energy,clock,solid,0.0);
}
`;
