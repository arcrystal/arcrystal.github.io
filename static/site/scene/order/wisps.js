import { random } from './passage.js';

export const STRANDS = 18, SEGMENTS = 162, TIP_STRAND = 15;

const distance = (a, b) => Math.hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2]);

// A plane may cross several separate surfaces, especially above the rook's
// rim and through the bishop's cut. Follow shared triangle edges so a wisp
// can round a corner without jumping across the space between two faces.
function section({ vertices: v, indices }, side, x, y, z, offset, reach = 0) {
  for (let i=0; i<side.length; i++) {
    side[i] = x*v[6*i] + y*v[6*i+1] + z*v[6*i+2] - offset;
  }
  const hits = new Map();
  function hit(a, b) {
    const key = Math.min(a,b)*side.length + Math.max(a,b);
    let point = hits.get(key);
    if (!point) {
      const t = side[a]/(side[a]-side[b]);
      const p = [];
      for (let k=0; k<6; k++) p.push(v[6*a+k]*(1-t) + v[6*b+k]*t);
      point = { p, start: true, next: null };
      hits.set(key, point);
    }
    return point;
  }
  for (let i=0; i<indices.length; i+=3) {
    let a=indices[i], b=indices[i+1], c=indices[i+2];
    const A=side[a]<0, B=side[b]<0, C=side[c]<0;
    if (A === B && B === C) continue;
    // Put the lone vertex first, keeping the triangle's winding.
    if (A === B) [a,b,c] = [c,a,b];
    else if (A === C) [a,b,c] = [b,c,a];
    const first = hit(a,side[a]<0 ? b : c);
    const last = hit(a,side[a]<0 ? c : b);
    first.next = last;
    last.start = false;
  }
  let longest, length = 0;
  function follow(node) {
    const path = [node.p];
    let arc = 0;
    while (node.next) {
      const next = node.next;
      node.next = null;
      const step = distance(node.p,next.p);
      if (step > 0) {
        arc += step;
        path.push(next.p);
      }
      node = next;
    }
    if (arc > length && path.some(p => p[1] >= reach)) { longest = path; length = arc; }
  }
  // Open seams first. The remaining edges form loops.
  for (const node of hits.values()) if (node.start) follow(node);
  for (const node of hits.values()) if (node.next) follow(node);
  return longest;
}

// Interleave tall sections with sloping cuts and low sweeps. Distant
// figures use just the first six strands, including a foot and a crown.
const levels = [.52,.64,.13,.43,.36,.94, .59,.77,.44,.55,.28,.08, .47,.48,.7,.53,.22,.84];

export function wispPaths(mesh, kind) {
  const rand = random(531 + kind.charCodeAt(0));
  const side = new Float64Array(mesh.vertices.length/6);
  const vertices = new Float32Array(6*STRANDS*(SEGMENTS+1));
  for (let s=0; s<STRANDS; s++) {
    // The lead wisp on the horse sweeps up the mane and over the ears.
    const horse = kind === 'N' && !s;
    const angle = s*2.4 + rand()*.85;
    const tilt = s%3 === 0 ? .08+rand()*.26 : s%3 === 1 ? .62+rand()*.51 : .035+rand()*.27;
    const y = s%3 === 0 ? tilt : 1;
    const r = s%3 === 0 ? 1 : tilt;
    let path;
    if (horse) path = section(mesh,side,0,0,1,.011);
    // The king's cross, bishop's mitre and rook's battlements are disjoint
    // from the longer base loop. Reserve a slice that reaches their tips.
    else if (s === TIP_STRAND && kind !== 'N') {
      path = section(mesh,side,.018,.04,1,.04*mesh.height+.011,.95*mesh.height);
    } else {
      path = section(mesh,side,r*Math.cos(angle),y,r*Math.sin(angle),y*mesh.height*levels[s]);
    }
    if (!path) path = section(mesh,side,0,1,0,.42*mesh.height);
    if (path[0] === path.at(-1)) {
      path.pop();
      let start = Math.floor(rand()*path.length);
      if (horse) {
        const chest = [-.29,.33,.011];
        for (let j=0; j<path.length; j++) if (distance(path[j],chest)<distance(path[start],chest)) start=j;
      }
      path = path.slice(start).concat(path.slice(0,start+1));
    }
    if (horse) {
      let nose = 0;
      for (let j=1; j<path.length; j++) if (path[j][0]>path[nose][0]) nose=j;
      path.length = nose+1;
    } else if (rand()<.5) path.reverse();

    // Equal distances along the arc, independent of the triangle density.
    const lengths = [0];
    for (let j=1; j<path.length; j++) lengths.push(lengths[j-1]+distance(path[j-1],path[j]));
    const span = lengths.at(-1)*(horse ? 1 : .62+.36*rand());
    for (let i=0, j=1; i<=SEGMENTS; i++) {
      const d = span*i/SEGMENTS;
      while (lengths[j]<d && j<path.length-1) j++;
      const a = path[j-1], b = path[j], t = (d-lengths[j-1])/(lengths[j]-lengths[j-1]);
      const base = s*(SEGMENTS+1)+i;
      const k = base*6;
      for (let m=0; m<6; m++) vertices[k+m] = a[m]*(1-t)+b[m]*t;
      const n = Math.hypot(vertices[k+3],vertices[k+4],vertices[k+5]);
      for (let m=3; m<6; m++) vertices[k+m] /= n;
    }
  }
  return { vertices };
}
