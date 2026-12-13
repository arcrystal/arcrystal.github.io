// The Cave. A low stone amphitheatre over the lake, seen from the gallery.
// The bowl, facade, arches and running lights all share the same projected
// circles. Angles start at the centre of the front wall.
const deep = '#061e29', stone = '#134655', edge = '#327179', bronze = '#986145';
const copper = '#d15f32', ochre = '#f89239', gold = '#ffca5c', cream = '#ffefbb';
const half = Math.PI / 2;
const point = (r,y,a) => [r*Math.sin(a), y+.194*r*Math.cos(a)];
const clamp = n => Math.min(1,Math.max(0,n));
const step = n => clamp(n)**2*(3-2*clamp(n));

function pen(ctx) {
  const fill = (color,path) => {
    ctx.fillStyle = color;
    ctx.fill(typeof path === 'string' ? new Path2D(path) : path, 'evenodd');
  };
  const path = xy => {
    ctx.beginPath(); ctx.moveTo(xy[0],xy[1]);
    for(let i=2;i<xy.length;i+=2) ctx.lineTo(xy[i],xy[i+1]);
  };
  const shape = (color,...xy) => {path(xy); ctx.fillStyle=color; ctx.fill();};
  const line = (color,w,...xy) => {path(xy); ctx.strokeStyle=color; ctx.lineWidth=w; ctx.stroke();};
  const box = (color,x,y,w,h) => {ctx.fillStyle=color; ctx.fillRect(x,y,w,h);};
  const disk = (color,y,r,ry=.194*r) => {
    ctx.beginPath(); ctx.ellipse(0,y,r,ry,0,0,Math.PI*2); ctx.fillStyle=color; ctx.fill();
  };
  return {ctx,fill,shape,line,box,disk};
}

// Fine backlit folds cut across the vertical fracture planes of the island.
function island({shape,line},rand) {
  const lip = x => 658+110*Math.sqrt(1-(x/512)**2);
  const water = x => 680+107*Math.sqrt(1-(x/512)**2);
  const facets = ['#092c3b','#0c3542','#115160','#1a5559'];
  let x=-510;
  while(x<510) {
    const end = Math.min(510,x+23+rand()*57), k=(x+end)*.5;
    const y=water(k)+5*rand(), h=lip(k)-8;
    shape(deep,x,lip(x)-17,end,lip(end)-17,end,water(end),k+6,y,x,water(x));
    shape(facets[Math.floor(rand()*4)],x,h,k+7,h,k-6,y,k-13,y-2);
    line(edge,1.4,x,h,k-17,y-9,k-10,y-9);
    x=end;
  }
}

// The narrow footbridges share the entrance level at either end of the bowl.
function causeway({ctx,shape,line,box},side,t) {
  ctx.save(); ctx.scale(side,1);
  const y = x => 655+(x-470)/6;
  if(!t) {
    shape(deep,462,642,800,701,800,716,462,664);
    shape(edge,462,642,800,701,800,708,462,651);
    line(bronze,2.4,462,649,800,706);
    for(let i=0;i<5;i++) {
      const x=505+62*i;
      const b=y(x);
      shape(deep,x-10,b-1,x+9,b+2,x+17,b+34-i*3,x-14,b+33-i*3);
      shape(stone,x-9,b,x-3,b+1,x-6,b+32-i*3,x-14,b+33-i*3);
      if(i<4) line(deep,5,x,b+21,x+36,b+9,x+64,b+30);
    }
    for(let x=472;x<=800;x+=12) box(stone,x,y(x)-12,2,11);
    // Tiny silhouettes on the walk to the entrance.
    for(let x of [528,533,603,609,613,692,760,767]) {
      if(side<0) x+=15;
      const b=y(x)-6;
      box(deep,x-1,b-10,2.5,3);
      box(deep,x-1.6,b-7,3.6,5);
      line(deep,1.4,x-1.5,b,x,b-4,x+1.5,b);
    }
    line(deep,2,466,640,800,696);
  }
  for(let i=0;i<9;i++) {
    const x=788-i*39, b=y(x);
    if(t) {
      const k=step(t*9-i*.19);
      if(!k) continue;
      ctx.globalAlpha=k;
      line(gold,2,x-26,y(x-26)-4,x+12,y(x+12)-4);
      box(cream,x-2,b-21,4,4);
      shape('#ffd47661',x-3,b-18,x+1,b-18,x+10,b-6,x-13,b-9);
    } else {
      box(deep,x-1,b-22,2,17); box(stone,x-3,b-22,6,6);
    }
  }
  ctx.restore();
}

