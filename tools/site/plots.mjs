// Print the six studies in the page itself, including when scripts are off.
import { ink, plots } from '../../static/site/scene/plot-palette.js';
import { plate, descent } from '../../static/site/scene/fit-plan.js';
import { relief } from './relief.mjs';
import { readFileSync } from 'node:fs';

const series=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const fmt=n=>Math.round(10*n)/10;
const point=xy=>xy.map(fmt).join(' ');
const line=(n,f)=>'M'+series(n+1,i=>point(f(i/n))+' ');
const trace=d=>`<path d="${d}" stroke="var(--plot-neon)" stroke-width="1.65" class="plot-trace"/>`;
const dot=(x,y,r=2)=>`<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${r}" fill="var(--plot-neon)" stroke="none"/>`;
function loss(){
  const wire=series(2,j=>series(19,i=>{
    const x=(i-9)/9;
    return line(36,t=>j?plate(1.125*x-.38,1.8*t-.9):plate(2.25*t-1.505,.9*x));
  }));
  const [x,y]=plate(-1,0);
  const path=descent();
  return `<path d="${wire}" stroke-width=".8"/>`+trace(line(32,t=>plate(...path[t*256])))+
    `<g class="plot-bead"><circle cx="${x}" cy="${y}" r="6" fill="var(--plot-neon)" stroke="var(--plot-paper)" stroke-width=".85"/>${dot(x,y,2)}</g>`;
}
function dipole(){
  const lobe=(r,k)=>line(32,t=>{
    const a=t*Math.PI,l=2.8+r*Math.sin(a)**2;
    return [k*l*Math.sin(a),-l*Math.cos(a)*1.44];
  });
  return `<g transform="translate(90 48) rotate(21)">
    <path d="M0 -57V54" stroke-dasharray="2 3"/>
    <path d="${series(2,j=>series(12,i=>lobe(4+4.6*i,j*2-1)))}"/>
    <path d="M-4 -46L0 0L4 -46ZM-4 46L0 0L4 46Z" fill="var(--plot-neon)" stroke="none"/>
    ${dot(0,0,6)}</g>`+trace('M0 104'+series(5,()=> 'h10l2 -2 2 4 3 -15 3 21 2 -12 3 4h11'));
}
function lanes(){
  const lap=(r)=>line(72,t=>{
    const a=t*2*Math.PI,x=Math.sin(a)*r+34*Math.tanh(12*Math.sin(a)),y=r*Math.cos(a);
    return [90+.89*x+.54*y,55+.52*y-.29*x+42*Math.exp(-.0013*(x*x+y*y))];
  });
  return `<path d="${series(17,i=>line(22,t=>{const x=(t-.5)*174,y=i*7-56;return [90+x,55+.7*y-.29*x+43*Math.exp(-.0013*(x*x+y*y))]}))}" opacity=".38"/>
    <path stroke-width=".95" d="${series(9,i=>lap(16+i*4.25))}"/>`+trace(lap(33));
}
function shutter(){
  return `<g transform="translate(64,60)"><circle r="51" stroke-dasharray="1 2"/>
    ${series(9,i=>`<path transform="rotate(${40*i})" d="M-12 -42 Q28 -39 17 7 L8 15 Q19 -18 -12 -42" fill="var(--plot-field)"/>`)}
    <circle r="17" stroke-width="1.5"/><circle r="46"/></g>
    <path opacity=".85" d="${series(9,i=>`M0 ${i*9+24}H64L148 60L180 ${60+4*(4-i)}`)}"/>`+
    trace('M0 24H64L148 60L64 96H0')+dot(148,60,3.3);
}
function moves(){
  const p=(col,row)=>[90+(col-4)*(13+row*.98),10+row*8.8+row*row*.48];
  const square=(x,y)=>'M'+[[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>point(p(x+u,y+v))).join(' ')+'Z';
  const targets=[[3,4],[4,3],[6,3],[7,4],[7,6],[6,7],[4,7],[3,6]];
  const [x,y]=p(5.5,5.5);
  return `<path d="${series(64,i=>square(i%8,i>>3))}" fill="var(--plot-mesh)" fill-opacity=".22"/>
    <path fill="var(--plot-field)" d="${series(32,i=>square(i%4*2+((i>>2)%2),i>>2))}"/>
    <path fill="var(--plot-neon)" stroke="none" d="${targets.map(x=>square(...x)).join('')}"/>
    ${trace('M'+point(p(5.5,5.5))+'L'+point(p(5.5,3.5))+' '+point(p(4.5,3.5)))}
    <g transform="translate(${x-11} ${y-25}) scale(.73)" stroke-width="1.4" stroke="var(--plot-field)" fill="var(--plot-wash)">
      <path d="M3 34L4 30Q6 26 12 21L15 14L8 18Q1 19 2 14L9 6L8 1L14 4L21 2L20 5Q33 11 28 29L30 34ZM2 34H31V38H2Z"/>
      <path d="M19 7Q28 13 24 26" fill="none"/><circle cx="11" cy="9" r="1.4" fill="var(--plot-field)"/>
    </g>`;
}
// Footprints in a 30-unit grid. Each large division is four units.
const layouts = [
 [2,4,20,20,11,0,19,30], [8,8,0,0,14,7,16,23], [4,11,20,0,0,0,19,21],
 [2,10,0,0,10,0,20,21], [8,4,0,20,0,0,19,20], [5,9,20,0,0,8,20,22]
];
function study(id,i,art) {
  const [wash,neon,edge,field]=plots[id], [x,y,rx,ry,u,v,w,h]=layouts[i].map(n=>n*9);
  const properties={'plot-paper':ink.paper,'plot-line':edge,'plot-field':field,'plot-wash':wash,'plot-neon':neon,
    'plot-mesh':'color-mix(in srgb,var(--plot-wash) 65%,var(--plot-paper))'};
  const style=Object.entries(properties).map(([k,v])=>'--'+k+':'+v).join(';');
  const grid=(n)=>`<pattern id="${id}-grid${n}" width="${n}" height="${n}" patternUnits="userSpaceOnUse"><path d="M0 ${n}V0H${n}" fill="none" stroke="var(--tile-pen)" stroke-width="${n===36?1.6:.8}"/></pattern>`;
  const bars=series(4,i=>`<rect class="plot-handle" x="${i%2*180-3.5}" y="${(i>>1)*120-3.5}" width="7" height="7" style="--dx:${i%2?9:-9}px;--dy:${i>>1?9:-9}px"/>`);
  const a=rx?0:270,b=ry?0:270;
  const notes= i%2 ? `<g transform="translate(${a} ${b})">${series(11,j=>`<rect x="-68" y="-68" width="136" height="136" transform="rotate(${j*3.2+10})"/>`)}</g>` :
    `<path d="${series(11,j=>`M${a} ${b}q${a?-85:85} ${b?-j*11:j*11} ${a?-162:162} ${b?-78:78}`)}"/>`;
  return `<svg class="plot" data-plot="${id}" viewBox="0 0 270 270" style="${style}" aria-hidden="true">
  <defs>${grid(9)}${grid(36)}</defs>
  <rect width="270" height="270" fill="var(--tile-ground)"/><rect x="${u}" y="${v}" width="${w}" height="${h}" fill="var(--tile-tone)"/>
  <rect width="270" height="270" fill="url(#${id}-grid9)" opacity=".38"/><rect width="270" height="270" fill="url(#${id}-grid36)" opacity=".55"/>
  <g stroke="var(--tile-pen)" fill="none" stroke-width="1" opacity=".7">${notes}</g>
  <g transform="translate(${x} ${y})">
    <rect class="plot-field" width="180" height="120" fill="var(--plot-field)"/>
    <svg class="plot-graph" width="180" height="120" viewBox="0 0 180 120" fill="none" stroke="var(--plot-mesh)" stroke-width=".75">
      <path d="M0 60H180M90 0V120" stroke-dasharray="1 3" opacity=".55"/>${art}
    </svg>
    <rect class="plot-frame" width="180" height="120" fill="none" stroke="var(--plot-mesh)" stroke-width=".85"/>
    <g fill="var(--tile-hand)" stroke="var(--plot-field)" stroke-width=".9">${bars}</g>
  </g>
  <g transform="translate(${rx} ${ry})"><g class="plot-corner" style="transform-origin:${rx?90:0}px ${ry?90:0}px"><svg width="90" height="90" viewBox="0 0 100 100" overflow="hidden">${relief(id)}</svg></g></g>
  </svg>`;
}
const subjects=[loss(),dipole(),lanes(),readFileSync(0,'utf8'),shutter(),moves()];
process.stdout.write(JSON.stringify({paper:Object.entries({...ink,...Object.fromEntries(Object.values(plots).slice(1).map((p,i)=>['thread'+(i+1),'light-dark('+p[2]+','+p[1]+')']))}).map(([k,v])=>'--fit-'+k+':'+v).join(';'),
  art:Object.keys(plots).map((key,i)=>study(key,i,subjects[i]))}));
