// The Cave. Three print separations and a row of independently switched lamps.
// Coordinates are in the plane of a 3000 × 1000 poster. Inside each painter
// the origin shifts to the centre line through the plate and second base.
const ink = '#10343c', deep = '#09272e', teal = '#247973', jade = '#82bbaa';
const paper = '#fff0cb', gold = '#ffcf58', red = '#e54828', brick = '#a53325';
const tau = Math.PI * 2;

function pen(c, seed = 17) {
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const box = (color, x, y, w, h) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
  const oval = (color, x, y, a, b = a) => {
    c.fillStyle = color;
    c.beginPath(); c.ellipse(x, y, a, b, 0, 0, tau); c.fill();
  };
  const path = xy => {
    c.beginPath();
    c.moveTo(xy[0], xy[1]);
    for (let i = 2; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1]);
  };
  const shape = (color, ...xy) => { path(xy); c.fillStyle = color; c.fill(); };
  const line = (color, width, ...xy) => { path(xy); c.strokeStyle = color; c.lineWidth = width; c.stroke(); };
  const text = (str, color, x, y, w, h) => {
    c.save(); c.fillStyle = color; c.textAlign = 'center'; c.font = 'bold 60px Arial, sans-serif';
    c.translate(x, y); c.scale(w / c.measureText(str).width, h / 43);
    c.fillText(str, 0, 0); c.restore();
  };
  return { c, box, oval, shape, line, text, path, rand };
}

function glint({shape}, color, x, y, r) {
  const d = r * .16;
  shape(color, x, y - r, x + d, y - d, x + r * .69, y, x + d, y + d, x, y + r,
    x - d, y + d, x - r * .69, y, x - d, y - d);
}

export function cavern(c) {
  c.save(); c.translate(1500, 0);
  const p = pen(c, 98), { box, shape, line, rand } = p;
  box(ink, -1500, 0, 3000, 1000);
  // The reflection of the lights in the limestone behind the outfield.
  for (const [y, color] of [[0,'#15474b'],[55,'#1e6160'],[107,teal],[158,'#439681'],[200,jade]]) {
    const ridge = [];
    for (let x = -1500; x <= 1500; x += 50) ridge.push(x, y + .00033*x*x + rand()*32);
    shape(color, ...ridge, 1500,1000,-1500,1000);
  }
  // Fracture planes and fluting. The long, dark teeth are closest to the viewer.
  for (const [shade,body,edge,scale] of [
    ['#164a4d','#1c5b58',teal,1.26], [ink,'#15474b','#1a6260',.86], [deep,ink,'#164d51',.56],
  ]) {
    for (let x = -1560; x < 1580;) {
      const w = 26 + 95 * rand(), extent = Math.min(480, .00054*x*x);
      const h = (70 + extent + 60 * rand() + (rand() > .76 ? 110 : 0)) * scale;
      const tip = x + (.2 + rand()*.5)*w;
      shape(body, x-w*.45,0, x+w*1.34,0, x+w,h*.55, tip,h, x,h*.46);
      shape(shade, x-w*.45,0, x+w*.38,0, tip,h*.77, tip,h, x,h*.46);
      shape(edge, tip,h, x+w,h*.43, x+w,h*.61);
      const tooth = x + w*.68;
      shape(shade, tooth,0, x+w*.85,0, tooth,h*.78);
      for (let k = 0; k < 4; k++) {
        const t = k * .033;
        line(body, 1.3, x+w*(.75+t), h*.07, tip+w*t,h*.52);
      }
      x += w*.85;
    }
  }
  // A strip of shale where the street is sliced open.
  for (let x = -1540; x < 1520;) {
    const w = 50 + 175*rand(), y = 33 + rand()*27;
    shape(deep, x-8,0,x+w+18,0,x+w,y-16,x+w*.19,y,x-12,y*.8);
    line('#1d4c50', 2, x, y*.46, x+w*.41, y*.48,x+w*.92,y*.26);
    x += w;
  }
  for (let k = 0; k < 58; k++) {
    const x = (rand()-.5)*1890, y = rand()*240+60;
    if (Math.abs(x)>150 || y<133) glint(p, [jade,teal,paper][k%3], x, y, 1 + rand()**4 * 11);
  }
  c.restore();
}

