import test from 'node:test';
import assert from 'node:assert/strict';
import { MATERIAL,prepareInkMaterial } from '../../../static/site/scene/ink-material-plan.js';
import { PRECIPITATION } from '../../../static/site/scene/ink-tank.js';
import { MEMBRANE_EDGE_U,MEMBRANE_EDGE_V,MEMBRANE_TOTAL_INTEGRAL,membraneProfile,membranePrimitive,membraneCellIntegral } from '../../../static/site/scene/ink-material-membrane.js';

// The metadata callback precedes trajectory integration. These checks inspect
// the actual packed contract without paying for another full simulation bake.
function metadata(aspect,mobile){
  const stop={};let result;
  try{prepareInkMaterial(aspect,mobile,packet=>{if(packet.meta){result=packet.meta;throw stop;}});}
  catch(error){if(error!==stop)throw error;}
  assert.ok(result,'planner emitted material metadata');return result;
}
const plans=[metadata(1440/900,false),metadata(390/844,true)];
const close=(a,b,relative,message)=>assert.ok(Math.abs(a-b)<=Math.max(1e-15,Math.abs(b)*relative),`${message}: ${a} != ${b}`);
const row=(meta,id)=>meta.nodeData.subarray(id*16,id*16+16);
const links=n=>[-n[14]-1,n[15]];

// Discover charts from their actual link graph, independently of the packed
// row-major indexing used by the vertex shader.
function chartComponents(meta){
  const adjacency=new Map();
  for(let id=0;id<meta.count;id++)if(row(meta,id)[14]<0)adjacency.set(id,new Set());
  for(const [id,neighbors]of adjacency)for(const other of links(row(meta,id))){
    assert.ok(Number.isInteger(other)&&other>=0&&other<meta.count,`valid sheet neighbor ${id} -> ${other}`);
    assert.ok(adjacency.has(other),'a membrane must not link to a head or ribbon');
    assert.notEqual(id,other,'terminal cells point backward, never to themselves');
    neighbors.add(other);adjacency.get(other).add(id);
  }
  const seen=new Set(),charts=[];
  for(const first of adjacency.keys())if(!seen.has(first)){
    const ids=[],queue=[first];seen.add(first);
    for(let i=0;i<queue.length;i++){
      const id=queue[i];ids.push(id);
      for(const other of adjacency.get(id))if(!seen.has(other)){seen.add(other);queue.push(other);}
    }
    const us=[...new Set(ids.map(id=>row(meta,id)[12]))].sort((a,b)=>a-b);
    const vs=[...new Set(ids.map(id=>row(meta,id)[13]))].sort((a,b)=>a-b);
    const cells=ids.map(id=>({id,n:row(meta,id),x:us.indexOf(row(meta,id)[12]),y:vs.indexOf(row(meta,id)[13])}));
    charts.push({ids,cells,us,vs,columns:us.length,rows:vs.length});
  }
  return charts;
}
const chartSets=plans.map(chartComponents);

test('packed membrane metadata is finite and partitions each source into disjoint representations',()=>{
  plans.forEach(meta=>{
    assert.ok(meta.nodeData.every(Number.isFinite));
    const counts=PRECIPITATION.map(()=>({sheet:0,head:0,ribbon:0,sheetMass:0,headMass:0}));
    for(let id=0;id<meta.count;id++){
      const n=row(meta,id),source=counts[n[3]];
      assert.ok(source&&Number.isInteger(n[3]));assert.ok(n[0]>0,'every parcel has real mass');
      const sheet=n[14]<0,head=n[14]===id&&n[15]===id;
      assert.equal(Number(sheet)+Number(head)+Number(!sheet&&!head),1);
      if(sheet){source.sheet++;source.sheetMass+=n[0];const baseDepth=n[7]/MATERIAL.sheetWaterDepth;assert.ok(baseDepth>=.0008-1e-9&&baseDepth<=.0014+1e-9,'characteristic entrained-water depth remains bounded');}
      else if(head){source.head++;source.headMass+=n[0];}
      else source.ribbon++;
    }
    counts.forEach((s,id)=>{
      assert.equal(s.sheet,meta.sheetCounts[id]);assert.equal(s.head,meta.headCounts[id]);
      assert.equal(s.sheet+s.head+s.ribbon,meta.sourceCounts[id]);
      assert.ok(s.sheet>=4&&s.head>0&&s.ribbon>0,'every drop retains a sheet, core and entrained neck');
      close(s.sheetMass/meta.sourceMass[id],meta.sheetFractions[id],2e-7,'sheet fraction');
      close(s.headMass/meta.sourceMass[id],meta.headFractions[id],2e-7,'core fraction');
    });
  });
});

