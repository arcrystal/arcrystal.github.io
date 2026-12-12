// A single static mesh from the last lock on the canal to the glass of
// the archive. All dimensions share the surface camera's world space.
import { MOUTH, EXIT, SCREEN, DOCK, dock, boreY } from './afterimage-plan.js';
import { MOUNTAIN } from '../mountain-print.js';

const centre=boreY(EXIT);
const tau=2*Math.PI;
export const MATERIAL={gate:0,lining:1,rib:2,rock:3,habitat:4,steel:5,wire:6,halo:7,display:8};
export const STRIDE=8;

// Negative reveals first on the two wings. The only screen on the
// optical axis is the mountain that will later empty into the ink.
export const monitors=[
  // photograph, centre x/y, front z, width, toe-in
  [MOUNTAIN,0,0,SCREEN,8.7,0],
  [0,-6.78,1.59,184.8,4.18,.38], [2,6.78,1.59,184.8,4.18,-.38],
  [3,-6.71,-1.62,184.8,4.02,.38], [4,6.71,-1.62,184.8,4.02,-.38],
  [5,-10.54,.36,182.84,3.41,.61],[6,10.54,.36,182.84,3.41,-.61],
  [7,-3.68,4.65,186.23,3.86,.14], [8,3.68,4.65,186.23,3.86,-.14],
  [9,-2.41,-4.93,185.6,4.36,.16],[10,2.41,-4.93,185.6,4.36,-.16],
  [11,0,4.39,186.14,3.,0],
];

// The two outer screens move above and below the array on a phone.
// No horizontal scroll or off-screen prints. Both layouts use the same
// photo IDs and centres for rendering, pointer targets and the ink lift.
const upright=monitors.map(screen=>screen[0]===5?[5,0,7.96,185.55,5.06,0]:
  screen[0]===6?[6,0,-8.63,185.55,5.06,0]:screen);
const bank=tall=>tall?upright:monitors;

export function screenRects(width,height){
  const {tall,focal,x:offsetX,y:offsetY}=dock(width,height);
  const rects=[];
  for(const [id,x,y,z,w,yaw] of bank(tall)){
    const half=w*.5,dx=half*Math.cos(yaw),dz=half*Math.sin(yaw);
    const left=(x-dx)*focal/(z-dz-DOCK),right=(x+dx)*focal/(z+dz-DOCK);
    const scale=focal/(z-DOCK);
    rects[id]=[width*.5+height*(offsetX+left),height*(.5-offsetY-(y+.348*w)*scale),
      height*(right-left),height*.696*w*scale];
  }
  return rects;
}

