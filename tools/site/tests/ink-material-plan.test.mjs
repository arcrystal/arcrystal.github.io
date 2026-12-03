import test from 'node:test';
import assert from 'node:assert/strict';
import { MATERIAL,prepareInkMaterial,sampleInkMaterial,figureToTank,tankToFigure,materialGrowth,materialGather,materialEase } from '../../../static/site/scene/ink-material-plan.js';
import {turningParcel,sampleTurningParcel} from '../ink_roll_tracking.mjs';
import {createInkMaterialClock} from '../../../static/site/scene/ink-material-clock.js';
import { TILE_RESERVE, TILE_SCHEDULES } from '../../../static/site/scene/ink-tiles-plan.js';
import { TALL,TYPES } from '../../../static/site/scene/staunton.js';
import { materialAnatomyField } from '../../../static/site/scene/ink-material-anatomy.js';
import { BODY_KERNEL_EXTENT_SCALE,headKernelSampling,HEAD_FRAME_EDGE,HEAD_SHARE_EDGE,HEAD_KERNEL_AXES,HEAD_KERNEL_SHEARS,HEAD_KERNEL_SUPPORT } from '../../../static/site/scene/ink-material-support.js';
import { INK_ROLL_RADIAL_REACH, INK_ROLL_AXIAL_REACH } from '../../../static/site/scene/ink-material-config.js';
import { PRECIPITATION,PLUMES,PLUME_CAP_GAIN,plumeLength,plumeWidth,plumeBend,plumeRingDepth,plumeRollClock,smooth } from '../../../static/site/scene/ink-tank.js';

const desktop=prepareInkMaterial(1440/900,false),phone=prepareInkMaterial(390/844,true);
const near=(a,b,e,message='')=>assert.ok(Math.abs(a-b)<=e,`${message}: ${a} != ${b} (±${e})`);
const groups=plan=>{
  const drops=PRECIPITATION.map(()=>[]),owners=Array.from({length:32},()=>[]);
  for(let i=0;i<plan.meta.count;i++){const k=16*i;drops[plan.meta.nodeData[k+3]].push(i);owners[plan.meta.nodeData[k+2]].push(i);}
  return {drops,owners};
};

test('collection joins source and arrival with a monotonic C2 clock',()=>{
  near(materialGather(0),0,0);near(materialGather(1),1,0);
  near(materialGather(.5),.5,1e-14);
  let last=0;for(let i=0;i<=1000;i++){const g=materialGather(i/1000);assert.ok(g>=last-1e-12);last=g;}
  const h=1e-4;
  for(const edge of [0,1]){
    const sign=edge===0?1:-1,a=materialGather(edge),b=materialGather(edge+sign*h),c=materialGather(edge+2*sign*h);
    assert.ok(Math.abs((b-a)/h)<1e-5);assert.ok(Math.abs((a-2*b+c)/(h*h))<.1);
  }
});

test('landscape phones retain all source representations and use actual atlas resolution',()=>{
  assert.ok(HEAD_KERNEL_SUPPORT>=3+Math.hypot(...HEAD_KERNEL_SHEARS),'the conservative kernel bound encloses every inverse unit-Jacobian shear');
  let meta;const stop={};
  try{prepareInkMaterial(1.6,true,packet=>{if(packet.meta){meta=packet.meta;throw stop;}},{},{headCells:14});}
  catch(error){if(error!==stop)throw error;}
  assert.ok(meta);assert.equal(meta.count,4096);assert.equal(meta.headCells,14);
  near(meta.headSampling,.4375,0);
  for(let drop=0;drop<128;drop++){
    assert.ok(meta.sourceCounts[drop]>=28);assert.ok(meta.headCounts[drop]>0);assert.ok(meta.sheetCounts[drop]>=4);
    near(meta.sheetFractions[drop],MATERIAL.sheetPigmentFraction,1e-7);
  }
  for(let cells=8;cells<=24;cells+=2)for(const mobile of [false,true]){
    const contraction=2*HEAD_KERNEL_SUPPORT*headKernelSampling(mobile,cells)/(cells*HEAD_FRAME_EDGE)*(Math.max(...HEAD_KERNEL_AXES)/Math.min(...HEAD_KERNEL_AXES));
    assert.ok(contraction<.94,'rotating support and its sampling floor remain a contractive map on capped hardware');
  }
});