test('every membrane chart is a complete same-lineage grid with reciprocal terminal links',()=>{
  plans.forEach((meta,p)=>chartSets[p].forEach(chart=>{
    const {columns,rows,cells,us,vs}=chart,first=cells[0].n,base=Math.min(...chart.ids);
    assert.ok(columns>=2&&rows>=2);assert.equal(cells.length,columns*rows);
    const occupied=new Set();
    cells.forEach(({id,n,x,y})=>{
      const at=x+columns*y;assert.ok(!occupied.has(at));occupied.add(at);
      assert.equal(id,base+at,'contiguous row-major cache contract');
      for(const field of [1,2,3])assert.equal(n[field],first[field],'chart shares pigment, receiving body and source');
      close(n[12],x/(columns-1),2e-7,'chart u');close(n[13],y/(rows-1),2e-7,'chart v');
      const [u,v]=links(n),U=row(meta,u),V=row(meta,v);
      assert.equal(u,base+y*columns+(x===columns-1?x-1:x+1));
      assert.equal(v,base+(y===rows-1?y-1:y+1)*columns+x);
      assert.equal(U[13],n[13]);assert.equal(V[12],n[12]);
      if(x===columns-1)assert.equal(links(U)[0],id,'terminal u points back to its preceding node');
      if(y===rows-1)assert.equal(links(V)[1],id,'terminal v points back to its preceding node');
    });
    assert.equal(us[0],0);assert.equal(us.at(-1),1);assert.equal(vs[0],0);assert.equal(vs.at(-1),1);
  }));
});

function ownedRect(meta,chart,cell){
  const [uid,vid]=links(cell.n),u=row(meta,uid),v=row(meta,vid);
  const ux=chart.us.indexOf(u[12]),vy=chart.vs.indexOf(v[13]);
  const spanU=u[12]<cell.n[12]||links(u)[0]===cell.id?.5:1;
  const spanV=v[13]<cell.n[13]||links(v)[1]===cell.id?.5:1;
  const endX=cell.x+Math.sign(ux-cell.x)*spanU,endY=cell.y+Math.sign(vy-cell.y)*spanV;
  return {loX:Math.min(cell.x,endX),hiX:Math.max(cell.x,endX),loY:Math.min(cell.y,endY),hiY:Math.max(cell.y,endY),area:spanU*spanV};
}

test('owned half-cells tile every chart exactly with no interior overlap or lost boundary mass',()=>{
  plans.forEach((meta,p)=>chartSets[p].forEach(chart=>{
    const rectangles=chart.cells.map(cell=>ownedRect(meta,chart,cell));
    assert.equal(rectangles.reduce((sum,r)=>sum+r.area,0),(chart.columns-1)*(chart.rows-1));
    for(let i=0;i<rectangles.length;i++){
      const a=rectangles[i];assert.ok(a.area>0);assert.ok(a.loX>=0&&a.hiX<=chart.columns-1&&a.loY>=0&&a.hiY<=chart.rows-1);
      for(let j=i+1;j<rectangles.length;j++){
        const b=rectangles[j],overlapX=Math.max(0,Math.min(a.hiX,b.hiX)-Math.max(a.loX,b.loX)),overlapY=Math.max(0,Math.min(a.hiY,b.hiY)-Math.max(a.loY,b.loY));
        assert.equal(overlapX*overlapY,0,'owned parameter interiors must be disjoint');
      }
    }
  }));
});

test('every chart allocates fixed pigment by the exact concentration integral of its owned cells',()=>{
  plans.forEach((meta,p)=>chartSets[p].forEach(chart=>{
    const mass=chart.cells.reduce((sum,c)=>sum+c.n[0],0);let totalIntegral=0;
    chart.cells.forEach(cell=>{
      const r=ownedRect(meta,chart,cell),u=chart.columns-1,v=chart.rows-1;
      const integral=membraneCellIntegral(r.loX/u,r.hiX/u,r.loY/v,r.hiY/v);totalIntegral+=integral;
      assert.ok(integral>0,'even the outermost finite cell owns real pigment');
      close(cell.n[0]/integral,mass/MEMBRANE_TOTAL_INTEGRAL,2e-7,'constant chart mass per concentration integral');
    });
    close(totalIntegral,MEMBRANE_TOTAL_INTEGRAL,1e-7,'whole chart concentration integral');
  }));
});

// Numerical quadrature samples the profile directly; it never calls the
// production antiderivative. Splitting at all known transition boundaries
// keeps the integration error much smaller than packed-Float32 tolerances.
function integrate(fn,a,b,breaks=[]){
  if(a>b)[a,b]=[b,a];
  const ends=[a,...breaks.filter(x=>x>a&&x<b),b].sort((x,y)=>x-y);let result=0;
  for(let j=1;j<ends.length;j++){
    const lo=ends[j-1],hi=ends[j],steps=256,h=(hi-lo)/steps;let sum=fn(lo)+fn(hi);
    for(let i=1;i<steps;i++)sum+=(i%2?4:2)*fn(lo+i*h);
    result+=sum*h/3;
  }
  return result;
}

