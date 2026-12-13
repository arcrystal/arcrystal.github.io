// The Boston section through the earth. The same coordinates register the
// switchback treads, lamps and travelling reflection on their brass rails.
const deep = '#061923', navy = '#0c2935', slate = '#124454', teal = '#21737a';
const ochre = '#b9592d', iron = '#573135', brass = '#e78a40', sun = '#ffcf58', shell = '#fff0cb';
const flights = [
  [-94,-2,152,124], [152,124,-157,275], [-157,275,117,412], [117,412,-34,490],
];

function pens(c) {
  function fill(color,d) { c.fillStyle = color; c.fill(new Path2D(d)); }
  function line(color,width,d) { c.strokeStyle=color; c.lineWidth=width; c.stroke(new Path2D(d)); }
  function box(color,x,y,w,h) { c.fillStyle=color; c.fillRect(x,y,w,h); }
  function round(color,x,y,r) { c.fillStyle=color; c.beginPath(); c.arc(x,y,r,0,2*Math.PI); c.fill(); }
  return {fill,line,box,round};
}

function beds(c,{box,fill,line}) {
  let seed = 139;
  const random = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296);
  // Hewn blocks of the first retaining wall over bands of tilted shale.
  box(deep,-1500,0,3000,630);
  box(iron,-1500,0,3000,70);
  for (let i=0;i<3;i++) for (let x=-1560+i%2*37;x<1500;x+=76) {
    box(i===0 ? '#713934' : ochre,x,3+i*18,73,15);
    box('#a74d31',x,3+i*18,69,4);
  }
  const levels=[
    [42,ochre,brass],[81,'#8d412d','#c16332'],[136,'#693336','#af4f2f'],
    [187,'#4e3033','#94432c'],[245,'#382b33','#62353a'],
    [301,'#20303a','#563038'],[360,navy,'#30404a'],[435,'#0a212f','#12404b'],
    [518,deep,navy],
  ];
  const ridge = x => -36*Math.sin(.007*x+.8)+19*Math.cos(.019*x)-9*Math.sin(.027*x);
  for(const [y,color,edge] of levels) {
    const row = x => y + Math.min(.23+y/200,.94)*ridge(x);
    let x = -1550;
    let d = 'M-1550 '+row(x);
    while (x<1500) {
      x+=18+random()*103;
      d+='L'+x+' '+(row(x)+12*random());
    }
    fill(color,d+'V630H-1550Z');
    line(edge,3,d);
    for(let j=0;j<155;j++){
      const x = random()*3000 - 1500, w = 9+83*random(), y0=row(x)+17+37*random();
      const y1 = y0+(row(x+w)-row(x))*.9;
      fill(j%2 ? edge : '#130f232b','M'+x+' '+y0+'l12 -4L'+(x+w)+' '+y1+'l-23 2Z');
    }
  }
  // Near-vertical fault lines cut across the sediment, then lose themselves
  // in blue. Each face has a thick shadow and a single chipped edge.
  for(let side of [-1,1]) {
    c.save();
    c.scale(side,1);
    for(let x=245; x<1480; x+=160+160*random()) {
      c.save();
      c.translate(x,55+random()*126);
      c.scale(.55+random(),.75+random()*.24);
      fill('#080e2147','M0 0L40 90L33 109L97 178L33 147L49 190L31 245L48 238L98 368L-7 214L25 164L-2 115L25 124L14 96Z');
      line('#ffd38a35',2,'M9 23L40 90L33 109L97 178 M49 190L31 245L48 238L82 314');
      c.restore();
    }
    // Steam pipe disappears into the shaft collars.
    box(deep,174,44,1380,29);
    box('#933c25',174,43,1380,19);
    box(brass,174,45,1380,4);
    box('#df7441',174,51,1380,5);
    for(let x=292;x<1500;x+=179) {
      box(deep,x-4,38,21,31); box('#ca5931',x,39,13,26); box(brass,x,41,12,6);
      box('#743937',x,55,13,7);
    }
    c.restore();
  }
}