test('all 128 finite drops retain pigment, a plume, and a matching body lineage',()=>{
  for(const plan of [desktop,phone]){
    const {meta}=plan,n=meta.nodeData,{drops,owners}=groups(plan);
    assert.equal(meta.count,meta.mobile?4096:8192);
    for(let d=0;d<drops.length;d++){
      assert.ok(drops[d].length>=(meta.mobile?28:40),`source ${d} needs a real plume`);
      const mass=drops[d].reduce((a,i)=>a+n[16*i],0);
      near(mass,meta.sourceMass[d],meta.sourceMass[d]*1e-6,`drop ${d} mass`);
      for(const i of drops[d]){
        const k=16*i;assert.equal(n[k+1],PRECIPITATION[d].white);
        for(const link of [n[k+14]<0?-n[k+14]-1:n[k+14],n[k+15]]){
          assert.ok(Number.isInteger(link)&&link>=0&&link<meta.count);assert.equal(n[16*link+3],d);
        }
        assert.ok(n[k+9]-.16>=n[k+8]+.125-1e-6,'each drop establishes a plume before gathering');
      }
    }
    for(let owner=0;owner<32;owner++){
      const mass=owners[owner].reduce((a,i)=>a+n[16*i],0);
      near(mass,meta.targetMass[owner],meta.targetMass[owner]*1e-6,`body ${owner} mass`);
      for(const i of owners[owner])assert.equal(n[16*i+1],Number(!meta.sites[owner].piece.black));
    }
  }
});

test('sixteen downward plumes retain thick moving tips, connected wakes and individual satellite impacts',()=>{
  for(const plan of [desktop,phone]){
    const {drops}=groups(plan),{nodeData}=plan.meta;
    for(const plume of PLUMES){
      const members=PRECIPITATION.filter(d=>d.plume===plume.id);
      const heads=drops[plume.id].filter(i=>nodeData[16*i+14]===i&&nodeData[16*i+15]===i);
      const average=(ids,p,axis)=>ids.reduce((sum,i)=>sum+sampleInkMaterial(plan,p,i)[axis],0)/ids.length;
      const headAt=p=>average(heads,p,1);
      assert.ok(headAt(.58)>headAt(.42)+.038,'the lead descends during immersion');
      assert.ok(headAt(.65)>headAt(.58)+.010,'the lead keeps sinking as its wakes roll');
      const points=members.filter(d=>d.hit<.59).flatMap(d=>drops[d.id].map(i=>sampleInkMaterial(plan,.59,i)));
      const lo=[0,1,2].map(c=>Math.min(...points.map(p=>p[c]))),hi=[0,1,2].map(c=>Math.max(...points.map(p=>p[c])));
      const width=Math.max((hi[0]-lo[0])*Math.max(1,plan.meta.aspect),hi[2]-lo[2]),height=hi[1]-lo[1];
      assert.ok(width>.065&&height>1.75*width&&height>.31,`plume ${plume.id}: height ${height}, width ${width}`);
      for(const d of members){
        const head=drops[d.id].filter(i=>nodeData[16*i+14]===i&&nodeData[16*i+15]===i);
        const atBirth=sampleInkMaterial(plan,d.hit,head[0]);
        assert.ok(Math.hypot(atBirth[0]-d.x,atBirth[1],atBirth[2]-d.z)<.0006);
        if(!d.lead){
          const tip=average(head,d.hit+.10,1);
          assert.ok(tip>.015&&tip<.7*plumeLength(plume,d.hit+.10),'ordinary drops swell and roll down the existing wake');
        }
      }
    }
  }
});

test('a shed shaft curl hangs in midwater while its head plunges past',()=>{
  for(const plan of [desktop,phone]){
    const {drops}=groups(plan),nodes=plan.meta.nodeData;
    for(const plume of PLUMES){
      const sheets=drops[plume.id].filter(id=>nodes[16*id+14]<0);
      const margin=sheets.filter(id=>nodes[16*id+13]===1);
      const depth=P=>margin.reduce((sum,id)=>sum+sampleInkMaterial(plan,P,id)[1],0)/margin.length;
      const start=.46,end=.58,length=plumeLength(plume,start);
      const ratio=(depth(end)-depth(start))/(plumeLength(plume,end)-length);
      assert.ok(depth(start)>.23*length&&depth(start)<.56*length,'the loose margin belongs to the middle of the shaft');
      assert.ok(ratio>.08&&ratio<.42,'the curl drifts with the surrounding water as the dense nose passes');
      const ys=sheets.map(id=>sampleInkMaterial(plan,start,id)[1]);
      assert.ok(Math.max(...ys)-Math.min(...ys)<4*plumeWidth(plume),'each shedding site remains a local pocket');
    }
  }
});

