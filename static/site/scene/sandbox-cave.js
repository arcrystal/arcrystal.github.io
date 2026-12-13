// Limestone, water and light. Static colours are cut into separate plates
// so the near rock can pass in front of the distant chamber as we descend.
// Local coordinates measure from the vertical centre line of the lake.
import { ease } from './sandbox-plan.js';

const night = '#061923', deep = '#092430';
const seed = n => () => ((n = Math.imul(n,1664525)+1013904223 >>> 0) / 4294967296);
function shape(c, color, ...coords) {
  c.fillStyle = color;
  c.beginPath(); c.moveTo(coords[0],coords[1]);
  for(let i=2;i<coords.length;i+=2) c.lineTo(coords[i],coords[i+1]);
  c.fill();
}
function path(c,color,d) {
  c.fillStyle=color;
  c.fill(new Path2D(d));
}
function halo(c,x,y,w,h,color) {
  c.save(); c.translate(x,y); c.scale(w,h);
  const light=c.createRadialGradient(0,0,0,0,0,1);
  light.addColorStop(0,color); light.addColorStop(1,color.slice(0,7)+'00');
  c.fillStyle=light; c.fillRect(-1,-1,2,2);
  c.restore();
}
function band(c,a,b,stops) {
  const gradient=c.createLinearGradient(0,a,0,b);
  stops.forEach((color,i)=>gradient.addColorStop(i/(stops.length-1),color));
  return gradient;
}

// The same mineral grows down from the vault or up from the floor.
// Staggered shoulders, narrow flutes and successive shelves of calcite
// keep long formations distinct from the broken slabs supporting them.
function formation(c,rng,x,y,w,h,palette) {
  c.save();
  c.translate(x,y);
  c.scale((x>0?-1:1)*w/100,h/200);
  const [shadow,face,edge,rim]=palette;
  const lean=rng()*15-8, knee=57+rng()*49;
  shape(c,shadow,-60,0,55,0,36,39,31,81,16,99,10+lean,161,lean,200,
    -6+lean,186,-11,139,-24,knee+22,-29,knee,-43,51);
  shape(c,face,-31,0,52,0,35,40,30,80,16,97,10+lean,161,lean,200,
    lean-2,141,-9,91,-16,87,-19,41);
  shape(c,edge,46,1,37,38,30,79,16,99,10+lean,161,lean,200,
    4+lean,130,11,78,22,59);
  shape(c,shadow,-15,0,-3,32,1,98,-6,73,-11,72);
  shape(c,rim,26,72,15,111,lean+9,166,lean+1,193,lean+6,132,13,95);
  for(let i=0;i<9;i++) {
    const f=rng(), at=f*130+9;
    const width=(1-f)*22+5, left=width*(rng()-.7);
    shape(c,i%3===0?rim:edge, left,at,left+width,at-6,left+width*.51,at-1,left+1,at+2);
  }
  c.restore();
}

const jade=['#15525d','#287279','#46958c','#81bf9d'];
const slate=['#0d3549','#15495a','#1b6470','#43a095'];
const iron=['#0b2432','#0d3745','#135064','#378485'];
const black=[night,'#092833','#103b4a','#28666b'];

function cliffs(c,rng,side) {
  c.save(); c.scale(side,1);
  // The rock folds back between two waterfalls. Flat planes are interrupted
  // by erosion seams that run at the same dip across neighbouring faces.
  path(c,'#154655','M240 0H1500V673H280L340 590 307 511 356 420 318 300 461 213Z');
  for(let i=0;i<19;i++) {
    const x=333+i*70+rng()*34, w=44+rng()*92, y=120+rng()*270;
    shape(c,'#0f394c',x,670,x-w*.42,y+143,x,y,x+w*.8,y-67,x+w,675);
    shape(c,'#1a5362',x,637,x-w*.42,y+143,x,y,x+w*.7,y-58,x+w*.21,y+72);
    shape(c,'#24717a',x-2,584,x-w*.42,y+143,x,y,x+w*.18,y-14,x-w*.22,y+146);
  }
  for(let j=0;j<4;j++) {
    const top=34+j*48;
    const start=240+rng()*75+j*57;
    for(let k=0;k<14;k++) {
      const x=start+86*k, w=100+rng()*180;
      formation(c,rng,x,top-145,w,220+rng()*320+(k>2?114:0),j<2?slate:iron);
    }
  }
  for(let i=0;i<16;i++){
    const x=468+rng()*1010;
    formation(c,rng,x,700,75+rng()*240,-55-rng()*355,iron);
  }
  c.restore();
}