test('analytic membrane integrals agree with independent profile quadrature',()=>{
  const uBreaks=[0,MEMBRANE_EDGE_U,1-MEMBRANE_EDGE_U,1],vBreaks=[0,MEMBRANE_EDGE_V,1-MEMBRANE_EDGE_V,1];
  const boxes=[[0,1,0,1],[0,.03,0,.04],[.03,.18,.04,.14],[.12,.88,.09,.91],[.83,1,.91,1],[1,.65,1,.75],[-.2,1.2,-.1,1.1],[.43,.47,.2,.6]];
  for(const [u0,u1,v0,v1]of boxes){
    const numerical=integrate(u=>integrate(v=>membraneProfile(u,v),v0,v1,vBreaks),u0,u1,uBreaks);
    close(membraneCellIntegral(u0,u1,v0,v1),numerical,2e-8,'two-dimensional cell integral');
  }
  for(const [b,profile]of [[MEMBRANE_EDGE_U,x=>membraneProfile(x,.5)],[MEMBRANE_EDGE_V,x=>membraneProfile(.5,x)]]){
    for(const x of [-.1,0,b*.4,b,.5,1-b,1-b*.3,1,1.1]){
      const numerical=integrate(profile,0,Math.max(0,x),[b,1-b,1]);
      close(membranePrimitive(x,b),numerical,2e-8,'one-dimensional primitive');
    }
  }
  const fullChart=integrate(u=>integrate(v=>membraneProfile(u,v),0,1,vBreaks),0,1,uBreaks);
  close(MEMBRANE_TOTAL_INTEGRAL,fullChart,2e-8,'declared total integral');
});

test('concentration has a continuous zero perimeter with vanishing first and second slopes',()=>{
  for(const t of [0,.01,.14,.5,.86,.99,1]){
    for(const value of [membraneProfile(0,t),membraneProfile(1,t),membraneProfile(t,0),membraneProfile(t,1),membraneProfile(-.01,t),membraneProfile(t,1.01)])assert.equal(value,0);
  }
  for(const [b,profile]of [[MEMBRANE_EDGE_U,x=>membraneProfile(x,.5)],[MEMBRANE_EDGE_V,x=>membraneProfile(.5,x)]])for(const side of [0,1]){
    const h=b*1e-4,inward=side===0?1:-1;
    const f1=profile(side+inward*h),f2=profile(side+inward*2*h),half=profile(side+inward*h*.5);
    assert.ok(f1>0&&f2>f1,'the interior contains pigment next to the boundary');
    assert.ok(half/(h*.5)<.26*f1/h,'first derivative tends quadratically to zero under refinement');
    assert.ok(Math.abs((f1-2*half)/((h*.5)**2))<.51*Math.abs((f2-2*f1)/(h*h)),'second derivative tends linearly to zero under refinement');
  }
  for(const u of [0,.02,.18,.4,.82,.98,1])for(const v of [0,.01,.14,.5,.86,.99,1]){
    const value=membraneProfile(u,v);assert.ok(Number.isFinite(value)&&value>=0&&value<=1);
    close(value,membraneProfile(1-u,1-v),2e-10,'symmetric physical edge concentration');
  }
});

test('chart mass allocation preserves every original source, body and color budget',()=>{
  plans.forEach(meta=>{
    const sources=new Float64Array(PRECIPITATION.length),bodies=new Float64Array(32),colors=new Float64Array(2);
    for(let id=0;id<meta.count;id++){
      const n=row(meta,id);sources[n[3]]+=n[0];bodies[n[2]]+=n[0];colors[n[1]]+=n[0];
      assert.equal(n[1],PRECIPITATION[n[3]].white);assert.equal(n[1],Number(!meta.sites[n[2]].piece.black));
    }
    sources.forEach((mass,id)=>close(mass,meta.sourceMass[id],2e-7,`source ${id}`));
    bodies.forEach((mass,id)=>close(mass,meta.targetMass[id],2e-7,`body ${id}`));
    colors.forEach((mass,id)=>close(mass,meta.colorMass[id],2e-7,`pigment ${id}`));
  });
});

test('sheet collection starts after complete birth and finishes before its body leaves',()=>{
  plans.forEach(meta=>{
    for(let id=0;id<meta.count;id++){
      const n=row(meta,id);if(n[14]>=0)continue;
      close(n[8],PRECIPITATION[n[3]].hit,2e-7,'same source impact');
      assert.ok(n[9]>n[8]+.125,'a sheet has a real plume lifetime before gathering');
      assert.ok(n[10]>n[9]);assert.ok(n[10]<meta.sites[n[2]].depart);
    }
  });
});
