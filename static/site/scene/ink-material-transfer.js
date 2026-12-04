import {MEMBRANE_EDGE_U,MEMBRANE_EDGE_V,membraneEdge} from './ink-material-membrane.js';

// A two-point Gaussian rule for the static pigment measure on one owned cell.
// Integrating its first four moments makes the tensor rule's bicubic centroid
// exact. Only the covariance is approximated; no extra pigment is introduced.
const GAUSS6_X=[-.932469514203152,-.661209386466265,-.238619186083197,.238619186083197,.661209386466265,.932469514203152];
const GAUSS6_W=[.171324492379170,.360761573048139,.467913934572691,.467913934572691,.360761573048139,.171324492379170];
export const membraneRuleIndex=(dimension,index)=>dimension*(dimension-1)/2-1+index;
export function membraneAxisRule(dimension,index,axis=0){
 if(!Number.isInteger(dimension)||dimension<2||!Number.isInteger(index)||index<0||index>=dimension)throw new RangeError('Invalid membrane grid cell');
 const edge=axis?MEMBRANE_EDGE_V:MEMBRANE_EDGE_U;
 const lower=index===dimension-1?index-1:index;
 const lo=index===dimension-1?.5:0,hi=index>=dimension-2?(index===dimension-1?1:.5):1;
 const cuts=[lo,hi];
 for(const knot of [edge,1-edge]){const t=knot*(dimension-1)-lower;if(t>lo&&t<hi)cuts.push(t);}
 cuts.sort((a,b)=>a-b);
 const moments=[0,0,0,0];
 for(let k=1;k<cuts.length;k++){
  const half=(cuts[k]-cuts[k-1])*.5,center=(cuts[k]+cuts[k-1])*.5;
  for(let j=0;j<6;j++){
   const t=center+half*GAUSS6_X[j],w=half*GAUSS6_W[j]*membraneEdge((lower+t)/(dimension-1),edge);
   let power=1;for(let m=0;m<4;m++){moments[m]+=w*power;power*=t;}
  }
 }
 const mean=moments[1]/moments[0],variance=moments[2]/moments[0]-mean*mean;
 const other=(moments[3]-2*mean*moments[2]+mean*mean*moments[1])/(moments[0]*variance);
 const middle=(mean+other)*.5,spread=Math.sqrt((mean-other)**2*.25+variance);
 const points=[middle-spread,middle+spread],weight0=(points[1]-mean)/(points[1]-points[0]);
 return {lower,lo,hi,points,weights:[weight0,1-weight0],moments};
}
export function createMembraneQuadrature(nodeData){
 let maxDimension=2;
 for(let k=0;k<nodeData.length;k+=16){
  if(nodeData[k+14]>=0)continue;
  const u=-nodeData[k+14]-1,v=nodeData[k+15];
  maxDimension=Math.max(maxDimension,Math.round(1/Math.abs(nodeData[u*16+12]-nodeData[k+12]))+1,Math.round(1/Math.abs(nodeData[v*16+13]-nodeData[k+13]))+1);
 }
 const width=membraneRuleIndex(maxDimension,maxDimension-1)+1,data=new Float32Array(width*2*4);
 for(let axis=0;axis<2;axis++)for(let dim=2;dim<=maxDimension;dim++)for(let index=0;index<dim;index++){
  const rule=membraneAxisRule(dim,index,axis),at=(axis*width+membraneRuleIndex(dim,index))*4;
  data.set([...rule.points,...rule.weights],at);
 }
 return {data,width,maxDimension};
}
export function membraneCubic(a,b,c,d,t){return .5*(2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);}
export function membraneSurface(points,dimensions,cell,t){
 const rows=[];
 for(let y=0;y<4;y++){
  const row=[];for(let x=0;x<4;x++){
   const col=Math.max(0,Math.min(dimensions[0]-1,cell[0]+x-1)),r=Math.max(0,Math.min(dimensions[1]-1,cell[1]+y-1));row.push(points[r*dimensions[0]+col]);
  }
  rows.push([0,1,2].map(c=>membraneCubic(...row.map(p=>p[c]),t[0])));
 }
 return [0,1,2].map(c=>membraneCubic(...rows.map(p=>p[c]),t[1]));
}
export function membraneTransferPackets(points,dimensions,own,attachment=0){
 const U=membraneAxisRule(dimensions[0],own[0],0),V=membraneAxisRule(dimensions[1],own[1],1),node=points[own[1]*dimensions[0]+own[0]];
 const a=Math.max(0,Math.min(1,attachment)),pull=a*a*a*(10+a*(-15+6*a)),packets=[];
 for(let y=0;y<2;y++)for(let x=0;x<2;x++){
  const p=membraneSurface(points,dimensions,[U.lower,V.lower],[U.points[x],V.points[y]]);
  packets.push({position:p.map((v,c)=>v+(node[c]-v)*pull),weight:U.weights[x]*V.weights[y]});
 }
 return packets;
}

// Exact finite-atlas acceptance of the separable cubic deposit. Material
// outside this support stays on its original sheet until it can be received.
export function membraneBodyAcceptance(local,extent,cells){
 let result=1;
 for(let c=0;c<3;c++){
  const at=(local[c]/extent[c]+.5)*cells-.5,lower=Math.floor(at),f=at-lower;
  const w=[(1-f)**3/6,(4-6*f*f+3*f*f*f)/6,(1+3*f+3*f*f-3*f*f*f)/6,f**3/6];
  result*=w.reduce((sum,value,k)=>sum+(lower+k-1>=0&&lower+k-1<cells?value:0),0);
 }
 return Math.max(0,Math.min(1,result));
}
