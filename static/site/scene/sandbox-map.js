// A pocket diagram, not a street atlas. The diagonal cut of the Back Bay
// blocks, river and crooked downtown lanes are separate printing plates.
import { ease, mix } from './sandbox-plan.js';

const ink = '#10343c', stock = '#fff0cb', red = '#e54828', gold = '#ffcf58';

export function disc(g, x, y, r, color) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function label(g, text, x, y, font, color, angle = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.fillStyle = color;
  g.font = font;
  g.textAlign = 'center';
  g.fillText(text, 0, 0);
  g.restore();
}

function roads(g, path, width, color) {
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke(new Path2D(path));
}

function land(g, path, fill) {
  g.fillStyle = fill;
  g.fill(new Path2D(path));
}

// The board continues over the edge of the page as an impression in
// indigo. The ranks turn to the bearing of Back Bay and break into the
// same three narrow lots as the diagram below. Each file opens slightly
// later than its neighbour, following the direction of the train.
export function cityBlocks(g,p) {
  if(p>=.137) return;
  const turn=ease(p,.006,.096);
  g.save();
  g.rotate(-.26);
  g.translate(-765,96);
  g.rotate(.26*(1-turn));
  g.scale(mix(116/89,1,turn),mix(116/96,1,turn));
  g.translate(765,-96);
  g.fillStyle='#2f4a6b';
  for(let x=-25;x<=21;x++) {
    const delay=.033*ease(x,-16,7);
    const split=ease(p-delay,.012,.063);
    const opacity=.42*(1-ease(p-delay,.018,.104));
    if(!opacity) continue;
    const w=mix(89,76,split), h=mix(32,25,split);
    for(let y=-13;y<=14;y++) {
      if((x+y)%2===0) continue;
      const i=x*89+(y%3)*6*split, j=y*96;
      g.globalAlpha=opacity;
      if(!split) g.fillRect(i,j,w,96);
      else for(let n=0;n<3;n++) g.fillRect(i,j+n*mix(32,30,split),w,h);
    }
  }
  g.restore();
}

// (0, 0) is the punch. All other coordinates on the diagram refer to it.
export function diagram(g) {
  g.fillStyle = stock;
  g.fillRect(-2600,-1500,5200,3000);
  g.save();
  g.rotate(-.26);
  for (let y=-18; y<18; y++) {
    for (let x=-32; x<32; x++) {
      const i = x*89 + (y%3)*6, j = y*96;
      if ((x+2*y)%11 === 2) continue;
      g.fillStyle = (x+3*y)%7 === 0 ? '#f6deb0' : '#f5e3ba';
      for (let n=0; n<3; n++) g.fillRect(i,j+n*30,76,25);
    }
  }
  g.restore();
  // The Charles sweeps round the northern edge of the Common.
  const river = 'M-2700 310 L-1290 74 Q-953 14 -635 -122 T-230 -195 Q-4 -190 60 -474 T530 -764 L900 -789';
  roads(g, river, 200, stock);
  roads(g, river, 178, '#9bcdc0');
  roads(g, river, 158, '#67afa7');
  g.setLineDash([62,11,28,19]);
  for (let i=0; i<9; i++) {
    g.save(); g.translate(-24*i, -65+i*15);
    roads(g,river,1.8,'#89c2b6'); g.restore();
  }
  g.setLineDash([]);
  const bridges = 'M-877 -224L-726 219 M-363 -506L-280 -52 M-134 -466L112 -205 M35 -459L296 -343';
  roads(g,bridges,21,stock);
  roads(g,bridges,10,'#598884');
  land(g,'M196 -690L335 -538L431 -598L516 -443L392 -390L461 -307L368 -256L439 -154L280 -80L342 39L493 -33L559 37L456 109L541 208L719 138L787 200L1048 177L1562 446L2360 -1910Z','#93c7bb');
  land(g,'M-198 -82L-30 -128L39 -84L-78 44L-172 34Z M-311 0L-221 -64L-188 46L-281 70Z','#99b58a');
  land(g,'M-1102 410L-900 233L-664 247L-566 318L-664 360L-924 299Z','#99b58a');
  roads(g,'M-1200 406 L-420 198 L-136 128 L267 -220 M-1010 607L-650 349L-494 349L-4 172L154 -191L299 -282 M-300 708L-176 307L-47 226L222 452L596 300 M-240 -95L-179 92L19 399L-53 1033 M308 -375L-160 -141 L-1013 194',13,stock);
  // Branches are deliberately flat ink, like die-cut station tape.
  const branch = 'M-1050 -828L-367 -145 Q-337 -115 -337 -72 L-337 75 Q-337 109 -311 135 L280 726';
  const branch2 = 'M-1400 716L-901 217Q-874 190 -834 190L-473 190Q-440 190 -410 160L86 -336Q113 -363 139 -363L391 -363';
  for (const [d,color] of [[branch,'#28786e'],[branch2,'#f5b73a']]) {
    roads(g,d,31,stock);
    roads(g,d,21,color);
  }
  for (const [x,y] of [[-610,-388],[-441,-219],[-337,-56],[-337,66],[-174,272],[-55,391],[-757,190],[-587,190],[-389,139],[-165,-85],[2,-252]]) {
    disc(g,x,y,10,ink); disc(g,x,y,6,stock);
  }
  label(g,'C H A R L E S   R I V E R',-581,-124,'italic 21px Georgia',ink,-.345);
  label(g,'C A M B R I D G E',-895,-285,'800 22px "DM Sans", sans-serif','#47726b',-.26);
  label(g,'S O U T H   E N D',-231,529,'800 22px "DM Sans", sans-serif','#47726b',-.26);
  label(g,'B A C K   B A Y',-580,82,'800 22px "DM Sans", sans-serif','#47726b',-.26);
  label(g,'H A R B O R',640,-107,'italic 21px Georgia',ink);
}

