import { ease, glow, line, mono, polygon } from './optics-stage.js';
import { CENTER, PS_PER_RADIUS, RANGE, VOLUME as V } from './imaging-model.js';

const ice='#73e9dc', gold='#ffcc85';
const TAU=2*Math.PI;
const clamp=t=>Math.max(0,Math.min(1,t));

function projection(cx,cy,scale,az,el) {
  const s=Math.sin(az),c=Math.cos(az),rise=Math.sin(el),up=Math.cos(el);
  return (x,y,z)=>[cx+scale*(c*x+s*z),cy+scale*(rise*(s*x-c*z)-up*y)];
}

function label(ctx,text,x,y,color='#a2b9c4',align='center') {
  ctx.textAlign=align;
  ctx.textBaseline='middle';
  ctx.fillStyle=color;
  ctx.fillText(text,x,y);
}

function gradient(ctx,a,b,...colors) {
  const g=ctx.createLinearGradient(...a,...b);
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
  return g;
}

// The comparison model is a depth image of the original carved surface.
// Rasterize its triangles only during the camera move. A cache lets the
// worker expose new measured voxels while this independent view stays put.
function reference(ctx,state,project,az,el,unit) {
  const {object}=state;
  if(!object)return;
  const size=Math.ceil(Math.min(unit*1.55,450)), w=Math.ceil(1.08*size), h=Math.ceil(1.29*size);
  const [x,y]=project(0,.52,CENTER);
  if(state.original?.az!==az || state.original.w!==w) {
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const surface=canvas.getContext('2d'),image=surface.createImageData(w,h);
    const zbuf=new Float32Array(w*h).fill(-1);
    const s=Math.sin(az),c=Math.cos(az),r=Math.sin(el),u=Math.cos(el);
    const n=208, N=n*n;
    if(!state.grid) {
      // Reconnect the sampled lattice. Taper both sides to a common rim.
      const grid=state.grid=new Float32Array(N).fill(-1);
      for(let i=0;i<object.length;i+=3) {
        const q=Math.floor(object[i+1]*n/1.14)*n+Math.floor(object[i]*n/1.14+n/2);
        grid[q]=object[i+2];
      }
      for(let i=n;i<N-n;i++)if(grid[i]<0 && (grid[i-1]>0||grid[i+1]>0||grid[i-n]>0||grid[i+n]>0))grid[i]=0;
    }
    const a=new Float32Array(N),b=new Float32Array(N),d=new Float32Array(N);
    function triangle(i,j,k) {
      const x=a[i],y=b[i],v=d[i];
      const dx=a[j]-x,dy=b[j]-y,ex=a[k]-x,ey=b[k]-y;
      const z=1/(dx*ey-dy*ex);
      const left=Math.max(0,Math.ceil(Math.min(x,a[j],a[k]))), right=Math.min(w-1,Math.floor(Math.max(x,a[j],a[k])));
      const bottom=Math.min(h-1,Math.floor(Math.max(y,b[j],b[k])));
      for(let cy=Math.max(0,Math.ceil(Math.min(y,b[j],b[k])));cy<=bottom;cy++) {
        for(let cx=left;cx<=right;cx++) {
          const p=((cx-x)*ey-(cy-y)*ex)*z;
          const q=((cy-y)*dx-(cx-x)*dy)*z;
          if(p<-.0001||q<-.0001||p+q>1.0001)continue;
          const depth=v+p*(d[j]-v)+q*(d[k]-v), t=cy*w+cx;
          if(depth>zbuf[t])zbuf[t]=depth;
        }
      }
    }
    for(const sign of [-1,1]) {
      for(let i=0;i<N;i++) {
        if(state.grid[i]<0)continue;
        const x=(i%n+.5-n/2)*1.14/n, y=((i/n|0)+.5)*1.14/n-.52, z=sign*state.grid[i];
        const dep=s*x-c*z;
        a[i]=w/2+size*(c*x+s*z);
        b[i]=h/2+size*(r*dep-u*y);
        d[i]=u*dep+r*y;
        if(state.grid[i-1]>=0 && state.grid[i-n]>=0) {
          triangle(i,i-1,i-n);
          if(state.grid[i-n-1]>=0)triangle(i-1,i-n-1,i-n);
        }
      }
    }
    for(let i=0;i<zbuf.length;i++) {
      const v=zbuf[i];
      if(v===-1)continue;
      const x=(zbuf[i-2]-zbuf[i+2])*size*.25;
      const y=(zbuf[i-2*w]-zbuf[i+2*w])*size*.25;
      const m=1/Math.hypot(x,y,1);
      const diffuse=clamp(m*(-.51*y-.64*x+.43));
      const rim=(1-m)**2;
      const specular=Math.pow(clamp(m*(-.36*y-.36*x+.86)),18);
      const light=clamp(.21-.07*i/(w*h)+.74*diffuse+.4*specular);
      const edge=clamp(.3*x-.7*y)*rim;
      image.data[i*4]=34+222*light+72*edge;
      image.data[i*4+1]=39+200*light+132*edge;
      image.data[i*4+2]=46+163*light+143*edge;
      image.data[i*4+3]=255;
    }
    surface.putImageData(image,0,0);
    state.original={canvas,az,w};
  }
  ctx.drawImage(state.original.canvas,x-w*unit/size/2,y-h*unit/size/2,w*unit/size,h*unit/size);
}

