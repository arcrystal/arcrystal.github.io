// The board and an arriving ink figure pack the same current slot state.
// Lighting uses separate, reusable arrays; it never mutates the drawn board.
export const BOARD_LOOSE_LIMIT = 6;

export function createBoardPieceState() {
  return { P: new Float32Array(128), Q: new Float32Array(128), occ: new Int32Array(64), loose: new Int32Array(BOARD_LOOSE_LIMIT), nLoose: 0 };
}

export function packBoardPieceState(slots, state) {
  const { P, Q, occ, loose } = state;
  occ.fill(-1); state.nLoose = 0;
  for (let i = 0; i < 32; i++) {
    const s = slots[i], gone = !s || s.melt >= 2;
    P[4*i] = s ? s.x : 0; P[4*i+1] = s ? s.z : 0;
    P[4*i+2] = gone ? -1 : s.type + (s.black ? 8 : 0); P[4*i+3] = s ? s.lift : 0;
    Q[4*i] = s ? s.melt : 0; Q[4*i+1] = s ? s.spin : 0;
    if (gone) continue;
    const f = s.x + 3.5, r = s.z + 3.5;
    if (Math.abs(f-Math.round(f)) < 1e-4 && Math.abs(r-Math.round(r)) < 1e-4 && !s.lift) occ[Math.round(f)+8*Math.round(r)] = i;
    else if (state.nLoose < BOARD_LOOSE_LIMIT) loose[state.nLoose++] = i;
  }
  return state;
}

export function landingLightSlots(position, poses, sites, out) {
  const current = position?.slots;
  for (let i = 0; i < 32; i++) out[i] = current?.[i] ?? null;
  if (!current) for (const site of sites) out[site.slot] = site.piece;
  for (const pose of poses) if (pose.flight < 1) out[pose.slot] = null;
  return out;
}

export function packLandingReceiver(slots, slot, piece, state) {
  const previous = slots[slot];
  slots[slot] = piece;
  packBoardPieceState(slots, state);
  slots[slot] = previous;
  return state;
}