test('the advancing head changes bearing and the supplied shaft follows its earlier bends',()=>{
  for(const plan of [desktop,phone]){
    const {drops}=groups(plan),{nodeData,aspect}=plan.meta;
    for(const plume of PLUMES){
      const width=plumeWidth(plume),cap=PLUME_CAP_GAIN*width;
      const cores=PRECIPITATION.filter(d=>d.plume===plume.id).flatMap(d=>drops[d.id])
        .filter(id=>nodeData[16*id+14]===id&&nodeData[16*id+15]===id);
      function center(P,y,sigma){
        let x=0,z=0,total=0;
        for(const id of cores){
          const drop=PRECIPITATION[nodeData[16*id+3]];
          if(P<drop.hit+(drop.lead?0:.10))continue;
          const p=sampleInkMaterial(plan,P,id),w=Math.exp(-.5*((p[1]-y)/sigma)**2);
          x+=w*p[0];z+=w*p[2];total+=w;
        }
        return [x*Math.max(1,aspect)/total,z/total];
      }
      let left=0,right=0,low=Infinity,high=-Infinity,near=-Infinity,far=Infinity;
      for(let i=0;i<=60;i++){
        const P=.25+.425*i/60,y=.006+plumeRingDepth(plumeLength(plume,P),cap);
        const [x,z]=center(P,y,.44*width);
        low=Math.min(low,x);high=Math.max(high,x);near=Math.max(near,z);far=Math.min(far,z);
        left=Math.max(left,high-x);right=Math.max(right,x-low);
        if(i>=5&&i<=15&&i%3===0){
          const [sx,sz]=center(.55,y,.5*width);
          assert.ok(Math.hypot(x-sx,z-sz)<.72*width,'the newer core occupies the earlier head channel');
        }
      }
      const lateral=high-low,depth=near-far;
      assert.ok(Math.hypot(lateral,depth)>width,'each nose steers away from the vertical axis');
      if(plume.id===0)assert.ok(Math.min(left,right)>1.55*width,'the near charcoal makes a full lateral switchback');
      if(plume.id===1)assert.ok(depth>1.1*lateral,'the near ivory takes its strongest bend into the tank');
    }
  }
});

test('two distinct dye folds dive, spread and rise behind the moving nose of all sixteen heads',()=>{
  for(const plan of [desktop,phone]){
    const {meta}=plan,n=meta.nodeData,clock=createInkMaterialClock(),frames=[];
    for(let i=0;i<=18*30;i++){
      const state=clock.sample(.572,i/30);
      if(i%3===0)frames.push({t:i/30,q:state.material,flow:state.flowSeconds});
    }
    for(const plume of PLUMES){
      const ids=[];
      for(let id=0;id<meta.count;id++){
        const drop=PRECIPITATION[n[16*id+3]];
        if(drop.plume===plume.id&&turningParcel(meta,id))ids.push(id);
      }
      const nose=frames.map(()=>-Infinity);
      const tracks=ids.map(id=>{
        const k=16*id;
        const values=frames.map((f,i)=>{
          const {local:[x,y,z]}=sampleTurningParcel(plan,f.q,id,f.flow);
          if(f.q>n[k+8]+.16)nose[i]=Math.max(nose[i],y);
          return {r:Math.hypot(x,z),y,z};
        });
        return {id,values};
      });
      const recognized=new Set();
      for(const {id,values} of tracks){
        const k=id*16,mark=(n[k+13]-1)*2*Math.PI;
        const toBand=c=>Math.abs(Math.atan2(Math.sin(mark-c),Math.cos(mark-c)));
        const band=toBand(0)<.50?0:toBand(-2.22)<.53?1:-1;
        if(band<0||recognized.has(band))continue;
        let count=0,duringDive=false;
        for(let i=5;i<values.length-14;i++){
          const f=values[i],t=frames[i];
          if(t.q<n[k+8]+.16||f.z<.05||f.y<.44||f.y<values[i-1].y||f.y<values[i+1].y)continue;
          const inlet=values.slice(Math.max(0,i-14),i).some(p=>p.y<f.y-.40&&p.r<f.r-.17);
          const rise=values.slice(i+1,i+15).some((p,j)=>p.r>f.r+.23&&f.y-p.y>.42
            &&(nose[i+j+1]-p.y)-(nose[i]-f.y)>.34);
          if(inlet&&rise){count++;duringDive||=t.t<10.5;}
        }
        if(count>=2&&duringDive)recognized.add(band);
      }
      assert.deepEqual([...recognized].sort(),[0,1],`plume ${plume.id}, phone ${meta.mobile}: both pigment bands return behind the translating contour`);
    }
  }
});

test('the returning lip carries an interior sheet of pigment through the open side of the head',()=>{
  for(const plan of [desktop,phone]){
    const {meta}=plan,n=meta.nodeData,{drops}=groups(plan);
    for(const plume of PLUMES){
      const lanes=new Set();
      for(const source of PRECIPITATION.filter(d=>d.plume===plume.id)){
        const inner=drops[source.id].filter(id=>turningParcel(meta,id)&&n[16*id+13]>=2);
        assert.ok(inner.some(id=>n[16*id]>0),'each splash funds the body of the returning sheet');
        for(const id of inner){
          const k=16*id,az=n[k+12]*2*Math.PI,mark=n[k+13]%1;
          lanes.add((mark>.24&&mark<.8?4:0)+(Math.cos(az)>0?2:0)+(Math.sin(az)>0?1:0));
        }
      }
      assert.equal(lanes.size,8,`plume ${plume.id} needs both faces of both turns on both sides of the jet`);
    }
  }
  // At this recorded clock the foreground charcoal lip climbs the right
  // shoulder. There was previously open water here for half a second even
  // though the axial throat and the outer-lip tracers both stayed occupied.
  const {meta}=desktop,n=meta.nodeData;
  const fills=groups(desktop).drops[0].filter(id=>n[16*id+13]>=2).some(id=>{
    const {local:[x,y,z]}=sampleTurningParcel(desktop,.31683,id,4.96667);
    return x>.23&&x<.58&&y>.21&&y<.64&&z>.25;
  });
  assert.ok(fills,'the near quadrant between the feed and the upturned lip must receive physical pigment');
});