// Straight runs / forty-five degree bends. The moving endpoint and all
// station knocks use distance down this one polyline, including on rewind.
const stops = [[-1500,430],[-822,430],[-512,120],[-120,120],[0,0]];
const lengths = [0];
for (let i=1; i<stops.length; ++i) {
  lengths.push(lengths[i-1] + Math.hypot(stops[i][0]-stops[i-1][0],stops[i][1]-stops[i-1][1]));
}
const end = lengths.at(-1);

export function route(g, t) {
  const at = end * (.29 + .71*t);
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(...stops[0]);
  let x, y;
  for (let i=1; i<stops.length; ++i) {
    const u = Math.min(1, (at-lengths[i-1]) / (lengths[i]-lengths[i-1]));
    x = stops[i-1][0] + (stops[i][0]-stops[i-1][0])*u;
    y = stops[i-1][1] + (stops[i][1]-stops[i-1][1])*u;
    g.lineTo(x,y);
    if (u<1) break;
  }
  for (const [width,color] of [[50,stock],[39,ink],[31,red]]) {
    g.lineWidth=width; g.strokeStyle=color; g.stroke();
  }
  for (const [sx,sy,d,name] of [[-822,430,lengths[1],''],[-666,274,lengths[1]+221,'Fenway'],[-512,120,lengths[2],''],[-337,120,lengths[2]+175,''],[-120,120,lengths[3],'']]) {
    if (at<=d) continue;
    const k = Math.min(1, (at-d)/44);
    disc(g,sx,sy,k*21,ink); disc(g,sx,sy,k*15,stock);
    if (name) label(g,name,sx+68,sy+35,'900 28px "DM Sans", sans-serif',ink);
  }
  disc(g,x,y,30,ink);
  disc(g,x,y,22,stock);
  disc(g,x,y,13,red);
  if (t>.78) {
    g.save(); g.globalAlpha *= Math.min(1,(t-.78)/.2);
    label(g,'BOSTON',0,-105,'1000 72px "DM Sans", sans-serif',ink);
    label(g,'T H E   C A V E',44,107,'900 24px "DM Sans", sans-serif',ink);
    g.restore();
  }
}

export function punch(g,r) {
  disc(g,0,0,r+19,ink);
  disc(g,0,0,r+11,stock);
  disc(g,0,0,r+4,red);
  disc(g,0,0,r,gold);
  g.beginPath();
  g.arc(0,0,r,0,Math.PI*2);
  g.clip();
}
