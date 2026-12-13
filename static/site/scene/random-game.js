import { between, ease, mix, flyBall } from './random-plan.js';
import { disc } from './random-map.js';

const paper = '#fff0cb', red = '#e54828', ink = '#10343c', gold = '#ffcf58';

// Two ranks of hand-set stitches follow the tangents of opposing arcs.
function ball(g,x,y,r,turn) {
  g.save();
  g.translate(x,y); g.rotate(turn); g.scale(r/100,r/100);
  disc(g,0,0,102,ink);
  disc(g,0,0,99,paper);
  g.beginPath(); g.arc(0,0,99,0,Math.PI*2); g.clip();
  g.fillStyle = '#f2bc62';
  g.fill(new Path2D('M-114 -3Q-36 126 110 26L110 111H-115Z'));
  g.strokeStyle = red;
  g.lineCap = 'round';
  for(let side=0; side<2; side++) {
    g.rotate(Math.PI);
    g.lineWidth = 2;
    g.beginPath(); g.arc(131,0,94,2,4.3); g.stroke();
    if (r<17) continue;
    g.lineWidth = 3;
    for(let i=-9;i<=9;i++) {
      g.save(); g.translate(131,0); g.rotate(i*.098);
      g.beginPath(); g.moveTo(-100,2); g.lineTo(-94,-1); g.lineTo(-88,2); g.stroke();
      g.restore();
    }
  }
  g.restore();
}

function burst(g, x,y, radius, count) {
  g.save(); g.translate(x,y);
  for (let i=0;i<count;i++) {
    g.rotate(2*Math.PI/count);
    const k = radius*(.72+.28*Math.sin(12.48*i*i));
    g.fillStyle = i%3===0 ? paper : gold;
    g.beginPath(); g.moveTo(-k*.025,k*.22); g.lineTo(k*.038,k*.22);
    g.lineTo(0,k); g.fill();
  }
  g.restore();
}

// Screen-space ink radiates from the actual contact point, even when
// the plate is offset by the last push of the camera.
export function foulBall(g,t,w,h,bx,by) {
  const swing = ease(t,0,.18);
  const f = flyBall(t,w,h);
  const x = mix(bx,w*.5,ease(t,.18,.85)) + f.x;
  const y = mix(by-h*.065*(1-swing),h*.5,ease(t,.18,.9)) + f.y;
  if (t>.18 && t<.65) {
    const impact = between(t,.18,.65);
    g.save();
    g.globalAlpha = 1-ease(impact,.18,.75);
    burst(g,bx,by,Math.min(w,h)*.23*Math.sqrt(impact),22);
    g.restore();
  }
  // Paper slips from the upper deck. A wave of camera flashes in the stands.
  if(t>.23) {
    for(let i=0;i<65;i++) {
      const age = between(t,.23+(i%8)*.046,.84+(i%7)*.043);
      if(!age || age>=1) continue;
      const side = i%2===0?1:-1;
      const vx = (i*31%59)/59, vy = (i*17%41)/41;
      const j = w*(.5 + side*(.39-.42*age*vx+.14*vy));
      const k = h*(.69 + vy*.26 - (1.4+vx)*age*(1-age));
      if(age<.18) {
        burst(g,j,k,14*Math.sin(Math.PI*age/.18),4);
        continue;
      }
      g.save(); g.translate(j,k); g.rotate(i+8*age);
      g.fillStyle = [paper,gold,red][i%3];
      g.fillRect(-2,-6,4*Math.cos(age*11),12);
      g.restore();
    }
  }
  ball(g,x,y,f.r,f.turn);
}
