// node tools/site/contours.mjs [--check]
// The paper behind the hike log's skyline is a crop of the same USGS 3DEP
// field as the mountain flight. Only the small SVG travels with the page.
import { readFile, writeFile } from 'node:fs/promises';
import { decodeMountains, flightPeaks } from '../../static/site/scene/white-mountains.js';
import { FT, sample } from '../../static/site/scene/terrain-plan.js';

const input = new URL('../../static/site/scene/data/whites-v1-1024.bin', import.meta.url);
const output = new URL('../../outdoors/page/presidential-contours.svg', import.meta.url);
const ground = await decodeMountains(await readFile(input), 1024);

// Set the long axis along the Presidential Range. Map distances have one
// scale in both directions. The foreground peaks use a separate time axis.
const summit = name => flightPeaks.find(p => p.name === name).p;
const a = summit('Jackson'), b = summit('Madison');
const length = Math.hypot(b[0]-a[0], b[1]-a[1]);
const east = (b[0]-a[0])/length, north = (b[1]-a[1])/length;
const cols = 184, rows = 52, unit = 7;
const grid = Array.from({ length: rows+1 }, (_, j) => Array.from({ length: cols+1 }, (_, i) => {
  const along = length/2 + (i-cols/2)*.128, across = (j-rows/2)*.128;
  const x = a[0] + east*along + north*across;
  const y = a[1] + north*along - east*across;
  return sample(ground, x, y) / FT;
}));

// Use the crossings as quadratic control points, meeting at their
// midpoints. At double scale each midpoint has integer coordinates and
// SVG's smooth continuation keeps the tangent continuous across cells.
function curve(points, closed) {
  if (points.length<5) return '';
  if (closed) points.push(points[0]);
  const start=closed ? points[points.length-2] : points[0];
  let d='M'+(start.x+points[0].x)+' '+(start.y+points[0].y);
  const delta=(to,from)=>' '+(to.x-from.x)+' '+(to.y-from.y);
  d+='q'+delta(points[0],start)+delta(points[1],start)+'t';
  if (!closed) points.push(points.at(-1));
  for (let i=2; i<points.length; i++) d+=delta(points[i],points[i-2]);
  return d+(closed?'z':'');
}

// Intersect a height with each grid edge once. Join the crossings across
// each cell, using the centre height to resolve a saddle.
function paths(level) {
  const edges = new Map();
  function edge(id, h, k, x, y, dx, dy) {
    if ((h >= level) === (k >= level)) return null;
    if (!edges.has(id)) {
      const t = (level-h)/(k-h);
      edges.set(id, { x: Math.round(unit*(x+t*dx)), y: Math.round(unit*(y+t*dy)), next: [] });
    }
    return edges.get(id);
  }
  for (let j=0; j<rows; j++) for (let i=0; i<cols; i++) {
    const p=grid[j][i], q=grid[j][i+1], r=grid[j+1][i+1], s=grid[j+1][i];
    const id=2*(j*(cols+1)+i);
    const cuts = [edge(id,p,q,i,j,1,0), edge(id+3,q,r,i+1,j,0,1),
      edge(id+2*(cols+1),s,r,i,j+1,1,0), edge(id+1,p,s,i,j,0,1)].filter(Boolean);
    if (cuts.length===4 && ((p+q+r+s)/4 >= level) !== (p >= level)) cuts.push(cuts.shift());
    for (let k=0; k<cuts.length; k+=2) {
      cuts[k].next.push(cuts[k+1]);
      cuts[k+1].next.push(cuts[k]);
    }
  }
  // Start at the boundary before walking the closed curves. Integer deltas
  // and one SVG path per line weight keep the engraving small.
  let d = '';
  for (const degree of [1,2]) for (const start of edges.values()) {
    if (start.used || start.next.length!==degree) continue;
    const points=[];
    for (let point=start; point; point=point.next.find(p=>!p.used)) {
      points.push(point);
      point.used=true;
    }
    d+=curve(points,degree===2);
  }
  return d;
}

let major='', minor='';
for (let feet=2000; feet<=6250; feet+=250) {
  if (feet%1000===0) major+=paths(feet);
  else minor+=paths(feet);
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cols*unit*2} ${rows*unit*2}" fill="none" stroke-linejoin="round">
<title>Presidential Range, White Mountains · 250 ft contours from the USGS 3DEP elevation model</title>
<path stroke="#b3bd93" stroke-width="2" d="${minor}"/>
<path stroke="#f4ce82" stroke-width="3.1" d="${major}"/>
</svg>
`;
if (process.argv.includes('--check')) {
  if (await readFile(output,'utf8') !== svg) throw new Error('Run node tools/site/contours.mjs');
} else await writeFile(output,svg);
