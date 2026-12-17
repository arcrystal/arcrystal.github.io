import test from 'node:test';
import assert from 'node:assert/strict';
import {intakeFrame,materialPoses} from '../../../static/site/scene/ink-material-sampling.js';
import { MATERIAL,prepareInkMaterial,sampleInkMaterial,figureToTank,tankToFigure,materialGrowth,materialGather,materialEase } from '../../../static/site/scene/ink-material-plan.js';
import {turningParcel,sampleTurningParcel} from '../ink_roll_tracking.mjs';
import {createInkMaterialClock} from '../../../static/site/scene/ink-material-clock.js';
import { HOLD,holdFor,inkRaw } from '../../../static/site/lerp.js';
import { INK_ASSEMBLY, KNIGHT_SHOT, inkAssemblyBox, inkLens, inkScreenPoint } from '../../../static/site/scene/ink-assembly.js';
import {pocket} from '../../../static/site/scene/ink-field.js';
import {swimCamera,swimPoses} from '../../../static/site/scene/ink-swim.js';
import { TILE_RESERVE, TILE_SCHEDULES, tileFormation } from '../../../static/site/scene/ink-tiles-plan.js';
import { TALL,TYPES } from '../../../static/site/scene/staunton.js';
import { materialAnatomyField } from '../../../static/site/scene/ink-material-anatomy.js';
import { sculptureAngle, sculptureHand } from '../../../static/site/scene/ink-sculpture.js';
import { BODY_KERNEL_EXTENT_SCALE,headKernelSampling,HEAD_FRAME_EDGE,HEAD_SHARE_EDGE,HEAD_KERNEL_AXES,HEAD_KERNEL_SHEARS,HEAD_KERNEL_SUPPORT } from '../../../static/site/scene/ink-material-support.js';
import { INK_ROLL_RADIAL_REACH, INK_ROLL_AXIAL_REACH, materialApproachStart } from '../../../static/site/scene/ink-material-config.js';
import { CAMERA,PRECIPITATION,PLUMES,plumeCapRadius,plumeLength,plumeWidth,plumeBend,plumeRingDepth,plumeRollClock,mix,smooth } from '../../../static/site/scene/ink-tank.js';

const desktop=prepareInkMaterial(1440/900,false),phone=prepareInkMaterial(390/844,true);
const near=(a,b,e,message='')=>assert.ok(Math.abs(a-b)<=e,`${message}: ${a} != ${b} (±${e})`);
function projectedAt(meta,P){
  const H=meta.mobile?844:900,W=meta.aspect*H;
  const board=meta.mobile?[20,396,350,292]:[559,182,562,469];
  const poses=materialPoses(meta,P,W,H,inkAssemblyBox(P,W,H,board)),zoom=inkLens(P)[2];
  return swimPoses(poses,swimCamera(P,meta.aspect),W,H).map(p=>{
    const [x,y]=inkScreenPoint(P,W,H,p.x,p.y);
    return {...p,u:x/W,v:y/H,height:p.pixels*p.tall*zoom/H};
  });
}
const inView=p=>!p.hidden&&p.visibility>.5&&p.u>0&&p.u<1&&p.v>0&&p.v<1;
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

