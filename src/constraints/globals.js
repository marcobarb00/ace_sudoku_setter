// Global rules: they apply to the whole grid when switched on (p.global[id]); nothing is drawn by the setter.
// buildGlobal(X, p) adds the rule to the model; drawGrid(p, g) draws on the grid (diagonals).
import { gridTypeOf } from '../core/grid-types.js';
import { param, defaultGroups, groupIndex } from '../core/params.js';
import { POP } from '../core/bits.js';
import { groupsText, listOr } from '../core/text.js';

const ALL = [];
export default ALL;
const rule = d => ALL.push(Object.assign({ kind: 'global', group: 'Global rules' }, d));
const inside = (r, c, n) => r >= 0 && c >= 0 && r < n && c < n;
// a pair rule between every cell and the cells a move away
function neighbourRel(X, moves, fn) {
  const n = X.n;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) for (const [dr, dc] of moves) {
    const r2 = r + dr, c2 = c + dc;
    if (inside(r2, c2, n) && r2 * n + c2 > r * n + c) X.rel(r * n + c, r2 * n + c2, fn);
  }
}
const neq = (a, b) => a !== b;
const diagonalLine = (from, to) => (p, g) => {
  const G = p.size * g.S, MG = g.MG, [x1, y1] = from(MG, G), [x2, y2] = to(MG, G);
  return `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#5a8fd6" stroke-width="2" stroke-opacity=".55"/>`;
};

rule({
  id: 'diag1', label: 'Diagonal ↘', rule: 'Digits may not repeat on the ↘ diagonal.',
  buildGlobal(X) { const n = X.n, d = []; for (let i = 0; i < n; i++) d.push(i * n + i); X.house('the ↘ diagonal'); X.alldiff(d); },
  drawGrid: diagonalLine((MG) => [MG, MG], (MG, G) => [MG + G, MG + G]),
  toSCL(p, b) { b.out.lines.push({ wayPoints: [b.pt(0, 0), b.pt(p.size, p.size)], color: b.hexA('#5a8fd6', .55), thickness: 2 }); }
});
rule({
  id: 'diag2', label: 'Diagonal ↗', rule: 'Digits may not repeat on the ↗ diagonal.',
  buildGlobal(X) { const n = X.n, d = []; for (let i = 0; i < n; i++) d.push(i * n + (n - 1 - i)); X.house('the ↗ diagonal'); X.alldiff(d); },
  drawGrid: diagonalLine((MG, G) => [MG, MG + G], (MG, G) => [MG + G, MG]),
  toSCL(p, b) { b.out.lines.push({ wayPoints: [b.pt(p.size, 0), b.pt(0, p.size)], color: b.hexA('#5a8fd6', .55), thickness: 2 }); }
});
rule({
  id: 'antiking', label: 'Anti-king', sudokuPad: 'antiking', rule: 'Cells a king\'s move apart cannot contain the same digit.',
  buildGlobal(X) { neighbourRel(X, [[1, 1], [1, -1]], neq); }
});
rule({
  id: 'antiknight', label: 'Anti-knight', sudokuPad: 'antiknight', rule: 'Cells a knight\'s move apart cannot contain the same digit.',
  buildGlobal(X) { neighbourRel(X, [[1, 2], [2, 1], [1, -2], [2, -1]], neq); }
});
rule({
  id: 'nonconsec', label: 'Non-consecutive', sudokuPad: 'nonconsecutive', rule: 'Orthogonally adjacent cells cannot contain consecutive digits.',
  buildGlobal(X) { neighbourRel(X, [[0, 1], [1, 0]], (a, b) => Math.abs(a - b) !== 1); }
});
rule({
  id: 'disjoint', label: 'Disjoint groups', rule: 'Cells in the same position within their boxes cannot contain the same digit.',
  // only with standard boxes
  available: p => !!gridTypeOf(p).boxShape(p),
  buildGlobal(X, p) {
    const box = gridTypeOf(p).boxShape(p);
    if (!box) return;
    const [bh, bw] = box, n = X.n, groups = {};
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const key = (r % bh) * bw + (c % bw);
      (groups[key] = groups[key] || []).push(r * n + c);
    }
    Object.keys(groups).forEach(k => { X.house(`disjoint group ${+k + 1}`); X.alldiff(groups[k]); });
  }
});

