// A single static mesh from the last lock on the canal to the glass of
// the archive. All dimensions share the surface camera's world space.
import { MOUTH, EXIT, SCREEN, DOCK, dock, boreY } from './afterimage-plan.js';
import { MOUNTAIN } from '../mountain-print.js';

const centre=boreY(EXIT);
const tau=2*Math.PI;
export const MATERIAL={gate:0,lining:1,rib:2,rock:3,habitat:4,steel:5,wire:6,armor:7,display:8,substrate:9,plasma:10,spark:11,duct:12,gantry:13,signal:14};
export const STRIDE=8;

// Negative reveals first on the two wings. The only screen on the
// optical axis is the mountain that will later empty into the ink.
export const monitors=[
  // photograph, centre x/y, front z, width, toe-in
  [MOUNTAIN,0,0,SCREEN,8.7,0],
  [2,-6.78,1.59,184.8,4.18,.38], [9,6.78,1.59,184.8,4.18,-.38],
  [3,-6.71,-1.62,184.8,4.02,.38], [11,6.71,-1.62,184.8,4.02,-.38],
  [0,-10.54,.36,182.84,3.41,.61],[10,10.54,.36,182.84,3.41,-.61],
  [4,-3.68,4.65,186.23,3.86,.14], [8,3.68,4.65,186.23,3.86,-.14],
  [5,-2.41,-4.93,185.6,4.36,.16],[7,2.41,-4.93,185.6,4.36,-.16],
  [6,0,4.39,186.14,3.,0],
];

// Socket order follows the columns the prints will occupy. Retain the
// central exposure and place the two tips on the vertical bus.
const upright=monitors.map(([id,...rest])=>id===0?[3,0,7.96,185.55,5.06,0]:
  id===10?[8,0,-8.63,185.55,5.06,0]:[[3,1,0,2,4,5,6,11,9,10,8,7][id],...rest]);
const bank=tall=>tall?upright:monitors;

export function screenRects(width,height,skews){
  const {tall,focal,x:offsetX,y:offsetY}=dock(width,height);
  const rects=[];
  for(const [id,x,y,z,w,yaw] of bank(tall)){
    const half=w*.5,dx=half*Math.cos(yaw),dz=half*Math.sin(yaw);
    const left=(x-dx)*focal/(z-dz-DOCK),right=(x+dx)*focal/(z+dz-DOCK);
    const scale=focal/(z-DOCK);
    // Relative depth of each outer edge lets the releasing mesh
    // start on the angled pane, including its perspective divide.
    if(skews)skews[id]=dz/(z-DOCK);
    rects[id]=[width*.5+height*(offsetX+left),height*(.5-offsetY-(y+.348*w)*scale),
      height*(right-left),height*.696*w*scale];
  }
  return rects;
}

