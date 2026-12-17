// Reusable uniforms for the live board. A moving piece can leave its
// square and be traced separately until the move finishes.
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
