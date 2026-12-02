// Names and phrases for solve steps.
import { DIG } from '../core/bits.js';
import { cellName, cellsText } from '../core/geometry.js';
import { cellsOf } from '../constraints/kinds.js';

export { cellsText };
export const digitList = m => DIG[m].join(',');
// "1,2 from r1c1, r2c3; 5 from r4c4"
export function elimText(elims, n) {
  const g = new Map();
  for (const [c, m] of elims) { if (!g.has(m)) g.set(m, []); g.get(m).push(c); }
  return [...g].map(([m, cs]) => `${digitList(m)} from ${cellsText(cs, n)}`).join('; ');
}
// An object, the way a step names it: "Killer cage 15 at r1c12, r2c1", "Thermometer r5c1–r4c4", …
export function itemName(t, it, n) {
  const cells = cellsOf(t, it, n), nm = i => cellName(i, n);
  let v = '';
  if (t.valued) v = t.digitClue ? ' ' + (it.values || []).join('') : it.value != null && it.value !== '' ? ' ' + it.value : '';
  if (t.kind === 'line' || t.kind === 'edge') return `${t.label}${v} ${nm(cells[0])}–${nm(cells[cells.length - 1])}`;
  if (t.kind === 'outside') {
    const [r] = it.o;
    return `${t.label}${v} on ` + (t.diagonal ? `the diagonal from ${nm(cells[0])}` : r < 0 || r >= n ? `column ${cells[0] % n + 1}` : `row ${Math.floor(cells[0] / n) + 1}`);
  }
  if (t.kind === 'cell') return `${t.label} cell ${nm(cells[0])}`;
  return `${t.label}${v} at ${cellsText(cells, n)}`;
}