// Octagonal slab caps cut for the crown over centre field. The right edges
// are shifted by hand below the left so the illusion survives tiny prints.
const capsPath = (
  'M-155 0h44l14 12v16h-21v-8h-27v32h27v-9h21v16l-14 13h-44l-13-13v-47Z ' +
  'M-89 72v-14h6l16-58h37l17 58h6v14h-37v-14h6l-2-8h-17l-2 8h6v14Z M-54 36h11l-5-21Z ' +
  'M-3 0h39v15h-6l9 37 10-37h-6v-15h37v15h-7l-17 57h-35l-17-57h-7Z ' +
  'M86 0h77v25h-20v-8h-27v11h21v16h-21v11h27v-8h20v25h-77v-15h7v-42h-7Z'
);

// Marquee bulbs run up from the wings and meet over the H in THE.
const bulbs = [];
for (let i=0; i<19; i++) {
  for (const side of [-1,1]) {
    if (i<6) bulbs.push([side*180,273-11*i]);
    else if (i<15) bulbs.push([side*(168-(i-6)*14),i<10 ? 201-(i-6)*2 : 186-(i-10)]);
    else bulbs.push([side*(56-(i-15)*15),161-(i-15)*2.5]);
  }
}

function scoreboard(p) {
  const {c,box,line,shape,oval,text} = p;
  for (const side of [-1,1]) {
    c.save(); c.scale(side,1);
    for (let x = 91; x <= 190; x += 84) {
      box(ink,x,373,9,21);
      shape(ink,x+7,380,x+44,380,x+7,393);
    }
    for (let j = 0; j < 3; j++) {
      const y = 207 + j*25, w = 310 - j*24;
      shape(ink,150,y,w+6,y-29,w-10,y-8,150,y+26);
      shape(red,150,y,w,y-30,w-13,y-14,150,y+17);
      line(gold,3,160,y+1,w-3,y-29);
    }
    // Two swallowtail flags.
    line(ink,3,174,132,174,215); oval(gold,174,132,4);
    shape(red,175,136,238,145,220,153,238,163,175,158);
    shape(brick,175,136,189,138,184,159,175,158);
    c.restore();
  }
  box(ink,-213,264,426,119);
  box(gold,-208,296,416,33);
  box(paper,-205,299,410,27);
  text('B O S T O N    S T A L A C T I T E S',ink,0,321,370,17);
  // Crooked top edge of a little enamel sign.
  shape(deep,-201,297,-201,195,-141,185,-141,170,-78,164,-78,148,0,134,
    78,148,78,164,141,170,141,185,201,195,201,297);
  shape(red,-195,289,-195,198,-135,189,-135,174,-72,168,-72,152,0,140,
    72,152,72,168,135,174,135,189,195,198,195,289);
  line(gold,2,-188,282,-188,202,-131,193,-131,177,-68,171,-68,155,0,143,
    68,155,68,171,131,177,131,193,188,202,188,282);
  line(brick,3,-180,283,180,283);
  text('T H E',ink,2,194,85,24);
  text('T H E',paper,0,191,85,24);
  const caps = new Path2D(capsPath);
  c.save(); c.translate(6,211);
  c.fillStyle = brick; c.fill(caps,'evenodd');
  c.translate(-2,-3); c.fillStyle = ink; c.fill(caps,'evenodd');
  c.translate(-3,-3); c.fillStyle = paper; c.fill(caps,'evenodd');
  c.restore();
  for (const [x,y] of bulbs) oval(brick,x,y,4.4);
  text('AWAY',jade,-161,353,50,11); text('BOS',paper,-164,372,43,11);
  box(deep,-122,335,324,42);
  for (let i=0;i<12;i++) {
    const x = -111+i*27;
    const color = i<9 ? jade : gold;
    if (i===9) box(teal,x-14,335,2,42);
    text('002000–––231'[i],color,x,353,10,12);
    text('101021–––560'[i],i<9?paper:gold,x,372,10,12);
  }
}