const cascades=[[-558,318,41],[-510,337,10],[-239,374,21],[-215,418,6],[172,341,27],[202,368,7],[617,261,49],[670,285,17]];
function falls(c,rng) {
  for(const [x,y,w] of cascades) {
    const side=x<0?-1:1;
    c.save(); c.translate(x,0); c.scale(side,1);
    // The high falls break over ledges in the side walls. Carry their
    // stone all the way down behind the water to the floor of the cave.
    path(c,'#194658',`M${-w} ${y+4} l${w*.8} -32 54 -56 14 -89 49 -23 121 -142V640H-28L-9 ${y+69}Z`);
    path(c,'#27616b',`M0 ${y+8}l54 -92 12 -75 32 -32 -20 167 17 52 -46 147 -4 -55 -36 59Z`);
    shape(c,'#337279',0,y-12,47,y-75,26,y+21,9,y+153);
    const a=band(c,y,644,['#2e7b82','#83d9c6','#449eaa','#9edabb']);
    shape(c,a,-w*.5,y,w*.5,y,w*.36,441,w*.65,647,-w,646,-w*.6,521);
    for(let j=0;j<13;j++){
      const i=(rng()-.5)*w;
      const top=y+rng()*72;
      shape(c,j%3?'#cdfad563':'#eaffd8be',i,top,i+rng()*3,top+4,i-rng()*12,top+rng()*(644-top));
    }
    shape(c,'#154356',-w*.92,y+6,-w*.3,y-6,w*.6,y-38,w*2,y-67,w*1.5,y+15,w*.5,y+1,-w*.7,y+16);
    shape(c,'#316975',-w*.76,y+13,w*.55,y-7,w*1.9,y-43,w*1.4,y-16,w*.7,y+5);
    shape(c,'#3b8483',-w*.8,y+11,w*.5,y-3,w*.39,y+1,-w*.65,y+15);
    halo(c,-7,638,w*4,65,'#a0ebc996');
    c.restore();
  }
}

export function cavern(c) {
  c.save(); c.translate(1500,0);
  const rng=seed(1959);
  c.fillStyle=band(c,0,672,[deep,'#103c51','#20778a','#81c6ad']);
  c.fillRect(-1500,0,3000,1000);
  halo(c,-50,455,665,432,'#9eeee094');
  // A second, mist-filled vault is visible between the columns.
  for(let j=0;j<2;j++) {
    const tone=j?'#337e83':'#559f96';
    for(let x=-720;x<760;x+=27+rng()*73) {
      const h=rng()*140+Math.abs(x)*.44+j*70;
      shape(c,tone,x,680,x+8,602-h*.63,x+23,587-h*.67,x+28,634-h,
        x+61,585-h*.41,x+69,575-h*.38,x+121,680);
    }
  }
  for(let x=-680;x<690;x+=21+rng()*22) {
    const tip=rng()*140+Math.abs(x)*.25;
    formation(c,rng,x,-10,34+rng()*110,tip+85,jade);
  }
  cliffs(c,rng,-1); cliffs(c,rng,1);
  falls(c,rng);
  // A distant band of mist and the cold shaft of daylight through the roof.
  halo(c,16,595,858,153,'#cbffbf62');
  const sun=band(c,20,610,['#fff2bfa1','#beffdd43','#ddffd906']);
  for(const [left,right,dx] of [[16,78,-248],[86,110,-232],[132,138,-204],[146,163,-212],[-9,8,-284]]) {
    shape(c,sun,left,65,right,64,right+dx+46,622,left+dx-102,622);
  }
  halo(c,48,160,186,224,'#eaffb979');
  // Broken skyline of stalagmites on the far shore.
  for(let x=-1500;x<1560;x+=25+rng()*51) {
    const k=Math.min(1,Math.abs(x)/620);
    formation(c,rng,x,712,46+rng()*100,-90-k*(19+rng()*169),k<.6?jade:slate);
  }
  // The lake, with long, horizontal cuts of reflected light.
  c.fillStyle=band(c,643,1000,['#39948d','#155567','#0d354b','#071f32','#061923']);
  c.fillRect(-1500,643,3000,357);
  for(const [x,,w] of cascades) halo(c,x,672,w*3.2,63,'#a5ffe381');
  for(let i=0;i<1550;i++) {
    const x=(rng()-.5)*3000, y=643+rng()*357, z=(y-643)/357;
    const w=4+Math.pow(rng(),2)*(35+120*z);
    shape(c,i%3?'#6be5c42b':'#03182966',x,y,x+w*.72,y-1-z,x+w,y,x+w*.29,y+z*2);
  }
  c.restore();
}

