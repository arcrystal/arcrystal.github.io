// The camera travels with the board while the distance between its
// underside and the sand closes. Both use one square as the unit of length.
import { BOARD, frameCamera } from './staunton.js';
import { SINK, descentAt, smooth } from './ink-tank.js';
import { INK_PAPER } from '../lerp.js';

export const BED_GAP = 9.25;
export const LANDING = Object.freeze({
  start: 1.094, contact: INK_PAPER[0], lift: 1.2, steady: 1.165, clear: 1.189
});

// The lens gets ahead of the last falling board, coming to rest as it
// hits the sand. The board keeps descending throughout. The cubic has a
// unit peak at 2/3 of the drop and a finite velocity at contact.
export function landingAt(P) {
  const { start, contact, lift, steady } = LANDING;
  const t = Math.max(0, Math.min(1, (P - start) / (contact - start)));
  const gap = BED_GAP * (1 - descentAt(P + (SINK.rest - contact) * smooth(0, 1, t)));
  const height = 6.75 * lift * t*t * (1-t);
  // Transfer the incoming speed to a short, damped camera movement.
  // The board and the bed now move together, with no second landing.
  const u = Math.max(0, Math.min(1, (P - contact) / (steady - contact)));
  const kick = 6.75 * lift * (steady - contact) / (contact - start) * u * (1-u)**4 * (1-2.5*u);
  return { board: height - kick, floor: gap + kick };
}
export function clearanceAt(P) {
  const { board, floor } = landingAt(P);
  return board + floor;
}

// The board is framed in its box (CSS px [x, y, w, h], y from the top) by frameCamera at the box's
// proportion; a screen point outside the box is the same camera's ray, extended.
const cams = new Map();
export function boxCamera(box) {
  const aspect = box[2] / box[3], key = aspect.toFixed(5);
  if (!cams.has(key)) { if (cams.size > 8) cams.clear(); cams.set(key, frameCamera(aspect)); }
  return cams.get(key);
}
export function screenRay(cam, box, x, y) {
  const u = (2 * (x - box[0]) / box[2] - 1) * cam.tanY * cam.aspect, v = (1 - 2 * (y - box[1]) / box[3]) * cam.tanY;
  const d = [cam.fwd[0] + cam.right[0] * u + cam.up[0] * v, cam.fwd[1] + cam.right[1] * u + cam.up[1] * v, cam.fwd[2] + cam.right[2] * u + cam.up[2] * v];
  const l = Math.hypot(...d);
  return d.map(c => c / l);
}

// Where a camera ray meets the moving floor. Mirror umBedPoint in the
// shader so the projected ripples settle under the board's actual feet.
export function bedPoint(cam, box, x, y, P) {
  const ray = screenRay(cam, box, x, y);
  const distance = (cam.eye[1] + BOARD.slab + landingAt(P).floor) / Math.max(.12, -ray[1]);
  return [cam.eye[0] + distance * ray[0], cam.eye[2] + distance * ray[2]];
}
