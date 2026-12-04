// Worker counterpart of glsl/board3d.js shape(). Both use the same measured
// profiles and DETAIL parameters; the low resolution fields are only a lookup
// acceleration. Destinations are tested against the complete carved solid.
import { bodyOf,headField,profileField,knightHalfThickness,halfWidth,fromY,SR,SQ,DETAIL,TALL,TYPES,PROF,HEAD } from './staunton.js';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const profiles=new Map(),referenceProfiles=new Map();let head=null,referenceHead=null;
const P={...PROF,cell:PROF.cell*2,w:Math.ceil(PROF.w/2),h:Math.ceil(PROF.h/2)},H={...HEAD,cell:HEAD.cell*2,w:Math.ceil(HEAD.w/2),h:Math.ceil(HEAD.h/2)};
export const MATERIAL_ANATOMY_BYTES=6*P.w*P.h*4+H.w*H.h*4;
function fieldAt(field,box,x,y){
 const X=(x-(box.x0||0))/box.cell-.5,Y=(y-box.y0)/box.cell-.5;
 const u=clamp(X,0,box.w-1),v=clamp(Y,0,box.h-1),a=Math.floor(u),b=Math.floor(v),aa=Math.min(a+1,box.w-1),bb=Math.min(b+1,box.h-1);
 const d=mix(mix(field[a+b*box.w],field[aa+b*box.w],u-a),mix(field[a+bb*box.w],field[aa+bb*box.w],u-a),v-b);
 const ox=Math.max((box.x0||0)-x,x-((box.x0||0)+box.w*box.cell),0),oy=Math.max(box.y0-y,y-(box.y0+box.h*box.cell),0);
 return d+Math.hypot(ox,oy);
}
const smin=(a,b,k)=>{const h=clamp(.5+.5*(b-a)/k);return mix(b,a,h)-k*h*(1-h);};
function trap(x,y,r1,r2,he){
 x=Math.abs(x);const kx=r2-r1,ky=2*he,ca=[x-Math.min(x,y<0?r1:r2),Math.abs(y)-he],t=clamp(((r2-x)*kx+(he-y)*ky)/(kx*kx+ky*ky));
 const cb=[x-r2+kx*t,y-he+ky*t],sign=cb[0]<0&&ca[1]<0?-1:1;
 return sign*Math.sqrt(Math.min(ca[0]**2+ca[1]**2,cb[0]**2+cb[1]**2));
}
const extrude=(d,z,thickness,r)=>{const x=d+r,y=Math.abs(z)-thickness+r;return Math.min(Math.max(x,y),0)+Math.hypot(Math.max(x,0),Math.max(y,0))-r;};
function sector(x,z,n){const span=2*Math.PI/n,a=((Math.atan2(z,x)+.5*span)%span+span)%span-.5*span,r=Math.hypot(x,z);return [r*Math.cos(a),r*Math.sin(a)];}
export function materialAnatomyField(type,x,y,z,fine=false){
 const fields=fine?referenceProfiles:profiles,profileBox=fine?PROF:P;
 if(!fields.has(type))fields.set(type,profileField(bodyOf(TYPES[type]),profileBox));
 const radius=Math.hypot(x,z);
 let d=fieldAt(fields.get(type),profileBox,radius,y);
 if(type===3){
  if(fine&&!referenceHead)referenceHead=headField();if(!fine&&!head)head=headField(undefined,H);
  const thickness=knightHalfThickness(x,y),d2=fieldAt(fine?referenceHead:head,fine?HEAD:H,x,y);
  return smin(d,.86*extrude(d2,z,thickness,Math.min(.06,.8*thickness)),.03);
 }
 if(type===0){const [cy,L,hm,he,top,wt,wn,ft,thickness]=DETAIL.cross;
  const up=trap(x,y-.5*(cy+top),wn,wt,.5*(top-cy));
  const down=trap(x,y-.5*(ft+cy),wt*.92,wn,.5*(cy-ft));
  const arms=trap(y-cy,Math.abs(x)-.5*L,hm,he,.5*L);
  return smin(d,extrude(Math.min(up,down,arms),z,thickness,.009),.012);
 }
 if(type===1){const [reach,height,pearlRadius,rim,rimHeight]=DETAIL.tines,[sx,sz]=sector(x,z,8);
  const ax=rim*.9,ay=rimHeight-.012,bx=reach,by=height,dx=bx-ax,dy=by-ay,k=clamp(((sx-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy));
  const finger=Math.hypot(sx-ax-k*dx,y-ay-k*dy,sz)-mix(.024,.011,k),pearl=Math.hypot(sx-bx,y-by,sz)-pearlRadius;
  return smin(d,smin(finger,pearl,.008),.014);
 }
 if(type===2){const [ax,ay,bx,by,width]=DETAIL.slit,dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy),along=((x-ax)*dx+(y-ay)*dy)/len;
  const wedge=Math.max(Math.abs((x-ax)*-dy+(y-ay)*dx)/len-width*(.35+.5*clamp(along/len)),-along,along-len);
  return -smin(-d,Math.max(wedge,-z-.047),.011);
 }
 if(type===4){const [height,gap,reach]=DETAIL.crenel,top=TALL.R,[,side]=sector(x,z,6);
  d=-smin(-d,Math.max(radius-reach*.74,top-height*.8-y),.012);
  return -smin(-d,Math.max(Math.abs(side)-gap*.5,top-height-y),.012);
 }
 return d;
}

