// A roll shed from the shoulder of a starting jet. Rotate in an oblique
// plane, keeping the radius and the coordinate along the axle invariant.
// Negating the angle therefore traces a voxel back to its original pigment.
const tilt=.42,up=Math.sqrt(1-tilt*tilt);
const hand=id=>id%3===1?-1:1;
export function turnInkWake(p,id,time,engagement=1){
  const side=hand(id),x=p[0]*side-1.12,y=p[1]+.30,z=p[2]-.29;
  const b=up*y+tilt*z,axle=up*z-tilt*y;
  const r=x*x+b*b+1.35*axle*axle;
  if(r>=1)return p;
  const age=Math.max(0,Math.min(1,(time-.235)/.28));
  const roll=engagement*age*age*(3-2*age)*(3.1+1.35*Math.sin(10*time+1.71*id))*(1-r)**3;
  const c=Math.cos(roll),s=Math.sin(roll),db=s*x+(c-1)*b;
  p[0]+=side*((c-1)*x-s*b);p[1]+=up*db;p[2]+=tilt*db;
  return p;
}
export const INK_WAKE_GLSL=`
vec3 turnInkWake(vec3 p,int id,float time,float direction){
 float side=id%3==1?-1.:1.;
 vec3 q=vec3(side*p.x-1.12,p.y+.30,p.z-.29);
 const vec2 axis=vec2(${up},${tilt});
 float b=dot(q.yz,axis),axle=dot(q.yz,vec2(-axis.y,axis.x));
 float envelope=max(0.,1.-q.x*q.x-b*b-1.35*axle*axle);
 if(envelope<=0.)return p;
 float roll=direction*smoothstep(.235,.515,time)*(3.1+1.35*sin(10.*time+1.71*float(id)))*envelope*envelope*envelope;
 float c=cos(roll),s=sin(roll);
 return p+vec3(side*((c-1.)*q.x-s*b),axis*(s*q.x+(c-1.)*b));
}`;
