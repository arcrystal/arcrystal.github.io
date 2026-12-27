// A ray through each texel centre of the projected triangles. Always
// walk edges upwards and use half-open spans so that a shared edge is
// counted once. Sorting a triangle reverses its winding on every swap.
function scan(points, indices, stride, axis, hit) {
  const X = (axis+1)%3, Y = (axis+2)%3;
  for (let i = 0; i < indices.length; i += 3) {
    let a = indices[i]*3, b = indices[i+1]*3, c = indices[i+2]*3;
    let sign = 1;
    if (points[a+Y] > points[b+Y]) { [a,b] = [b,a]; sign = -sign; }
    if (points[b+Y] > points[c+Y]) { [b,c] = [c,b]; sign = -sign; }
    if (points[a+Y] > points[b+Y]) { [a,b] = [b,a]; sign = -sign; }
    for (let y = Math.ceil(points[a+Y]); y < points[c+Y]; y++) {
      const lo = y < points[b+Y] ? a : b, hi = lo === a ? b : c;
      const u = (y-points[a+Y]) / (points[c+Y]-points[a+Y]);
      const w = (y-points[lo+Y]) / (points[hi+Y]-points[lo+Y]);
      const x0 = points[a+X] + u * (points[c+X]-points[a+X]);
      const x1 = points[lo+X] + w * (points[hi+X]-points[lo+X]);
      const z0 = points[a+axis] + u * (points[c+axis]-points[a+axis]);
      const z1 = points[lo+axis] + w * (points[hi+axis]-points[lo+axis]);
      const step = x0 < x1 ? -sign : sign;
      for (let x = Math.ceil(Math.min(x0, x1)); x < Math.max(x0, x1); x++) {
        const z = z0 + (x-x0)*(z1-z0)/(x1-x0);
        const last = Math.ceil(z);
        hit(x*stride[X] + y*stride[Y] + last*stride[axis], step, last-z);
      }
    }
  }
}

// R8 encodes .5 + distance / .24, positive inside the carving. Texel
// centres span a square in X and Z and the piece's height plus a margin
// of .12 above and below. The extra water keeps all crossings in bounds.
const width = 64, depth = width, texel = 255 / (.24 * width);
export function volume({ vertices: v, indices, height: top }) {
  const height = Math.ceil((top + .24) * width);
  const layer = width * height, length = layer * depth;
  const stride = [1, width, layer];
  const points = new Float64Array(v.length / 2);
  for (let i = 0; i < v.length; i += 6) {
    points[i/2] = (v[i] + .5) * width - .5;
    points[i/2+1] = (v[i+1] + .12) * height / (top + .24) - .5;
    points[i/2+2] = (v[i+2] + .5) * depth - .5;
  }

  // Count crossings along Z instead of toggling the interior, since
  // the king's beams and the queen's pearls overlap.
  const data = new Uint8Array(length), winding = new Int8Array(length);
  scan(points, indices, stride, 2, (i, sign) => { winding[i] += sign; });
  for (let i = layer; i < length; i++) {
    winding[i] += winding[i-layer];
    data[i] = winding[i] > 0 ? 255 : 0;
  }

  // Seed both sides of each exposed face at the actual crossing, even
  // on the narrow tips of the crown. Interior seams have no sign change.
  const pad = layer + width + 1;
  const dist = new Uint8Array(length + 2*pad).fill(128);
  for (let axis = 0; axis < 3; axis++) {
    const step = stride[axis];
    scan(points, indices, stride, axis, (i, sign, f) => {
      if (data[i] === data[i-step]) return;
      const j = i + pad;
      dist[j] = Math.min(dist[j], 1 + texel*f);
      dist[j-step] = Math.min(dist[j-step], 1 + texel*(1-f));
    });
  }

  sweep(dist, pad, length, layer, 1);
  sweep(dist, pad, length, layer, -1);
  for (let i = 0; i < length; i++) data[i] = data[i] ? 127 + dist[i+pad] : 128 - dist[i+pad];
  return { data, width, height, depth };
}

// Each chamfer sweep visits the 13 already processed neighbours. Allow
// for the longer steps across face and body diagonals.
const unit = Math.round(texel), face = Math.round(unit * Math.SQRT2), corner = Math.round(unit * Math.sqrt(3));
function sweep(dist, pad, length, layer, step) {
  const y = width*step, z = layer*step;
  for (let i = pad + (step === 1 ? 0 : length-1), n = 0; n < length; i += step, n++) {
    dist[i] = Math.min(dist[i],
      unit + Math.min(dist[i-step], dist[i-y], dist[i-z]),
      face + Math.min(dist[i-y-step], dist[i-y+step], dist[i-z-step],
                    dist[i-z+step], dist[i-z-y], dist[i-z+y]),
      corner + Math.min(dist[i-z-y-step], dist[i-z-y+step], dist[i-z+y-step], dist[i-z+y+step]));
  }
}
