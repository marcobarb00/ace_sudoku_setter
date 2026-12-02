// Candidates are bitmasks: bit v set <=> digit v still possible (v = 1..9).
export const POP = new Uint8Array(1024);
export const DIG = new Array(1024);
for (let m = 0; m < 1024; m++) {
  const d = [];
  for (let v = 1; v <= 9; v++) if (m & (1 << v)) d.push(v);
  DIG[m] = d; POP[m] = d.length;
}
export const bit = v => 1 << v;
export function popcount(x) { let c = 0; while (x) { c += x & 1; x >>= 1; } return c; }
export const binary = v => v.toString(2).padStart(4, '0');
export const digitList = m => DIG[m].join(',');
// no digit repeats among the known (non-zero) values
export function distinctKnown(vals) {
  let seen = 0;
  for (const v of vals) if (v) { if (seen & (1 << v)) return false; seen |= 1 << v; }
  return true;
}
