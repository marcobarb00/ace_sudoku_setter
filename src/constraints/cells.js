// Marks in single cells. Marks with the same `exclusive` group replace each other in a cell.
import { S, f } from '../render/geometry.js';

const ALL = [];
export default ALL;
const mark = d => ALL.push(Object.assign({ kind: 'cell', group: 'Cell marks' }, d));
const at = (it, g) => { const i = it.cells[0], [x, y] = g.tl(i), [cx, cy] = g.ctr(i); return { x, y, cx, cy }; };

mark({
  id: 'odd', label: 'Odd', exclusive: 'parity', rule: 'Cells with grey circles contain odd digits.',
  build(it, X) { X.unary(it.cells[0], v => v % 2 === 1); },
  draw(it, g) { const { cx, cy } = at(it, g); return `<circle cx="${cx}" cy="${cy}" r="${.36 * S}" fill="#d2d2d2"/>`; },
  icon: '<circle cx="12" cy="12" r="8" fill="#cfcfcf"/>',
  toSCL(it, b) { b.disc(b.out.underlays, b.ctr(it.cells[0]), .72, '#d2d2d2ff'); }
});
mark({
  id: 'even', label: 'Even', exclusive: 'parity', rule: 'Cells with grey squares contain even digits.',
  build(it, X) { X.unary(it.cells[0], v => v % 2 === 0); },
  draw(it, g) { const { x, y } = at(it, g); return `<rect x="${x + .14 * S}" y="${y + .14 * S}" width="${.72 * S}" height="${.72 * S}" fill="#d2d2d2"/>`; },
  icon: '<rect x="4" y="4" width="16" height="16" fill="#cfcfcf"/>',
  toSCL(it, b) { b.square(b.out.underlays, b.ctr(it.cells[0]), .72, '#d2d2d2ff'); }
});
// minimum and maximum: a tint and small chevrons on each side, pointing in for min, out for max
function extremeSvg(it, g, col, o) {
  const { x, y, cx, cy } = at(it, g), k = .1 * S;
  let s = `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="${col}" fill-opacity=".25"/>`;
  const tri = (px, py, dx, dy) => { const ex = px + dx * k * o, ey = py + dy * k * o; return `M${f(px - dy * k)} ${f(py - dx * k)}L${f(ex)} ${f(ey)}L${f(px + dy * k)} ${f(py + dx * k)}`; };
  s += `<path d="${tri(cx, y + .12 * S, 0, 1)}${tri(cx, y + S - .12 * S, 0, -1)}${tri(x + .12 * S, cy, 1, 0)}${tri(x + S - .12 * S, cy, -1, 0)}" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  return s;
}
function extremeSCL(it, b, col, o) {
  const c0 = it.cells[0], [r, c] = b.rc(c0), kk = .1;
  b.square(b.out.underlays, b.ctr(c0), 1, b.hexA(col, .25));
  const chev = (py, px, dy, dx) => b.line([b.pt(py - dx * kk, px - dy * kk), b.pt(py + dy * kk * o, px + dx * kk * o), b.pt(py + dx * kk, px + dy * kk)], col, 2);
  chev(r + .12, c + .5, 1, 0); chev(r + .88, c + .5, -1, 0); chev(r + .5, c + .12, 0, 1); chev(r + .5, c + .88, 0, -1);
}
mark({
  id: 'min', label: 'Minimum', exclusive: 'extreme', rule: 'A blue minimum cell is smaller than all of its orthogonal neighbours.',
  build(it, X) { for (const nb of X.orth(it.cells[0])) X.rel(it.cells[0], nb, (a, b) => a < b); },
  draw: (it, g) => extremeSvg(it, g, '#7fb0ff', 1),
  icon: '<rect x="3" y="3" width="18" height="18" fill="#7fb0ff" fill-opacity=".4"/><path d="M8 8l4 4 4-4" fill="none" stroke="#333" stroke-width="1.6"/>',
  toSCL: (it, b) => extremeSCL(it, b, '#7fb0ff', 1)
});
mark({
  id: 'max', label: 'Maximum', exclusive: 'extreme', rule: 'A red maximum cell is larger than all of its orthogonal neighbours.',
  build(it, X) { for (const nb of X.orth(it.cells[0])) X.rel(it.cells[0], nb, (a, b) => a > b); },
  draw: (it, g) => extremeSvg(it, g, '#ff8a8a', -1),
  icon: '<rect x="3" y="3" width="18" height="18" fill="#ff8a8a" fill-opacity=".4"/><path d="M8 14l4-4 4 4" fill="none" stroke="#333" stroke-width="1.6"/>',
  toSCL: (it, b) => extremeSCL(it, b, '#ff8a8a', -1)
});
// All the circles together: a digit in a circle says how many circles hold that digit.
mark({
  id: 'circle', label: 'Counting circle',
  help: 'Click or drag over cells to put a counting circle in them. All the circles in the puzzle count together.',
  rule: 'A digit in a circle says how many circles contain that digit.',
  buildAll(items, X) {
    const cells = [...new Set(items.map(it => it.cells[0]))], D = X.D;
    X.generic(cells, vals => {
      const cnt = new Array(10).fill(0); let u = 0;
      for (const v of vals) { if (v) { if (++cnt[v] > v) return false; } else u++; }
      // fits[s]: s more circles can be filled with digits not used yet (each one then fills exactly that many circles)
      let need = 0;
      const fits = [true];
      for (let v = 1; v <= D; v++) {
        if (cnt[v]) need += v - cnt[v];
        else for (let s = 45; s >= v; s--) if (fits[s - v]) fits[s] = true;
      }
      return need <= u && !!fits[u - need];
    });
  },
  draw(it, g) { const { cx, cy } = at(it, g); return `<circle cx="${cx}" cy="${cy}" r="${.4 * S}" fill="none" stroke="#4a4a4a" stroke-width="2.2"/>`; },
  icon: '<circle cx="12" cy="12" r="8" fill="none" stroke="#4a4a4a" stroke-width="2"/>',
  toSCL(it, b) { b.disc(b.out.underlays, b.ctr(it.cells[0]), .8, '#ffffff00', '#4a4a4a', 2.2); }
});
// Indexers: the digit in a marked cell says where the cell's own column (row) number goes in its row (column).
// Drawn as a tint and a double-headed arrow along the line the digit indexes.
function indexerSvg(it, g, col, v) {
  const { x, y, cx, cy } = at(it, g), k = .36 * S, h = .07 * S;
  const a = v ? `M${cx} ${f(cy - k)}V${f(cy + k)}M${f(cx - h)} ${f(cy - k + h)}L${cx} ${f(cy - k)}L${f(cx + h)} ${f(cy - k + h)}M${f(cx - h)} ${f(cy + k - h)}L${cx} ${f(cy + k)}L${f(cx + h)} ${f(cy + k - h)}`
    : `M${f(cx - k)} ${cy}H${f(cx + k)}M${f(cx - k + h)} ${f(cy - h)}L${f(cx - k)} ${cy}L${f(cx - k + h)} ${f(cy + h)}M${f(cx + k - h)} ${f(cy - h)}L${f(cx + k)} ${cy}L${f(cx + k - h)} ${f(cy + h)}`;
  return `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="${col}" fill-opacity=".2"/><path d="${a}" fill="none" stroke="${col}" stroke-opacity=".55" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
}
const indexerIcon = (col, v) => `<rect x="3" y="3" width="18" height="18" fill="${col}" fill-opacity=".3"/><path d="${v ? 'M12 5v14M9 8l3-3 3 3M9 16l3 3 3-3' : 'M5 12h14M8 9l-3 3 3 3M16 9l3 3-3 3'}" fill="none" stroke="${col}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;
function indexerSCL(it, b, col, v) {
  const c0 = it.cells[0], [r, c] = b.rc(c0);
  b.square(b.out.underlays, b.ctr(c0), 1, b.hexA(col, .2));
  b.line(v ? [b.pt(r + .14, c + .5), b.pt(r + .86, c + .5)] : [b.pt(r + .5, c + .14), b.pt(r + .5, c + .86)], b.hexA(col, .55), 2);
}
mark({
  id: 'colindex', label: 'Column indexer', help: 'Click or drag over cells to mark them as column indexers.',
  rule: 'A digit d in a red column indexer cell in column c means that c is in column d of that row.',
  build(it, X) {
    const n = X.n, cell = it.cells[0], r = Math.floor(cell / n), c = cell % n;
    X.unary(cell, v => v <= n);
    for (let j = 0; j < n; j++) if (j !== c) X.rel(cell, r * n + j, (a, b) => a !== j + 1 || b === c + 1);
  },
  draw: (it, g) => indexerSvg(it, g, '#d65a5a', false),
  icon: indexerIcon('#d65a5a', false),
  toSCL: (it, b) => indexerSCL(it, b, '#d65a5a', false)
});
mark({
  id: 'rowindex', label: 'Row indexer', help: 'Click or drag over cells to mark them as row indexers.',
  rule: 'A digit d in a blue row indexer cell in row r means that r is in row d of that column.',
  build(it, X) {
    const n = X.n, cell = it.cells[0], r = Math.floor(cell / n), c = cell % n;
    X.unary(cell, v => v <= n);
    for (let j = 0; j < n; j++) if (j !== r) X.rel(cell, j * n + c, (a, b) => a !== j + 1 || b === r + 1);
  },
  draw: (it, g) => indexerSvg(it, g, '#5a8fd6', true),
  icon: indexerIcon('#5a8fd6', true),
  toSCL: (it, b) => indexerSCL(it, b, '#5a8fd6', true)
});