function room(ctx,rect,state) {
  const {x,y,w,h}=rect;
  const {turn,spots,count,active}=state;
  const az=-2.26+2.16*turn, el=.29+.21*Math.sin(Math.PI*turn);
  const raw=projection(0,0,1,az,el);
  const floor=-.22, ceil=1.31;
  const base=[[-1.72,floor,0],[1.11,floor,0],[1.11,floor,2.1],[-1.72,floor,2.1]];
  const wall=[[-1,floor,0],[1,floor,0],[1,ceil,0],[-1,ceil,0]];
  const partition=[[-.64,floor,.615],[-.64,floor,2.08],[-.64,ceil,2.08],[-.64,ceil,.615]];
  const corners=[...base,...wall,...partition].map(v=>raw(...v));
  const l=Math.min(...corners.map(v=>v[0])),r=Math.max(...corners.map(v=>v[0]));
  const t=Math.min(...corners.map(v=>v[1])),b=Math.max(...corners.map(v=>v[1]));
  const zoom=ease(clamp((turn-.52)/.48));
  const [midX,midY]=raw(0,.49,CENTER);
  const unit=Math.min((w-12)/(r-l),(h-10)/(b-t))*(1-zoom)+.70*h*zoom;
  const p=projection(x+w/2-unit*((l+r)*(1-zoom)/2+midX*zoom),
    y+h/2-unit*((t+b)*(1-zoom)/2+midY*zoom),unit,az,el);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x,y,w,h);
  ctx.clip();
  const face=(vs,fill,stroke)=>polygon(ctx,vs.map(v=>p(...v)),fill,stroke);
  const baseColor=gradient(ctx,p(-1,floor,0),p(1,floor,2.1),'#58737a','#243b49','#0b1726');
  const backColor=gradient(ctx,p(-1,ceil,0),p(1,floor,0),'#faf5df','#afc7cd','#739aa6','#3b5d69');
  const dividerColor=gradient(ctx,p(-.64,ceil,.615),p(-.64,floor,2.08),'#426572','#172f3c','#102433','#0b1422');
  const below=base.map(([x,y,z])=>[x,y-.045,z]);
  for(let j=0;j<4;j++) {
    const i=(j+1)%4;
    face([below[i],below[j],base[j],base[i]],j%2?'#314853':'#152534');
  }
  face(base,baseColor,'#84a2a9');
  for(let i=1;i<12;i++) {
    const x=-1.72+i*2.83/12;
    line(ctx,...p(x,floor,0),...p(x,floor,2.1),'#c3eeee29',.7);
    const z=i*2.1/12;
    line(ctx,...p(-1.72,floor,z),...p(1.11,floor,z),'#c3eeee29',.7);
  }
  // The relay wall is seen from behind during the comparison. Draw only
  // its outline in that cutaway, keeping the near partition opaque.
  const cut=clamp((az+Math.PI/2+.06)*4);
  ctx.save();
  ctx.globalAlpha=1-cut;
  face(wall,backColor,'#f6fbef');
  line(ctx,...p(-1,ceil,0),...p(1,ceil,0),'#fffef5',1.5);
  ctx.restore();
  if(cut) {
    ctx.save();ctx.setLineDash([3,5]);face(wall,null,'#8fb8c569');ctx.restore();
  }
  const pos=spots[Math.max(0,count-1)];
  const [tx,ty]=p(...pos,0);
  if(count && cut<.95) {
    const [sx,sy]=p(-1.47,.23,.64);
    ctx.save();ctx.globalAlpha=1-cut;
    line(ctx,sx,sy,tx,ty,'#ffbb4d33',6);
    line(ctx,sx,sy,tx,ty,'#ff9c26bc',2);
    line(ctx,sx,sy,tx,ty,'#fff6cb',.95);
    glow(ctx,tx,ty,12,12,'#fff8c9');
    glow(ctx,tx,ty,20,2,'#fffdf5');
    if(active) {
      const u=state.travel;
      glow(ctx,sx+(tx-sx)*u,sy+(ty-sy)*u,7,7,'#fff8d6');
    }
    ctx.restore();
  }
  if(count)glow(ctx,tx,ty,.24*unit,.33*unit,'#ffdfac',.8*(1-cut));
  for(let i=0;i<spots.length;i++) {
    const [u,v]=p(...spots[i],0), recorded=i<count;
    ctx.fillStyle=recorded ? (cut?'#51b8a45c':'#1d686e') : cut?'#dfeaff30':'#00394d47';
    const d=recorded ? 1.9 : 1.2;
    ctx.fillRect(u-d/2,v-d/2,d,d);
  }
  // A circular pedestal gives the returned object a contact shadow.
  const disk=(r,y)=>Array.from({length:80},(_,i)=>[Math.cos(i*TAU/80)*r,y,CENTER+Math.sin(i*TAU/80)*r]);
  // The reference and the screen cast separate shadows on the floor.
  face([[-.64,floor,.615],[-.64,floor,2.08],[-.15,floor,2.08],[.16,floor,1.25]],'#0515225c');
  const [dx,dy]=p(0,floor,CENTER);
  glow(ctx,dx,dy,.7*unit,.18*unit,'#02070c',.85);
  for(let i=0;i<12;i++)face(disk(.36,floor-i*floor/12),gradient(ctx,
    [dx-.36*unit,dy],[dx+.36*unit,dy],'#182431','#3c5a60','#29434b','#0b1622'));
  face(disk(.36,0),'#122832','#91b0b1');
  if(turn>0)reference(ctx,state,p,az,el,unit);
  // The source never has a direct sightline to the knight.
  face(partition,dividerColor,'#486370');
  line(ctx,...p(-.64,ceil,.615),...p(-.64,ceil,2.08),'#a2bac1',2);
  line(ctx,...p(-.64,floor,.615),...p(-.64,ceil,.615),'#708f9f',1.6);
  if(cut<.9) {
    const [px,py]=p(-.64,.53,1.35);
    ctx.save();
    ctx.translate(px,py);
    const end=p(-.64,ceil,.615),start=p(-.64,ceil,2.08);
    ctx.rotate(Math.atan2(end[1]-start[1],end[0]-start[0]));
    ctx.font=mono(Math.min(11,unit*.123));
    label(ctx,'Partition',0,0,'#b6cbd4');
    ctx.restore();
  }
  const [sx,sy]=p(-1.47,.23,.64);
  const [bx,by]=p(-1.47,floor,.64);
  line(ctx,bx,by,sx,sy,'#0b1623',4);
  line(ctx,bx-1,by,sx-1,sy,'#78949b',1);
  line(ctx,bx-unit*.06,by,bx+unit*.06,by,'#3b5866',4);
  const head=unit*.067;
  ctx.fillStyle='#142433';ctx.strokeStyle='#a5bcbd';ctx.lineWidth=1;
  ctx.beginPath();ctx.arc(sx,sy,head,0,TAU);ctx.fill();ctx.stroke();
  glow(ctx,sx,sy,head*.8,head*.8,gold);
  glow(ctx,sx,sy,head*3,head*.11,'#ffe3a1',.84);
  glow(ctx,sx,sy,head*.31,head*.31,'#fff8cd');
  glow(ctx,sx,sy,head*2.1,head*2.1,'#ffc578',.4);
  ctx.restore();
}

