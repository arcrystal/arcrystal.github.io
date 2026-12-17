// Contact is measured in the ellipsoidal frame of the spreading heads. Two
// clouds at different tank depths can pass in projection without touching.
import {PLUMES,PLUME_MIN_ASPECT,plumeBend,plumeCapRadius,plumeLength,plumeRingDepth,smooth} from './ink-tank.js';

const slots=3,vertical=1.62;
function headsAt(P,aspect){
 const metric=Math.max(PLUME_MIN_ASPECT,aspect);
 return PLUMES.map(plume=>{
  const r=plumeCapRadius(plume,P,aspect),y=plumeRingDepth(plumeLength(plume,P),r,plume,P);
  const [dx,dz]=plumeBend(plume,y,false,P,aspect);
  return [(plume.x+dx/Math.max(1,aspect))*metric,y*vertical,plume.z+dz,r];
 });
}
const distance=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]);

// Choose reciprocal neighbours for the shot, so a new nearest neighbour
// cannot switch an established sheet to a different vortex while scrubbing.
function neighbours(aspect){
 // A late snapshot misses contacts that have already rolled apart.
 // Reserve a reciprocal face where adjacent plumes come closest.
 const encounters=[.32,.395,.47,.525,.57,.63,.685].map(t=>headsAt(t,aspect));
 const heads=encounters[0],pairs=[],count=new Uint8Array(heads.length);
 for(let i=0;i<heads.length;i++)for(let j=i+1;j<heads.length;j++){
  const d=Math.min(...encounters.map(h=>distance(h[i],h[j])/(h[i][3]+h[j][3])));
  // Each lead must first roll around its smaller neighbour, then meet
  // the opposite lead. Keep those contacts even in the crowded portrait
  // view. The measured separation still controls the actual pressure.
  const crossing=(i===0&&(j===1||j===3))||(i===1&&j===2);
  if(d<1.64)pairs.push({i,j,d,priority:crossing?0:d});
 }
 const selected=pairs.sort((a,b)=>a.priority-b.priority).filter(({i,j})=>{
  if(count[i]>=slots||count[j]>=slots)return false;
  count[i]++;count[j]++;return true;
 }).sort((a,b)=>b.d-a.d);
 // Lay down the weaker shears first. The strongest contact sets the
 // final turn. The volume shader unwinds them in the reverse order.
 count.fill(0);
 return selected.map(({i,j})=>({i,j,hand:PLUMES[i].x<PLUMES[j].x?1:-1,
   left:4*(i*slots+count[i]++),right:4*(j*slots+count[j]++)}));
}
export function cloudContacts(aspect,cacheSize=8){
 const pairs=neighbours(aspect),cache=new Map(),metric=Math.max(PLUME_MIN_ASPECT,aspect);
 function at(P){
  if(cache.has(P))return cache.get(P);
  const heads=headsAt(P,aspect),face=new Float32Array(4*slots*heads.length),flow=new Float32Array(face.length);
  const load=new Float64Array(heads.length);
  for(const {i,j,hand,left,right} of pairs){
   const a=heads[i],b=heads[j],d=distance(a,b),sum=a[3]+b[3];
   const ratio=d/Math.max(.00001,sum);
   const pressure=(1-smooth(.80,.98,P))*(1-smooth(.55,1.55,ratio))*smooth(.008,.09,Math.min(a[3],b[3]));
   const phase=(i*1.17+j*2.38)%6.283185;
   load[i]+=pressure*pressure;load[j]+=pressure*pressure;
   for(const [id,sign,ix] of [[i,1,left],[j,-1,right]]){
    for(let k=0;k<3;k++)face[ix+k]=sign*(b[k]-a[k])/Math.max(.00001,d);
    face[ix+3]=ratio;
    flow.set([pressure,sign*hand,phase,heads[id][3]/Math.max(.00001,sum)],ix);
   }
  }
  // An isolated pair can spend its full pressure on one interface.
  // Where three or more heads meet, share the impulse across the
  // competing folds. Apply the same smooth reduction on both sides.
  for(const {i,j,left,right} of pairs){
   const extra=Math.max(0,load[i]+load[j]-2);
   flow[left]=flow[right]=flow[left]/(1+.29*extra*extra);
  }
  if(cache.size>=cacheSize)cache.clear();
  const result={heads,face,flow};cache.set(P,result);return result;
 }
 function carry(p,id,P,entrained,azimuth,radius,height){
  if(P<=.12||P>=.98||entrained<=0)return;
  const {heads,face,flow}=at(P),c=heads[id],r=c[3];
  if(r<=.001)return;
  const sx=radius*Math.cos(azimuth),sy=height*vertical,sz=radius*Math.sin(azimuth);
  let x=sx,y=sy,z=sz;
  // An entering splash and the axial feed retain their momentum. The
  // surrounding skirt takes the lateral pressure before it is collected.
  const reach=smooth(.23,.77,Math.hypot(x,z))*(1-smooth(.82,2.25,Math.abs(y)));
  const share=entrained*reach;
  if(share<=0)return;
  for(let k=0;k<slots;k++){
   const ix=4*(slots*id+k),w=flow[ix];if(w<=0)continue;
   const nx=face[ix],ny=face[ix+1],nz=face[ix+2],d=face[ix+3];
   // Rotate the inlet frame from signed X onto this contact normal by
   // the shortest arc. Its tangent stays continuous when one lip passes
   // directly beneath the other and their horizontal separation vanishes.
   const sign=flow[ix+1],inv=1/(1+sign*nx);
   const tx=-sign*ny,ty=1-ny*ny*inv,tz=-ny*nz*inv;
   const bx=-nz,by=sign*tz,bz=sign*(1-nz*nz*inv);
   let n=nx*x+ny*y+nz*z,t=tx*x+ty*y+tz*z;
   let b=bx*x+by*y+bz*z;
   const phase=flow[ix+2],fraction=flow[ix+3];
   const a=n-.63*d,v=t-.20*Math.sin(2.8*b+phase);
   const spin=w*(2.25+.56*Math.sin(8.*P+phase))*Math.exp(-3.3*(a*a+v*v)-.82*b*b);
   const co=Math.cos(spin),si=Math.sin(spin);
   n+=a*(co-1)-v*si;t+=a*si+v*(co-1);
   const seam=.15*sign*Math.sin(5.6*fraction*t+phase+.61*Math.sin(7*P+phase));
   const start=.42*d+seam,e=Math.max(0,n-start);
   const pinch=w*Math.exp(-.56*(b*b+t*t))/Math.max(.14,.56*d);
   n-=.76*e*(pinch*e)/(1+pinch*e);
   // Banked pigment leaves along the interface. Consecutive shears
   // stretch a lamella sideways, then turn it into the adjacent water.
   const band=(n-.81*d),jet=w*Math.exp(-4.1*band*band);
   // Each shear is localized across its own tangent. A touch at the rim
   // can turn a fold without dragging the whole shaft into the contact plane.
   b+=jet*.40*Math.exp(-1.3*t*t)*Math.sin(2.7*t+phase+.63*Math.sin(8*P+phase));
   const rise=jet*Math.exp(-1.3*b*b);
   t=(1+.20*rise)*t+rise*.28*Math.sin(3.1*b-phase+.51*Math.cos(7*P+phase));
   x=nx*n+tx*t+bx*b;y=ny*n+ty*t+by*b;z=nz*n+tz*t+bz*b;
  }
  p[0]+=share*r*(x-sx)/metric;
  p[1]+=share*r*(y-sy)/vertical;
  p[2]+=share*r*(z-sz);
 }
 return {at,carry};
}