// Radius at the batter's eye and down the lines, projected in feet.
const project = (x,y) => [3.6*x / (1 + .00136*y), 803 - 1.35*y / (1 + .00136*y)];
const fence = [];
for (let i = -18; i <= 18; i++) {
  const t = i*Math.PI/72, r = 395 - 67*(i/18)**2;
  fence.push(project(r*Math.sin(t),r*Math.cos(t)));
}
const apron = [[198,156],[120,50],[72,1],[55,-21],[31,-38],[0,-48]];
const lawn = [...fence, ...apron.map(v=>project(...v)), ...apron.slice(0,-1).reverse().map(([x,y])=>project(-x,y))];
const rim = x => .00019*x*x;
const decks = [-1460,-1050,-690,-350,350,690,1050,1460].map(x => ({
  x, y: 174 - Math.min(55,Math.abs(x)/12) + rim(x)*.4, size: Math.abs(x)>500 ? 1.18 : .84,
}));

function standard(p, {x,y,size}) {
  const {c,shape,line,box} = p;
  c.save(); c.translate(x,y); c.scale(size,size);
  for (const s of [-1,1]) {
    line(ink,6,s*11,0,s*31,420);
    line(teal,1.8,s*9,0,s*28,420);
  }
  for (let i = 0; i < 13; i++) {
    const w = 12+1.5*i, h = 22+i*31;
    line(ink,3,-w,h,w,h,-w-1.5,h+31);
    line(ink,3,-w,h,w+1.5,h+31);
  }
  c.rotate(x>0 ? .115 : -.115);
  shape(ink,-58,-22,58,-22,51,26,-51,26);
  box(teal,-56,-21,112,3);
  box(deep,-46,-16,92,36);
  for (let i = -3; i <= 3; i++) for(let j = -1; j <= 1; j++) box('#699285',i*13-5,j*12-4,10,10);
  c.restore();
}

const shirts = [jade, teal, teal, '#569c86', red, brick, gold, paper, '#de804a', ink];
function crowd({box,rand}, a,b,rows,size,curve) {
  // A break in each block for the concrete stairs.
  for (let row = 0; row < rows; row++) {
    const step = size*1.65;
    for (let x = a; x < b; x += step*(.92+rand()*.45)) {
      const y = curve(x) + row*step;
      if (Math.abs(x/step+row*.31)%19 < 1.5) {
        box(teal,x,y,size*1.8,size*.6);
      } else {
        const pick = Math.floor(rand()*shirts.length);
        box(shirts[pick],x,y-size*rand(),size*1.46,size);
        if (pick%2===0) box(pick>4 ? paper : jade,x+size*.38,y-size*1.18,size*.72,size*.72);
      }
    }
  }
}