// Show sections of actual iso-delay spheres in the reconstructed volume.
// A point on any one of these arcs has the measured distance to the wall.
function shells(ctx,p,history,alpha) {
  for(const [i,{spot,radius}] of history.entries()) {
    const [sx,sy]=spot;
    const width=V.x+V.step*(V.w-1),high=V.y+V.step*(V.h-1);
    const far=V.z+V.step*(V.d-1);
    ctx.globalAlpha=alpha*(1-i/history.length)**1.5;
    ctx.strokeStyle=i===0?'#ffce84':'#88cece';
    ctx.lineWidth=i===0?.84:.54;
    for(const vertical of [true,false]) {
      ctx.beginPath();
      for(let a=0;a<11;a++) {
        let inside=false;
        for(let b=0;b<=50;b++) {
          const x=V.x+(width-V.x)*(vertical?a/10:b/50);
          const y=V.y+(high-V.y)*(vertical?b/50:a/10);
          const z2=radius**2-(x-sx)**2-(y-sy)**2;
          if(z2<V.z*V.z || z2>far*far){inside=false;continue;}
          const pos=p(x,y,Math.sqrt(z2));
          if(inside)ctx.lineTo(...pos);else ctx.moveTo(...pos);
          inside=true;
        }
      }
      ctx.stroke();
    }
  }
  ctx.globalAlpha=1;
}