function grotto(c,{box,fill,line,round}) {
  // The rock fractures here. The warm brick chamber at the top narrows
  // into a winding blue cleft seen sideways, then drops into open air.
  fill(deep,'M-174 0H8L35 23L68 17L144 37L227 15L276 52L265 121L313 153L283 197L237 181L210 263L246 283L280 361L229 379L311 438L384 425L486 491L647 543L450 544L398 589L348 562L219 598L171 579L142 613H-297L-368 579L-437 603L-635 546L-376 447L-305 381L-244 297L-282 226L-223 161L-234 85L-198 55Z');
  fill('#0e3442','M-161 0H-32L94 69L181 52L238 93L179 210L187 361L342 493L195 561L-40 602L-290 509L-304 444L-205 338L-247 186L-100 107Z');
  fill('#205967','M-61 104L93 198L33 228L111 318L77 366L188 420L145 461L217 517L91 557L-145 562L-233 512L-184 382L-82 320L-116 214Z');
  fill('#20848a','M-32 227L47 327L10 398L80 345L99 414L172 487L112 524L-25 548L-168 515L-134 429L-57 377Z');
  fill('#69c1ad','M18 399L12 482L65 450L85 493L44 517L-123 521L-82 468L-61 481L-48 408L-27 441Z');
  // Columns in the depths.
  fill('#133947','M-196 145L-100 193L-83 265L-91 252L-74 360L-53 385L-79 342L-61 440L-71 419L-111 491L-208 499L-229 415L-157 316L-195 259Z M117 193L96 225L121 245L95 256L53 320L79 308L55 374L79 362L111 454L88 464L112 522L246 476L173 387L181 340L151 353L170 303Z');
  fill(teal,'M-105 314L-78 362L-53 385L-79 342L-62 439L-71 419L-109 492L-95 438L-80 412Z M55 374L78 362L111 454L78 391Z');
  // Repeated masonry arches, open to the light at the mouth.
  for(const [y,x,n] of [[119,-165,5],[265,-130,4]]) {
    box(deep,x-5,y-59,67*n+10,8);
    box('#824e36',x-5,y-59,67*n+10,2);
    for(let i=0;i<n;i++) {
      c.save(); c.translate(x+i*67,y);
      fill('#09212c','M0 0V-52H68V0H58V-16A24 24 0 0 0 10 -16V0Z');
      line('#86523c',2,'M9 0V-16A25 25 0 0 1 59 -16V0');
      box('#0a2230',-1,0,12,21);
      box('#0a2230',58,0,11,21);
      c.restore();
    }
    box('#0a2230',x-2,y+16,n*67+2,10);
    box('#163744',x-2,y+16,n*67+2,2);
    for (let u=0;u<=n;u++) {
      const x0 = x+u*67;
      box(navy,x0-7,y-27,15,5);
      box('#b27d4c',x0-6,y-27,13,1.5);
      box('#b27d4c',x0-1,y-18,2,20);
    }
  }
  // The entrance cuts through a shaft of afternoon sun.
  fill('#a65b2c','M-152 0H-26L125 103L-32 151L-152 38Z');
  fill('#ec9641','M-144 0H-37L114 111L61 123Z');
  fill(sun,'M-122 0H-63L110 117L75 122Z');
  fill(shell,'M-105 0H-91L75 108Z');
  fill('#d98236','M-12 0H36L210 94L145 86Z');
  fill('#ffcc63','M3 0H21L162 81Z');
  for(const side of [-1,1]) {
    c.save(); c.scale(side,1);
    // Fluted piers give the way down a human scale.
    box(deep,180,17,45,288);
    box('#a4532d',180,26,27,260);
    for(let x=180;x<=201;x+=7)box('#643530',x,26,3,260);
    for(let y of [30,105,187,260]) {
      box(deep,173,y,60,13);
      box(brass,173,y,40,3);
      box(ochre,174,y+4,36,5);
    }
    box('#8c412c',172,13,65,17); box(brass,172,13,46,3);
    // Loops of service cable vanishing into the side galleries.
    for(let y of [0,8,13]) {
      c.save(); c.translate(0,y);
      line(deep,3,'M210 47Q287 200 494 99Q632 204 812 111M198 289Q275 366 422 277');
      c.restore();
    }
    line(deep,4,'M490 108V65M812 119V65M196 125V413');
    for(const [x,y] of [[494,100],[812,111],[422,277],[642,432]]) {
      box(deep,x-6,y-14,12,32);
      box('#6a4542',x-4,y-14,2,30);
      round(brass,x,y,3);
    }
    // Reverse arch light below the cut, fixed to the rock wall.
    line(navy,4,'M207 289Q424.5 330 642 432');
    for(let y=102;y<339;y+=19)line('#72756b',2,'M191 '+y+'h9');
    // Lower crevices catch a few strokes of upward light.
    fill('#124452','M367 360L273 399L317 395L286 415L349 442L301 415Z M314 469L472 498L433 498L474 524Z M435 460L499 461L572 514Z');
    fill('#091d29','M201 298L207 323L194 371L194 344L185 354L171 392L176 320Z M178 320L162 353L154 327L154 372L143 330L140 345L132 282Z');
    fill('#19505a','M161 325L162 353L154 327L153 356L149 311Z M175 320L171 392L178 348Z');
    fill(teal,'M449 490L491 504L538 525Z M201 365L212 411L241 425L219 418Z');
    // Side cables are suspended above a distant line of service lamps.
    for (let i=0; i<4; i++) {
      const x=291+i*86,y=383+35*i;
      const k = (x-207)/435;
      const start=289+82*k+61*k*k;
      line(navy,3,'M'+x+' '+start+'V'+y);
      round('#fff0cb22',x,y,9); round(sun,x,y,3);
    }
    c.restore();
  }
}