test('both branches of a plume bank independently and carry the piece while it forms',()=>{
  for(const {meta} of [desktop,phone]){
    const {sites,aspect}=meta;
    for(const plume of PLUMES){
      const branches=sites.filter(s=>s.plume===plume.id);
      assert.equal(branches.length,2);
      assert.notEqual(branches[0].wake.upper,branches[1].wake.upper);
      assert.equal(branches[0].wake.hand,-branches[1].wake.hand);
    }
    let curved=0;
    for(const s of sites){
      const a=intakeFrame(s,.69),dx=s.x-a.x,dy=s.y-a.y;
      let bow=0;
      for(let step=690;step<1000;step+=5){
        const p=intakeFrame(s,step/1000);
        bow=Math.max(bow,Math.abs(dx*(p.y-a.y)-dy*(p.x-a.x))/Math.hypot(dx,dy));
      }
      if(bow>.025)curved++;
      // The silhouette keeps orbiting while the stem and crown appear.
      // Opposite sides of the same plume must rotate in opposite senses.
      const forming=f=>intakeFrame(s,s.formStart+f*(s.formEnd-s.formStart));
      const stem=forming(.39),crown=forming(.72);
      const area=(stem.x-s.x)*(crown.y-s.y)-(crown.x-s.x)*(stem.y-s.y);
      assert.ok(area*s.wake.hand>0,'the sculpture follows its own turning fold');
      assert.ok(Math.hypot(stem.x-crown.x,stem.y-crown.y)>.02,'the figure continues to drift while it grows');
      const end=intakeFrame(s,s.depart-.0001);
      for(const k of ['x','y','z','turn'])near(end[k],s[k],1e-7,'continuous release into flight');
    }
    assert.ok(curved>=20,'most collectors leave the direct line to the board by at least 2.5% of the frame');
    const H=meta.mobile?844:900,W=aspect*H;
    for(const P of [.74,.78,.82,.845,.848]){
      const times=sites.map((s,i)=>P+.005*Math.sin(i));
      const poses=materialPoses(meta,P,W,H,[0,0,W,H],undefined,times);
      for(const [i,pose] of poses.entries()){
        const frame=intakeFrame(sites[i],times[i]);
        // Before launch there is only the original intake and the
        // three-dimensional pocket in which it gathers.
        const at=pocket(pose.slot,aspect),scale=at[3];
        near(pose.x,frame.x*W,1e-8);
        near(pose.y,frame.y*H,1e-8);
        near(pose.z,frame.z,1e-8);
        if(pose.field){
          near(pose.field.spread,0,1e-8);
          assert.deepEqual(pose.field.center,pose.field.origin);
        }
        if(P===.82){
          near(pose.field.unit,scale,1e-8);
          for(let j=0;j<3;j++)near(pose.field.center[j],at[j],.062,'the sculpture occupies its eddy');
        }
        near(pose.spin,frame.piece.spin+frame.turn,1e-8);
        near(pose.roll,.45*frame.turn,1e-8);
      }
    }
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
        const approach=materialApproachStart(n[k+8],n[k+9],n[k+13]>=1,meta.aspect);
        assert.ok(approach>=n[k+8]+.125-1e-6,'each drop establishes a plume before gathering');
        assert.ok(n[k+9]-approach>=.104-1e-6,'the youngest fold has at least eight keys to enter its receiver');
      }
    }
    for(let owner=0;owner<32;owner++){
      const mass=owners[owner].reduce((a,i)=>a+n[16*i],0);
      near(mass,meta.targetMass[owner],meta.targetMass[owner]*1e-6,`body ${owner} mass`);
      for(const i of owners[owner])assert.equal(n[16*i+1],Number(!meta.sites[owner].piece.black));
    }
  }
});

test('each splash starts at its inlet, plunges, then opens sideways as the descent slows',()=>{
  for(const plan of [desktop,phone]){
    const {drops}=groups(plan),{nodeData:n,aspect}=plan.meta;
    for(const plume of PLUMES){
      const members=PRECIPITATION.filter(d=>d.plume===plume.id);
      for(const d of members){
        const head=drops[d.id].find(i=>n[16*i+14]===i&&n[16*i+15]===i);
        const p=sampleInkMaterial(plan,d.hit,head);
        assert.ok(Math.hypot(p[0]-d.x,p[1],p[2]-d.z)<.0006);
      }
      const depth=t=>plumeLength(plume,plume.hit+t),radius=t=>plumeCapRadius(plume,plume.hit+t,aspect);
      assert.ok(depth(.14)-depth(.06)>2.5*(depth(.42)-depth(.34)));
      assert.ok(radius(.35)>1.5*radius(.09));
      const bend=plumeBend(plume,depth(.42));
      assert.ok(Math.hypot(...bend)<.23*depth(.42),'a gentle current carries the jet');
      const spread=t=>{
        const P=plume.hit+t,points=drops[plume.id].filter(id=>turningParcel(plan.meta,id)).map(id=>sampleInkMaterial(plan,P,id));
        const span=k=>Math.max(...points.map(p=>p[k]))-Math.min(...points.map(p=>p[k]));
        return Math.hypot(span(0)*Math.max(1,aspect),span(2));
      };
      assert.ok(spread(.34)>spread(.08)*1.8,'real pigment travels into the growing rim');
    }
  }
});

