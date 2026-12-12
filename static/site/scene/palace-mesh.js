// One bay of the arcade, and the much larger buildings across the water.
// Positions in metres. All profiles are surfaces of revolution or extruded
// curves. Their reflections use the original vertices and a second instance.
const TAU = 2*Math.PI;
const {cos,sin,sqrt} = Math;
const STONE=0, BRASS=1, INLAY=2, SHAFT=3, LAMP=4, FLOOR=5, ROOF=6, SCREEN=7, TILE=8;

export function palaceMesh() {
  // Interleaved position, face normal, two coordinates for chasing, material.
  let data = new Float32Array(65536), length = 0;
  function quad(a,b,c,d,mat,s=0,t=0,u=1,v=1) {
    const ax=c[0]-a[0], ay=c[1]-a[1], az=c[2]-a[2];
    const bx=d[0]-b[0], by=d[1]-b[1], bz=d[2]-b[2];
    const x=ay*bz-az*by, y=az*bx-ax*bz, z=ax*by-ay*bx;
    const inv=1/(sqrt(x*x+y*y+z*z)||1);
    if(length+54>data.length){
      const more=new Float32Array(data.length*2);
      more.set(data); data=more;
    }
    function put(p,r,h){
      data[length++]=p[0];data[length++]=p[1];data[length++]=p[2];
      data[length++]=x*inv;data[length++]=y*inv;data[length++]=z*inv;
      data[length++]=r;data[length++]=h;data[length++]=mat;
    }
    put(a,s,t);put(b,u,t);put(c,u,v);put(a,s,t);put(c,u,v);put(d,s,v);
  }
  function block(x,y,z,w,h,l,m=STONE) {
    const a=x-w/2,b=x+w/2,c=z-l/2,d=z+l/2,t=y+h;
    quad([a,y,c],[b,y,c],[b,t,c],[a,t,c],m,0,0,w,h);
    quad([b,y,c],[b,y,d],[b,t,d],[b,t,c],m,0,0,l,h);
    quad([a,y,d],[a,y,c],[a,t,c],[a,t,d],m,0,0,l,h);
    quad([a,t,c],[b,t,c],[b,t,d],[a,t,d],m,0,0,w,l);
  }
  function lathe(x,y,z,k,profile,n=16,flutes=0) {
    const at=(j,[dy,r])=>{
      const a=j*TAU/n;
      const h=k*r*(1+flutes*(j%2));
      return [x+h*sin(a),y+k*dy,z-h*cos(a)];
    };
    for(let i=1;i<profile.length;i++){
      const p=profile[i-1],q=profile[i];
      for(let j=0;j<n;j++)quad(at(j,p),at(j+1,p),at(j+1,q),at(j,q),
        q[2]??STONE,j/n,p[0],(j+1)/n,q[0]);
    }
  }
  // Cusped intrados. Each scallop follows a circular arc. Offset skins
  // carry the soffit, the projecting ribs, the spandrel and the cornice.
  function arch(x,y,z,r,h,rise,sideways=false,detail=true) {
    const lobes=detail?11:7, n=lobes*(detail?10:3);
    const point=(a,b,d)=>sideways?[x+d,y+b,z+a]:[x+a,y+b,z+d];
    const edge=(i,width,depth)=>{
      const t=i/n, ang=Math.PI*t;
      const f=t*lobes%1*2-1;
      const lobe=sqrt(Math.max(0,1-.985*f*f))-.1225;
      const rr=r*(.921+.09*lobe+width);
      const v=Math.sin(ang);
      return point(-rr*cos(ang),h+rise*(rr/r*v+.114*v**7),depth*r);
    };
    const strips=detail?[
      [0,.135],[0,-.109,TILE],[.015,-.123,BRASS],[.031,-.128,INLAY],
      [.044,-.109,BRASS],[.052,-.1,STONE],[.087,-.1,INLAY],
      [.098,-.12,BRASS],[.11,-.12,STONE],[.118,-.08,BRASS],
    ]:[[0,.06],[0,-.06,STONE],[.048,-.08,BRASS]];
    for(let i=0;i<n;i++){
      for(let j=1;j<strips.length;j++){
        const [a,b]=strips[j-1], [c,d,m]=strips[j];
        quad(edge(i,a,b),edge(i+1,a,b),edge(i+1,c,d),edge(i,c,d),m,i/n*lobes,0,(i+1)/n*lobes,1);
      }
      const [w,b]=strips.at(-1);
      const outer=j=>point(-cos(j*Math.PI/n)*1.28*r,h+rise*1.35,b*r);
      // Recessed, pierced panel above the arch.
      quad(edge(i,w,b),edge(i+1,w,b),outer(i+1),outer(i),detail?SCREEN:STONE);
    }
    const cap=h+rise*1.35;
    if(!sideways)block(x,y+cap-.015,z,r*2.56,r*.08,.31*r,INLAY);
    for (const sign of [-1,1]) {
      const a=r*sign;
      quad(point(a*.921,h,-.078*r),point(a*1.28,h,-.078*r),point(a*1.28,cap,-.078*r),
        point(a*1.28,cap,-.078*r),STONE);
    }
  }
  const capital=[[0,.52],[.14,.52,BRASS],[.21,.45],[.32,.44,INLAY],[.35,.37,BRASS],
    [.43,.44],[.50,.36,BRASS],[.59,.3],[.64,.33,BRASS],[.68,.3],
    [2.59,.25,SHAFT],[2.64,.32,BRASS],[2.73,.31],[2.81,.4,INLAY],
    [2.86,.34,BRASS],[3.01,.5],[3.1,.56,BRASS],[3.19,.56,INLAY],[3.22,.44,BRASS]];
  const lantern=[[0,0],[.08,.052,BRASS],[.15,.038,BRASS],[.23,.144,BRASS],
    [.27,.157],[.285,.157,BRASS],[.59,.21,LAMP],[.616,.224,BRASS],
    [.65,.224,INLAY],[.704,.152,BRASS],[.84,.057,INLAY],[.88,.059,BRASS],[.93,.023,BRASS]];
  const interval=6.4;
  arch(0,0,0,3.2,3.18,3.63);
  // Each side opens to another arcade. The pool lies below the paving.
  for(const s of [-1,1]){
    const x=3.39*s;
    lathe(x,0,0,1,capital,32,.064);
    block(x,3.11,0,1.13,.185,1.16,INLAY);
    lathe(6.81*s,0,0,1,capital,10);
    block(s*4.56,0,0,5,.19,interval,FLOOR);
    for(let i=0;i<3;i++)block(s*(1.87+i*.08),.055*i,0,.16,.055,interval,i===1?BRASS:FLOOR);
    for(const z of [-1.48,1.48]){
      lathe(s*2.18,.19,z,.85,[[0,.226],[.054,.226,BRASS],[.087,.149],[.195,.16,INLAY],[.249,.185,BRASS],...lantern.slice(5)],16);
      lathe(s*2.74,2.75,z,1.22,lantern,16);
      lathe(s*2.74,3.90,z,1,[[0,.012],[4.46,.012,BRASS]],5);
    }
  }
  block(0,8.02,0,14,.2,interval,TILE);
  // A reversed soffit under the coffered ceiling.
  quad([-6.8,8.02,-3.2],[6.8,8.02,-3.2],[6.8,8.02,3.2],[-6.8,8.02,3.2],SCREEN);
  const bay = length/9;
  // Four transverse arches have three spans between them.
  for (const s of [-1,1]) {
    arch(3.39*s,0,interval/2,interval/2,3.18,3.63,true);
    arch(6.8*s,0,interval/2,interval/2,2.92,3.21,true,false);
  }
  const sides=length/9-bay;
  const dome=[[0,1],[.1,1.02,BRASS],[.16,.86],[.4,.86,TILE],[.45,.95,BRASS],
    [.53,.91,INLAY],[.57,.84,BRASS],[.73,.946,ROOF],[.93,1.,ROOF],
    [1.11,.984,ROOF],[1.27,.918,ROOF],[1.41,.805,ROOF],[1.52,.648,ROOF],
    [1.61,.449,ROOF],[1.72,.254,ROOF],[1.83,.108,ROOF],
    [1.86,.166,BRASS],[1.92,.132,BRASS],[1.99,.045,BRASS],[2.08,.037,BRASS],
    [2.13,.086,BRASS],[2.2,.029,BRASS],[2.45,0,BRASS]];
  const tower=[[0,.8],[.3,.83,BRASS],[.54,.64],[3.25,.59,SHAFT],[3.48,.81,INLAY],
    [3.54,.84,BRASS],[3.82,.8,TILE],[3.91,.51,BRASS],[6.17,.46,SHAFT],[6.3,.71,INLAY],
    [6.48,.72,TILE],[6.51,.72,BRASS],[6.6,.44],[8.6,.38,SHAFT],[8.88,.68,INLAY],[9,.7,BRASS]];
  function pavilion(x,y,z,k,full){
    lathe(x,y+1.88*k,z,k,dome,full?32:14,.023);
    const n=full?10:6;
    lathe(x,y+1.66*k,z,k,[[0,.92],[.06,1.24,BRASS],[.15,1.24,INLAY],[.22,1,BRASS]],n*2);
    for(let j=0;j<n;j++){
      const a=j*TAU/n;
      lathe(x+k*cos(a)*.91,y,z+k*sin(a)*.91,k,[[0,.109],[1.39,.072,SHAFT],[1.66,.21,BRASS]],5);
    }
  }
  for(const s of [-1,1]){
    block(20*s,0,41,28,.58,30,FLOOR);
    for(let i=0;i<4;i++)block((5.36+i*.165)*s,0,41,.183,.145*(i+1),30,i===2?BRASS:STONE);
    for(let i=0;i<11;i++){
      const x=s*(7.6+i*3.15);
      arch(x,.52,41,1.6,1.67,1.86,false,false);
      block(x-s*1.57,.5,41,.52,2.28,1.19,INLAY);
      block(x-s*1.57,2.08,41,.61,.18,1.28,BRASS);
      block(x-s*1.57,.5,41,.68,.23,1.28,BRASS);
      block(x,4.76,41,3.2,.35,3.5,STONE);
      if(i%3===0)pavilion(x,5,41,1.02,false);
    }
    for(const [x,z,height,k] of [[8.9,31,1.1,2.24],[17.5,44,5.1,3.7],[26.7,37,3.6,2.45],[9,66,1.3,2.35]]){
      block(x*s,0,z,2.07*k,height,k*2.18,TILE);
      pavilion(x*s,height,z,k,true);
    }
    for(const [x,z,k] of [[6.6,43,1.06],[12.57,38,1.55],[26,48,1.81],[8.2,64,1.32],[14.2,70,1.23],[20.5,65,1.06]]){
      lathe(x*s,0,z,k,tower,12);
      pavilion(x*s,9*k,z,k*.54,false);
    }
    for(let i=0;i<11;i++)lathe(s*6.1,.57,26+2.54*i,.88,[[0,.22],[.25,.16,BRASS],...lantern.slice(5)],8);
  }
  return { vertices:data.subarray(0,length), bay, sides, courtyard:length/9-bay-sides };
}