function crowd(p,rand,r0,y0,r1,y1,rows) {
  const {disk,box,shape}=p;
  const colors = [stone,edge,'#58a19e','#d79354','#8e5042','#df7644','#f3c079','#84bfa5',deep];
  for(let i=0;i<rows;i++) {
    const k=i/rows, r=r0+(r1-r0)*k, y=y0+(y1-y0)*k;
    disk(i%2 ? '#0b2933' : '#163e45',y,r);
    const n=Math.floor(r*1.12);
    for(let j=0;j<n;j++) {
      const a=.8+(Math.PI*2-1.6)*(j+.23+rand()*.5)/n;
      const [x,b]=point(r,y,a);
      const w=1+2*Math.abs(Math.cos(a));
      box(colors[Math.floor(rand()*colors.length)],x,b-1-rand()*2,w,2+rand()*2);
    }
  }
  for(let j=-18;j<=18;j++) {
    const a=Math.PI+j*Math.PI/24;
    shape(deep,...point(r0,y0,a-.018),...point(r0,y0,a+.018),
      ...point(r1,y1,a+.018),...point(r1,y1,a-.018));
    for(let i=1;i<rows;i++) {
      const k=i/rows;
      const [x,y]=point(r0+(r1-r0)*k,y0+(y1-y0)*k,a);
      box(bronze,x-2,y-1,4,1.8);
    }
  }
}

function bowl(p,rand) {
  const {ctx,disk,shape,line,box}=p;
  disk(deep,567,509);
  ctx.save(); ctx.clip();
  disk(bronze,567,505);
  disk(stone,567,481);
  // Steel girders and a scalloped copper cornice above the high seats.
  for(let j=0;j<92;j++) {
    const a=j*Math.PI/46;
    shape(j%2 ? '#cf8353' : '#9d5035',
      ...point(504,567,a),...point(504,567,a+.061),
      ...point(470,570,a+.058),...point(470,570,a));
  }
  disk(deep,573,469);
  crowd(p,rand,461,579,373,595,8);
  disk('#a35936',596,376);
  disk('#562f2b',600,375);
  disk(stone,606,369);
  for(let i=-26;i<=26;i++) {
    const a=Math.PI+i*Math.PI/34;
    const [x,y]=point(366,607,a);
    box(deep,x-11*Math.abs(Math.cos(a)),y,22*Math.abs(Math.cos(a)),10);
  }
  crowd(p,rand,350,612,274,629,8);
  disk('#c2733c',631,276);
  disk('#143540',635,275);
  disk('#137579',640,267);
  disk('#278f8b',641,258);
  // Broad bands of light across the unmarked floor.
  ctx.save(); ctx.clip();
  for(let x=-360;x<300;x+=94) line('#3caaa0',32,x,712,x+164,575);
  ctx.restore();
  disk('#75d5ad52',646,201,32);
  ctx.restore();
}

// Arcade bays get narrower and steeper towards the sides.
const arcades = Array.from({length:36},(_,i)=>{
  const a=(i-17.5)*Math.PI/36;
  const [x,y]=point(497,578,a);
  const width=35*Math.cos(a);
  const skew=-.194*Math.tan(a)*width;
  return {x,y,width,skew,phase:Math.cos(a)};
});

