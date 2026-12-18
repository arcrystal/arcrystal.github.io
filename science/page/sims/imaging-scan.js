// The synthetic camera and the inverse problem are separate. Only the
// forward calculation has access to the Staunton profile.
import { bodyOf, headOf, headField, halfWidth, toR, fromY, AXIS, knightHalfThickness } from '../../../static/site/scene/staunton.js';
import { CENTER, PS_PER_RADIUS, RANGE, VOLUME } from './imaging-model.js';

// Surface samples of the side facing the wall. Round the carved profile at
// the silhouette, and turn the foot about the y axis.
export function knightSurface(n=208) {
  const base = bodyOf('N'), horse = headOf(), radii = new Float32Array(n);
  const scale = 1.14/n;
  for (let j=0;j<n;j++) {
    const y = fromY((j+.5)*scale);
    radii[j] = toR(AXIS+halfWidth(base,y));
  }
  const distance = headField(horse,{w:n,h:n,x0:-.57,y0:0,cell:scale});
  const points = [];
  for (let j=0;j<n;j++) {
    const y=(j+.5)*scale, r=radii[j];
    for (let i=0;i<n;i++) {
      const x=(i+.5-n*.5)*scale;
      let thickness = Math.sqrt(Math.max(0,r*r-x*x));
      const d = -distance[j*n+i];
      if (d>0) {
        const bevel = Math.max(0,1-d/.058);
        thickness = Math.max(thickness,knightHalfThickness(x,y)*Math.sqrt(1-bevel*bevel));
      }
      if (thickness>0) points.push(x,y,thickness);
    }
  }
  return new Float32Array(points);
}

// A confocal source and detector see the same spot. The fixed external
// path was subtracted in calibration, leaving 2r/c. A single return spreads
// over adjacent time bins, with a small pulse width even at best precision.
// This model assumes a diffuse, visible front surface and compensated gain.
export function histogram(surface, [sx,sy], ps) {
  const freq=PS_PER_RADIUS/ps;
  const bins=new Float32Array(Math.ceil(RANGE*freq)+3);
  for(let i=0;i<surface.length;i+=3) {
    const dx=surface[i]-sx, dy=surface[i+1]-sy, z=CENTER-surface[i+2];
    const p=Math.sqrt(dx*dx+dy*dy+z*z)*freq;
    const k=Math.floor(p), f=p-k;
    bins[k]+=1-f;
    bins[k+1]+=f;
  }
  return bins;
}

// A radial second derivative suppresses the broad background produced by
// overlapping shells. Never refer to the object while forming the image.
export function backproject(volume, bins, [sx,sy], ps, {x,y,z,w,h,d,step}=VOLUME) {
  const filter = new Float32Array(bins.length);
  // Pad absent samples with zero at both limits of the time gate.
  const b=i=>bins[i] ?? 0;
  for(let i=0;i<bins.length;i++) {
    const pair = b(i-2)+b(i+2), mid=2*bins[i]-pair;
    // At the shortest pulse width, low-pass before sampling the coarser
    // spatial grid. This reduces streaks from the discrete emitter grid.
    filter[i]=ps<20 ? mid*.5 + .25*(b(i-1)+b(i+1)-b(i-3)-b(i+3)) : mid;
  }
  const freq=PS_PER_RADIUS/ps;
  const xs=new Float64Array(w);
  for(let i=0;i<w;i++) xs[i]=(x+step*i-sx)**2;
  let q=0;
  for(let k=0;k<d;k++) {
    const zz=(z+step*k)**2;
    for(let j=0;j<h;j++) {
      const yz=zz+(y+step*j-sy)**2;
      for(let i=0;i<w;i++) {
        const b=Math.sqrt(yz+xs[i])*freq;
        const a=b|0;
        volume[q++]+=filter[a]+(b-a)*(filter[a+1]-filter[a]);
      }
    }
  }
}

// Report actual local maxima along depth, retaining weaker ghosts near the
// edges. No silhouette mask or registration to the source geometry.
export function pointCloud(volume,{x,y,z,w,h,d,step}=VOLUME) {
  const stride=w*h;
  const peaks=[];
  let energy=0;
  for(let i=0;i<volume.length;i++) energy+=volume[i]*volume[i];
  const cutoff=.96*Math.sqrt(energy/volume.length);
  if(!cutoff)return new Float32Array();
  for(let j=0;j<h;j++) {
    for(let i=0;i<w;i++) {
      let q=j*w+i+stride;
      for(let k=1;k<d-1;k++,q+=stride) {
        const v=volume[q];
        if(v<=cutoff || v<volume[q-stride] || v<=volume[q+stride]) continue;
        const delta=.5*(volume[q-stride]-volume[q+stride])/(volume[q-stride]+volume[q+stride]-2*v);
        peaks.push(x+i*step,y+j*step,z+(k+delta)*step,v/cutoff);
      }
    }
  }
  return new Float32Array(peaks);
}