test('the interior of each jet is supplied all the way from its inlet to the descending nose',()=>{
  for(const plan of [desktop,phone]){
    const {drops}=groups(plan),{nodeData:n,aspect}=plan.meta;
    for(const plume of PLUMES){
      const cores=PRECIPITATION.filter(d=>d.plume===plume.id).flatMap(d=>drops[d.id]).filter(i=>n[16*i+14]===i&&n[16*i+15]===i);
      for(const P of [.42,.54,.61]){
        const length=plumeLength(plume,P),width=plumeWidth(plume),parcels=[];
        let total=0;
        for(const id of cores){
          const k=id*16;
          if(n[k+8]>=P)continue;
          const [x,y,z]=sampleInkMaterial(plan,P,id),mass=n[k];total+=mass;
          const dx=(x-plume.x)*Math.max(1,aspect),dz=z-plume.z;
          parcels.push({dx,dz,y,mass,radius:Math.max(.018,1.4*n[k+7])});
        }
        // Measure around each slice's own center of pigment, following its
        // bend. A spline cutting through this depth contributes no volume.
        for(let j=0;j<8;j++){
          const depth=(j+.5)*length/8;
          const weights=parcels.map(p=>p.mass*Math.exp(-.5*((p.y-depth)/p.radius)**2));
          const overlap=weights.reduce((sum,w)=>sum+w,0);
          const centerX=parcels.reduce((sum,p,i)=>sum+weights[i]*p.dx,0)/overlap;
          const centerZ=parcels.reduce((sum,p,i)=>sum+weights[i]*p.dz,0)/overlap;
          const interior=parcels.reduce((sum,p,i)=>sum+(Math.hypot(p.dx-centerX,p.dz-centerZ)<width?weights[i]:0),0);
          assert.ok(interior/total>.024,`plume ${plume.id} requires a supplied interior in slice ${j} at ${P}`);
        }
      }
    }
  }
});

