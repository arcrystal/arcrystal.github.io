// Above and below. The moving cutaway, poster and interactive prints
// share their ink layers. All clocks below derive from a single position.
import { cityBlocks, diagram, route, punch, disc } from './sandbox-map.js';
import { skyline, streets, viaduct, train } from './sandbox-city.js';
import { cavern, foreground, mirror, lake, caveAir, drips } from './sandbox-cave.js';
import { shaft, shaftLights } from './sandbox-shaft.js';
import { arena, illumination } from './sandbox-arena.js';
import { between, ease, mix, mapAt, frameAt, STREET, ROOF } from './sandbox-plan.js';

function litArena(g) {
  arena(g);
  illumination(g,1);
}

const ink = '#10343c', paper = '#fff0cb', red = '#e54828', gold = '#ffcf58';
const specs = new Map([
  [diagram, [-2060,-1080,3890,2310,.82]],
  [skyline, [0,0,3000,900]], [streets,[0,0,3000,900]],
  [train,[-1490,-174,1500,178,1.5]], [viaduct,[0,0,3000,900]],
  [shaft,[0,0,3000,630]], [cavern,[0,0,3000,1000]],
  [arena,[790,450,1420,360,1.35]], [litArena,[790,450,1420,360,1.35]],
  [mirror,[0,0,1420,340]], [foreground,[0,0,3000,1000]],
]);

function sheet(w,h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  return canvas;
}

// Grain stays on the paper, never on the camera. Keep the dots stationary
// across scroll direction changes and independent of device pixel ratio.
function stock() {
  const canvas = sheet(256,256);
  const g = canvas.getContext('2d');
  const data = g.createImageData(256,256);
  let s=1967;
  const rand = () => (s = Math.imul(1664525,s)+1013904223 >>> 0) / 4294967296;
  for(let i=0;i<data.data.length;i+=4) {
    const light = rand()<.55;
    data.data[i] = light ? 255:26;
    data.data[i+1] = light ? 248:42;
    data.data[i+2] = light ? 220:36;
    data.data[i+3] = Math.pow(rand(),3)*24;
  }
  g.putImageData(data,0,0);
  for(let j=0;j<80;j++) {
    g.fillStyle = j%2?'#fff0cb39':'#10343c24';
    g.fillRect(rand()*256,rand()*256,rand()*3+.5,rand()+.3);
  }
  return canvas;
}

