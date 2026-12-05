// Dots between two cells, and clues on grid intersections.
// Dots of the same edgeGroup share a border: placing one replaces another of its group there.
import { cellsOf } from './kinds.js';
import { param } from '../core/params.js';
import { S } from '../render/geometry.js';

const ALL = [];
export default ALL;
const edge = d => ALL.push(Object.assign({ kind: 'edge', group: 'Dots & corners' }, d));
const mid = (it, g) => { const [a, b] = it.cells.map(g.ctr); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
const sclMid = (it, b) => { const [p, q] = it.cells.map(b.ctr); return b.pt((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); };
const letterSvg = (L, x, y) => `<text x="${x}" y="${y + .12 * S}" font-size="${.34 * S}" text-anchor="middle" class="clue halo">${L}</text>`;
const letterSCL = (L, it, b) => b.square(b.out.overlays, sclMid(it, b), .3, '#ffffffff', null, 0, { text: L, fontSize: Math.round(.34 * b.CELL) - 4, color: '#1a1a1a', 'font-weight': 600 });

edge({
  id: 'kropkiW', label: 'White kropki', edgeGroup: 'kropki',
  params: [{ key: 'diff', label: 'Difference', type: 'int', min: 1, max: 8, dflt: () => 1 },
    { key: 'override', label: 'Cells with a white dot ignore the negative black-dot rule', type: 'bool', dflt: () => true }],
  rule: p => { const d = param(p, 'kropkiW', 'diff'); return d === 1 ? 'Digits separated by a white dot are consecutive.' : `Digits separated by a white dot differ by ${d}.`; },
  build(it, X, p) { const d = param(p, 'kropkiW', 'diff'); X.rel(it.cells[0], it.cells[1], (a, b) => Math.abs(a - b) === d); },
  draw(it, g) { const [x, y] = mid(it, g); return `<circle cx="${x}" cy="${y}" r="${.12 * S}" fill="#fff" stroke="#222" stroke-width="1.8"/>`; },
  icon: '<circle cx="12" cy="12" r="5" fill="#fff" stroke="#222" stroke-width="1.6"/>',
  toSCL(it, b) { b.disc(b.out.overlays, sclMid(it, b), .24, '#ffffffff', '#222222', 1.8); }
});
edge({
  id: 'kropkiB', label: 'Black kropki', edgeGroup: 'kropki',
  params: [{ key: 'ratio', label: 'Ratio 1 :', type: 'int', min: 2, max: 9, dflt: () => 2 },
    { key: 'override', label: 'Cells with a black dot ignore the negative white-dot rule', type: 'bool', dflt: () => true }],
  rule: p => `Digits separated by a black dot are in a 1:${param(p, 'kropkiB', 'ratio')} ratio.`,
  build(it, X, p) { const r = param(p, 'kropkiB', 'ratio'); X.rel(it.cells[0], it.cells[1], (a, b) => a === r * b || b === r * a); },
  draw(it, g) { const [x, y] = mid(it, g); return `<circle cx="${x}" cy="${y}" r="${.12 * S}" fill="#222"/>`; },
  icon: '<circle cx="12" cy="12" r="5" fill="#222"/>',
  toSCL(it, b) { b.disc(b.out.overlays, sclMid(it, b), .24, '#222222ff'); }
});
edge({
  id: 'xvX', label: 'X (sum 10)', edgeGroup: 'xv',
  rule: 'Digits joined by an X sum to 10.',
  build(it, X) { X.rel(it.cells[0], it.cells[1], (a, b) => a + b === 10); },
  draw(it, g) { const [x, y] = mid(it, g); return letterSvg('X', x, y); },
  icon: '<text x="12" y="17" font-size="15" text-anchor="middle" font-weight="700" fill="#222">X</text>',
  toSCL(it, b) { letterSCL('X', it, b); }
});
edge({
  id: 'xvV', label: 'V (sum 5)', edgeGroup: 'xv',
  rule: 'Digits joined by a V sum to 5.',
  build(it, X) { X.rel(it.cells[0], it.cells[1], (a, b) => a + b === 5); },
  draw(it, g) { const [x, y] = mid(it, g); return letterSvg('V', x, y); },
  icon: '<text x="12" y="17" font-size="15" text-anchor="middle" font-weight="700" fill="#222">V</text>',
  toSCL(it, b) { letterSCL('V', it, b); }
});
ALL.push({
  id: 'quad', label: 'Quadruple', kind: 'vertex', group: 'Dots & corners', valued: true, digitClue: 4, deleteWithLastDigit: true,
  rule: 'Digits in a circle at an intersection appear in at least one of the four surrounding cells (as many times as listed).',
  build(it, X) {
    const need = new Array(10).fill(0);
    for (const v of it.values || []) need[v]++;
    if (!(it.values || []).length) return;
    X.generic(cellsOf(this, it, X.n), vals => {
      const have = new Array(10).fill(0); let u = 0;
      for (const v of vals) { if (v) have[v]++; else u++; }
      let miss = 0;
      for (let d = 1; d <= 9; d++) if (need[d] > have[d]) miss += need[d] - have[d];
      return miss <= u;
    });
  },
  draw(it, g) {
    const [r, c] = it.v, x = g.MG + c * S, y = g.MG + r * S, vals = it.values || [];
    let s = `<circle cx="${x}" cy="${y}" r="${.23 * S}" fill="#fff" stroke="#222" stroke-width="1.5"/>`;
    const fs = .17 * S;
    const pos = vals.length <= 1 ? [[0, 0]] : vals.length === 2 ? [[-.08, 0], [.08, 0]] : [[-.08, -.075], [.08, -.075], [-.08, .085], [.08, .085]];
    vals.forEach((v, k) => { const [dx, dy] = pos[k] || [0, 0]; s += `<text x="${x + dx * S}" y="${y + dy * S + fs * .36}" font-size="${fs}" text-anchor="middle" class="clue">${v}</text>`; });
    return s;
  },
  icon: '<path d="M12 2v20M2 12h20" stroke="#aaa"/><circle cx="12" cy="12" r="6" fill="#fff" stroke="#222" stroke-width="1.4"/><text x="12" y="15" font-size="8" text-anchor="middle" fill="#222">12</text>',
  toSCL(it, b) {
    const vals = it.values || [];
    const txt = vals.length <= 2 ? vals.join(' ') : vals.slice(0, 2).join(' ') + '\n' + vals.slice(2).join(' ');
    b.disc(b.out.overlays, b.pt(it.v[0], it.v[1]), .5, '#ffffffff', '#222222', 1.5, { text: txt, fontSize: vals.length > 2 ? 9 : 10, color: '#1a1a1a' });
  }
});