export const CLOUD_CONTACT_GLSL=/*glsl*/`
uniform vec4 uContactFace[48],uContactFlow[48];
// Invert the same ordered squeezes and eddies used for the material
// history. The tangential roll preserves area and the soft normal squeeze
// banks dye along the interface. The two pigments keep their own labels.
vec3 contactSource(vec3 q,float P,out float bank){
 // An approaching cloud first turns the exposed skirt. Its dense
 // central supply and the lee side still roll around their own inlet.
 // Gate the pressure before the inverse shears; blending the completed
 // deformations would fold the entire cap across the contact plane.
 float skirt=smoothstep(.43,1.01,length(q.xz))*(1.-smoothstep(.70,1.47,abs(q.y)));
 bank=0.;
 if(skirt<=0.)return q;
 q.y*=${vertical};
 for(int j=${slots-1};j>=0;j--){
  int i=vDrop*${slots}+j;vec4 face=uContactFace[i],flow=uContactFlow[i];
  float approach=dot(q,face.xyz)/max(.52,face.w);
  flow.x*=skirt*smoothstep(.12,.78,approach);
  if(flow.x<.001)continue;
  vec3 normal=face.xyz;
  // Rotate the transverse inlet axis with the same arc as carry().
  float k=flow.y*normal.z/(1.+flow.y*normal.x);
  vec3 side=vec3(-normal.z,-k*normal.y,flow.y-k*normal.z);
  vec3 tangent=cross(side,normal);
  float n=dot(q,normal),t=dot(q,tangent),b=dot(q,side);
  float band=n-.81*face.w,jet=flow.x*exp(-4.1*band*band);
  float rise=jet*exp(-1.3*b*b);
  t=(t-rise*.28*sin(3.1*b-flow.z+.51*cos(7.*P+flow.z)))/(1.+.20*rise);
  b-=jet*.40*exp(-1.3*t*t)*sin(2.7*t+flow.z+.63*sin(8.*P+flow.z));
  float seam=.15*flow.y*sin(5.6*flow.w*t+flow.z+.61*sin(7.*P+flow.z));
  float start=.42*face.w+seam,e=max(0.,n-start);
  float pinch=flow.x*exp(-.56*(b*b+t*t))/max(.14,.56*face.w);
  // Leave a finite slope at peak compression. This closed-form inverse
  // keeps the facing film continuous even where backlighting reveals it.
  float h=1.-pinch*e;
  float original=2.*e/(sqrt(h*h+.96*pinch*e)+h);
  n+=original-e;
  float jac=.24+.76/pow(1.+pinch*original,2.);
  bank+=1.-jac;
  vec2 axis=vec2(.63*face.w,.20*sin(2.8*b+flow.z));
  vec2 v=vec2(n,t)-axis;
  float spin=-flow.x*(2.25+.56*sin(8.*P+flow.z))*exp(-3.3*dot(v,v)-.82*b*b);
  float c=cos(spin),s=sin(spin);
  vec2 nt=axis+mat2(c,s,-s,c)*v;
  q=normal*nt.x+tangent*nt.y+side*b;
 }
 q.y/=${vertical};return q;
}`;