export function createPress() {
  const cache = new Map();
  const grain = stock();
  function plate(paint) {
    if(!cache.has(paint)) {
      const [x,y,w,h,res=1] = specs.get(paint);
      const d = paint===mirror ? 1 : res * (innerWidth<700 ? .84 : 1);
      const canvas = sheet(w*d,h*d);
      const ctx = canvas.getContext('2d');
      ctx.scale(canvas.width/w,canvas.height/h);
      ctx.translate(-x,-y);
      if (paint===mirror) mirror(ctx,plate(litArena));
      else paint(ctx);
      cache.set(paint,canvas);
    }
    return cache.get(paint);
  }
  function stamp(g,paint,dx=0,dy=0) {
    const [x,y,w,h] = specs.get(paint);
    g.drawImage(plate(paint), x+dx,y+dy,w,h);
  }

  function city(g,nose,offset) {
    stamp(g,skyline,offset*.72);
    stamp(g,streets,offset*.38);
    stamp(g,viaduct);
    // A directional headlamp and matching hub marks rotating with the run.
    g.save();
    g.translate(nose,600);
    g.fillStyle = '#ffda7b65';
    g.fill(new Path2D('M-12 -69L134 -92 116 -49 -12 -59Z'));
    stamp(g,train);
    for(let i=0;i<3;i++) for(const axle of [-56,-108,-370,-422]) {
      const a = (nose-axle)/21;
      disc(g,axle-490*i+11*Math.sin(a),-21-11*Math.cos(a),1.9,paper);
    }
    g.restore();
  }
  function cave(g,time,light,depth,island=1) {
    g.save();
    g.beginPath(); g.rect(0,0,3000,1000); g.clip();
    stamp(g,cavern);
    caveAir(g,time,light);
    g.save();
    g.translate(1500,665); g.scale(island,island); g.translate(-1500,-665);
    lake(g,plate(mirror),time,light);
    if (light===1) stamp(g,litArena);
    else {
      stamp(g,arena);
      illumination(g,light);
    }
    g.restore();
    drips(g,time);
    // Near stone moves further and clears first, letting the distant
    // waterfalls and the illuminated concourse come through the opening.
    g.translate(1500,440);
    g.scale(1+.18*depth,1+.32*depth);
    stamp(g,foreground,-1500,-440+78*depth);
    g.restore();
  }

  function stockLines(g,p,w,h,stacked) {
    g.save();
    g.fillStyle=paper; g.fillRect(0,0,w,h);
    const track=h*(stacked ? .962 : .885);
    const line=Math.max(3,Math.min(8,h*.008));
    g.translate(0,track);
    g.scale(ease(p,.84,1),1);
    for(let i=0;i<3;i++) {
      g.fillStyle=[red,gold,'#247973'][i];
      g.fillRect(0,i*line*1.33,w,line);
    }
    for(const x of [w*.08,w*.19,w*.30,w*.83,w*.94]) {
      disc(g,x,line*1.83,line*1.7,ink);
      disc(g,x,line*1.83,line*1.12,paper);
    }
    g.restore();
  }

  function travel(g,p,w,h) {
    const shot=frameAt(p,w,h);
    const {x,y,scale,nose,offset,pan,light,lantern,seam,pull,cx,cy,width,height,radius}=shot;
    if (pull>0) stockLines(g,p,w,h,shot.stacked);
    g.save();
    g.translate(cx,cy);
    if (pull>0) {
      g.beginPath();
      g.roundRect(-width/2,-height/2,width,height,[radius,radius,0,0]);
      for(const [size,color] of [[17,paper],[10,ink],[6,paper]]) {
        g.lineWidth=size*pull; g.strokeStyle=color; g.stroke();
      }
      g.clip();
    }
    g.fillStyle='#061923';
    g.fillRect(-width/2,-height/2,width,height);
    g.scale(scale,scale); g.translate(-x,-y);
    const top=y-height/(2*scale), bottom=y+height/(2*scale);
    const street=ROOF-seam;
    if(bottom>=street && top<=ROOF) {
      g.save(); g.translate(0,street);
      stamp(g,shaft);
      shaftLights(g,lantern);
      g.restore();
    }
    if(top<street) {
      g.save(); g.translate(0,street-STREET);
      city(g,nose,offset);
      if (p<.54) signal(g,x,pan,w,scale);
      g.restore();
    }
    if(bottom>=ROOF) {
      g.translate(0,ROOF);
      cave(g,between(p,.551,.986),light,1-ease(p,.55,.777),shot.island);
    }
    g.restore();
  }

  function signal(g,x,pan,w,scale) {
    // A close trackside signal passes faster than the girderwork.
    g.save();
    g.translate(x+(1.26-2.7*pan)*w/scale,0);
    g.fillStyle = ink;
    g.fillRect(-12,420,24,480);
    g.fillRect(-27,470,54,9);
    g.fillRect(-20,574,40,5);
    g.beginPath(); g.roundRect(-37,274,74,181,37); g.fill();
    for(let i=0;i<3;i++) {
      const cy = 314+51*i;
      disc(g,0,cy,24,'#091d25');
      disc(g,0,cy,18, i===2 ? gold : '#32525a');
      if(i===2) disc(g,-5,cy-4,9,paper);
    }
    g.restore();
  }

  function trip(g,p,w,h,top) {
    if(p>=.323) { travel(g,p,w,h); return; }
    const {t,opening,zoom,px,py}=mapAt(p,w,h,top);
    g.fillStyle = '#f3eee3'; g.fillRect(0,0,w,h);
    g.save();
    g.translate(px,py); g.scale(zoom,zoom);
    g.globalAlpha = ease(p,.025,.112);
    stamp(g,diagram);
    cityBlocks(g,p);
    g.globalAlpha = ease(p,.016,.069);
    route(g,t);
    g.restore();
    if(opening>0) {
      g.save();
      g.translate(px,py);
      punch(g,12+opening*Math.hypot(w,h)*.53);
      g.translate(-px,-py);
      travel(g,p,w,h);
      g.restore();
    }
  }

  // The page control replays a light wave. It starts and finishes in
  // the same illuminated state, even when paused during the descent.
  function illustration(g,kind,t,w,h) {
    const elevated = kind === 'city';
    const height = elevated ? 900 : 1000;
    const scale = Math.max(w/2995,h/height);
    g.fillStyle=ink; g.fillRect(0,0,w,h);
    g.save();
    g.translate(w/2,h/2);
    g.scale(scale,scale); g.translate(-1500,-height/2);
    if(elevated) {
      const parked = 1500 + Math.min(565, w/scale*.36);
      const span = w/(2*scale)+16;
      const nose = t < .48 ? mix(parked,1500+span+1490,t*t/(.48*.48))
        : mix(1500-span,parked,1-((1-t)/.52)**2);
      city(g,nose,0);
    } else {
      const light=1-ease(t,0,.21)+ease(t,.24,.89);
      const depth=Math.sin(Math.PI*t)**2;
      cave(g,t,light,depth*.31,1-.12*(1-ease(w/h,.86,1.22)));
    }
    g.restore();
  }

  function draw(canvas,kind,t,w,h,top=0) {
    const d = Math.min(devicePixelRatio||1,2,Math.sqrt(2550000/(w*h)));
    const pw=Math.round(w*d), ph=Math.round(h*d);
    if (canvas.width!==pw || canvas.height!==ph) {
      canvas.width=pw; canvas.height=ph;
    }
    const g=canvas.getContext('2d');
    g.setTransform(pw/w,0,0,ph/h,0,0);
    g.save();
    if (kind==='poster') trip(g,t,w,h,top);
    else illustration(g,kind,t,w,h);
    g.restore();
    g.fillStyle = g.createPattern(grain,'repeat');
    g.fillRect(0,0,w,h);
  }

  function release() {
    for(const layer of cache.values()) layer.width=1;
    cache.clear();
  }
  return { draw, cave, release, warm() {
    const next = [...specs.keys()].find(k=>!cache.has(k));
    if(next) plate(next);
  } };
}