test('every droplet retains most of its pigment in the volumetric jet and a dilute shearing fringe',()=>{
  for(const plan of [desktop,phone]){
    const n=plan.meta.nodeData,{drops}=groups(plan);
    for(const drop of PRECIPITATION){
      const points=[],kernels=[];let mass=0;
      for(let i=0;i<plan.meta.count;i++)if(n[16*i+3]===drop.id&&n[16*i+14]===i&&n[16*i+15]===i){
        const p=sampleInkMaterial(plan,drop.hit+.10,i);p[0]*=Math.max(1,plan.meta.aspect);points.push(p);mass+=n[16*i];
        const az=2*Math.PI*n[16*i+12]+.18*Math.sin(.30+n[16*i+11]),roll=2*Math.PI*n[16*i+13]+.32+.45*Math.sin(2*az+n[16*i+11]);
        kernels.push({sigma:n[16*i+7],az,roll,weight:n[16*i]});
        assert.ok(n[16*i+7]>.002&&n[16*i+7]<.03,'head radius is a bounded volume-kernel sigma');
      }
      assert.equal(points.length,plan.meta.headCounts[drop.id]);assert.ok(points.length>=(plan.meta.mobile?9:16));
      near(mass/plan.meta.sourceMass[drop.id],plan.meta.headFractions[drop.id],1e-6);
      near(plan.meta.sheetFractions[drop.id],MATERIAL.sheetPigmentFraction,1e-6,'the thin curl carries its reserved pigment');
      const sheetOwners=new Set(drops[drop.id].filter(i=>n[16*i+14]<0).map(i=>n[16*i+2]));
      for(const owner of sheetOwners)assert.ok(drops[drop.id].some(i=>n[16*i+2]===owner&&n[16*i+14]===i&&n[16*i+15]===i),'membrane pigment has a dense receiver with the same source and destination');
      assert.ok(drops[drop.id].filter(i=>n[16*i+14]>=0&&(n[16*i+14]!==i||n[16*i+15]!==i)).length>=6,'each source retains connected neck samples');
      const volumeFraction=mass/plan.meta.sourceMass[drop.id];
      assert.ok(volumeFraction>.885&&volumeFraction<.95);
      const mean=[0,1,2].map(c=>points.reduce((sum,p,i)=>sum+p[c]*kernels[i].weight,0)/mass),C=Array.from({length:3},()=>new Array(3).fill(0));
      points.forEach((p,i)=>{for(let a=0;a<3;a++)for(let b=0;b<3;b++)C[a][b]+=kernels[i].weight/mass*(p[a]-mean[a])*(p[b]-mean[b]);});
      // The core is reconstructed from real 3D kernels. Include their
      // covariance as well as their centroids, especially for six-core phones.
      for(const {sigma,az,roll,weight} of kernels){
        const c=Math.cos(az),s=Math.sin(az),sin=Math.sin(roll),cos=1.15*Math.cos(roll),length=Math.hypot(sin,cos);
        const B=[-sin*c/length,cos/length,-sin*s/length],T=[-s,0,c],N=[B[1]*T[2],B[2]*T[0]-B[0]*T[2],-B[1]*T[0]];
        for(let a=0;a<3;a++)for(let b=0;b<3;b++)C[a][b]+=sigma*sigma*(HEAD_KERNEL_AXES[0]**2*N[a]*N[b]+HEAD_KERNEL_AXES[1]**2*B[a]*B[b]+HEAD_KERNEL_AXES[2]**2*T[a]*T[b])*weight/mass;
      }
      const det=C[0][0]*(C[1][1]*C[2][2]-C[1][2]**2)-C[0][1]*(C[0][1]*C[2][2]-C[1][2]*C[0][2])+C[0][2]*(C[0][1]*C[1][2]-C[1][1]*C[0][2]);
      // Normalize each axis separately: a deliberately tall cloud is not
      // isotropic, but still must fill a volume rather than a sheet/helix.
      assert.ok(det/(C[0][0]*C[1][1]*C[2][2])>.35,'head samples fill three dimensions, not a sheet or strand');
      const lo=[0,1,2].map(c=>Math.min(...points.map(p=>p[c]))),hi=[0,1,2].map(c=>Math.max(...points.map(p=>p[c])));
      const height=hi[1]-lo[1],width=Math.max(hi[0]-lo[0],hi[2]-lo[2]);
      const column=drops[drop.id].map(i=>sampleInkMaterial(plan,drop.hit+.10,i)[1]),columnHeight=Math.max(...column)-Math.min(...column);
      // The approved cap is a mixture of finite volume kernels. Centroid
      // spread alone shrinks spuriously when allocation changes their count;
      // extreme support tails overstate the visible cloud. Four mass-weighted
      // standard deviations measure its density-representative body instead.
      // Keep the separate >=2.7 whole-plume and full-rank covariance gates.
      const effectiveHeight=4*Math.sqrt(C[1][1]),effectiveWidth=4*Math.sqrt(Math.max(C[0][0],C[2][2]));
      assert.ok(effectiveHeight>.024&&effectiveHeight>.45*effectiveWidth&&effectiveHeight>.10*columnHeight,`source ${drop.id}: effective core ${effectiveHeight} × ${effectiveWidth}; centroid ${height} × ${width}, column ${columnHeight}`);
    }
  }
});

test('prepared local volumes contain the same rotating kernels throughout collection',()=>{
  for(const plan of [desktop,phone]){
    assert.equal(plan.meta.plumeCount,16);assert.equal(plan.meta.headFrameVersion,5);assert.equal(plan.headFrames.length,MATERIAL.keys*PLUMES.length*8);
    const n=plan.meta.nodeData,aspect=Math.max(1,plan.meta.aspect),heads=[];
    for(let id=0;id<plan.meta.count;id++)if(n[id*16+14]===id&&n[id*16+15]===id)heads.push(id);
    assert.equal(plan.meta.headCells,plan.meta.mobile?28:40);
    assert.equal(plan.meta.headSampling,headKernelSampling(plan.meta.mobile,plan.meta.headCells));
    for(let key=0;key<MATERIAL.keys;key++)for(const drop of PLUMES){
      const offset=(key*PLUMES.length+drop.id)*8,frame=plan.headFrames.slice(offset,offset+8);
      assert.ok(frame.every(Number.isFinite));assert.equal(frame[3],drop.white);assert.ok(frame[7]>=0&&frame[7]<=1,'source phase is a finite transported material coordinate');
      for(let axis=4;axis<7;axis++)assert.ok(frame[axis]>=.0119);
    }
    for(let key=0;key<MATERIAL.keys;key++)for(const id of heads){
      const k=id*16,P=plan.meta.times[key],age=Math.max(0,P-n[k+8]),b=Math.max(0,Math.min(1,age/.006)),born=b*b*(3-2*b),a=Math.max(0,Math.min(1,(P-n[k+9])/(n[k+10]-n[k+9]))),attached=a*a*a*(10+a*(-15+6*a));
      if(born*(1-attached)<1.01e-4)continue;
      const plume=PRECIPITATION[n[k+3]].plume,offset=(key*PLUMES.length+plume)*8,f=plan.headFrames.subarray(offset,offset+8),p=sampleInkMaterial(plan,P,id);
      const alpha=2*Math.PI*n[k+12]+.18*Math.sin(age*3+n[k+11]),theta=2*Math.PI*n[k+13]+age*3.2+.45*Math.sin(2*alpha+n[k+11]),c=Math.cos(alpha),s=Math.sin(alpha),u=-Math.sin(theta),v=1.15*Math.cos(theta),L=Math.hypot(u,v),B=[u*c/L,v/L,u*s/L],T=[-s,0,c],N=[B[1]*T[2],B[2]*T[0]-B[0]*T[2],-B[1]*T[0]];
      const axes=[0,1,2].map(i=>Math.sqrt((HEAD_KERNEL_AXES[0]*N[i])**2+(HEAD_KERNEL_AXES[1]*B[i])**2+(HEAD_KERNEL_AXES[2]*T[i])**2)),growth=Math.max(0,Math.min(1,age/.075)),ease=growth**3*(10+growth*(-15+6*growth));
      const base=n[k+7]*(.18+.82*ease)*(1-.45*attached),sampling=plan.meta.headSampling*Math.max(...axes.map((axis,i)=>2*f[4+i]*(i===0?aspect:1)/(plan.meta.headCells*axis))),safe=Math.cbrt((1+TILE_RESERVE)*plan.meta.peakCoreMass[plume]*born/(20000*15.74961*HEAD_KERNEL_AXES.reduce((a,b)=>a*b,1)*Math.min(1,plan.meta.aspect))),sigma=Math.max(base,sampling,safe);
      const source=PLUMES[plume],rise=materialEase((P-source.hit)/.075);
      const cap=Math.max(.012,PLUME_CAP_GAIN*plumeWidth(source)*rise);
      const surge=cap*smooth(.012,.075,plumeLength(source,P))*(1-smooth(.66,.78,P));
      const edge=Math.max(...axes.map((axis,i)=>{
        const excursion=(i===1?INK_ROLL_AXIAL_REACH:INK_ROLL_RADIAL_REACH)*surge;
        return (Math.abs(p[i]-f[i])+(excursion+HEAD_KERNEL_SUPPORT*sigma*axis)/(i===0?aspect:1))/f[i+4];
      }));
      assert.ok(edge<HEAD_SHARE_EDGE,`active core ${id} at key ${key} stays fully volumetric: edge ${edge}`);
    }
  }
});