function stands(p) {
  const {c,line,shape,box,text} = p;
  for (const lamp of decks) standard(p,lamp);
  const ring = (y, thickness, color) => {
    const pts = [];
    for (let x = -1500; x <= 1500; x += 30) pts.push(x,y+rim(x));
    line(color,thickness,...pts);
  };
  const risers = [];
  for (let x = -1500; x <= 1500; x+=30) risers.push(x,286+rim(x));
  shape(deep,...risers,1500,1000,-1500,1000);
  for (let x = -1470; x < 1500; x += 84) {
    const y = 284+rim(x);
    line(ink,3,x,y-39,x,y+3);
    shape(x%4 ? red : gold,x,y-41,x+40,y-35,x,y-28);
    box(teal,x,y,6,31);
  }
  ring(287,10,ink); ring(279,4,paper); ring(292,5,teal);
  crowd(p,-1500,1500,7,4,x=>306+rim(x));
  ring(355,16,red); ring(346,4,paper); ring(365,3,teal);
  for (let x=-1476;x<1500;x+=45) {
    const y=355+rim(x);
    shape(gold,x-12,y,x-2,y-1,x,y-6,x+2,y-1,x+12,y,x+2,y+1,x,y+6,x-2,y+1);
  }
  crowd(p,-1500,1500,10,5.3,x=>379+rim(x));
  // A continuous wall wrapped round the outfield. Keep the joins in the panels.
  const edge = fence.flat(), top = fence.map(([x,y])=>[x,y-74]);
  shape(teal,...top.flat(),...fence.slice().reverse().flat());
  line(ink,8,...edge);
  for (let i=0;i<fence.length;i++) {
    const [x,y] = fence[i];
    line(ink,1.6,x,y-74,x,y);
    if (i%2===0) box('#418f80',x+3,y-69,2,65);
  }
  line(ink,9,...top.flat()); line(gold,4,...top.flat());
  for (const s of [-1,1]) {
    c.save(); c.scale(s,1);
    const [x,y] = fence.at(-1);
    box(ink,x-3,y-233,8,234);
    box(gold,x-4,y-233,5,230);
    for (let j=0;j<=77;j+=7) line(gold,2,x,y-230+j,x-13,y-228+j);
    line(gold,2,x-13,y-228,x-13,y-152);
    c.restore();
    c.save(); c.translate(s*491,474); c.rotate(s*.3);
    box(ink,-28,-15,56,30); text('328',paper,0,9,40,18);
    c.restore();
  }
  box(ink,-37,400,74,33); text('395',paper,0,425,49,21);
  for (let x=-324; x<=324;x+=648) {
    c.save(); c.translate(x,443); c.rotate(Math.sign(x)*.19);
    shape(ink,-57,-16,57,-16,51,6,0,21,-51,6);
    line(jade,2,-46,-8,-12,-8,-20,-1,-44,-1);
    line(jade,2,46,-8,12,-8,20,-1,44,-1);
    glint(p,gold,0,0,14);
    c.restore();
  }
  // Bullpens sweep back towards the camera.
  for (const side of [-1,1]) {
    c.save(); c.scale(side,1);
    shape(ink,565,514,1500,681,1500,1000,132,1000,127,835);
    const contour = x => 560+Math.max(0,660-x)*.55+(x-640)*.17;
    c.save();
    p.path([90,1000,565,510,1500,692,1500,1000]); c.clip();
    crowd(p,90,1500,19,7,contour);
    for (const [color,w,dy] of [[ink,38,0],[teal,21,-12],[paper,5,-22]]) {
      line(color,w,220,915+dy,672,725+dy,1500,867+dy);
    }
    crowd(p,110,1500,11,10,x=>759+Math.max(0,672-x)*.57+(x-672)*.17);
    c.restore();
    c.restore();
  }
  scoreboard(p);
}

function player(p, x,y, side, role) {
  const {c,shape,oval,line} = p;
  c.save(); c.translate(...project(x,y)); c.scale(side/(1+.0025*y),1/(1+.0025*y));
  const batter = role==='bat', crouch = role==='catch', pitch = role==='pitch';
  const h = crouch?10:21;
  const jersey = batter ? red : paper;
  shape('#145a55',-8,1,8,0,36,4,29,6);
  line(ink,5,-7,0,-4,-h*.43,0,-h*.55,7,-h*.28,10,1);
  line(paper,3,-8,-3,-2,-h*.56,3,-h*.44,8,-4);
  shape(jersey,-4,-h*.5,-6,-h,4,-h-1,5,-h*.48);
  line(jersey,3,-2,-h,-8,-h+4,-11,-h+(pitch?-3:7));
  line(jersey,3,2,-h,7,-h+5,pitch?15:10,-h+(pitch?8:2));
  oval(ink,1,-h-3,4); oval(brick,-1,-h-2,2.6);
  line(red,3,-5,-h-5,4,-h-5);
  if (batter) line(gold,3,-7,-h+4,-26,-h-6);
  c.restore();
}

