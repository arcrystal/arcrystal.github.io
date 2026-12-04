import test from 'node:test';
import assert from 'node:assert/strict';
import { INK_FIGURE_MARCH as M } from '../../../static/site/scene/glsl/ink-material.js';
import { prepareInkMaterial } from '../../../static/site/scene/ink-material-plan.js';
import { materialAnatomyField } from '../../../static/site/scene/ink-material-anatomy.js';
import { BODY_KERNEL_EXTENT_SCALE } from '../../../static/site/scene/ink-material-support.js';
import { DETAIL,TALL,TYPES } from '../../../static/site/scene/staunton.js';

const clamp=x=>Math.max(0,Math.min(1,x)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const weights=f=>[(1-f)**3/6,(4-6*f*f+3*f*f*f)/6,(1+3*f+3*f*f-3*f*f*f)/6,f*f*f/6];
function metadata(aspect,mobile){
  const stop={};let meta;
  try{prepareInkMaterial(aspect,mobile,data=>{if(data.meta){meta=data.meta;throw stop;}});}catch(e){if(e!==stop)throw e;}
  assert.ok(meta);return meta;
}

// Independent CPU reconstruction of the actual final parcel mass, using the
// same finite volume and trilinear interpolation as the GPU reference cache.
function reference(meta,owner){
  const cells=meta.mobile?20:24,site=meta.sites[owner],height=TALL[TYPES[site.piece.type]],extent=[1.5,Math.max(1.4,height*1.4),1.5].map(x=>x*BODY_KERNEL_EXTENT_SCALE);
  const scale=site.size/height*Math.min(1,meta.aspect),voxel=extent.reduce((a,b)=>a*b,1)/cells**3*scale**3,volume=new Float64Array(cells**3),nodes=meta.nodeData;
  for(let id=0;id<meta.count;id++){
    const k=id*16;if(nodes[k+2]!==owner)continue;
    const at=extent.map((e,c)=>(nodes[k+4+c]/e+.5)*cells-.5),base=at.map(x=>Math.floor(x)-1),w=at.map(x=>weights(x-Math.floor(x)));
    for(let z=0;z<4;z++)for(let y=0;y<4;y++)for(let x=0;x<4;x++){
      const a=base[0]+x,b=base[1]+y,c=base[2]+z;if(a<0||b<0||c<0||a>=cells||b>=cells||c>=cells)continue;
      volume[a+cells*(b+cells*c)]+=nodes[k]/voxel*w[0][x]*w[1][y]*w[2][z];
    }
  }
  return p=>{
    const at=p.map((x,c)=>(x/extent[c]+.5)*cells-.5),base=at.map(Math.floor),f=at.map((x,c)=>x-base[c]);let d=0;
    for(let z=0;z<2;z++)for(let y=0;y<2;y++)for(let x=0;x<2;x++){
      const a=base[0]+x,b=base[1]+y,c=base[2]+z;if(a<0||b<0||c<0||a>=cells||b>=cells||c>=cells)continue;
      d+=volume[a+cells*(b+cells*c)]*(x?f[0]:1-f[0])*(y?f[1]:1-f[1])*(z?f[2]:1-f[2]);
    }
    // Match FIGURE sliceDensity: geometry uses dense-material volume units,
    // while optical extinction separately restores the responsive pigment unit.
    return d/(meta.denseDensity??1);
  };
}

function rays(type){
  const height=TALL[TYPES[type]],rays=[];
  const add=(center,direction)=>rays.push({origin:center.map((x,c)=>x-(c===1?height/2:0)-direction[c]),direction});
  if(type===1){
    const [reach,y,,rim,rimY]=DETAIL.tines;
    for(let i=0;i<8;i++)for(const t of [.65,.88,.96])for(const offset of [-.01,0,.01]){
      const a=i*Math.PI/4,radial=[Math.cos(a),0,Math.sin(a)],tangent=[-Math.sin(a),0,Math.cos(a)],r=mix(rim*.9,reach,t);
      add([radial[0]*r+tangent[0]*offset,mix(rimY-.012,y,t),radial[2]*r+tangent[2]*offset],radial.map(x=>-x));
    }
  }else{
    const [cy,L,hm,he,top,wt,wn,ft,thickness]=DETAIL.cross;
    for(const side of [-1,1])for(const arm of [.5,.8,.95])for(const offset of [-.65,0,.65])add([side*L*arm,cy+he*offset,0],[0,0,-1]);
    for(const y of [cy,top-.012,ft+.012])for(const z of [-.8,0,.8])add([0,y,thickness*z],[-1,0,0]);
  }
  return rays;
}
function bounds(ray){
  const {origin:ro,direction:rd}=ray,along=-ro.reduce((s,v,c)=>s+v*rd[c],0),distance=ro.map((v,c)=>v+along*rd[c]);
  const chord=M.radius**2-distance.reduce((s,v)=>s+v*v,0);if(chord<=0)return null;
  return [along-Math.sqrt(chord),along+Math.sqrt(chord)];
}
function geometry(type,ray){
  const span=bounds(ray);if(!span)return null;const height=TALL[TYPES[type]];
  const at=t=>ray.origin.map((x,c)=>x+t*ray.direction[c]);
  const field=t=>{const p=at(t);return materialAnatomyField(type,p[0],p[1]+height/2,p[2],true);};
  let previous=span[0];
  // A fine scan plus twenty bisections is independent of the production
  // marcher and resolves the narrow coronet fingers, including grazing rays.
  for(let t=span[0];t<=span[1];t+=.00025){
    if(field(t)<0){let a=previous,b=t;for(let i=0;i<20;i++){const m=(a+b)/2;if(field(m)<0)b=m;else a=m;}return{t:(a+b)/2,p:at((a+b)/2)};}
    previous=t;
  }
  return null;
}
function trace(type,ray,reference,mass=1,empty=false){
  const span=bounds(ray);if(!span)return null;const height=TALL[TYPES[type]],hit=M.hitLevel;
  const at=t=>ray.origin.map((x,c)=>x+t*ray.direction[c]);
  function evaluate(t){
    const p=at(t),target=materialAnatomyField(type,p[0],p[1]+height/2,p[2],true),R=reference(p),N=empty?0:R*mass;
    if(N<.00002)return{field:.04,target};
    const implicit=(.035-N)*.13,support=smooth(.00002,.002,N)*smooth(.00001,.001,R),late=smooth(.75,.995,mass)*support;
    return{field:mix(implicit,Math.max(target,(.68-N/Math.max(.00001,R))*.11),late),target};
  }
  let t=span[0],previous=t;
  for(let step=0;step<M.steps;step++){
    const {field,target}=evaluate(t);if(t>span[1])return null;
    if(field<hit){let a=previous,b=t;for(let j=0;j<M.bisections;j++){const m=(a+b)/2;if(evaluate(m).field<hit)b=m;else a=m;}return{t:b,p:at(b),queries:step+1};}
    previous=t;t+=mix(M.earlyStep,Math.max(M.minStep,Math.min(M.maxStep,target*M.guidanceScale)),smooth(M.guidanceStart,M.guidanceEnd,mass));
  }
  return null;
}

test('the bounded late marcher resolves actual supported queen fingers and king cross details',()=>{
  const cases=[metadata(1440/900,false),metadata(390/844,true)],oracles=new Map([0,1].map(type=>[type,rays(type).map(ray=>({ray,hit:geometry(type,ray)}))]));
  let count=0,maxQueries=0,maxError=0;
  for(const meta of cases)for(let owner=0;owner<32;owner++){
    const type=meta.sites[owner].piece.type;if(type!==0&&type!==1)continue;
    const field=reference(meta,owner);
    for(const {ray,hit}of oracles.get(type)){
      if(!hit)continue;
      assert.ok(field(hit.p)>.002,`real ${TYPES[type]} feature requires deposited reference support`);
      for(const mass of [.9999,1]){
        const result=trace(type,ray,field,mass);assert.ok(result,`${meta.mobile?'phone':'desktop'} ${TYPES[type]} missed a supported crest`);
        const error=Math.abs(result.t-hit.t);assert.ok(error<.002,`${TYPES[type]} surface error ${error}`);
        maxError=Math.max(maxError,error);maxQueries=Math.max(maxQueries,result.queries);count++;
      }
      assert.equal(trace(type,ray,field,1,true),null,'target guidance cannot render an empty reference silhouette');
    }
  }
  assert.ok(count>=500,'all eight coronet sectors and both king crosses are exercised');
  console.log(JSON.stringify({fineFeatureRays:count,maxQueries,maxSurfaceError:maxError}));
});

test('late target guidance has no .9999 step discontinuity',()=>{
  for(const distance of [-.03,.001,.011,.07,.3]){
    const step=m=>mix(M.earlyStep,Math.max(M.minStep,Math.min(M.maxStep,distance*M.guidanceScale)),smooth(M.guidanceStart,M.guidanceEnd,m));
    assert.ok(Math.abs(step(M.guidanceEnd-1e-8)-step(M.guidanceEnd+1e-8))<1e-10);
    assert.equal(step(1),step(M.guidanceEnd));
  }
});

test('empty material and low-density halos miss at tiny through large pixel poses',()=>{
  let probes=0;
  for(const pixels of [1,4,8,16,32,64,256,1024]){
    // The same outside-silhouette ray, constructed through a real pixel pose.
    // The former .45/pixels tolerance classified its faint cache tail as a
    // surface, and even accepted the empty .04 sentinel on the smallest poses.
    const offPixels=.5*pixels,direction=[offPixels/pixels/5,0,-1],length=Math.hypot(...direction);
    const ray={origin:[0,0,5],direction:direction.map(x=>x/length)};
    assert.equal(geometry(0,ray),null,'the actual king anatomy is absent along this ray');
    for(const density of [0,1e-6,.00003,.0003,.002,.03])for(const mass of [.5,.8,.9999,1]){
      assert.equal(trace(0,ray,()=>density,mass),null,`${pixels}px pose: ${density} density must not become a phantom surface`);probes++;
    }
  }
  assert.equal(probes,192);
});