function switchback(c,draw) {
  const {fill,line,box,round}=draw;
  for(const [x0,y0,x1,y1] of flights) {
    c.save(); c.translate(x0,y0); c.scale(x1<x0?-1:1,1);
    const width=Math.abs(x1-x0),h=y1-y0,steps=Math.round(width/11);
    const slope = 'L'+width+' '+h;
    fill(deep,'M0 -2'+slope+'v24L0 23Z');
    fill('#753634','M0 0'+slope+'v10L0 10Z');
    line(brass,3,'M0 14l'+width+' '+h);
    for(let j=0;j<steps;j++) {
      const x=j*width/steps, y=j*h/steps, w=width/steps;
      box(ochre,x,y,w+1,7);
      box(sun,x,y,w+1,2.5);
      if(j%2===0){
        box(deep,x,y-23,3,25);
        box('#d8873c',x,y-23,1,25);
      }
    }
    for(const [color,y,weight] of [[deep,-23,6],[sun,-25,2.5],[deep,-12,2]]) {
      line(color,weight,'M0 '+y+'l'+width+' '+h);
    }
    // Landing truss and caged lamps.
    fill(deep,'M'+width+' '+h+'h54v76l-22 -42h-32Z');
    box(deep,width-2,h,62,20); box(brass,width,h,59,4);
    box(deep,width+29,h-60,6,60);
    const x=width+32,y=h-53;
    round('#ffbb4436',x,y,26); round('#ffcc552e',x,y,17);
    fill(deep,'M'+x+' '+(y-15)+'l12 10 -4 21h-16l-4 -21Z');
    box(sun,x-6,y-5,12,15);box(shell,x-3,y-5,6,12);
    box(deep,x-12,y-6,24,3);
    c.restore();
  }
  // A few people, already tiny against the first chamber.
  for(const [x,y,dir] of [[-11,41,1],[13,52,1],[77,159,-1],[-87,239,-1],[-95,306,1],[36,372,1],[68,437,-1]]) {
    c.save(); c.translate(x,y); c.scale(dir,1);
    round(deep,1,-29,4.5);
    fill(deep,'M-5 -22L0 -25L5 -21L7 -13L12 -11L11 -9L4 -10L4 -5L10 -1L10 6H6L5 1L0 -2L-4 1H-8L-5 -5Z');
    line(brass,1.5,'M-5 -20L-4 -23L0 -25');
    c.restore();
  }
  fill(deep,'M-514 512L-352 524L-228 485L-193 511L-149 494L-171 466L-83 488L-34 491L-25 515L35 521L53 503L183 482L139 505L265 488L313 522L337 535L625 554V630H-610Z');
  line(teal,3,'M-171 466L-83 488L-34 491 M53 503L183 482L139 505L265 488');
}

export function shaft(c) {
  c.save();
  c.beginPath(); c.rect(0,0,3000,630); c.clip();
  c.translate(1500,0);
  const draw = pens(c);
  beds(c,draw);
  grotto(c,draw);
  switchback(c,draw);
  draw.box(deep,-1500,624,3000,6);
  c.restore();
}

export function shaftLights(c,t) {
  const y = 490*t;
  if(t<=0 || t>=1) return;
  const [x0,y0,x1,y1] = flights.find(([, , , end]) => y<=end);
  const x = x0+(x1-x0)*(y-y0)/(y1-y0);
  const {round,fill}=pens(c);
  c.save(); c.beginPath(); c.rect(0,0,3000,630); c.clip();
  c.translate(1500+x,y-12);
  c.globalAlpha = Math.min(1,t*14,(1-t)*9);
  round('#ffc35b24',0,0,54); round('#ffb62f42',0,0,34); round('#ffca5360',0,0,18);
  fill(sun,'M-33 0L-6 -4L0 -32L5 -4L33 0L5 4L0 32L-6 4Z');
  round(shell,0,0,7);
  c.restore();
}