test('pigment accounting closes throughout flight, free flow, and collection',()=>{
  for(const plan of [desktop,phone])for(let k=0;k<MATERIAL.keys;k++)for(let white=0;white<2;white++){
    const offset=k*6+white*3,mass=plan.massBook[offset]+plan.massBook[offset+1]+plan.massBook[offset+2];
    near(mass,plan.meta.colorMass[white],plan.meta.colorMass[white]*2e-12,`key ${k}, pigment ${white}`);
    for(let c=0;c<3;c++)assert.ok(plan.massBook[offset+c]>=0);
  }
});

test('each plume supplies two matching pieces and four alternating board squares without creating pigment',()=>{
  for(const {meta,tileBook,massBook} of [desktop,phone]){
    for(const plume of PLUMES){
      const receivers=meta.sites.filter(s=>s.plume===plume.id);
      assert.equal(receivers.length,2);
      assert.ok(receivers.every(s=>s.piece.file===plume.file&&s.piece.black===!plume.white));
      assert.equal(new Set(receivers.map(s=>s.piece.rank)).size,2);
      const squares=Array.from(meta.tilePlume).flatMap((p,i)=>p===plume.id?[i]:[]);
      assert.equal(squares.length,4);
      assert.ok(squares.every(i=>i%8===plume.file&&((plume.file+(i>>3))%2===0)===!!plume.white));
      const owners=new Set();
      for(const square of squares){
        const id=meta.tileDonors[square],k=16*id,n=meta.nodeData;
        owners.add(n[k+2]);
        assert.equal(PRECIPITATION[n[k+3]].plume,plume.id);
        assert.equal(n[k+1],plume.white);
        assert.equal(n[k+14],id);assert.equal(n[k+15],id,'the inlet samples a dense core');
        assert.ok(n[k+10]>TILE_SCHEDULES[square].release+.077,'the donor retains free pigment until the inlet closes');
      }
      assert.equal(owners.size,2,'both piece collectors supply branches in their own frame');
      near(squares.reduce((m,i)=>m+meta.tileMass[i],0),meta.plumeTileMass[plume.id],1e-15);
      const intake=PRECIPITATION.filter(d=>d.plume===plume.id).reduce((m,d)=>m+meta.tileSourceMass[d.id],0);
      near(intake,meta.plumeTileMass[plume.id],1e-15);
    }
    for(let key=0;key<MATERIAL.keys;key++)for(let white=0;white<2;white++){
      const phases=tileBook.slice(8*key+4*white,8*key+4*white+4);
      assert.ok(phases.every(m=>m>=-1e-15&&Number.isFinite(m)));
      near(phases.reduce((a,b)=>a+b,0),TILE_RESERVE*meta.colorMass[white],1e-15);
      near(phases.reduce((a,b)=>a+b,0)+massBook.slice(key*6+3*white,key*6+3*white+3).reduce((a,b)=>a+b,0),meta.totalPigmentMass[white],1e-15);
      if(key===MATERIAL.keys-1)near(phases[3],TILE_RESERVE*meta.colorMass[white],1e-15);
    }
  }
});