function grass(p) {
  const {c,shape,path,line,oval} = p;
  const area = (col,pts) => shape(col,...pts.flatMap(v=>project(...v)));
  const diamond = (col,x,y,d) => area(col,[[x-d,y],[x,y+d],[x+d,y],[x,y-d]]);
  const arc = (x,y,r,from,to) => Array.from({length:33},(_,i)=>{
    const a = from+(to-from)*i/32;
    return [x+r*Math.sin(a),y+r*Math.cos(a)];
  });
  c.save();
  path(lawn.flat()); c.clip();
  shape('#5eb28a',...lawn.flat());
  // Alternating mower passes run parallel to the first-base line.
  for (let x=-510; x<510; x+=64) area('#4fa57f',[[x-60,-60],[x+450,450],[x+482,450],[x-28,-60]]);
  line('#cd7540',26,...fence.flat());
  line('#328368',4,...fence.map(([x,y])=>[x,y+15]).flat());
  // Infield dirt follows the arc centred on the pitching rubber.
  const infield = [[-7,-7],[-79,67],...arc(0,60,95,-.97,.97),[79,67],[6,-7]];
  area('#d77540',infield);
  diamond('#3c9973',0,63.6,53);
  diamond('#53ab7b',0,63.6,48);
  for (const [x,y] of [[-64,64],[0,127],[64,64],[0,0],[0,60]]) {
    oval('#de8741',...project(x,y),32,12);
    if (y===60) line(paper,3,-8,727,8,727);
    else diamond(paper,x,y,3.5);
  }
  for (const s of [-1,1]) {
    line(paper,2.3,...project(s*235,235),...project(-s*7,-7));
    line(paper,1.6,...project(s*7,-5),...project(s*3,-5),...project(s*3,6),...project(s*7,6),...project(s*7,-5));
    line(paper,1.8,...project(s*80,41),...project(s*75,36),...project(s*61,41));
    oval(teal,...project(s*35,-16),23,9); oval(paper,...project(s*35,-16),15,5);
  }
  line(paper,2,...project(36,29),...project(67,60));
  line('#e3a449',15,...lawn.slice(fence.length-1).flat(),...lawn[0]);
  c.restore();
  line(ink,6,...lawn.slice(fence.length-1).flat(),...lawn[0]);
  line(gold,2,...lawn.slice(fence.length-1).flat(),...lawn[0]);
  for (const s of [-1,1]) {
    // The edges of the dugouts follow the angle of the warning track.
    c.save(); c.scale(s,1);
    shape(ink,300,797,406,747,499,689,556,701,356,811);
    shape(red,309,805,507,697,558,706,360,817);
    line(paper,4,314,805,510,698);
    for (let i=0;i<12;i++) {
      const x=312+15*i;
      const y=795-7*i-Math.max(0,i-6)*2;
      oval(ink,x,y+1,6,4); oval(s<0?paper:red,x-1,y-2,5,3);
    }
    c.restore();
  }
  for (const [x,y] of [[-155,221],[4,303],[169,234],[-83,90],[-36,150],[62,134],[76,71]]) player(p,x,y,Math.sign(x));
  player(p,0,60,1,'pitch'); player(p,-5,0,-1,'bat'); player(p,0,-12,-1,'catch');
}

export function ballpark(c) {
  c.save(); c.translate(1500,0);
  const p = pen(c);
  stands(p);
  grass(p);
  c.restore();
}

// Backlit silhouettes on the rail. Raised hands and a pair of souvenir
// pennants cross into the middle ground as the camera passes.
function fan(p, x,y,scale, facing, cheer) {
  const {c,shape,line,oval} = p;
  c.save(); c.translate(x,y); c.scale(scale*facing,scale);
  const jacket = deep, light = cheer ? teal : ink;
  shape(jacket,-28,94,-24,24,-10,11,7,9,24,23,35,94);
  if (cheer) {
    for (const side of [-1,1]) {
      c.save(); c.scale(side,1);
      shape(jacket,8,15,30,5,45,-26,54,-22,40,16,17,36);
      oval(jacket,51,-26,6,7);
      line(light,1.5,14,14,30,6,44,-24);
      c.restore();
    }
  } else {
    shape(jacket,20,22,46,37,68,14,72,18,52,52,23,47);
    oval(jacket,71,14,5,6);
    line(light,2,9,13,20,23,46,38,65,17);
  }
  oval(jacket,0,0,14,17);
  shape(jacket,-15,-3,-11,-16,-4,-21,8,-19,14,-10,26,-3,12,-3);
  line(light,2,-13,-11,-8,-18,2,-20,10,-16,13,-10,25,-4);
  shape(light,11,12,5,28,14,58,14,32,19,22);
  c.restore();
}