// Stratified cross-sections give every feature a nonzero sampling region,
// including the cross and coronet that a lathed radial CDF cannot represent.
const tables=new Map();
export function materialAnatomyTable(type,resolution=64,rows=192){
 const key=`${type}:${resolution}:${rows}`;if(tables.has(key))return tables.get(key);
 const h=TALL[TYPES[type]],reach=.46,step=2*reach/resolution,dy=h/rows,table=[],body=bodyOf(TYPES[type]);let volume=0;
 for(let j=0;j<rows;j++){
  const y=(j+.5)*dy,cells=[];let outer=0;
  for(let z=0;z<resolution;z++)for(let x=0;x<resolution;x++){
   const px=-reach+(x+.5)*step,pz=-reach+(z+.5)*step;
   if(materialAnatomyField(type,px,y,pz)<0){cells.push(x+resolution*z);outer=Math.max(outer,px*px+pz*pz);}
  }
  const area=cells.length*step*step;volume+=area*dy;table.push({cdf:volume,cells:Uint16Array.from(cells),outer:Math.sqrt(outer)+.35*step,body:halfWidth(body,fromY(y))*SR/SQ});
 }
 const result={h,reach,step,dy,resolution,rows,table,volume,bytes:table.reduce((sum,row)=>sum+row.cells.byteLength,0)};tables.set(key,result);return result;
}
export function sampleMaterialAnatomy(type,rng){
 const s=materialAnatomyTable(type);
 for(let tries=0;tries<1000;tries++){
  const want=rng()*s.volume;let lo=0,hi=s.rows-1;
  while(lo<hi){const m=(lo+hi)>>1;if(s.table[m].cdf<want)lo=m+1;else hi=m;}
  const cells=s.table[lo].cells;if(!cells.length)continue;
  const cell=cells[Math.floor(rng()*cells.length)],x=-s.reach+((cell%s.resolution)+rng())*s.step,z=-s.reach+(Math.floor(cell/s.resolution)+rng())*s.step,y=(lo+rng())*s.dy;
  if(materialAnatomyField(type,x,y,z)<0)return [x,y-s.h/2,z];
 }
 throw Error(`Unable to sample chess anatomy ${TYPES[type]}`);
}