test('each shared volume transports the viscosity of its free pigment',()=>{
  for(const plan of [desktop,phone]){
    const n=plan.meta.nodeData;
    for(let key=0;key<MATERIAL.keys;key++){
      const P=plan.meta.times[key],mass=new Float64Array(PLUMES.length),phaseMoment=new Float64Array(PLUMES.length);
      for(let id=0;id<plan.meta.count;id++){
        const k=id*16;if(n[k+14]!==id||n[k+15]!==id)continue;
        const age=Math.max(0,P-n[k+8]),b=Math.max(0,Math.min(1,age/.006)),born=b*b*(3-2*b),attached=materialEase((P-n[k+9])/(n[k+10]-n[k+9])),free=n[k]*born*(1-attached),phase=sampleInkMaterial(plan,P,id)[3];
        const plume=PRECIPITATION[n[k+3]].plume;mass[plume]+=free;phaseMoment[plume]+=free*phase;
      }
      for(const drop of PLUMES){
        const expected=mass[drop.id]>1e-20?phaseMoment[drop.id]/mass[drop.id]:P<=drop.hit?0:1;
        near(plan.headFrames[(key*PLUMES.length+drop.id)*8+7],expected,3e-5,`source ${drop.id} phase at key ${key}`);
      }
    }
  }
});

test('all 32 bodies grow by actual collected mass and finish before their flight',()=>{
  for(const plan of [desktop,phone]){
    const {owners}=groups(plan),n=plan.meta.nodeData;
    for(let owner=0;owner<32;owner++){
      const site=plan.meta.sites[owner],ids=owners[owner],total=ids.reduce((sum,id)=>sum+n[16*id],0);
      const early=ids.reduce((sum,id)=>sum+(n[16*id+8]<=.50?n[16*id]:0),0)/total;
      assert.ok(early>=1/3-1e-6,'every receiver has substantial early pigment, not a token tail');
      const at=P=>ids.reduce((sum,id)=>{const k=16*id;return sum+n[k]*materialEase((P-n[k+9])/(n[k+10]-n[k+9]));},0)/total;
      const when=fraction=>{let lo=.5,hi=1.04;for(let iteration=0;iteration<40;iteration++){const mid=(lo+hi)*.5;if(at(mid)<fraction)lo=mid;else hi=mid;}return (lo+hi)*.5;};
      assert.ok(when(.995)-when(.005)>=.14,'actual .5–99.5% collected mass grows for at least .14 progress');
      assert.ok(site.formEnd-site.formStart>=.14&&site.formEnd<=1.04);
      assert.ok(site.depart>site.formEnd&&site.land<=1.132);
      let previous=0;
      for(let k=0;k<MATERIAL.keys;k++){
        const mass=plan.ledger[k*32+owner];assert.ok(mass>=previous-1e-7);previous=mass;
        near(materialGrowth(plan.meta,plan.meta.times[k],owner),mass,3e-6);
      }
      near(previous,1,1e-7);near(materialGrowth(plan.meta,1.04,owner),1,1e-7);
      for(const i of owners[owner]){
        assert.ok(n[16*i+10]<site.depart);
        const p=sampleInkMaterial(plan,MATERIAL.end,i),target=figureToTank(site,plan.meta.aspect,Array.from(n.slice(16*i+4,16*i+7)));
        for(let c=0;c<3;c++)near(p[c],target[c],1.3e-5,'same matter occupies final anatomy');
      }
    }
  }
});

test('piece flights overlap the assembling board and arrive in succession',()=>{
  for(const plan of [desktop,phone]){
    const {sites}=plan.meta,departures=sites.map(s=>s.depart),landings=sites.map(s=>s.land);
    assert.ok(Math.min(...departures)<1);
    assert.ok(Math.max(...departures)-Math.min(...departures)>.055);
    assert.ok(Math.max(...landings)-Math.min(...landings)>.045);
    assert.ok(sites.every(s=>s.land-s.depart>.085));
  }
});

test('each incoming body spans its foot and upper section while parcels still travel through it',()=>{
  for(const plan of [desktop,phone]){
    const {nodeData:n,sites,aspect}=plan.meta;
    for(const [owner,ids] of groups(plan).owners.entries()){
      const site=sites[owner],height=TALL[TYPES[site.piece.type]];
      let foot=0,crest=0,traveling=0,total=0;
      for(const id of ids){
        const k=id*16,pin=sampleInkMaterial(plan,n[k+9],id);
        const entry=tankToFigure(site,aspect,pin),h=entry[1]/height+.5;
        const distance=Math.hypot(...entry.map((x,j)=>x-n[k+4+j]));
        total+=n[k];
        if(h<.20)foot+=n[k];
        if(h>.64)crest+=n[k];
        if(distance>.16*height)traveling+=n[k];
      }
      assert.ok(foot>.04*total&&crest>.0004*total,`body ${owner} has simultaneous ink at foot and crest`);
      assert.ok(traveling>.035*total,`body ${owner} has substantial pigment still moving through the silhouette`);
    }
  }
});