// Dark proscenium, thin backlit rims. The most prominent formations
// sit just outside the centre so the arcades still read on a phone.
export function foreground(c) {
  c.save(); c.translate(1500,0);
  const rng=seed(326);
  for(const side of [-1,1]) {
    c.save(); c.scale(side,1);
    path(c,night,'M348 0H1500V1000H625L722 837 843 796 781 651 853 566 681 498 727 398 655 366 631 239 471 178Z');
    for(let j=0;j<3;j++) {
      const y=1000-j*28;
      const x=266+j*192;
      shape(c,black[j+1],x,y+95,x+114,y-7,x+188,y+7,x+315,y-121,x+632,y-201,
        x+670,y-130,x+909,y-184,1450,y-74,1500,1000);
    }
    for (let j=0;j<20;j++) {
      const x=452+57*j+rng()*66, y=905-Math.min(137,j*15);
      formation(c,rng,x,y+113,84+rng()*205,-(110+j*9+rng()*(j<2?80:271)),j<5?iron:black);
    }
    formation(c,rng,728,920,196,-(495+rng()*171),iron);
    formation(c,rng,705,923,156,-387,black);
    // Sloping rocky banks, a handful of finer points growing from them.
    path(c,night,'M228 1000L362 940 479 932 601 876 640 881 733 779 838 750 924 667 1090 660 1500 546V1000Z');
    for(let i=0;i<17;i++) {
      const x=310+rng()*680, y=1040-.43*(x-300);
      shape(c,'#113848',x,y,x+42,y-66,x+167,y-120,x+73,y-57,x+106,y-36);
      formation(c,rng,x,y+29,50+rng()*88,-66-rng()*163,black);
    }
    for(let i=0;i<44;i++) {
      const x=259+1330*rng(), y=1045-.37*(x-260)+43*rng();
      shape(c,'#145062',x-6,y,x+18,y-14,x+65,y-30);
    }
    c.restore();
  }
  // The irregular inner lip draws a second arch around the glowing opening.
  for(let j=0;j<3;j++) {
    const palette=[slate,iron,black][j];
    for(let x=-1520;x<1600;) {
      const edge=Math.min(1,Math.abs(x-40)/714), w=32+edge*150*rng()+rng()*47;
      const h=70+rng()*105+Math.pow(edge,1.32)*(185+rng()*159) - 17*j;
      formation(c,rng,x,-12,w,h,palette);
      x+=w*.49;
    }
  }
  for(const [x,w,h] of [[-556,147,379],[-372,172,321],[-302,62,245],[-177,110,359],[-126,71,215],[-71,34,154],
    [12,42,182],[141,103,238],[205,83,301],[326,155,270],[411,122,398],[531,174,344],[687,241,519]]) {
    formation(c,rng,x,-14,w,h,iron);
    formation(c,rng,x-w*.13,-21,w*.78,h*.93,black);
  }
  path(c,night,'M-1500 -150H1500V491L970 337 787 252 738 300 542 134 464 151 324 79 252 121 145 64 46 105 -33 54 -171 90 -255 48 -437 115 -508 98 -746 254 -860 237 -1040 407 -1500 379Z');
  c.restore();
}

// Cache the reflection at the *curved* waterline under each arch.
// The source is the illuminated island in [790,450]..[2210,810].
// Later, narrow moving horizontal slices break up the mirrored lettering.
export function mirror(c,source) {
  const k=source.width/1420;
  c.save(); c.translate(710,0); c.scale(1,-1);
  for(let x=-704; x<704; x+=4) {
    const base=680+110*Math.sqrt(Math.max(0,1-(x/507)**2));
    const y=base-665;
    c.drawImage(source,(x+710)*k,0,4*k,(base-450)*k,x,-y-(base-450),4,base-450);
  }
  c.restore();
}