// Median of the horse's neck, poll and jaw in the same coordinates as its
// side profile (x in board units, y as a fraction of the knight's height).
// The ears branch from the poll. Their pigment never crosses the open throat.
const horseNeck=[[-.055,.245],[-.12,.42],[-.148,.58],[-.11,.71],[-.045,.785],[.033,.806]];
const horseJaw=[...horseNeck,[.136,.765],[.245,.675],[.359,.606]];
const horseEar=[...horseNeck,[.011,.886],[.018,.96]];
const flowIntervals=8;
const smoothUnit=x=>{x=clamp(x);return x*x*(3-2*x);};
function horseRoute(target,tall){
 const x=target[0],y=target[1]/tall+.5,line=y>.822?horseEar:horseJaw;
 let best=Infinity,station=0;
 for(let i=0;i<line.length-1;i++){
  const a=line[i],b=line[i+1],dx=b[0]-a[0],dy=(b[1]-a[1])*tall;
  const u=clamp(((x-a[0])*dx+(y-a[1])*tall*dy)/(dx*dx+dy*dy));
  const d=(x-a[0]-u*dx)**2+((y-a[1])*tall-u*dy)**2;
  if(d<best){best=d;station=i+u;}
 }
 return {line,station};
}
function horsePoint(line,station){
 const i=Math.min(line.length-2,Math.floor(station)),u=station-i;
 return [mix(line[i][0],line[i+1][0],u),mix(line[i][1],line[i+1][1],u)];
}
function radiusAt(table,h,channel){
 const y=clamp(h*table.rows-.5,0,table.rows-1),i=Math.floor(y);
 return mix(table.table[i][channel],table.table[Math.min(i+1,table.rows-1)][channel],y-i);
}
// Interpolate only inside the occupied branch. The signed-distance gradient
// steers crown streams around merlons, through actual tines and off the mitre cut.
function guideInside(type,p){
 const eps=.002;
 for(let i=0;i<5;i++){
  const [x,y,z]=p,d=materialAnatomyField(type,x,y,z);
  if(d<=-.004)break;
  const dx=materialAnatomyField(type,x+eps,y,z)-materialAnatomyField(type,x-eps,y,z);
  const dy=materialAnatomyField(type,x,y+eps,z)-materialAnatomyField(type,x,y-eps,z);
  const dz=materialAnatomyField(type,x,y,z+eps)-materialAnatomyField(type,x,y,z-eps);
  const length=Math.hypot(dx,dy,dz);
  if(length<.00001)break;
  const step=(d+.006)/length;
  p=[x-dx*step,y-dy*step,z-dz*step];
 }
 return p;
}
const circulation=[2.1,2.6,2.25,1.3,3.1,2.8];
// A packet enters upstream of its own final sample. Nearby packets from
// the same pulse share a winding and remain a fold as they sweep the body.
// The first folds retain broad coverage while later pulses travel farther.
export function prepareAnatomyStream(type,target,travel,hand){
 const table=materialAnatomyTable(type),tall=table.h;
 const [x,y,z]=target,h=y/tall+.5,radius=Math.hypot(x,z);
 // The queen's central finial and eight slender tines occupy separate
 // branches in the same horizontal slices. A finial-bound packet follows
 // the measured inner turning, clear of the intervening water.
 const radialChannel=type===1&&radius<.10&&y+.5*tall>DETAIL.tines[4]-.035?'body':'outer';
 const radialFraction=clamp(radius/Math.max(.02,radiusAt(table,h,radialChannel)));
 const azimuth=Math.atan2(z,x),stream=new Float32Array(3*(flowIntervals+1));
 const horse=type===3&&h>.22?horseRoute(target,tall):null;
 const neck=horse&&horsePoint(horse.line,horse.station);
 for(let i=0;i<flowIntervals;i++){
  const remaining=1-i/flowIntervals,lag=travel*remaining;
  const layer=Math.max(.015,h-(.012+.49*Math.max(h-.08,0))*lag);
  // Below a crown the barrel winds freely. Near the carved detail the
  // forward tangent aligns with its branch, so the gaps stay open.
  const crown=smoothUnit((layer-(type===4?.57:.68))/.19);
  const turn=hand*circulation[type]*lag*(1-crown);
  const a=azimuth+turn,r=radiusAt(table,layer,radialChannel)*radialFraction;
  let p=[r*Math.cos(a),layer*tall,r*Math.sin(a)];
  if(type===2){
   // Carry ink around the rear lip of the mitre until it can curl onto
   // the near cheek. Its open diagonal channel then has two distinct banks.
   const [ax,ay,bx,by]=DETAIL.slit,dx=bx-ax,dy=by-ay;
   const span=Math.hypot(dx,dy),along=((p[0]-ax)*dx+(p[1]-ay)*dy)/span;
   const lateral=((p[0]-ax)*dy-(p[1]-ay)*dx)/span;
   const skirt=smoothUnit((along+.025)/.075)*smoothUnit((span+.025-along)/.065)
     *(1-smoothUnit(Math.abs(lateral)/.085));
   p[2]-=skirt*Math.max(0,p[2]+.064)*Math.sin(Math.PI*remaining);
  }
  if(horse){
   const station=horse.station*(1-.80*lag);
   const center=horsePoint(horse.line,station);
   // A finite cross section follows the neck. Its small transverse roll
   // passes from the near cheek to the far cheek as the jaw turns outward.
   const phase=hand*.95*lag,c=Math.cos(phase),s=Math.sin(phase);
   const lateral=x-neck[0];
   const horsePos=[center[0]+c*lateral-s*z,(center[1]+h-neck[1])*tall,s*lateral+c*z];
   const weight=smoothUnit((h-.22)/.12);
   p=p.map((v,c)=>mix(v,horsePos[c],weight));
  }
  p=guideInside(type,p);
  stream.set([p[0],p[1]-.5*tall,p[2]],3*i);
 }
 stream.set(target,3*flowIntervals);
 return stream;
}
// A Bézier curve through the first and last sections rounds each intervening
// bend. It also removes voxel-scale corners from the guide before the worker
// samples it in time. Evaluate from the nearer endpoint for numerical stability.
export function sampleAnatomyStream(stream,t){
 const reverse=t>.5,u=reverse?1-clamp(t):clamp(t),v=1-u,ratio=u/v;
 let weight=v**flowIntervals,x=0,y=0,z=0;
 for(let i=0;i<=flowIntervals;i++){
  const k=3*(reverse?flowIntervals-i:i);
  x+=weight*stream[k];y+=weight*stream[k+1];z+=weight*stream[k+2];
  weight*=ratio*(flowIntervals-i)/(i+1);
 }
 return [x,y,z];
}
