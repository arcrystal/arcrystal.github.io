// Above and below. The scrolling transition, finished poster and page
// illustrations share the same seven separations, painted once at print
// resolution. Only the camera, train, lighting and ball move between frames.
import { diagram, route, punch, disc } from './random-map.js';
import { skyline, streets, viaduct, train } from './random-city.js';
import { cavern, ballpark, foreground, lamps } from './random-cave.js';
import { between, ease, mix, printBox, viewAt } from './random-plan.js';
import { foulBall } from './random-game.js';

const ink = '#10343c', paper = '#fff0cb', red = '#e54828', gold = '#ffcf58';
const specs = new Map([
  [diagram, [-2060,-1080,3890,2310,.82]],
  [skyline, [0,0,3000,900]], [streets,[0,0,3000,900]],
  [train,[-1490,-174,1500,178,1.5]], [viaduct,[0,0,3000,900]],
  [cavern,[0,0,3000,1000]], [ballpark,[0,0,3000,1000]], [foreground,[0,0,3000,1000]],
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
      const d = res * (innerWidth<700 ? .84 : 1);
      const canvas = sheet(w*d,h*d);
      const ctx = canvas.getContext('2d');
      ctx.scale(canvas.width/w,canvas.height/h);
      ctx.translate(-x,-y);
      paint(ctx);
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
  function cave(g,lit,depth) {
    stamp(g,cavern);
    stamp(g,ballpark);
    stamp(g,foreground,0,depth*50);
    lamps(g,lit);
  }

  function travel(g,p,w,h) {
    const {x,y,scale,nose,offset,drop,pan} = viewAt(p,w,h);
    const roof = h*.5+(900-y)*scale;
    // Bleed the dark silhouettes beyond the rail of the near stand
    // on tall displays. The entire scoreboard fits above home plate.
    g.fillStyle = '#09272e'; g.fillRect(0,0,w,h);
    g.save();
    g.translate(w*.5-x*scale, h*.5-y*scale);
    g.scale(scale,scale);
    if(roof<h+1) {
      g.save(); g.translate(0,900);
      cave(g,ease(p,.582,.713),1-drop);
      g.restore();
    }
    if(roof>0) {
      city(g,nose,offset);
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
    g.restore();
    if (p>.698) foulBall(g,between(p,.698,.85),w,h,w*.5+(1498-x)*scale, h*.5+(1684-y)*scale);
  }

  function trip(g,p,w,h) {
    if(p>=.323) { travel(g,p,w,h); return; }
    const t = ease(p,.026,.215);
    const opening = ease(p,.214,.323);
    const zoom = Math.max(w/2720,h/1500,Math.min(1.45,w/560,Math.max(h/960,w/1830))*(.93+.33*t+.6*opening));
    const px = w*.5+(1-t)*675*zoom;
    const py = h*.5-(1-t)*308*zoom;
    g.fillStyle = '#f1efeb'; g.fillRect(0,0,w,h);
    g.save();
    g.translate(px,py); g.scale(zoom,zoom);
    g.globalAlpha = ease(p,0,.09);
    stamp(g,diagram);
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

  // Two views registered to a single line at street level. A framing
  // arch borrows its curve from the bridge and the seams of the ball.
  function poster(g,p,w,h) {
    const {left,top,width,height,stacked} = printBox(w,h);
    // Print the arch inside the ball before the last stitch leaves the
    // frame. By the time we retire the field the paper fully covers it.
    const reveal = ease(p,.814,.972);
    g.save();
    g.globalAlpha = ease(p,.834,.87);
    g.fillStyle = paper; g.fillRect(0,0,w,h);
    g.restore();
    g.save();
    // A transit line turns into a rule across the foot of the poster.
    const track = h*(stacked ? .962 : .885);
    const line = Math.max(3,Math.min(8,h*.008));
    g.translate(0,track);
    g.scale(ease(p,.86,1),1);
    for(let i=0;i<3;i++){
      g.fillStyle=[red,gold,'#247973'][i];
      g.fillRect(0,i*line*1.33,w,line);
    }
    for(const x of [w*.08,w*.19,w*.30,w*.83,w*.94]) {
      disc(g,x,line*1.83,line*1.7,ink);
      disc(g,x,line*1.83,line*1.12,paper);
    }
    g.restore();
    if (!reveal) return;
    g.save();
    g.translate(mix(w*.56,left+width*.5,reveal),mix(h*.39,top+height*.5,reveal));
    g.scale(reveal,reveal);
    const radius = Math.min(width*.49,height*.42);
    g.beginPath();
    g.roundRect(-width/2,-height/2,width,height,[radius,radius,0,0]);
    g.lineWidth=17; g.strokeStyle=paper; g.stroke();
    g.lineWidth=10; g.strokeStyle=ink; g.stroke();
    g.lineWidth=6; g.strokeStyle=paper; g.stroke();
    g.clip();
    const s = Math.max(width/2990,height/1900);
    g.scale(s,s);
    g.translate(-1500,-950);
    city(g, 1500+Math.min(width/s*.32,650)-520*(1-ease(p,.873,1)),0);
    g.translate(0,900);
    cave(g,1,0);
    g.restore();
  }

  // Full-size plates on /random/. Run a complete train past the reader,
  // or send the next pitch out over the seats.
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
    } else cave(g,1,0);
    g.restore();
    if(!elevated && t>0 && t<1) {
      foulBall(g,between(t,0,.76),w,h,w/2-2*scale,h/2+284*scale);
      if(t>.76) {
        g.save(); g.beginPath(); g.arc(w/2,h/2,Math.hypot(w,h)*.51*ease(t,.76,1),0,2*Math.PI); g.clip();
        illustration(g,kind,0,w,h);
        g.restore();
      }
    }
  }

  function draw(canvas,kind,t,w,h) {
    const d = Math.min(devicePixelRatio||1,2,Math.sqrt(2550000/(w*h)));
    const pw=Math.round(w*d), ph=Math.round(h*d);
    if (canvas.width!==pw || canvas.height!==ph) {
      canvas.width=pw; canvas.height=ph;
    }
    const g=canvas.getContext('2d');
    g.setTransform(pw/w,0,0,ph/h,0,0);
    g.save();
    if (kind==='poster') {
      if(t<.87) trip(g,t,w,h);
      if(t>.814) poster(g,t,w,h);
    } else illustration(g,kind,t,w,h);
    g.restore();
    g.fillStyle = g.createPattern(grain,'repeat');
    g.fillRect(0,0,w,h);
  }

  function release() {
    for(const layer of cache.values()) layer.width=1;
    cache.clear();
  }
  return { draw, release, warm() {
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
  let last, width, height, lead, exit, hot=false;
  scope.add(() => { press.release(); canvas.remove(); });
  return { frame(t,y,h,w,vh) {
    // No animation loop at rest. Retire the cached separations a screen
    // away so the other transitions have the whole texture budget again.
    if(y>=vh*2 || y+h<=-vh) {
      if (hot) { press.release(); canvas.width=1; last=null; hot=false; }
      return;
    }
    hot=true;
    if (y>=vh || y+h<=0) { if(y>0) press.warm(); return; }
    if(t!==last || w!==width || h!==height) {
      press.draw(canvas,'poster',t,w,h);
      last=t; width=w; height=h;
    }
    if (t<.18) press.warm();
    // Return the unprinted border to the warm paper the Science storm lifts.
    const entry = ease(y/vh,0,.24);
    if (entry!==lead) {
      host.style.setProperty('--lead', (entry*17).toFixed(2)+'%');
      lead=entry;
    }
    const fade = ease(-y/vh,0,.24);
    if(fade!==exit) {
      host.style.setProperty('--edge', (fade*21).toFixed(2)+'%');
      exit=fade;
    }
  }};
}