test('the foreground knight retains incoming jaw pigment after its chest has gained weight',()=>{
  for(const plan of [desktop,phone]){
    const n=plan.meta.nodeData,ids=groups(plan).owners[0];
    assert.equal(TYPES[plan.meta.sites[0].piece.type],'N');
    const region=predicate=>ids.filter(id=>predicate(n[16*id+4],n[16*id+5]/TALL.N+.5));
    const chest=region((x,h)=>x<.1&&h>.25&&h<.54),jaw=region((x,h)=>x>.23&&h>.5);
    const fraction=(group,P)=>group.reduce((sum,id)=>{
      const k=16*id;return sum+n[k]*materialEase((P-n[k+9])/(n[k+10]-n[k+9]));
    },0)/group.reduce((sum,id)=>sum+n[16*id],0);
    for(const P of [.86,.875,.89]){
      const heavy=fraction(chest,P),light=fraction(jaw,P);
      assert.ok(heavy>light+.12&&heavy<1&&light>0,'both regions gain actual parcel mass at different rates');
    }
  }
});

test('attached material stays inside its reconstruction atlas and final anatomy',()=>{
  for(const plan of [desktop,phone]){
    const n=plan.meta.nodeData;let outside=0,total=0;
    for(let i=0;i<plan.meta.count;i++){
      const k=16*i,site=plan.meta.sites[n[k+2]],height=TALL[TYPES[site.piece.type]],extent=[1.5,Math.max(1.4,height*1.4),1.5].map(x=>x*BODY_KERNEL_EXTENT_SCALE);
      for(const t of [n[k+9]+.0001,.5*(n[k+9]+n[k+10]),n[k+10]]){
        const local=tankToFigure(site,plan.meta.aspect,sampleInkMaterial(plan,t,i));
        for(let c=0;c<3;c++)assert.ok(Math.abs(local[c])<extent[c]*.5-.03,`body ${n[k+2]} parcel ${i} stays within its local cache`);
      }
      if(materialAnatomyField(site.piece.type,n[k+4],n[k+5]+height*.5,n[k+6],true)>0)outside+=n[k];total+=n[k];
    }
    assert.ok(outside/total<.002,'coarse anatomy lookup differs from the board field by less than 0.2% sampled mass');
  }
});

test('packed joins remain continuous and reverse/direct seeks reproduce identical matter',()=>{
  for(const plan of [desktop,phone]){
    const H=plan.meta.mobile?844:900;
    for(let id=0;id<plan.meta.count;id+=47){
      for(let k=1;k<MATERIAL.keys-1;k+=3){
        const t=plan.meta.times[k],before=sampleInkMaterial(plan,t-1e-7,id),after=sampleInkMaterial(plan,t+1e-7,id);
        assert.ok(Math.hypot(...before.slice(0,3).map((v,c)=>v-after[c]))*H<.05,'no visible join jump');
      }
      const visits=[.72,.81,.95,.99,.38,1.12,.81,.72,.95];
      const states=visits.map(P=>sampleInkMaterial(plan,P,id));
      assert.deepEqual(states[0],states[7]);assert.deepEqual(states[1],states[6]);assert.deepEqual(states[2],states[8]);
    }
  }
});

test('production diagnostics bound trajectory error, projection residual, and preparation memory',()=>{
  for(const plan of [desktop,phone]){
    const d=plan.diagnostics,H=plan.meta.mobile?844:900;
    assert.equal(d.positionClips,0);assert.equal(d.tangentClips,0);
    assert.ok(d.maxQuantizationError<1.3e-5);
    assert.ok(d.maxHermiteError*H<.5,`max midpoint error ${d.maxHermiteError*H} CSS px`);
    assert.ok(d.p99HermiteError*H<.5);
    assert.ok(d.hermiteProbeCount>50000);
    assert.ok(d.guideDivergenceBefore>0&&d.guideDivergenceAfter<.7*d.guideDivergenceBefore);
    assert.ok(d.cpuPeakBytes<(plan.meta.mobile?32:64)*1024*1024);
    assert.ok(Array.from(plan.meta.nodeData).every(Number.isFinite));
  }
});

test('a repeated worker preparation produces exactly the same packed material',()=>{
  const again=prepareInkMaterial(390/844,true);
  assert.deepEqual(again.meta.nodeData,phone.meta.nodeData);
  assert.deepEqual(again.ledger,phone.ledger);assert.deepEqual(again.massBook,phone.massBook);
  for(let k=0;k<MATERIAL.keys;k++)assert.deepEqual(again.records[k],phone.records[k]);
});
