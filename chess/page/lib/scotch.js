// A history entry owns its example position. Only the explicit invitation
// from the homepage hands a position to a new entry. A fresh link starts at d4.
export const D4 = 5;
let transfer;

export function rememberScotch(index, flipped = false) {
  const saved = history.state?.scotch;
  if (saved?.index === index && saved.flipped === flipped) return;
  try { history.replaceState({ ...history.state, scotch: { index, flipped } }, ''); } catch (_) {}
}

export function sendScotch(link, index) {
  transfer = link?.hash === '#opening-scotch' ? { index, flipped: false } : null;
  if (transfer) rememberScotch(index);
}

export function takeScotch() {
  const stored = history.state?.scotch;
  const position = stored || (location.hash === '#opening-scotch' && transfer);
  transfer = null;
  if (!Number.isInteger(position?.index) || position.index < 0 || position.index > 7) return null;
  return { index: position.index, flipped: !!position.flipped };
}