function arch({ctx,fill,box,shape,line},bay,k) {
  ctx.save();
  ctx.translate(bay.x,bay.y); ctx.transform(bay.width/32,bay.skew/32,0,1,0,0);
  if(k===0) {
    shape(stone,-20,0,18,0,24,76,-25,76);
    shape(edge,-19,0,-16,0,-19,74,-23,74);
    fill(deep,'M-15 75V23Q-15 6 0 6Q15 6 15 23V75Z');
    fill('#23515a','M-10 74V24Q-10 11 2 11Q-6 16 -6 24V74Z');
    box(bronze,-11,29,22,4);
    box(bronze,-10,55,20,14);
  } else {
    ctx.globalAlpha=k;
    fill(copper,'M-12 72V25Q-12 11 0 11Q12 11 12 25V72Z');
    fill(gold,'M-8 70V25Q-8 15 0 15Q8 15 8 25V70Z');
    box(cream,-5,26,10,45);
    box(stone,-11,32,23,3); box(deep,-15,47,30,6);
    box('#8f4c31',0,53,2,19);
    shape('#ffb63a63',-7,70,7,70,18,83,-19,83);
    // Visitors behind the glass give the proportions of the entrances.
    for(const x of [-4,4]) {
      if(Math.sin(bay.x+x)<-.36) continue;
      const b=Math.sin(.35*bay.x+x)>0?70:46;
      box(deep,x-1,b-10,2.3,2.4);
      box(deep,x-1.7,b-7.7,3.4,4.6);
      line(deep,1.5,x-1.4,b,x,b-5,x+1.4,b);
    }
  }
  ctx.restore();
}

// Custom cut capitals, carved into the stone on the entrance frontage.
const letters =
  'M-143 0h33v7h-12v27h-9V7h-12Z M-104 0h9v13h14V0h9v34h-9V20h-14v14h-9Z '+
  'M-64 0h29v7h-20v6h17v7h-17v7h20v7h-29Z '+
  'M-6 0h21l6 6v7h-9V8H-3v18h15v-5h9v7l-6 6H-6l-6-6V6Z '+
  'M25 34L37 0h13l12 34H51l-2-7H37l-2 7Z M39 20h8l-4-13Z '+
  'M62 0h10l9 25 8-25h10L86 34H75Z M105 0h33v7h-23v6h19v7h-19v7h23v7h-33Z';

function portal({ctx,fill,shape,line},lit) {
  ctx.save(); ctx.translate(0,697);
  if(!lit) {
    fill(deep,'M-194 30V-4L-146 -14H146L194 -4V30L153 42H-153Z');
    fill(stone,'M-185 26V-4L-148 -11H148L185 -4V26L151 38H-151Z');
    line(bronze,3,-186,-4,-147,-11,147,-11,186,-4);
    line(bronze,3,-186,26,-150,38,150,38,186,26);
  }
  for(const s of [-1,1]) {
    ctx.save();ctx.scale(s,1);
    for(let i=-1;i<=1;i++) {
      const x=162+i*7;
      shape(lit?gold:bronze,x-3,4,x+3,4,x,i?19:29);
    }
    ctx.restore();
  }
  ctx.translate(2,-4); fill(lit?cream:'#588781',letters);
  ctx.restore();
}

function frontage(p) {
  const {ctx,disk,line,shape}=p;
  disk(deep,668,506);
  for(let i=0;i<36;i++) {
    const a=i*Math.PI/36-half;
    shape(deep,...point(506,668,a),...point(506,668,a+.09),
      ...point(509,567,a+.09),...point(509,567,a));
  }
  for(const bay of arcades) arch(p,bay,0);
  ctx.save();
  ctx.beginPath(); ctx.rect(-510,650,1020,127); ctx.clip();
  for(const [y,color,w] of [[663,edge,6],[670,deep,5],[672,bronze,2]]) {
    ctx.beginPath();ctx.ellipse(0,y,505,98,0,0,Math.PI);
    ctx.lineWidth=w;ctx.strokeStyle=color;ctx.stroke();
  }
  ctx.restore();
  // Radial prows descend like stalactites between the illuminated entries.
  for(let i=-8;i<=8;i++) {
    const a=i*Math.PI/18;
    const [x,y]=point(500,576,a), w=Math.cos(a)*12;
    shape(deep,x-w,y,x+w,y,x+3,y+68);
    shape(edge,x-w,y,x,y,x+3,y+68);
    line(bronze,2,x+2,y+2,x+3,y+46);
  }
}