export function vaultMesh(tall=false) {
  const {gate,lining,rib,rock,habitat,steel,wire,halo,display}=MATERIAL;
  let state=7491;
  const rnd=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  let data=new Float32Array(65536*STRIDE), n=0;
  function vertex(p,u,v,mat,k,j) {
    if(n===data.length){
      const larger=new Float32Array(2*n);
      larger.set(data);data=larger;
    }
    data[n++]=p[0];data[n++]=p[1];data[n++]=p[2];
    data[n++]=u;data[n++]=v;data[n++]=mat;data[n++]=k;data[n++]=j;
  }
  function quad(a,b,c,d,mat,k=0,j=0,u=1,v=1){
    vertex(a,0,0,mat,k,j); vertex(b,u,0,mat,k,j); vertex(c,u,v,mat,k,j);
    vertex(a,0,0,mat,k,j); vertex(c,u,v,mat,k,j); vertex(d,0,v,mat,k,j);
  }
  // Solids are specified at the centre of their front face.
  function block(x,y,z,w,h,d,mat,k=0,angle=0,slant=0){
    const co=Math.cos(angle),si=Math.sin(angle);
    const point=(s,t,l)=>{
      const a=s*w*.5+slant*t;
      return [x+a*co-l*si,y+h*.5*t,z+a*si+l*co];
    };
    const a=point(-1,-1,0), b=point(1,-1,0), c=point(1,1,0), e=point(-1,1,0);
    const A=point(-1,-1,d), B=point(1,-1,d), C=point(1,1,d), E=point(-1,1,d);
    if(mat===display)quad(a,b,c,e,mat,k,w);
    else quad(a,b,c,e,mat,k,0,w,h);
    const body=mat===display?steel:mat;
    quad(a,A,E,e,body,k,1,d,h);quad(b,B,C,c,body,k,1,d,h);
    quad(a,b,B,A,body,k,2,w,d);quad(e,c,C,E,body,k,2,w,d);
    quad(A,B,C,E,body,k,0,w,h);
  }
  // Strip suspended between two mounts. Width follows a fixed local
  // axis, so the strands keep their shape through the whole bank.
  function cable(at,steps,width,light,vertical=false){
    const edge=([x,y,z])=>[x+(vertical?width:0),y+(vertical?0:width),z];
    let p=at(0);
    for(let i=1;i<=steps;i++){
      const q=at(i/steps);
      quad(p,q,edge(q),edge(p),wire,light,i/steps);
      p=q;
    }
  }

  // The floodgate and eight descending bulkheads use the same elliptical
  // bore. An outer collar fills the rectangle right up to the lock walls.
  const round=(a,z,r)=>[r*4.98*Math.cos(a),boreY(z)+r*4.03*Math.sin(a),z];
  function ring(a,b,z,r,R,mat,k=0,j=0){
    quad(round(a,z,r),round(b,z,r),round(b,z,R),round(a,z,R),mat,k,j);
  }
  for(let i=0;i<32;i++){
    const a=tau*i/32,b=tau*(i+1)/32;
    ring(a,b,MOUTH,.99,3.5,gate,i);
    quad(round(a,MOUTH,1),round(b,MOUTH,1),round(b,EXIT,1),round(a,EXIT,1),lining,i,0,1,32);
    for(let j=0;j<=8;j++){
      const z=MOUTH+4*j-.07;
      ring(a,b,z,.883,1.025,rib,i,j);
      quad(round(a,z,.883),round(b,z,.883),round(b,z+.42,.883),round(a,z+.42,.883),rib,i,j+10);
    }
  }
  const tunnelEnd=n/STRIDE;
  // The halo is a broken assembly of nested metal sectors. A second,
  // deeper set of arcs is visible between the banks of monitors.
  function arc(a,r,z){return [Math.cos(a)*r,centre+Math.sin(a)*r,z];}
  for(let i=0;i<128;i++){
    const a=tau*i/128,b=tau*(i+1)/128;
    for(const [r,w,z,j] of [[8.5,1.7,189,0],[10.65,.36,188,1],[12.16,.19,190,2],[13.1,.84,192,3]]){
      if(j===3 && (i+3)%16<4)continue;
      quad(arc(a,r,z),arc(b,r,z),arc(b,r+w,z),arc(a,r+w,z),halo,i,j);
      quad(arc(a,r,z),arc(b,r,z),arc(b,r,z+1),arc(a,r,z+1),steel,i);
    }
  }
  for(const [id,x,y,z,w,angle] of bank(tall)){
    block(x,y+centre,z,w,w*.696,1.82,display,id,angle);
    block(x-.83*Math.sin(angle),y+centre,z+1.2,w*1.08,w*.74,1.91,steel,id,angle);
  }
  for(const sign of [-1,1]){
    // Cable bundles fall slack under the installation. The smaller
    // fibres are picked out by the pulse passing from each outer screen.
    for(let i=0;i<32;i++){
      const k=rnd(), j=rnd(), r=rnd();
      const x=sign*(2.2+7.9*k),z=187.44-2.5*k+3.*r;
      const above=i%3===0;
      cable(u=>[x+sign*(u*u*12.*j+Math.sin(u*5+r*3)*u*5.),
        centre+(above?1:-1)*(1.6+u*38),z+u*(r*15-4)],21,.04+.33*j*j,i%7===0?.54:0,true);
    }
    for(let i=0;i<23;i++){
      const y=centre+9*(rnd()-.5),d=4+10*rnd(),h=15*rnd(),z=187.8+4*rnd();
      cable(u=>[sign*(7+36*u),y+u*h-d*4*u*(1-u),z-27*u],26,.05+.38*rnd()**3,i%6===0?.88:.02);
    }
    // A stepped city rises from both sides of the gorge. Some districts
    // hang from the ceiling. Keep the channel open all the way to the gate.
    for(let i=0;i<96;i++){
      const row=i%4, col=Math.floor(i/4), j=rnd();
      const back=col>17;
      const z=120.7+col*4.57+2*rnd();
      const x=sign*(back?4+row*10:7.6+row*6.3+2.1*rnd()+5*Math.sin(.19*col));
      const hanging=i%7===0;
      const w=1.4+3.77*rnd(),d=1.8+2.5*j;
      const edge=(hanging?8:4.75)-j*18-3*row;
      const h=33+edge;
      const y=centre+(hanging?1:-1)*(33-h*.5);
      const top=y+(hanging?-1:1)*h*.5;
      const angle=-sign*(.08+.68*rnd());
      block(x,y,z,w,h,d,habitat,j,angle,(rnd()-.5)*2);
      block(x,top,z-.33,w*1.12,.36+.4*rnd(),d+.51,steel,j,angle);
      block(x,top,z+.32,w*.47,1.6+3*j,d*.81,habitat,1-j,angle);
      if(j>.49)block(x,top,z+.85,.16,10.3,.18,steel,1);
    }
    for(let i=0;i<16;i++){
      const z=123+rnd()*55, h=rnd()*6;
      cable(u=>[sign*(6.2+u*24),centre+9+h+7*u-(3+4*h)*u*(1-u),z+18*u],15,.08,.04);
    }
    // Near rails and fluorescent pylons briefly wipe the outskirts of
    // the frame just as the small service bore opens into the chasm.
    for(let i=0;i<4;i++){
      const x=sign*(6.13+2.17*i),z=122+i*12;
      block(x,centre,z,1.33,54,1.98,steel,i);
      for(let j=-1;j<=1;j++){
        block(x,centre+j*10,z-.21,1.81,1.04,2.45,habitat,.81);
        cable(u=>[x-.55,centre+j*10+.86+7.9*u,z-.05],1,.13,i%2?.39:1.,true);
      }
    }
  }
  // Closed triangulated rock shell with irregular basalt teeth. Reuse
  // the vertices at the edges of each patch to keep it watertight.
  let last;
  for(let i=0;i<=29;i++){
    const strip=[];
    for(let j=0;j<54;j++){
      const a=tau*j/54,k=rnd(),r=29+12*rnd()+3*Math.cos(.53*i+5*a);
      const p=[Math.cos(a)*r,centre+Math.sin(a)*r*.95,112+i*4.4+4*k];
      strip.push(p);
      if(Math.sin(a)>.47 && k>.37 && i>1){
        const size=1.5+3*rnd(),l=6+12*rnd();
        const tip=[p[0]*.9,Math.max(centre+10,p[1]-l),p[2]+3];
        const tail=(a)=>[p[0]+size*Math.cos(a),p[1]+3,p[2]+size*Math.sin(a)];
        for(let s=0;s<5;s++){
          const a=tail(tau*s/5), b=tail(tau*(s+1)/5);
          vertex(a,0,0,rock,k,1);vertex(b,1,0,rock,k,1);vertex(tip,.5,1,rock,k,1);
        }
      }
    }
    if(last)for(let j=0;j<54;j++){
      const k=(j+1)%54;
      quad(last[j],last[k],strip[k],strip[j],rock,rnd());
    }
    last=strip;
  }
  // Close, broken shelves cut across the light wells above the city.
  // Uneven hexagonal sections keep a readable outline from either bank.
  function spur(x,z,sign,h,r){
    const shift=rnd()*3,skew=3*(rnd()-.5);
    let above;
    for(let layer=0;layer<5;layer++){
      const f=layer*.25,size=r*[1.62,1.28,.87,.62,.105][layer];
      const ring=[];
      for(let j=0;j<7;j++){
        const a=tau*j/7+shift+.086*layer;
        const k=size*(.74+.48*rnd());
        const dy=centre+sign*(h+(1-f)*(40-h)+1.54*rnd());
        ring.push([x+skew*f+k*Math.cos(a),dy,z+k*Math.sin(a)+2*f]);
      }
      if(above)for(let j=0;j<7;j++){
        const i=(j+1)%7;
        quad(above[j],above[i],ring[i],ring[j],rock,rnd(),2);
      }
      above=ring;
    }
  }
  for(let i=0;i<37;i++){
    const row=i%3,x=(rnd()-.5)*36;
    const z=142+row*14+rnd()*6;
    const h=6+14*rnd()+Math.max(0.,7-Math.abs(x));
    spur(x,z,1,h,1.1+rnd()*4.13);
  }
  for(let i=0;i<21;i++){
    const x=(i%2?1:-1)*(7+11*rnd());
    spur(x,133+34*rnd(),-1,4+12*rnd(),2.15+1.97*rnd());
  }
  // Black drifts of suspended cable sit against the light.
  for(let i=0;i<10;i++){
    const z=140+2.6*i,low=6+3.6*rnd();
    cable(u=>[(u-.5)*53,centre+low+(u-.5)**2*38,z+u*2],26,.038+.066*rnd(),0.);
  }
  quad([-60,centre-60,231],[60,centre-60,231],[60,centre+60,231],[-60,centre+60,231],rock);
  return {vertices:data.subarray(0,n),tunnelEnd};
}