function volume(ctx,rect,state) {
  const {x,y,w,h}=rect;
  const {cloud,count,turn,history}=state;
  const unit=Math.min(w*.68,h*.69);
  const az=-.19+.6*Math.sin(turn*Math.PI)+.09*turn,el=.155;
  const cx=x+w/2,cy=y+h/2;
  const proj=projection(cx,cy,unit,az,el);
  const p=(x,y,z)=>proj(x,y-.52,z-CENTER);
  const left=V.x,right=V.x+V.step*(V.w-1), back=V.z+V.step*(V.d-1);
  const corners=[[left,V.z],[right,V.z],[right,back],[left,back]];
  const outline=y=>corners.map(([x,z])=>p(x,y,z));
  glow(ctx,cx,cy,w*.56,h*.62,'#0d4a54',.31);
  for(const [x,z] of corners)line(ctx,...p(x,V.y,z),...p(x,1.11,z),'#87aebe3f',.85);
  for(const plane of [V.y,1.11])polygon(ctx,outline(plane),null,'#89b6c350');
  for(let i=1;i<10;i++) {
    const x=left+(right-left)*i/10,z=V.z+(back-V.z)*i/10;
    line(ctx,...p(x,V.y,V.z),...p(x,V.y,back),'#67bac22e',.7);
    line(ctx,...p(left,V.y,z),...p(right,V.y,z),'#67bac22e',.7);
  }
  const strength=Math.min(1,Math.sqrt(count)/12);
  if(count)shells(ctx,p,history,state.active?.4-.29*strength:.055);
  const size=Math.max(1.45,unit*V.step*.83);
  // Draw measured intensity without using the orientation or normals of the original.
  ctx.globalCompositeOperation='lighter';
  for(let i=0;i<cloud.length;i+=4) {
    const val=cloud[i+3];
    const [x,y]=p(cloud[i],cloud[i+1],cloud[i+2]);
    const power=clamp((val-.93)*.245);
    if(power<.035)continue;
    ctx.fillStyle=cloud[i+2]<.66?'#fff0bf':cloud[i+2]<.77?'#c0ffeb':cloud[i+2]<.84?ice:'#3fbddb';
    const d=size*(.37+.62*power);
    ctx.globalAlpha=.025+.52*power*power;
    ctx.fillRect(x-d/2,y-d/2,d,d);
    if(power>.55) {
      ctx.globalAlpha=.05*power;
      ctx.fillRect(x-size*1.2,y-size*1.2,size*2.4,size*2.4);
    }
  }
  ctx.globalAlpha=1;
  ctx.globalCompositeOperation='source-over';
}

function histogram(ctx,rect,{bins,precision,count}) {
  const {x,y,w,h}=rect;
  const width=w-16, top=y+17, bottom=y+h-18, start=x+8;
  label(ctx,'Round-trip time',start,y+4,'#b6cad1','left');
  const span=RANGE*PS_PER_RADIUS/1000;
  for(let i=0;i<=3;i++) {
    const x=start+i*width/span;
    line(ctx,x,top,x,bottom+4,'#8fbbcf45',.6);
    label(ctx,i===3?'3 ns':String(i),x,bottom+13,'#a0b9c5');
  }
  line(ctx,start,bottom,start+width,bottom,'#56808f9c');
  if(!count)return;
  const peak=Math.max(...bins);
  const step=width*precision/(RANGE*PS_PER_RADIUS);
  const goldLine=gradient(ctx,[0,top],[0,bottom],'#ffce8fd9','#ff9b321c');
  ctx.fillStyle=goldLine;
  for(let i=0;i<bins.length;i++) {
    if(!bins[i])continue;
    const v=(bottom-top)*bins[i]/peak;
    ctx.fillRect(start+(i-.46)*step,bottom-v,step*.92,v);
    line(ctx,start+(i-.45)*step,bottom-v,start+(i+.45)*step,bottom-v,'#ffdfac',1.4);
  }
}

export function drawImaging(ctx,w,h,state) {
  const stacked=w<=600;
  const size=stacked?Math.min(11,w/26):Math.min(13,w/54);
  ctx.font=mono(size);
  const W=stacked?w:w*.506;
  const H=stacked?h*.365:h*.72;
  const roomBox={x:0,y:24,w:W,h:H-30};
  const viewBox=stacked?{x:0,y:h*.578,w,h:h*.422}:{x:W,y:24,w:w-W,h:h-26};
  ctx.clearRect(0,0,w,h);
  glow(ctx,W*.62,H*.6,W*.61,H*.65,'#13475a',.32);
  label(ctx,state.turn>.55?'Actual knight':'Relay wall',W/2,11,'#dce6e5');
  room(ctx,roomBox,state);
  label(ctx,'Reconstruction',viewBox.x+viewBox.w/2,viewBox.y-13,ice);
  volume(ctx,viewBox,state);
  histogram(ctx,{x:W*.04,y:H+7,w:W*.92,h:stacked?h*.135:h-H-12},state);
}