test('the frayed margin spreads beyond the inlet and leaves pigment above the nose',()=>{
  for(const plan of [desktop,phone]){
    const {drops}=groups(plan),{nodeData:n,aspect}=plan.meta;
    for(const plume of PLUMES){
      const P=plume.hit+.33;
      const margin=drops[plume.id].filter(id=>n[16*id+14]<0&&n[16*id+13]===1);
      const rim=plumeRingDepth(plumeLength(plume,P),plumeCapRadius(plume,P,aspect),plume,P);
      const [cx,cz]=plumeBend(plume,rim,false,P,aspect);
      const samples=margin.map(id=>sampleInkMaterial(plan,P,id));
      assert.ok(samples.some(([x,y,z])=>y<rim&&Math.hypot((x-plume.x)*Math.max(1,aspect)-cx,z-plume.z-cz)>1.6*plumeWidth(plume,aspect)));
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
          if(t.q<n[k+8]+.16||f.z<.03||f.y<.17||f.y<values[i-1].y||f.y<values[i+1].y)continue;
          const inlet=values.slice(Math.max(0,i-14),i).some(p=>p.y<f.y-.16&&p.r<f.r-.14);
          const rise=values.slice(i+1,i+15).some((p,j)=>p.r>f.r+.18&&f.y-p.y>.17
            &&(nose[i+j+1]-p.y)-(nose[i]-f.y)>.12);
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
});

test('the rolling pigment reaches well outside the narrow axial feed',()=>{
  for(const plan of [desktop,phone]){
    const {nodeData:n,aspect}=plan.meta,{drops}=groups(plan);
    for(const plume of PLUMES){
      const P=plume.hit+.33,ids=drops[plume.id].filter(i=>n[16*i+14]===i&&n[16*i+15]===i);
      let centralMass=0,outerMass=0;
      for(const id of ids){
        const [x,y,z]=sampleInkMaterial(plan,P,id),[cx,cz]=plumeBend(plume,y,false,P,aspect);
        const r=Math.hypot((x-plume.x)*Math.max(1,aspect)-cx,z-plume.z-cz);
        if(r<plumeWidth(plume,aspect))centralMass+=n[16*id];
        else outerMass+=n[16*id];
      }
      assert.ok(centralMass>0&&outerMass>.30*centralMass,'the cloud retains a feed and an expanding return');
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
      const source=PLUMES[plume];
      const cap=Math.max(.012,plumeCapRadius(source,P,plan.meta.aspect));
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
      const span=site.formEnd-site.formStart;
      assert.ok(when(.995)-when(.005)>=.71*span,'actual .5–99.5% growth occupies most of this wave');
      assert.ok(span>=.16&&site.formEnd<=1.04);
      assert.ok(site.depart>site.formEnd&&site.land<=1.132);
      let previous=0;
      for(let k=0;k<MATERIAL.keys;k++){
        const mass=plan.ledger[k*32+owner];assert.ok(mass>=previous-1e-7);previous=mass;
        near(materialGrowth(plan.meta,plan.meta.times[k],owner),mass,3e-6);
      }
      near(previous,1,1e-7);near(materialGrowth(plan.meta,1.04,owner),1,1e-7);
      for(const i of owners[owner]){
        assert.ok(n[16*i+10]<=site.formEnd+1e-7&&n[16*i+10]<site.depart);
        const p=sampleInkMaterial(plan,MATERIAL.end,i),target=figureToTank(site,plan.meta.aspect,Array.from(n.slice(16*i+4,16*i+7)));
        for(let c=0;c<3;c++)near(p[c],target[c],1.3e-5,'same matter occupies final anatomy');
      }
    }
  }
});

test('the descent stays liquid and each sculpture takes several seconds to collect',()=>{
  for(const {meta} of [desktop,phone]){
    const pin=meta.mobile?HOLD.pinTouch:HOLD.pin,hold=holdFor('ink',pin);
    const seconds=P=>inkRaw(P,pin)*(hold.pin*pin+hold.leadIn)/.6;
    const freeUntil=.675;
    const start=seconds(.69),roll=start-seconds(CAMERA.end);
    near(start,3,.03,'the knight begins gathering three seconds into the descent');
    assert.ok(roll>.17 && roll<.26,`uninterrupted underwater roll lasts ${roll}s`);
    for(const [id,site] of meta.sites.entries()){
      assert.equal(materialGrowth(meta,freeUntil,id),0);
      // Measure actual deposition, excluding the faint first and last wisps.
      const atMass=fraction=>{
        let a=site.formStart-.02,b=site.formEnd+.02;
        for(let i=0;i<24;i++){
          const mid=(a+b)*.5;
          if(materialGrowth(meta,mid,id)<fraction)a=mid;else b=mid;
        }
        return seconds(b);
      };
      const duration=atMass(.95)-atMass(.05);
      assert.ok(duration>(meta.mobile?1.85:2.65),`piece ${site.slot} sets in ${duration}s`);
    }
    assert.ok(TILE_SCHEDULES.every(tile=>tile.peel>=freeUntil));
  }
});

test('the knight leads several growing sculptures into view at different depths',()=>{
  for(const {meta} of [desktop,phone]){
    const order=meta.sites.toSorted((a,b)=>a.formStart-b.formStart);
    assert.equal(order[0].slot,1);
    assert.equal(order[0].formStart,.69);
    assert.ok(order[1].formStart>order[0].formStart);
    for(const [p,min] of [[.754,4],[.78,5],[KNIGHT_SHOT.out,7]]){
      const field=projectedAt(meta,p).filter(q=>inView(q)&&q.growth>.10);
      assert.ok(field.length>=min,`only ${field.length} growing pieces in view at ${p}`);
      assert.equal(new Set(field.map(q=>q.black)).size,2,'carbon and ivory both gather in the approach');
      const depths=field.map(q=>q.viewDepth);
      assert.ok(Math.max(...depths)>1.7*Math.min(...depths),'foreground and background separate');
      const knight=field.find(q=>q.slot===1);
      assert.ok(knight && field.some(q=>q.growth<knight.growth-.20),'the knight leads its neighbours');
    }
  }
});

test('the camera overtakes the b8 knight and finds it again on the turn',()=>{
  for(const {meta} of [desktop,phone]){
    const knight=P=>projectedAt(meta,P).find(p=>p.slot===1);
    const entry=knight(KNIGHT_SHOT.out),pass=knight(.821),wide=knight(KNIGHT_SHOT.wide);
    assert.ok(inView(entry)&&entry.height>.20&&entry.height<.40,'room for the surrounding cloud');
    assert.ok(inView(pass)&&pass.u<.25&&pass.height>1.6*entry.height,'the knight sweeps past the left edge');
    for(const P of [.825,.845,.87]){
      const behind=knight(P);
      assert.ok(behind.hidden&&behind.viewDepth<0,'the knight is physically behind the eye');
    }
    assert.ok(inView(wide)&&wide.height<entry.height*.5,'the turn reveals the knight in the distance');
  }
});

test('the bank meets progressively fuller sculptures still taking in pigment',()=>{
  // Use the real deposited mass at each encounter. The lens can skim a
  // crest with its centre off-screen, especially in a portrait crop.
  const passes=[
    [3,.830,.70,.80],[19,.834,.74,.82],[27,.837,.80,.86],[4,.840,.77,.86],
    [14,.845,.82,.90],[5,.851,.85,.93],[11,.857,.65,.74],[23,.861,.85,.90],
    [13,.865,.90,.96],[25,.871,.90,.96],
  ];
  for(const {meta} of [desktop,phone]){
    for(const [slot,p,low,high] of passes){
      const id=meta.sites.findIndex(s=>s.slot===slot),collected=t=>materialGrowth(meta,t,id);
      const enter=collected(p-.012),peak=collected(p),exit=collected(p+.030);
      assert.ok(peak>=low&&peak<=high,`slot ${slot} on the close pass ${peak}`);
      assert.ok(peak>enter+.025 && exit>peak+.02,`slot ${slot} keeps gathering through the pass`);
      if(slot===27)assert.ok(collected(.842)>peak+.02,'the queen keeps building as the eye passes her crown');
      if(slot===11){
        // d7 receives a late surge from the same plume as the black queen.
        assert.ok(exit>peak+.05&&exit<.85&&collected(meta.sites[id].formEnd)>.99);
      }else assert.ok(exit>=.90&&exit<=.995,`slot ${slot} on departure ${exit}`);

      let visible=false;
      for(let step=-6;step<=6&&!visible;step++){
        const q=projectedAt(meta,p+.0005*step)[id];
        visible=q.visibility>.5&&q.u>0&&q.u<1&&q.v>-.25*q.height&&q.v<1+.25*q.height
          &&q.height>.21&&q.growth>=low&&q.growth<=high;
      }
      assert.ok(visible,`slot ${slot} crosses the lens near ${p} at aspect ${meta.aspect}`);
    }
  }
});

test('the wide shot reveals all 32 sculptures at different depths and stages',()=>{
  for(const {meta} of [desktop,phone]){
    const wide=projectedAt(meta,KNIGHT_SHOT.wide);
    assert.equal(wide.filter(inView).length,32);
    assert.ok(wide.every(p=>p.height>.03&&p.height<.20&&Math.min(p.v,1-p.v)>.5*p.height),
      'the collection fits in the wide shot from crown to foot');
    const depths=wide.map(p=>p.viewDepth);
    assert.ok(Math.max(...depths)>2*Math.min(...depths),'foreground and distant pieces remain separate');
    assert.ok(wide.filter(p=>p.growth>.35).length>=24,'most sculptures have recognizable forms');
    assert.ok(wide.filter(p=>p.growth<.99).length>16,'most still have pigment to collect');
    for(const [P,minimum] of [[KNIGHT_SHOT.wide,10],[.90,10],[.918,10],[.924,8]]){
      const gathering=projectedAt(meta,P).filter(p=>inView(p)&&p.growth>.15&&p.growth<.90);
      assert.ok(gathering.length>=minimum,`visible gathering continues at ${P}`);
    }
  }
});

test('piece flights overlap the assembling board and arrive in succession',()=>{
  for(const {meta} of [desktop,phone]){
    const {sites}=meta;
    const handoff=KNIGHT_SHOT.wide;
    assert.ok(sites.filter(s=>s.formEnd>handoff).length>=20,'most plumes are still making their pieces');
    // Every moving receiver and its sheets are already on their way
    // as the camera banks. Nothing stops to wait for the wide shot.
    const before=projectedAt(meta,.875),wide=projectedAt(meta,handoff),after=projectedAt(meta,.9);
    for(const [id,s] of sites.entries()){
      const {launch,square}=INK_ASSEMBLY.pieces[s.slot];
      assert.ok(launch<s.depart&&s.land-launch>.08);
      assert.ok(before[id].flight>0 && before[id].flight<wide[id].flight);
      assert.ok(wide[id].flight>.12 && wide[id].flight<after[id].flight);
      assert.ok(TILE_SCHEDULES[square].depart<launch);
    }
    for(const tile of TILE_SCHEDULES){
      const at=p=>tileFormation(p,tile).flight;
      assert.ok(at(.875)>0&&at(.875)<at(handoff));
      assert.ok(at(handoff)>.06&&at(handoff)<at(.90));
    }
    // Check screen motion immediately across the turn. Follow the
    // slower bows in depth through the first few square landings.
    const landing=projectedAt(meta,.920);
    const crossings=wide.map((p,i)=>({
      rise:after[i].v-p.v,approach:p.viewDepth-landing[i].viewDepth,
      distance:Math.hypot(p.u-after[i].u,p.v-after[i].v),
    }));
    assert.ok(crossings.filter(a=>a.distance>.012).length>=24,'motion carries through the wide view');
    for(const direction of [-1,1]){
      assert.ok(crossings.filter(a=>direction*a.rise>.01).length>=6,'pieces rise and descend');
      assert.ok(crossings.filter(a=>direction*a.approach>.02).length>=6,'pieces approach and recede');
    }
  }
});

test('the two sides form in staggered order, measured by actual half-mass times',()=>{
  for(const plan of [desktop,phone]){
    const halfMass=plan.meta.sites.map((s,id)=>{
      let a=s.formStart,b=s.formEnd;
      for(let k=0;k<20;k++){
        const middle=(a+b)*.5;
        if(materialGrowth(plan.meta,middle,id)<.5)a=middle;else b=middle;
      }
      return {slot:s.slot,time:(a+b)*.5};
    }).sort((a,b)=>a.time-b.time);
    assert.equal(halfMass[0].slot,1,'the first recognizable silhouette is the b8 knight');
    // The eye is already moving toward b8 during deposition. Measure
    // the projected body rather than treating zoom as its apparent size.
    const knightAt=p=>projectedAt(plan.meta,p).find(q=>q.slot===1);
    const half=knightAt(halfMass[0].time),entry=knightAt(KNIGHT_SHOT.out);
    assert.ok(inView(half)&&Math.abs(half.u-.5)<.23&&Math.abs(half.v-.5)<.20);
    assert.ok(half.height>.15*Math.min(1,plan.meta.aspect),'the half-built knight is legible');
    assert.ok(entry.viewDepth<.72*half.viewDepth && entry.height>1.5*half.height,
      'the eye closes the distance as the knight takes shape');
    const passing=knightAt(.814);
    assert.ok(inView(passing)&&passing.growth>=.65&&passing.growth<=.78,'the knight is still forming at the bank');
    assert.ok(knightAt(.821).growth>passing.growth+.035 && knightAt(KNIGHT_SHOT.wide).growth>.99,
      'the chest keeps gathering as the camera overtakes the knight');
    assert.equal(halfMass.at(-1).slot,28,'the white king closes the sequence');
    assert.ok(halfMass.at(-1).time-halfMass[0].time>.13);
    for(let i=0;i<24;i++)assert.ok(halfMass[i+8].time-halfMass[i].time>.01,'no simultaneous rank');
  }
});

test('the two sides, piece types and interior squares interleave through independent arrivals',()=>{
  for(const {meta} of [desktop,phone]){
    const pieces=meta.sites;
    const first=pieces.toSorted((a,b)=>a.depart-b.depart)[0];
    assert.equal(first.slot,1,'the black b8 knight leads');
    const vacant=new Set();
    // The camera flight and assembly have different playback speeds.
    // Measure both the overall duration and every sliding quarter of
    // the set in seconds at the player's default scroll speed.
    const pin=meta.mobile?HOLD.pinTouch:HOLD.pin,hold=holdFor('ink',pin);
    const seconds=P=>inkRaw(P,pin)*(hold.pin*pin+hold.leadIn)/.6;
    const staggered=(items,key,span,quarter)=>{
      const times=items.map(s=>seconds(s[key])).sort((a,b)=>a-b);
      assert.equal(new Set(times).size,items.length);
      assert.ok(times.at(-1)-times[0]>span,`${key} events span more than ${span}s`);
      const step=items.length/4-1;
      for(let i=step;i<items.length;i++){
        assert.ok(times[i]-times[i-step]>quarter,`a quarter of the ${key} events clustered within ${quarter}s`);
      }
    };
    for(const key of ['formStart','formEnd','depart','land']){
      staggered(pieces,key,meta.mobile?1.65:2.75,meta.mobile?.19:.32);
      const order=pieces.toSorted((a,b)=>a[key]-b[key]);
      // A run of bishops and pawns opens the assembly. The next
      // departure brings a third distinct shape into the group.
      const count=key==='depart'?9:8;
      for(let i=0;i<=order.length-count;i++){
        const group=order.slice(i,i+count);
        assert.equal(new Set(group.map(p=>p.piece.black)).size,2);
        assert.ok(new Set(group.map(p=>p.piece.type)).size>=3);
      }
    }
    staggered(TILE_SCHEDULES,'release',meta.mobile?.80:1.30,meta.mobile?.12:.20);
    staggered(TILE_SCHEDULES,'depart',meta.mobile?1.8:2.95,meta.mobile?.19:.32);
    for(const key of ['contact','outline','dock']){
      staggered(TILE_SCHEDULES,key,meta.mobile?2:3.25,meta.mobile?.22:.36);
    }
    const [firstLanding,,thirdLanding]=pieces.map(p=>p.land).sort((a,b)=>a-b);
    const docked=TILE_SCHEDULES.filter(t=>t.dock<firstLanding);
    assert.ok(docked.filter(t=>!t.footing).length>=5,'an interior path is laid before the first foot lands');
    assert.ok(TILE_SCHEDULES.filter(t=>!t.footing&&t.dock<thirdLanding).length>=8,
      'interior squares keep arriving between the first pieces');
    assert.ok(docked.length<20,'most of the board still has to form');
    assert.ok(TILE_SCHEDULES.some(t=>t.contact>firstLanding+.08),'later cells spread between arrivals');
    let after=0;
    for(const p of pieces){
      const home=TILE_SCHEDULES[(8-p.piece.rank)*8+p.piece.file];
      assert.equal(home.slot,p.slot);
      assert.ok(home.depart<p.depart);
      assert.ok(home.dock-home.contact>=.019,'the corners have time to spread');
      const {inside}=INK_ASSEMBLY.pieces[p.slot];
      assert.ok(inside>=16&&inside<48);
      assert.equal(inside%8,p.piece.file);
      assert.equal(TILE_SCHEDULES[inside].slot,p.slot);
      if(TILE_SCHEDULES[inside].dock>home.dock)after++;
      assert.equal(vacant.has(inside),false);
      vacant.add(inside);
      assert.ok(home.dock<p.land&&p.land-home.dock<.02,'the supporting square lands a beat ahead of its piece');
    }
    assert.ok(after>=5 && after<=27,'interior squares can arrive on either side of the paired piece');
  }
});

test('the first fifth of a sculpture concentrates at the foot or the bend of a knight',()=>{
  for(const plan of [desktop,phone]){
    const {nodeData:n,sites}=plan.meta;
    for(const [owner,ids] of groups(plan).owners.entries()){
      const site=sites[owner],type=TYPES[site.piece.type];
      let a=site.formStart,b=site.formEnd;
      for(let j=0;j<20;j++){
        const t=(a+b)/2;
        if(materialGrowth(plan.meta,t,owner)<.2)a=t;else b=t;
      }
      // Use the actual parcel weights. Counting destinations alone
      // would give a thin exploratory thread the weight of a full fold.
      let mass=0,moment=0;
      for(const id of ids){
        const k=16*id,portion=n[k]*materialEase((b-n[k+9])/(n[k+10]-n[k+9]));
        mass+=portion;
        moment+=portion*(.5+n[k+5]/TALL[type]);
      }
      const height=moment/mass;
      assert.ok(type==='N'?height>.50:height<.36,`slot ${site.slot} first deposits at ${height}`);
    }
  }
});

test('at half mass the foot, waist and crown all have pigment and the knights lead with their heads',()=>{
  for(const {meta} of [desktop,phone]){
    const {nodeData:n,sites}=meta;
    for(const [owner,ids] of groups({meta}).owners.entries()){
      const site=sites[owner],height=TALL[TYPES[site.piece.type]];
      // Test half of the actual collected mass. The close passes are
      // deliberately asymmetric in the time available to each piece.
      let a=site.formStart,b=site.formEnd;
      for(let k=0;k<18;k++){
        const m=(a+b)*.5;
        if(materialGrowth(meta,m,owner)<.5)a=m;else b=m;
      }
      const half=(a+b)*.5;
      const filled=region=>{
        let mass=0,attached=0;
        for(const id of ids){
          const k=16*id;if(!region(n[k+5]/height+.5))continue;
          mass+=n[k];attached+=n[k]*materialEase((half-n[k+9])/(n[k+10]-n[k+9]));
        }
        return attached/mass;
      };
      const foot=filled(h=>h<.20),waist=filled(h=>h>=.20&&h<=.63),crown=filled(h=>h>.63);
      assert.ok(Math.min(foot,waist,crown)>.09,`body ${site.slot} at half mass: ${foot} ${waist} ${crown}`);
      if(TYPES[site.piece.type]==='N')assert.ok(crown>foot+.16,'head precedes the foot');
    }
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
        const entry=tankToFigure(intakeFrame(site,n[k+9]),aspect,pin),h=entry[1]/height+.5;
        const distance=Math.hypot(...entry.map((x,j)=>x-n[k+4+j]));
        total+=n[k];
        if(h<.20)foot+=n[k];
        if(h>.64)crest+=n[k];
        if(distance>.16*height)traveling+=n[k];
      }
      assert.ok(foot>.14*total&&crest>.01*total,`body ${owner} receives ink at both foot and crest`);
      assert.ok(traveling>.16*total,`body ${owner} has substantial pigment still moving through the silhouette`);
    }
  }
});

