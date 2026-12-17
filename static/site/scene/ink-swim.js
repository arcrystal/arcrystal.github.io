import { swimTrack, OVERLOOK } from './ink-assembly.js';
import { channelWidth,waterDepth } from './ink-field.js';
import { mix,smooth } from './ink-tank.js';

// World-to-eye frame. Store eye translation in the fourth component of
// each camera axis. The free jet is still in the surface camera's
// coordinates until the eye passes the origin. Apply only the travel
// past that plane to its rays, keeping the stems on their inlets.
const resting=new Float32Array(16);
export const jetCamera=eye=>eye[11]<=0?resting:eye;
export function swimCamera(P,aspect){
  const [,,,push,truck,lift,angle,yaw=0,pitch=0]=swimTrack(P);
  const width=channelWidth(aspect);
  const start=mix(mix(aspect/1.6,width,smooth(.74,1.30,push)),1,smooth(1.3,2.9,push));
  const roll=angle*mix(.77,1,smooth(.5,1.38,aspect));
  const c=Math.cos(roll),s=Math.sin(roll),cy=Math.cos(yaw),sy=Math.sin(yaw);
  const cp=Math.cos(pitch),sp=Math.sin(pitch);
  const right=[cy,0,-sy],up=[-sp*sy,cp,-sp*cy],forward=[sy*cp,sp,cy*cp];
  const m=new Float32Array(16);
  for(let i=0;i<3;i++){
    m[i]=c*right[i]-s*up[i];m[4+i]=s*right[i]+c*up[i];m[8+i]=forward[i];
  }
  m[3]=truck*start;m[7]=lift;m[11]=push;
  m[12]=.5;m[13]=.5;m[14]=aspect;m[15]=roll;
  return m;
}

export function eyeSpace(m,point){
  if(!m[14])return point;
  const x=point[0]-m[3],y=point[1]-m[7],z=point[2]-m[11];
  return [m[0]*x+m[1]*y+m[2]*z,m[4]*x+m[5]*y+m[6]*z,m[8]*x+m[9]*y+m[10]*z];
}

// Optical depth grows towards us. Use reciprocal distance so the far
// currents can sit well beyond the nearest sculptures, and the board
// can stay registered at the vanishing plane regardless of forward travel.
export const swimInverse=z=>Math.max(0,.5*(z-.095),3.15*(z-.4)+.1525);
export const SWIM_DISTANCE_GLSL=`float swimInverse(float z){
 return max(0.,max(.5*(z-.095),3.15*(z-.4)+.1525));
}`;

export function swimPoint(m,u,v,depth){
  if(!m[14])return [u,v,1,1];
  const inv=swimInverse(depth);
  const x=(u-m[12])*m[14]-m[3]*inv,y=v-m[13]-m[7]*inv,z=1-m[11]*inv;
  const signed=m[8]*x+m[9]*y+m[10]*z;
  const k=1/Math.max(.075,signed);
  return [m[12]+k*(m[0]*x+m[1]*y+m[2]*z)/m[14],
          m[13]+k*(m[4]*x+m[5]*y+m[6]*z),k,signed];
}

// At speed the eye can cross a small sculpture's entire near plane in
// one frame. Give its last film a minimum depth in the water. The phone
// flies faster and the same curl covers more of its narrow frame.
export function nearFilm(depth,near,far,aspect){
  const thickness=mix(.32,.27,smooth(.54,1.46,aspect))
    +.065*(1-smooth(.09,.18,near));
  return smooth(near,Math.max(near+thickness,far),depth);
}

// Apply the camera to the carving itself. The local volume keeps its
// finite deposit, so approach changes ray direction and parallax, never
// the density atlas. The last turn places the set in the board's frame.
export function swimPoses(poses,m,w,h){
  return poses.map(p=>{
    const field=p.field;
    if(!field)return p;
    const {center,unit,gather,spread}=field;
    const [x,y,d]=eyeSpace(m,center);
    const ratio=d/unit,near=Math.max(.075,.59*unit);
    if(d<=near)return {...p,hidden:true,viewDepth:d,pixels:0};
    const k=h/d;
    const wake=nearFilm(d,near,1.04*unit,w/h);
    const roll=p.roll,cr=Math.cos(roll),sr=Math.sin(roll);
    const se=Math.sin(p.elev),ce=Math.cos(p.elev);
    // Rotate the local axes towards the final bearing while the eddy
    // opens. Decompose the resulting orthonormal basis in Staunton order.
    const angle=OVERLOOK[3]*spread,c=Math.cos(angle),s=Math.sin(angle);
    const axis=i=>m[14]?[m[i]*c-m[i+2]*s,m[i+1],m[i]*s+m[i+2]*c]:
      (i===0?[c,0,s]:i===4?[0,1,0]:[-s,0,c]);
    const a=axis(0),b=axis(4),f=axis(8);
    const vertical=r=>r[0]*sr+cr*(ce*r[1]-se*r[2]);
    const upX=vertical(a),upY=vertical(b),upZ=vertical(f);
    const yaw=Math.atan2(-se*a[1]-ce*a[2],a[0]*cr-sr*(ce*a[1]-se*a[2]));
    const perspective=gather*(1-spread);
    return {...p,viewDepth:d,x:.5*w+k*x,y:.5*h+k*y,pixels:k*unit,
      distance:mix(p.distance,Math.max(.85,ratio),perspective),visibility:wake,
      z:mix(mix(p.z,waterDepth(d),gather),.095,p.flight),
      roll:Math.atan2(upX,Math.hypot(upY,upZ)),spin:p.spin+yaw,elev:Math.atan2(-upZ,upY),
      slopeX:mix(p.slopeX,x/d,perspective),slopeY:mix(p.slopeY,y/d,perspective)};
  });
}

// Shared vertex projection for free dye, the intake folds and the
// menisci that will become squares. Zero is also the WebGL default,
// so isolated material studies see an ordinary tank.
export const SWIM_GLSL=/*glsl*/`
uniform mat4 uSwim;
${SWIM_DISTANCE_GLSL}
vec3 swimView(vec2 uv,float depth){
 float inv=swimInverse(depth);
 vec2 scale=vec2(uSwim[3].z,1.);
 vec3 p=vec3((uv-uSwim[3].xy)*scale,1.)-inv*vec3(uSwim[0].w,uSwim[1].w,uSwim[2].w);
 return p*mat3(uSwim);
}
// Dissipate only the last film inside the near plane. The denser
// centre has already crossed an edge of the sensor before this.
float swimVisibility(vec2 uv,float depth){
 if(uSwim[3].z==0.)return 1.;
 return smoothstep(.075,.195,swimView(uv,depth).z);
}
vec2 swimPoint(vec2 uv,float depth){
 if(uSwim[3].z==0.)return uv;
 vec2 scale=vec2(uSwim[3].z,1.);
 vec3 q=swimView(uv,depth);
 return uSwim[3].xy+q.xy/(max(.075,q.z)*scale);
}
`;
