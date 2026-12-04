// Deterministic sampling repair for thin final features. Existing parcels move
// to uncovered anatomy; their mass, colour, source and owner never change.
import { materialAnatomyField } from './ink-material-anatomy.js';
import { TALL,TYPES } from './staunton.js';
export const BODY_KERNEL_EXTENT_SCALE=1.18;
export const HEAD_KERNEL_SAMPLING=Object.freeze({desktop:.5,mobile:.5});
export const HEAD_FRAME_EDGE=.94,HEAD_SHARE_EDGE=.95;
export const HEAD_KERNEL_AXES=Object.freeze([.78,1.8,1.32]);
export const HEAD_KERNEL_SHEARS=Object.freeze([.48,.26,.36]);
export const HEAD_KERNEL_SUPPORT=3.68;
export const headKernelSampling=(mobile,cells)=>HEAD_KERNEL_SAMPLING[mobile?'mobile':'desktop']*Math.min(1,cells/16);
const candidates=new Map();
const weights=f=>[(1-f)**3/6,(4-6*f*f+3*f*f*f)/6,(1+3*f+3*f*f-3*f*f*f)/6,f*f*f/6];
const mix=(a,b,t)=>a+(b-a)*t;
function skin(type){
 if(candidates.has(type))return candidates.get(type);
 const h=TALL[TYPES[type]],step=.03,dims=[33,Math.ceil((h+.04)/step)+1,33],origin=[-.48,-.02,-.48],grid=new Float32Array(dims.reduce((a,b)=>a*b,1));
 const id=(x,y,z)=>x+dims[0]*(y+dims[1]*z),position=(x,y,z)=>[origin[0]+x*step,origin[1]+y*step,origin[2]+z*step];
 for(let z=0;z<dims[2];z++)for(let y=0;y<dims[1];y++)for(let x=0;x<dims[0];x++)grid[id(x,y,z)]=materialAnatomyField(type,...position(x,y,z));
 const points=[];
 for(let z=0;z<dims[2]-1;z++)for(let y=0;y<dims[1]-1;y++)for(let x=0;x<dims[0]-1;x++){
  const p=position(x,y,z),a=grid[id(x,y,z)];
  for(let axis=0;axis<3;axis++){
   const cell=[x,y,z];cell[axis]++;const b=grid[id(...cell)];if((a<0)===(b<0))continue;
   let lo=0,hi=step;for(let j=0;j<5;j++){const q=p.slice();q[axis]+=(lo+hi)*.5;const d=materialAnatomyField(type,...q);if((d<0)===(a<0))lo=(lo+hi)*.5;else hi=(lo+hi)*.5;}
   const q=p.slice();q[axis]+=(lo+hi)*.5;
   const gradient=[0,1,2].map(c=>{const l=q.slice(),r=q.slice();l[c]-=.002;r[c]+=.002;return materialAnatomyField(type,...r)-materialAnatomyField(type,...l);});
   const norm=Math.hypot(...gradient)||1;let inside=q.map((v,c)=>v-.012*gradient[c]/norm);
   if(materialAnatomyField(type,...inside)>=0){inside=p.slice();inside[axis]+=a<0?lo:hi;}
   points.push(q[0],q[1]-h*.5,q[2],inside[0],inside[1]-h*.5,inside[2]);
  }
 }
 const result=new Float32Array(points);candidates.set(type,result);return result;
}
export function repairMaterialSupport(groups,sites,aspect,mobile){
 const cells=mobile?20:24,results=[];
 for(let owner=0;owner<32;owner++){
  const group=groups[owner],site=sites[owner],h=TALL[TYPES[site.piece.type]],extent=[1.5,Math.max(1.4,h*1.4),1.5].map(x=>x*BODY_KERNEL_EXTENT_SCALE),scale=site.size/h*Math.min(1,aspect),voxel=extent[0]*extent[1]*extent[2]/cells**3*scale**3;
  const volume=new Float64Array(cells**3),surface=skin(site.piece.type),moved=new Set();
  function deposit(n,sign){
   const at=n.target.map((p,c)=>(p/extent[c]+.5)*cells-.5),base=at.map(p=>Math.floor(p)-1),w=at.map(p=>weights(p-Math.floor(p))),density=n.mass/voxel*sign;
   for(let z=0;z<4;z++)for(let y=0;y<4;y++)for(let x=0;x<4;x++){
    const a=base[0]+x,b=base[1]+y,c=base[2]+z;if(a<0||b<0||c<0||a>=cells||b>=cells||c>=cells)continue;
    volume[a+cells*(b+cells*c)]+=density*w[0][x]*w[1][y]*w[2][z];
   }
  }
  function density(p){
   const v=p.map((x,c)=>(x/extent[c]+.5)*cells-.5),base=v.map(Math.floor),f=v.map((x,c)=>x-base[c]);let sum=0;
   for(let z=0;z<2;z++)for(let y=0;y<2;y++)for(let x=0;x<2;x++){
    const a=base[0]+x,b=base[1]+y,c=base[2]+z;if(a<0||b<0||c<0||a>=cells||b>=cells||c>=cells)continue;
    sum+=volume[a+cells*(b+cells*c)]*(x?f[0]:1-f[0])*(y?f[1]:1-f[1])*(z?f[2]:1-f[2]);
   }
   return sum;
  }
  group.forEach(n=>deposit(n,1));let before=Infinity,after=Infinity,movedMass=0;
  for(let pass=0;pass<Math.min(32,Math.ceil(group.length*.18));pass++){
   let minimum=Infinity,worst=0;
   for(let i=0;i<surface.length;i+=6){const d=density([surface[i],surface[i+1],surface[i+2]]);if(d<minimum){minimum=d;worst=i;}}
   if(pass===0)before=minimum;after=minimum;if(minimum>=.012)break;
   let donor=null,score=-Infinity;
   for(const n of group){
    if(n.sheet||moved.has(n)||n.mass<site.materialMass/group.length*.2)continue;
    const value=density(n.target)/Math.cbrt(n.mass/site.materialMass);
    if(value>score){score=value;donor=n;}
   }
   if(!donor)break;deposit(donor,-1);
   donor.target=[surface[worst+3],surface[worst+4],surface[worst+5]];moved.add(donor);movedMass+=donor.mass;deposit(donor,1);
  }
  results.push({owner,moved:moved.size,movedMassFraction:movedMass/site.materialMass,minBefore:before,minAfter:after});
 }
 return {results,candidateBytes:Array.from(candidates.values()).reduce((sum,x)=>sum+x.byteLength,0)};
}