export function lake(c,reflection,t,light) {
  c.save(); c.translate(1500,0);
  const rng=seed(84);
  const heat=ease(light,.16,.65);
  for(let y=0;y<334;) {
    const h=1+4*rng(), depth=y/334;
    const swell=4*Math.sin(y*.107+8*t)+3*Math.sin(y*.22-15*t);
    const dx=(rng()-.5)*(12+depth*28)+swell;
    const sy=Math.min(330,Math.max(0,y+6*Math.sin(y*.34+24*t)));
    c.globalAlpha=(.19+rng()*.49)*heat*(1-.86*depth*depth);
    c.drawImage(reflection,0,sy,1420,h,dx-710,665+y,1420,h+.25);
    y+=h+.13;
  }
  c.globalAlpha=1;
  for(let i=0;i<295;i++){
    const x=rng()*1340-670, y=690+300*rng(), a=3*i+8*t;
    const r=(.4+.6*rng())*(6+19*(y-690)/300);
    const brightness=(.46+.44*Math.sin(a))*(1-ease(y,805,998));
    c.globalAlpha=brightness*.83;
    c.fillStyle=i%4===0 && Math.abs(x)<500 && light>.01 ? '#ffbe65':'#399397';
    if(i%4===0) c.globalAlpha*=heat;
    c.fillRect(x+r*Math.sin(a*.51),y,r,1.25+rng()*1.4);
  }
  c.restore();
}

function glint(c,x,y,r) {
  shape(c,'#fff4ce',x,y-r,x+r*.13,y-r*.16,x+r*.76,y,x+r*.13,y+r*.11,
    x,y+r,x-r*.15,y+r*.11,x-r*.76,y,x-r*.15,y-r*.16);
}

export function caveAir(c,time,light) {
  c.save(); c.translate(1500,0);
  // Threads of falling water and spray behind the causeways.
  const rng=seed(4321);
  for(const [x,y,w] of cascades) {
    for(let i=0;i<13;i++) {
      const d=(time*(2+2*rng())+rng())%1, j=x+(rng()-.5)*w*.78, k=y+12+d*(635-y);
      c.globalAlpha=Math.sin(Math.PI*d)*.71;
      shape(c,'#def4c9',j-1,k,j+1,k,j+1,k+7+d*26);
    }
  }
  c.globalAlpha=1;
  halo(c,-18,480,650,164,'#e1fec125');
  halo(c,50,157,115,131,'#e1fec140');
  for(let i=0;i<120;i++) {
    const x=(rng()-.53)*1300+10*Math.sin(time*4+i);
    const y=120+rng()*423-time*(5+rng()*65);
    const pulse=.5+.5*Math.sin(i*17+11*time);
    c.globalAlpha=pulse*(.4+light*.43);
    c.fillStyle=i%3?'#ffebb2':'#86d1ca';
    c.fillRect(x,y,2,2);
    if(i%15===0) glint(c,x,y,5*pulse);
  }
  c.restore();
}

// Bright tips collect water. The first drop strikes the foreground pool
// just as the light reaches the concourse. Each echo loses height and ink.
export function drips(c,time) {
  c.save(); c.translate(1500,0);
  for(const [x,y,wait,size] of [[-177,341,.04,1.1],[205,283,.19,.68],[-372,302,.35,.53],[411,380,.52,.42]]) {
    const u=(time-wait)/.35;
    if (u<-.18 || u>1.91) continue;
    const depth=863+46*size;
    if(u<1) {
      const v=Math.max(0,u);
      const k=y+(depth-y)*v*v, r=size*(3.6+1.8*Math.sin(v*Math.PI))*ease(u,-.18,0);
      shape(c,'#9fdcd5',x,k-r*(2+6*v),x-r,k,x,k+r*1.5,x+r,k);
      glint(c,x,k,Math.max(0,r*(1.5+Math.cos(14*u))));
      continue;
    }
    const t=(u-1)/.91;
    for(let i=0;i<3;i++) {
      const a=Math.max(t-i*.127,0);
      c.globalAlpha=(1-t)*ease(a,0,.055);
      c.lineWidth=3-i*.6;
      c.strokeStyle=i===1?'#ffde84':'#b7eee0';
      c.beginPath(); c.ellipse(x,depth,a**.6*228*size,a**.6*35*size,0,0,Math.PI*2); c.stroke();
    }
    if(t<.5) {
      c.globalAlpha=1-2*t;
      for(let j=-3;j<=3;j++) glint(c,x+j*42*t,depth-265*t*(.5-t)*(1+Math.cos(j*5)),4*size);
    }
  }
  c.restore();
}
