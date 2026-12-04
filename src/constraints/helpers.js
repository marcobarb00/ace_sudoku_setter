// Building blocks for constraint rules (see X in solver/model.js for the primitives they call).
import { distinctKnown } from '../core/bits.js';

// a sum of digits that may repeat
export const sumRepeats = (S, D) => vals => {
  let s = 0, u = 0;
  for (const v of vals) { if (v) s += v; else u++; }
  return u ? (s + u <= S && s + u * D >= S) : s === S;
};
// a sum of digits that don't repeat
export const sumDistinct = (S, D) => vals => {
  if (!distinctKnown(vals)) return false;
  let s = 0, u = 0;
  for (const v of vals) { if (v) s += v; else u++; }
  if (!u) return s === S;
  return s + u * (u + 1) / 2 <= S && s + u * D - u * (u - 1) / 2 >= S;
};
// a pair rule between cells `dist` apart along a line (neighbours also get the stronger within-one-box check)
export function pairsAlong(cells, dist, X, fn) {
  for (let i = 0; i + dist < cells.length; i++) X.rel(cells[i], cells[i + dist], fn);
  if (dist === 1) X.chain(cells, fn);
}
// digits in order with a constant difference (which may be 0)
export function sequenceOk(vals, D) {
  let i = -1, j = -1;
  for (let k = 0; k < vals.length; k++) if (vals[k]) { if (i < 0) i = k; else { j = k; break; } }
  if (j < 0) return true;
  const step = (vals[j] - vals[i]) / (j - i);
  if (step !== Math.floor(step)) return false;
  const a0 = vals[i] - i * step, last = a0 + (vals.length - 1) * step;
  if (a0 < 1 || a0 > D || last < 1 || last > D) return false;
  for (let k = 0; k < vals.length; k++) if (vals[k] && vals[k] !== a0 + k * step) return false;
  return true;
}