function pennant(p,x,y,s) {
  const {c,shape,line,text} = p;
  c.save(); c.translate(x,y); c.scale(s,s);
  line(deep,7,0,0,0,307);
  line(gold,2,2,0,2,290);
  shape(brick,3,3,164,46,3,91);
  shape(red,3,3,164,46,15,77);
  shape(paper,3,3,15,6,15,76,3,90);
  line(gold,3,18,10,154,46,17,72);
  text('S',ink,48,63,38,40);
  text('S',paper,45,60,38,40);
  glint(p,gold,89,44,13);
  c.restore();
}

export function foreground(c) {
  c.save(); c.translate(1500,0);
  const p = pen(c,320);
  p.shape(ink,-1500,806,0,913,1500,806,1500,1000,-1500,1000);
  p.line(teal,6,-1500,805,0,910,1500,805);
  for (let x=-1500; x<1510; x+=61+34*p.rand()) {
    fan(p,x,918-Math.abs(x)*.097+p.rand()*29,.87+p.rand()*.37,x>0?-1:1,p.rand()>.4);
  }
  p.shape(deep,-1500,864,0,977,1500,864,1500,1000,-1500,1000);
  for (const [x,y,a,s] of [[-739,536,-.32,1.21],[610,613,.32,.99],[1047,519,.25,.96]]) {
    c.save(); c.translate(x,y); c.rotate(a);
    pennant(p,0,0,s); c.restore();
  }
  for (let x=-1430;x<1670;x+=190+74*p.rand()) {
    fan(p,x,939-Math.abs(x)*.204+53*p.rand(),1.9+p.rand()*.77,x>0?-1:1,p.rand()>.48);
  }
  c.restore();
}

export function lamps(c, progress) {
  c.save(); c.translate(1500,0);
  const p = pen(c), {box,shape,oval} = p;
  if (progress < 1) {
    c.globalAlpha = .52 * (1-progress);
    box(deep,-1500,0,3000,1000);
    c.globalAlpha = 1;
  }
  // The sign also carries the switch-on sequence in a portrait crop,
  // where the towers themselves can be entirely off the page.
  for (let i=0;i<bulbs.length;i++) {
    const [x,y] = bulbs[i];
    const t = Math.min(1, (progress - i*.021)*6);
    if (t<=0) break;
    c.globalAlpha = t;
    oval(gold,x,y,3.7);
    oval(paper,x,y,2.4);
    if (t<1) glint(p,paper,x,y,15*Math.sin(Math.PI*t));
  }
  for (let i=0; i<decks.length; i++) {
    const {x,y,size} = decks[i];
    const k = Math.min(1, (progress - i*.092)*3.2);
    if (k<=0) continue;
    const flash = 4*k*(1-k);
    // Rake the crowd first, then pick out the turf.
    const target = -x*.18, reach = 810-Math.abs(x)*.18;
    const shaft = c.createLinearGradient(x,y,target,reach);
    shaft.addColorStop(0,'#fff0cbb0');
    shaft.addColorStop(.54,'#ffcf583a');
    shaft.addColorStop(1,'#ffcf5808');
    c.globalAlpha = k*(.52+flash*.36);
    shape(shaft,x-43*size,y, x+43*size,y, target+224,reach, target-224,reach);
    shape(shaft,x-34*size,y, x-29*size,y, target-170,reach, target-207,reach);
    if (flash>0) {
      c.globalAlpha = .24*flash;
      oval(gold,target,reach,228,55);
    }
    c.save(); c.translate(x,y); c.scale(size,size); c.rotate(x>0 ? .115 : -.115);
    c.globalAlpha = k;
    box('#ffcf5844',-50,-20,100,42);
    for (let col=-3;col<=3;col++) for (let row=-1;row<=1;row++) {
      box((col+row)%3?paper:gold,col*13-5,row*12-4,10,10);
    }
    glint(p,paper,i%2?33:-33,-7,27+38*flash);
    glint(p,paper,i%2?-17:17,9,17+14*flash);
    c.restore();
  }
  c.restore();
}