// Negative constraints: every neighbouring pair without a dot (or X / V) on its border. The four rules are
// built together, in one pass over the pairs (`buildTogether`), which keeps the model's order as it always was.
// A dot of one colour can also lift the other colour's negative rule from its pair (both do by default).
const DOTS = new Set(['kropkiW', 'kropkiB', 'xvX', 'xvV']);
function buildNegatives(X, p) {
  const G = p.global, white = new Set(), black = new Set(), xv = new Set(), n = X.n;
  for (const it of p.items) {
    if (!DOTS.has(it.type)) continue;
    const key = Math.min(...it.cells) + '-' + Math.max(...it.cells);
    (it.type === 'kropkiW' ? white : it.type === 'kropkiB' ? black : xv).add(key);
  }
  const wOver = param(p, 'kropkiW', 'override'), bOver = param(p, 'kropkiB', 'override');
  const diffs = param(p, 'negW', 'diffs'), ratios = param(p, 'negB', 'ratios');
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
    if (!inside(r + dr, c + dc, n)) continue;
    const a = r * n + c, b = (r + dr) * n + c + dc, key = a + '-' + b;
    if (G.negW && diffs.length && !white.has(key) && !(bOver && black.has(key))) { X.rule('negW'); X.rel(a, b, (x, y) => !diffs.includes(Math.abs(x - y))); }
    if (G.negB && ratios.length && !black.has(key) && !(wOver && white.has(key))) { X.rule('negB'); X.rel(a, b, (x, y) => !ratios.some(q => x === q * y || y === q * x)); }
    if (!xv.has(key)) {
      if (G.negX) { X.rule('negX'); X.rel(a, b, (x, y) => x + y !== 10); }
      if (G.negV) { X.rule('negV'); X.rel(a, b, (x, y) => x + y !== 5); }
    }
  }
}
rule({
  id: 'negW', label: 'Negative white dots', buildTogether: buildNegatives,
  params: [{ key: 'diffs', label: 'Forbidden differences', type: 'ints', min: 1, max: 8, dflt: p => [param(p, 'kropkiW', 'diff')] }],
  rule: p => {
    const ds = param(p, 'negW', 'diffs');
    return ds.length === 1 && ds[0] === 1 ? 'All possible white dots are given: neighbours with no dot are not consecutive.'
      : `All possible white dots are given: neighbours with no dot don't differ by ${listOr(ds)}.`;
  }
});
rule({
  id: 'negB', label: 'Negative black dots', buildTogether: buildNegatives,
  params: [{ key: 'ratios', label: 'Forbidden ratios 1 :', type: 'ints', min: 2, max: 9, dflt: p => [param(p, 'kropkiB', 'ratio')] }],
  rule: p => `All possible black dots are given: neighbours with no dot are not in a ${listOr(param(p, 'negB', 'ratios').map(r => '1:' + r))} ratio.`
});
rule({ id: 'negX', label: 'Negative X', buildTogether: buildNegatives, rule: 'All possible X\'s are given: neighbours with no X or V do not sum to 10.' });
rule({ id: 'negV', label: 'Negative V', buildTogether: buildNegatives, rule: 'All possible V\'s are given: neighbours with no X or V do not sum to 5.' });
rule({
  id: 'gentropy', label: 'Global entropy',
  params: [{ key: 'groups', label: 'Digit groups', type: 'groups', min: 2, max: 4, dflt: p => defaultGroups(p.digits),
    hint: 'every 2×2 square has a digit from each group, e.g. 123/456/789' }],
  rule: p => {
    const gs = param(p, 'gentropy', 'groups');
    return gs.length === 3 ? `Every 2×2 square of cells contains a low (${gs[0].join(',')}), a middle (${gs[1].join(',')}) and a high (${gs[2].join(',')}) digit.`
      : `Every 2×2 square of cells contains a digit from each of ${groupsText(gs)}.`;
  },
  // every 2×2 square needs a digit from each group: groups not yet seen must fit in its empty cells
  buildGlobal(X, p) {
    const gi = groupIndex(param(p, 'gentropy', 'groups')), K = Math.max(...gi) + 1, n = X.n;
    for (let r = 0; r + 1 < n; r++) for (let c = 0; c + 1 < n; c++) {
      const a = r * n + c;
      X.generic([a, a + 1, a + n, a + n + 1], vals => {
        let seen = 0, u = 0;
        for (const v of vals) { if (v) { if (gi[v] >= 0) seen |= 1 << gi[v]; } else u++; }
        return K - POP[seen << 1] <= u;
      });
    }
  }
});