test('the foreground knight draws the jaw in moving ink ahead of its chest',()=>{
  for(const plan of [desktop,phone]){
    const n=plan.meta.nodeData,ids=groups(plan).owners[0];
    assert.equal(TYPES[plan.meta.sites[0].piece.type],'N');
    const region=predicate=>ids.filter(id=>predicate(n[16*id+4],n[16*id+5]/TALL.N+.5));
    const chest=region((x,h)=>x<.1&&h>.25&&h<.54),jaw=region((x,h)=>x>.23&&h>.5);
    const fraction=(group,P)=>group.reduce((sum,id)=>{
      const k=16*id;return sum+n[k]*materialEase((P-n[k+9])/(n[k+10]-n[k+9]));
    },0)/group.reduce((sum,id)=>sum+n[16*id],0);
    const {formStart,formEnd}=plan.meta.sites[0];
    for(const t of [.30,.35,.40]){
      const P=formStart+t*(formEnd-formStart);
      const head=fraction(jaw,P),body=fraction(chest,P);
      assert.ok(head>body+.20&&head<1&&body>.10,'the jaw leads while the chest is also visibly filling');
    }
  }
});

test('attached material stays inside its reconstruction atlas and final anatomy',()=>{
  for(const plan of [desktop,phone]){
    const n=plan.meta.nodeData;let outside=0,total=0;
    for(let i=0;i<plan.meta.count;i++){
      const k=16*i,site=plan.meta.sites[n[k+2]],height=TALL[TYPES[site.piece.type]],extent=[1.5,Math.max(1.4,height*1.4),1.5].map(x=>x*BODY_KERNEL_EXTENT_SCALE);
      for(const t of [n[k+9]+.0001,.5*(n[k+9]+n[k+10]),n[k+10]]){
        const local=tankToFigure(intakeFrame(site,t),plan.meta.aspect,sampleInkMaterial(plan,t,i));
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

test('ink collects along each spiral before it fills the sheltered side of the stem',()=>{
  for(const {meta} of [desktop,phone]){
    const n=meta.nodeData,hands=new Set();
    for(const [owner,ids] of groups({meta}).owners.entries()){
      const site=meta.sites[owner],tall=TALL[TYPES[site.piece.type]];
      hands.add(sculptureHand(site.seed));
      // Match opposite sectors at equal heights, below the branched crowns.
      // A parcel's quintic intake reaches half mass at the interval midpoint.
      const bands=Array.from({length:9},()=>[{mass:0,time:0},{mass:0,time:0}]);
      for(const id of ids){
        const k=16*id,h=n[k+5]/tall+.5;
        if(h>=.45)continue;
        const angle=sculptureAngle(site.seed,h);
        const side=n[k+4]*Math.cos(angle)+n[k+6]*Math.sin(angle);
        if(Math.abs(side)<.05)continue;
        const bank=bands[Math.floor(h*20)][Number(side>0)];
        bank.mass+=n[k];bank.time+=n[k]*(n[k+9]+n[k+10])*.5;
      }
      let lead=0;
      for(const [back,front] of bands){
        const mass=Math.min(front.mass,back.mass);
        if(mass>0)lead+=mass*(back.time/back.mass-front.time/front.mass);
      }
      assert.ok(lead>0,`piece ${site.slot} should curl into place`);
    }
    assert.equal(hands.size,2,'turns run in both directions');
  }
});