export function arena(ctx) {
  ctx.save(); ctx.translate(1500,0);
  const p=pen(ctx);
  let s=521;
  const rand = () => ((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
  island(p,rand);
  frontage(p);
  bowl(p,rand);
  for(const side of [-1,1]) causeway(p,side,0);
  portal(p,false);
  ctx.restore();
}

function flare({shape},x,y,r) {
  const d=r*.15;
  shape(cream,x,y-r,x+d,y-d,x+r,y,x+d,y+d,x,y+r,x-d,y+d,x-r,y,x-d,y-d);
}

export function illumination(ctx,t) {
  if(t<=0) return;
  ctx.save(); ctx.translate(1500,0);
  const p=pen(ctx), {shape,box,disk}=p;
  for(const bay of arcades) {
    const power=step((t-.11-bay.phase*.29)*9);
    if(power) arch(p,bay,power);
  }
  for(const side of [-1,1]) causeway(p,side,t);
  // The name always occludes the bays, even before the letters warm up.
  portal(p,false);
  ctx.globalAlpha=step((t-.39)*7);
  portal(p,true);
  ctx.globalAlpha=1;
  if(t>.27) {
    ctx.save();
    ctx.beginPath(); ctx.ellipse(0,567,509,119,0,0,2*Math.PI); ctx.clip();
    for(const [r,y,delay,start,end,width] of [
      [504,567,.28,0,Math.PI,5],[499,575,.3,0,Math.PI,2],
      [490,566,.4,Math.PI,2*Math.PI,4],
      [376,597,.37,Math.PI-.81,2*Math.PI+.81,4],[276,631,.4,Math.PI-.445,2*Math.PI+.445,4],
    ]) {
      const k=step((t-delay)/.29);
      if(!k) continue;
      for(const side of [-1,1]) {
        ctx.save(); ctx.scale(side,1);
        const angle=start+(end-start)*k*.5;
        ctx.beginPath(); ctx.ellipse(0,y,r,r*.194,0,start,angle);
        ctx.lineWidth=width+3;ctx.strokeStyle=ochre;ctx.stroke();
        ctx.lineWidth=width;ctx.strokeStyle=cream;ctx.stroke();
        if(k>0 && k<1) flare(p,r*Math.cos(angle),y+r*.194*Math.sin(angle),17);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  // A scattered answering flash in the crowd as each section lights up.
  if(t>.39 && t<1) {
    for(let i=0;i<59;i++) {
      const a=Math.PI+1.4*Math.sin(i*47.34);
      const age=clamp((t-.4-i*.0083)/.096);
      if(age>0 && age<1) {
        const [x,y]=point(i%3 ? 396+(i%6)*8 : 300+(i%5)*8, i%3 ? 587:618,a);
        flare(p,x,y,(4+i%8)*Math.sin(age*Math.PI));
      }
    }
  }
  if(t>.55) {
    ctx.save();
    ctx.beginPath(); ctx.ellipse(0,567,507,98,0,0,2*Math.PI); ctx.clip();
    for(let i=-5;i<=5;i++) {
      const k=step((t-.55-.021*(i+5))*4.35);
      if(!k) continue;
      const [x,y]=point(447,576,Math.PI+i*.252), target=x*.39;
      ctx.globalAlpha=k;
      const shade=ctx.createLinearGradient(x,y,target,655);
      shade.addColorStop(0,'#fff2c4a0');shade.addColorStop(1,'#ffe19105');
      shape(shade,x-10,y,x+10,y,target+81,648,target-48,648);
      ctx.save(); ctx.translate(target,0); disk('#fff4bc1a',642,53,11); ctx.restore();
      box(gold,x-15,y-4,30,7);
      for(let n=-1;n<=1;n++) box(cream,x+n*9-3,y-3,6,5);
      flare(p,x,y,7+53*k*(1-k));
    }
    ctx.restore();
  }
  ctx.restore();
}