export function vaultMesh(tall=false) {
  const {gate,lining,rib,rock,habitat,steel,wire,armor,display,substrate,plasma,spark,duct,gantry,signal}=MATERIAL;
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
  // A continuous normal at each bend keeps the suspension wires
  // connected. Pass the signed offset to the vertex shader so a thin
  // wire can keep its silhouette on the smaller painted canvas.
  function cable(at,steps,width,light){
    const path=Array.from({length:steps+1},(_,i)=>at(i/steps));
    const pin=(i,u,v)=>{
      const p=path[i];
      vertex([p[0]+u,p[1]+v,p[2]],u,v,wire,light,i/steps);
    };
    let prevU=0,prevV=0;
    for(let i=0;i<=steps;i++){
      const a=path[Math.max(0,i-1)],b=path[Math.min(steps,i+1)];
      const dx=b[0]-a[0],dy=b[1]-a[1];
      const scale=width*.5/Math.max(.0001,Math.hypot(dx,dy));
      const u=-dy*scale,v=dx*scale;
      if(i>0){
        pin(i-1,-prevU,-prevV);pin(i,-u,-v);pin(i,u,v);
        pin(i-1,-prevU,-prevV);pin(i,u,v);pin(i-1,prevU,prevV);
      }
      prevU=u;prevV=v;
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
      // Heavy collars separate the older, irregular service bays.
      const z=MOUTH+4*j-.07+.37*Math.sin(j*2.5);
      const r=j%4===0?.86:.906+.043*Math.sin(2.1*j);
      const thick=j%4===0?.66:.34;
      ring(a,b,z,r,1.025,rib,i,j);
      quad(round(a,z,r),round(b,z,r),round(b,z+thick,r),round(a,z+thick,r),rib,i,j+10);
    }
  }
  // The descending pipe runs break the cylindrical silhouette and
  // pick up narrow painted edges of light near the inspection bays.
  for(const [angle,radius] of [[.58,.18],[.72,.27],[1.89,.12],[2.61,.23],
    [2.8,.13],[3.73,.17],[3.89,.25],[5.19,.21],[5.36,.31]]){
    const pipe=(theta,z)=>{
      const [x,y]=round(angle,z,.859);
      return [x+radius*Math.cos(theta),y+radius*Math.sin(theta),z];
    };
    for(let j=0;j<6;j++){
      const a=j*tau/6,b=(j+1)*tau/6;
      quad(pipe(a,MOUTH),pipe(b,MOUTH),pipe(b,EXIT),pipe(a,EXIT),duct,j,angle,1,EXIT-MOUTH);
    }
  }
  const tunnelEnd=n/STRIDE;
  // A suspended processor. The twelve chips plug into a stepped backplane
  // between two induction gaps. Each quadrant has its own bank of cooling
  // blades and two bus bars reaching out to the cavern walls. Coordinates
  // on the fabrication drawing are measured at the depth of the main chip.
  const point=(x,y,z)=>{
    const k=(z-DOCK)/(SCREEN-DOCK);
    return [x*k,centre+y*k,z];
  };
  const plate=(x,y,w,h,z,mat,k=0,j=0)=>{
    quad(point(x-w/2,y-h/2,z),point(x+w/2,y-h/2,z),
         point(x+w/2,y+h/2,z),point(x-w/2,y+h/2,z),mat,k,j);
  };
  // Each armor extrusion carries its own physical UV scale for the fine
  // etched lines and fluted edges. Raise a bevel on all four sides.
  function rail(ax,ay,bx,by,width,z,depth,kind=0){
    const len=Math.hypot(bx-ax,by-ay),dx=(bx-ax)/len,dy=(by-ay)/len;
    const inset=Math.min(.088,width*.188,len*.127);
    const face=(margin,offset)=>{
      const corner=(s,u)=>{
        const [x,y,Z]=point(ax+dx*s-dy*u,ay+dy*s+dx*u,z);
        return [x,y,Z+offset];
      };
      const w=width*.5-margin;
      return [corner(margin,-w),corner(len-margin,-w),
              corner(len-margin,w),corner(margin,w)];
    };
    const front=face(inset,0),bevel=face(0,inset*1.15),back=face(0,depth);
    quad(...front,armor,kind,width,len-2*inset,1);
    for(let j=0;j<4;j++){
      const k=(j+1)%4;
      quad(front[j],front[k],bevel[k],bevel[j],armor,5,j);
      quad(bevel[j],bevel[k],back[k],back[j],armor,6,j);
    }
  }
  for(const sign of [-1,1]){
    const base=(sign===1?6.15:6.84)+(tall?4.04:0);
    // Bright ion column in an open slot. Stacks of metal on either side
    // shield the bus bars from the arc. The lower lead is longer.
    plate(0,sign*(base+3.12),5.62,6.4,187.88,plasma,sign);
    for(const [y,w] of [[.5,1.85],[.81,1.2],[5.22,1.2],[5.55,1.85]]){
      rail(-w*.5,sign*(base+y),w*.5,sign*(base+y),.37,184.62,2.31,2);
    }
    for(const side of [-1,1]){
      const arm=(x,y,X,Y,w,z,d,k)=>rail(side*x,sign*y,side*X,sign*Y,w,z,d,k);
      arm(.12,base+.31,3.28,base+.31,.65,184.92,2.51,2);
      arm(.16,base+5.89,3.37,base+5.89,.69,185.07,3.43,2);
      arm(1.77,base+.51,3.11,base+2.51,1.47,185.3,3.1,1);
      arm(3.11,base+2.51,1.59,base+5.84,1.34,185.3,3.44,1);
      arm(1.35,base+.28,2.55,base+2.61,.27,184.32,1.23,3);
      arm(2.55,base+2.61,1.11,base+5.84,.27,184.32,1.23,3);
      arm(1.22,base+6.17,.83,base+46.,1.43,185.94,3.51,1);
      for(let i=0;i<6;i++){
        const off=base+6.72+i*.72;
        arm(.0,off,2.25-i*.14,off,.51,184.94,3.24,4);
      }
      // Shielded circuit board and diagonal outriggers keep the large
      // silhouette readable while the processor is still far away.
      arm(5.09,4.19,9.17,4.19,1.48,187.73,1.52,2);
      arm(6.31,4.55,3.06,7.84,.99,187.2,3.29,1);
      arm(5.86,3.66,7.37,3.66,.21,184.61,.82,3);
      arm(6.44,5.75,3.42,8.82,.24,184.66,.92,3);
      const edge=tall?10.5:15.05;
      arm(8.8,2.68,edge,2.68,1.31,186.93,2.87,2);
      arm(9.14,3.52,edge,3.52,.79,184.85,2.6,1);
      arm(6.26,4.07,9.81,4.07,.56,185.8,2.35,4);
      arm(6.31,4.52,9.83,4.52,.26,185.13,1.12,3);
      arm(9.33,3.76,edge,3.76,.18,184.51,1.1,3);
      arm(edge-.3,2.94,edge+2.66,.18,.78,185,2.91,1);
      arm(edge-.13,2.41,edge+2.22,.07,.19,184.27,1.02,3);
      arm(edge-.48,.28,edge+9.41,.28,.39,188,2.72,4);
      arm(edge-.58,1.19,edge+14.44,1.19,.44,191,3.74,2);
      arm(edge+.41,.93,edge+8.13,8.77,1.71,181.6,6.21,1);
      // A comb of tapered heat sinks. A deep slot between adjoining
      // blades admits a narrow shaft of light behind the voltage rails.
      for(let i=0;i<6;i++){
        const x=6.35+i*(tall?.61:1.38);
        const y=x<9.72?4.33:3.57;
        const h=(i===0?3.72:5.68)-.46*i+.88*Math.sin(i*2+.7*sign+2.9*side);
        const tilt=tall?.16:.68;
        const z=189.45-Math.min(3.9,i*.82);
        arm(x,y,x+h*tilt,y+h,tall?.51:1.06,z,1.24,i%3===0?4:0);
      }
      const slope=tall?.18:.68;
      arm(6.94,4.91,6.94+5.91*slope,10.82,1.34,184.56,2.81,1);
      arm(7.37,5.18,7.37+4.91*slope,10.09,.32,184.3,1.92,3);
      arm(7.93,4.87,7.93+4.13*slope,9.,.44,184.81,2.41,4);
      arm(5.76,5.6,5.76+5.11*slope,10.71,.184,185.04,2.25,3);
      arm(3.46,base+.61,3.46,base+3.96,.57,188.24,1.64,4);
      // A fork can leave the leader at any shared vertex. A zero
      // branch displacement at that join keeps both strands connected
      // as the current bends and the camera approaches the device.
      const terminal=6.94+5.91*slope;
      const lane=(side+1)+(sign+1)*.5;
      const gap=base+5.64;
      // Bow the landscape arcs into the recess, below the site navigation.
      const arch=tall?1.35+.3*lane:-1.62+.21*lane;
      for(const [start,end,bend] of [[0,96,0],[17,47,1.26],[45,79,-1.87],[67,86,.96]]){
        const pin=(i,s)=>{
          const u=i/96,v=(i-start)/(end-start);
          const y=gap+(10.59-gap)*u+arch*Math.sin(u*Math.PI)+bend*v;
          const p=point(side*(2.51+(terminal-2.51)*u),sign*y,184.05);
          vertex(p,u,s,spark,lane,bend===0?0:v);
        };
        for(let i=start;i<end;i++){
          pin(i,-1);pin(i+1,-1);pin(i+1,1);
          pin(i,-1);pin(i+1,1);pin(i,1);
        }
      }
      if(tall){
        arm(2.92,6.36,2.92,10.43,.46,185.22,1.14,3);
        arm(3.49,6.36,3.49,10.87,.45,185.4,1.41,4);
      }
    }
  }
  // The etched substrate continues from chip to chip in one plane. Its
  // sealed bays are visible once the photographs peel off the glass.
  plate(0,0,19.62,7.06,188.04,substrate);
  plate(0,0,11.89,13.73,188.11,substrate);
  if(tall)plate(0,0,6.34,21.04,188.16,substrate);
  else plate(0,0,29.64,4.09,188.14,substrate);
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
        centre+(above?1:-1)*(1.6+u*50),z+u*(r*15-4)],24,.084+.29*j*j,i%7===0?.54:0);
    }
    for(let i=0;i<23;i++){
      const y=centre+9*(rnd()-.5),d=4+10*rnd(),h=15*rnd(),z=187.8+4*rnd();
      cable(u=>[sign*(7+36*u),y+u*h-d*4*u*(1-u),z-27*u],26,.084+.34*rnd()**3,i%6===0?.88:.02);
    }
    // A stepped city rises from both sides of the gorge. Pull the
    // hanging districts back around the outriggers of the machine.
    for(let i=0;i<96;i++){
      const row=i%4, col=Math.floor(i/4), j=rnd();
      const back=col>17;
      const z=120.7+col*4.57+2*rnd();
      const hanging=i%7===0;
      const setback=hanging&&z>178&&z<193?10:0;
      const x=sign*(back?4+row*10:7.6+row*6.3+2.1*rnd()+5*Math.sin(.19*col)
        +Math.max(0,Math.min(5.5,.38*(z-159)))+setback);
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
      // Sink the near anchor into the ceiling and the far one into the
      // canyon wall. The low point of the loop clears the service bore.
      cable(u=>[sign*(5.7+u*36),centre+8+h+34*(1-u)**7+10*u*u-(2+4*h)*u*(1-u),
        z+18*u],24,.08,.04);
    }
    // A tipped row of dwellings hangs out over each lip of the pit.
    // Cutting each level back exposes strips of light under the awnings.
    for(let i=0;i<6;i++){
      const z=128+i*9.53+sign*3.3;
      const x=sign*(9.6+.132*(z-128)+rnd()*3);
      const y=centre+3.7-7.8*rnd();
      const angle=-sign*(.24+rnd()*.47);
      block(x,y-14,z,5,28,3,habitat,.21+i*.114,angle,.84);
      for(let j=0;j<4;j++){
        const floor=y-3.59*j;
        const wall=x+sign*(.65-1.4*rnd());
        block(wall,floor,z-1.1,6,3.1,1.31,habitat,.18+.8*rnd(),angle);
        block(wall-sign*.82,floor+1.38,z-1.84,7.14,.37,2.61,gantry,1,angle);
        if((i+j)%3===0){
          const lamp=wall-sign*2.89;
          block(lamp,floor-.58,z-1.86,.76,3.81,.74,gantry,3,angle);
          block(lamp,floor-.58,z-1.91,.58,3.5,.08,signal,2,angle);
        }
      }
    }
  }
  // Loading derricks jut out of the opposing cliffs at different heights.
  // Each hook hangs on two slack lines with a caged amber warning light.
  function derrick(sign,z,reach,y,pitch){
    const beam=(x,Y,X,T,width,depth=0,k=0)=>{
      const L=Math.hypot(X-x,T-Y),dx=(T-Y)*width*.5/L,dy=(x-X)*width*.5/L;
      const pt=(a,b,f)=>[(a+f*dx)*sign,centre+b+f*dy,z+depth];
      quad(pt(x,Y,-1),pt(X,T,-1),pt(X,T,1),pt(x,Y,1),gantry,k,0,L,width);
    };
    const tip=reach, run=15.1, hub=tip+run;
    const end=y+pitch;
    block(sign*hub,centre+y-17,z+.23,2.04,38.7,4,gantry,2,0,-sign*3.8);
    beam(hub-8,y-15,hub+4,y+6,.94,.33,2);
    beam(hub-7.1,y-15,hub+5.03,y+6,.18,.01,1);
    beam(hub+10,y-1,tip,end-1,1.33,0,2);
    beam(hub+6,y+1.1,tip,end+.44,.36,-.06,0);
    beam(hub,y+8,tip+1,end,.18,-.4);
    beam(hub,y+8,tip+5,end,.15,-.4);
    beam(hub,y+8,hub+6,y+1,.31,-.4);
    block(sign*hub,centre+y+3,z-.14,.87,10.8,1,gantry,2);
    for(let j=0;j<7;j++){
      const h=end-j*pitch/7;
      beam(tip+j*2,h+.43,tip+j*2+1,h-1,.24);
      beam(tip+j*2+1,h-1,tip+j*2+2,h+.43,.24);
    }
    block(sign*tip,centre+end,z-.83,3.71,2.97,2.88,gantry,3);
    block(sign*(tip-.34),centre+end-.08,z-.92,2.38,.52,.21,signal,0);
    block(sign*(tip+.58),centre+end+1.64,z-.72,.27,.53,.66,signal,1);
    beam(tip-.68,end-1,tip-.34,end-6.7,.14,-.62);
    beam(tip+.44,end-1,tip-.02,end-6.7,.14,-.61);
    block(sign*(tip-.17),centre+end-6.7,z-.71,1.02,1.31,1.15,gantry,3);
    beam(tip-.19,end-7.3,tip-.21,end-8.43,.2,-.54);
    beam(tip-.21,end-8.43,tip-.87,end-8.71,.25,-.55);
    beam(tip-.87,end-8.71,tip-1.12,end-8.22,.23,-.56);
    cable(u=>[sign*(tip+19*u),centre+end-1-13.1*u*(1-u),z+.81],18,.12,.01);
  }
  derrick(-1,138,7.2,11.32,-2.68);
  derrick(1,150,8.15,8.75,3.89);
  derrick(-1,171,11.52,13.8,-2.2);
  derrick(1,192,18.8,8.16,4.56);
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
    cable(u=>[(u-.5)*87,centre+low+(u-.5)**2*88,z+u*2],42,.086+.047*rnd(),0.);
  }
  quad([-60,centre-60,231],[60,centre-60,231],[60,centre+60,231],[-60,centre+60,231],rock);
  return {vertices:data.subarray(0,n),tunnelEnd};
}
