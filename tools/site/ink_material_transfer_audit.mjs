// Measure the actual spatial supports on each side of membrane attachment.
// The frozen prepared plans let planner geometry continue changing while this
// evidence remains tied to the exact captured source hashes.
import {intakeFrame} from '../../static/site/scene/ink-material-sampling.js';
import fs from 'node:fs';
import {loadAuditPlans} from './ink_material_fixture.mjs';
import {sampleInkMaterial,materialEase,figureToTank,tankToFigure} from '../../static/site/scene/ink-material-plan.js';
import {membraneProfile,membraneCellIntegral} from '../../static/site/scene/ink-material-membrane.js';
import {projectTank,tankCamera} from '../../static/site/scene/ink-tank.js';
import {TALL,TYPES} from '../../static/site/scene/staunton.js';
import {membraneTransferPackets,membraneBodyAcceptance} from '../../static/site/scene/ink-material-transfer.js';
import {BODY_KERNEL_EXTENT_SCALE} from '../../static/site/scene/ink-material-support.js';

const snapshot=loadAuditPlans(process.argv[2]);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t;
const stages=[.1,.5,.9];
const inverse=a=>{let lo=0,hi=1;for(let i=0;i<40;i++){const m=(lo+hi)/2;if(materialEase(m)<a)lo=m;else hi=m;}return(lo+hi)/2;};
const fractions=stages.map(inverse);
function gauss(count){
  const points=[];
  for(let i=1;i<=count;i++){
    let z=Math.cos(Math.PI*(i-.25)/(count+.5)),derivative;
    for(let j=0;j<20;j++){
      let a=1,b=0;for(let k=1;k<=count;k++){const c=b;b=a;a=((2*k-1)*z*b-(k-1)*c)/k;}
      derivative=count*(z*a-b)/(z*z-1);const next=z-a/derivative;if(Math.abs(next-z)<1e-14){z=next;break;}z=next;
    }
    points.push({x:(z+1)/2,w:1/((1-z*z)*derivative*derivative)});
  }
  return points;
}
const quadrature=gauss(8),fine=gauss(16);
const cubic=(a,b,c,d,t)=>[0,1,2].map(i=>.5*(2*b[i]+(-a[i]+c[i])*t+(2*a[i]-5*b[i]+4*c[i]-d[i])*t*t+(-a[i]+3*b[i]-3*c[i]+d[i])*t*t*t));
function statistics(values,key){
  const sorted=values.slice().sort((a,b)=>a[key]-b[key]),total=sorted.reduce((s,v)=>s+v.mass,0);
  const weighted=q=>{let sum=0;for(const row of sorted){sum+=row.mass;if(sum>=q*total)return row[key];}return sorted.at(-1)?.[key]??0;};
  return{median:sorted[Math.floor(sorted.length/2)]?.[key]??0,p90:sorted[Math.floor(sorted.length*.9)]?.[key]??0,maximum:sorted.at(-1)?.[key]??0,massWeightedMean:total?sorted.reduce((s,v)=>s+v.mass*v[key],0)/total:0,massWeightedP90:weighted(.9)};
}
const results=[];
for(const {label,W,H,plan}of snapshot.plans){
  const m=plan.meta,n=m.nodeData,cells=m.mobile?20:24,divisions=m.mobile?2:4,records=[],convergence=[];
  for(let id=0;id<m.count;id++){
    const k=id*16;if(n[k+14]>=0)continue;
    const uid=-n[k+14]-1,vid=n[k+15],step=[n[uid*16+12]-n[k+12],n[vid*16+13]-n[k+13]],dims=step.map(x=>Math.round(1/Math.abs(x))+1),own=[Math.round(n[k+12]*(dims[0]-1)),Math.round(n[k+13]*(dims[1]-1))],base=id-own[1]*dims[0]-own[0];
    const span=[own[0]>=dims[0]-2?.5:1,own[1]>=dims[1]-2?.5:1],sign=step.map(Math.sign),owner=n[k+2],height=TALL[TYPES[m.sites[owner].piece.type]],extent=[1.5,Math.max(1.4,height*1.4),1.5].map(x=>x*BODY_KERNEL_EXTENT_SCALE);
    for(let stage=0;stage<stages.length;stage++){
      const P=lerp(n[k+9],n[k+10],fractions[stage]),camera=tankCamera(P),points=Array.from({length:dims[0]*dims[1]},(_,j)=>sampleInkMaterial(plan,P,base+j).slice(0,3));
      const site=intakeFrame(m.sites[owner],P),node=points[id-base],nodeLocal=tankToFigure(site,m.aspect,node);
      const project=p=>{const q=projectTank(...p,camera,m.aspect);return[q[0]*W,q[1]*H];},nodePixel=project(node);
      const at=nodeLocal.map((p,c)=>(p/extent[c]+.5)*cells-.5),lower=at.map(Math.floor);
      // Cubic deposit covers four voxel centres; linear reconstruction adds
      // one cell on either side. This is the finite, nonzero kernel support.
      const supportLo=lower.map((x,c)=>((x-1.5)/cells-.5)*extent[c]),supportHi=lower.map((x,c)=>((x+3.5)/cells-.5)*extent[c]);
      function surface(u,v){
        const coordinate=[own[0]+sign[0]*span[0]*u,own[1]+sign[1]*span[1]*v],lo=coordinate.map(Math.floor),f=coordinate.map((x,c)=>x-lo[c]),rows=[];
        for(let y=0;y<4;y++){
          const p=[];for(let x=0;x<4;x++){const col=clamp(lo[0]+x-1,0,dims[0]-1),row=clamp(lo[1]+y-1,0,dims[1]-1);p.push(points[row*dims[0]+col]);}
          rows.push(cubic(...p,f[0]));
        }
        return cubic(...rows,f[1]);
      }
      const vertices=Array.from({length:(divisions+1)**2},(_,i)=>surface((i%(divisions+1))/divisions,Math.floor(i/(divisions+1))/divisions));
      function tessellated(u,v){
        const x=Math.min(divisions-1,Math.floor(u*divisions)),y=Math.min(divisions-1,Math.floor(v*divisions)),fx=u*divisions-x,fy=v*divisions-y;
        const p00=vertices[y*(divisions+1)+x],p10=vertices[y*(divisions+1)+x+1],p01=vertices[(y+1)*(divisions+1)+x],p11=vertices[(y+1)*(divisions+1)+x+1];
        return fx+fy<=1?p00.map((p,c)=>p+(p10[c]-p)*fx+(p01[c]-p)*fy):p11.map((p,c)=>p+(p01[c]-p)*(1-fx)+(p10[c]-p)*(1-fy));
      }
      function integrate(rule){
        let total=0,x=0,y=0,xx=0,yy=0,outside=0,outsideFigureSphere=0,maxLocalRadius=0;
        for(const U of rule)for(const V of rule){
          const u=(own[0]+sign[0]*span[0]*U.x)/(dims[0]-1),v=(own[1]+sign[1]*span[1]*V.x)/(dims[1]-1),w=U.w*V.w*membraneProfile(u,v),p=tessellated(U.x,V.x),screen=project(p),local=tankToFigure(site,m.aspect,p);
          const localRadius=Math.hypot(...local);maxLocalRadius=Math.max(maxLocalRadius,localRadius);if(localRadius>.85)outsideFigureSphere+=w;
          total+=w;x+=w*screen[0];y+=w*screen[1];xx+=w*screen[0]**2;yy+=w*screen[1]**2;
          if(local.some((value,c)=>value<supportLo[c]||value>supportHi[c]))outside+=w;
        }
        const center=[x/total,y/total],rms=Math.sqrt(Math.max(0,(xx+yy)/total-center[0]**2-center[1]**2));
        return{center,rms,outside:outside/total,outsideFigureSphere:outsideFigureSphere/total,maxLocalRadius,total};
      }
      const cell=integrate(quadrature),bodyVariance=[0,0],e=1e-4;
      const packets=membraneTransferPackets(points,dims,own,stages[stage]),pull=materialEase(stages[stage]);
      const projected=packets.map(p=>({...p,pixel:project(p.position)}));
      const packetCentroid=[0,1].map(c=>projected.reduce((sum,p)=>sum+p.weight*p.pixel[c],0));
      const packetRms=Math.sqrt(projected.reduce((sum,p)=>sum+p.weight*((p.pixel[0]-packetCentroid[0])**2+(p.pixel[1]-packetCentroid[1])**2),0));
      let idealMass=0,idealX=0,idealY=0,idealXX=0,idealYY=0;
      for(const U of quadrature)for(const V of quadrature){
        const u=(own[0]+sign[0]*span[0]*U.x)/(dims[0]-1),v=(own[1]+sign[1]*span[1]*V.x)/(dims[1]-1),w=U.w*V.w*membraneProfile(u,v);
        const at=tessellated(U.x,V.x).map((value,c)=>lerp(value,node[c],pull)),screen=project(at);
        idealMass+=w;idealX+=w*screen[0];idealY+=w*screen[1];idealXX+=w*screen[0]**2;idealYY+=w*screen[1]**2;
      }
      const idealCentroid=[idealX/idealMass,idealY/idealMass],idealRms=Math.sqrt(Math.max(0,(idealXX+idealYY)/idealMass-idealCentroid[0]**2-idealCentroid[1]**2));
      const acceptedWeight=packets.reduce((sum,p)=>sum+p.weight*membraneBodyAcceptance(tankToFigure(site,m.aspect,p.position),extent,cells),0),attachmentBias=stages[stage]*(1-acceptedWeight);
      const packetMassOutsideAtlas=packets.reduce((sum,p)=>sum+(tankToFigure(site,m.aspect,p.position).some((v,c)=>Math.abs(v)>extent[c]/2)?p.weight:0),0);
      for(let axis=0;axis<3;axis++){
        const a=nodeLocal.slice(),b=nodeLocal.slice();a[axis]-=e;b[axis]+=e;
        const A=project(figureToTank(site,m.aspect,a)),B=project(figureToTank(site,m.aspect,b)),variance=.5*(extent[axis]/cells)**2;
        for(let c=0;c<2;c++)bodyVariance[c]+=variance*((B[c]-A[c])/(2*e))**2;
      }
      const nodeBias=Math.hypot(cell.center[0]-nodePixel[0],cell.center[1]-nodePixel[1]),bodyRms=Math.sqrt(bodyVariance[0]+bodyVariance[1]);
      const uv0=[own[0]/(dims[0]-1),own[1]/(dims[1]-1)],uv1=uv0.map((x,c)=>x+sign[c]*span[c]/(dims[c]-1));
      const uvArea=span[0]*span[1]/((dims[0]-1)*(dims[1]-1)),integral=membraneCellIntegral(uv0[0],uv1[0],uv0[1],uv1[1]);
      const packetCentersOutsideMarchSphere=packets.reduce((sum,p)=>sum+(Math.hypot(...tankToFigure(site,m.aspect,p.position))>.85?p.weight:0),0);
      const row={cellMassOutsideFigureSphere:cell.outsideFigureSphere,maxCellLocalRadius:cell.maxLocalRadius,packetCentersOutsideMarchSphere,acceptedWeight,attachmentBias,packetCentroid,idealCentroid,packetCentroidErrorCss:Math.hypot(packetCentroid[0]-idealCentroid[0],packetCentroid[1]-idealCentroid[1]),packetRms,idealRms,packetRmsErrorCss:Math.abs(packetRms-idealRms),packetMassOutsideAtlas,id,owner,slot:site.slot,source:n[k+3],type:TYPES[site.piece.type],P,attachment:stages[stage],mass:n[k],nodePixel,cellCentroid:cell.center,centroidOffsetCss:nodeBias,cellRmsCss:cell.rms,bodyRmsCss:bodyRms,rmsRatio:cell.rms/bodyRms,freeMassOutsideBodyKernel:cell.outside,integralRelativeError:Math.abs(cell.total*uvArea-integral)/integral};records.push(row);
      if(id%79===0){const refined=integrate(fine);convergence.push({id,attachment:stages[stage],centroidDifferenceCss:Math.hypot(refined.center[0]-cell.center[0],refined.center[1]-cell.center[1]),rmsDifferenceCss:Math.abs(refined.rms-cell.rms),outsideDifference:Math.abs(refined.outside-cell.outside)});}
    }
  }
  const summarize=rows=>({cellMassOutsideFigureSphere:statistics(rows,'cellMassOutsideFigureSphere'),maxCellLocalRadius:statistics(rows,'maxCellLocalRadius'),packetCentersOutsideMarchSphere:statistics(rows,'packetCentersOutsideMarchSphere'),attachmentBias:statistics(rows,'attachmentBias'),packetCentroidErrorCss:statistics(rows,'packetCentroidErrorCss'),packetRmsErrorCss:statistics(rows,'packetRmsErrorCss'),packetMassOutsideAtlas:statistics(rows,'packetMassOutsideAtlas'),parcels:rows.length,mass:rows.reduce((s,v)=>s+v.mass,0),centroidOffsetCss:statistics(rows,'centroidOffsetCss'),freeMassOutsideBodyKernel:statistics(rows,'freeMassOutsideBodyKernel'),rmsRatio:statistics(rows,'rmsRatio'),massAboveHalfPixel:rows.filter(r=>r.centroidOffsetCss>.5).reduce((s,r)=>s+r.mass,0)/rows.reduce((s,r)=>s+r.mass,0)});
  const byStage=stages.map(a=>({attachment:a,...summarize(records.filter(r=>r.attachment===a))})),byOwner=Array.from({length:32},(_,owner)=>({owner,slot:m.sites[owner].slot,...summarize(records.filter(r=>r.owner===owner))}));
  results.push({label,W,H,sheetMassFraction:records.filter(r=>r.attachment===.1).reduce((s,r)=>s+r.mass,0)/Array.from(m.colorMass).reduce((a,b)=>a+b,0),bodyCells:cells,sheetTessellation:divisions,byStage,byOwner,worst:records.slice().sort((a,b)=>b.centroidOffsetCss-a.centroidOffsetCss).slice(0,20),convergence,records});
  console.log(JSON.stringify({label,byStage,maxQuadratureCentroidChange:Math.max(...convergence.map(x=>x.centroidDifferenceCss)),maxIntegralRelativeError:Math.max(...records.map(r=>r.integralRelativeError))}));
}
const output=process.argv[3]||'scene-shots/ink-material/membrane-v2/spatial-transfer-quadrature.json';
fs.mkdirSync(new URL('.',new URL(output,'file://'+process.cwd()+'/')),{recursive:true});
fs.writeFileSync(output,JSON.stringify({snapshotHashes:snapshot.hashes,method:'Four profile-adapted Gaussian packets versus profile-weighted8x8 quadrature of actual tessellated cells; both undergo the same C2 collapse toward the true parcel node. First moment is exact for continuous bicubic coordinates, not necessarily their triangle approximation or perspective projection. Packet RMS measures the four centre covariance before convolution by receiving B-spline kernels. Out-of-atlas mass is reported explicitly. Actual frozen Hermite trajectories at each parcel’s10/50/90% quintic attachment. Same clamped Catmull-Rom controls and4x4 desktop/2x2 phone tessellation as the sheet shader. Profile-weighted8x8 Gaussian quadrature cancels the actual surface Jacobian; selected16x16 convergence checks. Body support is the finite cubic deposit plus trilinear reconstruction. Its local covariance is exactly0.5 voxel-width squared per axis; screen covariance uses the shared figure/tank projection Jacobian. All source and receiver pigment masses remain unchanged.',results},null,2)+'\n');