export function mountBoston(host,scope) {
  if(!host) return null;
  const canvas = sheet(1,1);
  if (!canvas.getContext('2d')) return null;
  host.append(canvas);
  const press = createPress();
  let last, lastTop, width, height, lead, exit, hot=false;
  scope.add(() => { press.release(); canvas.remove(); });
  return { frame(t,y,h,w,vh) {
    // Let the first ranks print over the bottom margin of the ink wash.
    // The mask ends exactly at the join, below Chess's ratings and links.
    const overlap=t<1 ? Math.min(72,h*.1)*ease(y/vh,0,.32)*ease(y/vh,1,.84) : 0;
    if(overlap!==lead) {
      host.style.translate=overlap ? '0 -'+overlap+'px' : '';
      host.style.setProperty('--lead',overlap+'px');
      lead=overlap;
    }
    // No animation loop at rest. Retire the cached separations a screen
    // away so the other transitions have the whole texture budget again.
    if(y>=vh*2 || y+h<=-vh) {
      if (hot) { press.release(); canvas.width=1; last=null; hot=false; }
      return;
    }
    hot=true;
    if (y>=vh || y+h<=0) { if(y>0) press.warm(); return; }
    if(t!==last || w!==width || h!==height || (t===0 && y!==lastTop)) {
      press.draw(canvas,'poster',t,w,h,y-overlap);
      last=t; lastTop=y; width=w; height=h;
    }
    if (t<.18) press.warm();
    const fade = ease(-y/vh,0,.24);
    if(fade!==exit) {
      host.style.setProperty('--edge', (fade*21).toFixed(2)+'%');
      exit=fade;
    }
  }};
}
