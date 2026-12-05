// Turns a custom constraint's stored definition (see clean.js) into a constraint type: its rule from the
// formula, its look from the definition's style.
import { compileFormula, groupFiller, SCOPE_NAMES } from './formula.js';
import { pairsAlong } from '../helpers.js';
import { distinctKnown } from '../../core/bits.js';
import { cellsOf } from '../kinds.js';
import { styledLineSvg, styledLineSCL, styledCageSvg, styledCageSCL, styledEdgeSvg, styledEdgeSCL, styledCellSvg, styledCellSCL, customIcon, outsideClueSvg, outsideClueSCL } from './look.js';

const DRAW = {
  line: (it, g, d) => styledLineSvg(it, g, d.style),
  cage: (it, g, d) => styledCageSvg(it, g, d.style, it.value),
  edge: (it, g, d) => styledEdgeSvg(it, g, d.style),
  cell: (it, g, d) => styledCellSvg(it, g, d.style),
  outside: (it, g, d) => outsideClueSvg(it, g, { color: d.style.color, frame: d.style.frame, diagonal: d.scope === 'diagonal', styled: true })
};
const SCL = {
  line: (it, b, d) => styledLineSCL(it, b, d.style),
  cage: (it, b, d) => styledCageSCL(it, b, d.style, { value: it.value, unique: d.unique }),
  edge: (it, b, d) => styledEdgeSCL(it, b, d.style),
  cell: (it, b, d) => styledCellSCL(it, b, d.style),
  outside: (it, b, d) => outsideClueSCL(it, b, { color: d.style.color, frame: d.style.frame, diagonal: d.scope === 'diagonal' })
};

export function customType(d) {
  const t = { id: d.id, custom: true, def: d, label: d.label, kind: d.kind, group: 'Custom', valued: d.valued, color: d.style.color,
    rule: d.rule || `${d.label}: ${d.formula || 'digits don\'t repeat'}.`, diagonal: d.kind === 'outside' && d.scope === 'diagonal', zeroClue: true };
  if (d.kind === 'edge') t.edgeGroup = d.id;
  if (DRAW[d.kind]) { t.draw = (it, g) => DRAW[d.kind](it, g, d); t.toSCL = (it, b) => SCL[d.kind](it, b, d); }
  t.iconSvg = () => customIcon(d);
  let fn = null, uses = null;
  if (d.formula.trim()) { try { ({ fn, uses } = compileFormula(d.formula, d.scope)); } catch (e) { t.error = e.message; } }
  // pair rules only ever see digits 1..9: tabulate once so the solver's inner loops do a lookup
  const pairFn = N => {
    const tab = new Uint8Array(100);
    for (let a = 1; a <= 9; a++) for (let b = 1; b <= 9; b++) tab[a * 10 + b] = fn({ a, b, N }) ? 1 : 0;
    return (a, b) => tab[a * 10 + b] === 1;
  };
  // A group formula can only judge complete assignments. distinct: the cells can't repeat (a house,
  // or "unique"), so partial assignments with a repeat are rejected early, which makes the solver's
  // GAC enumeration cheap enough to allow a bigger budget on long groups (measured on rows of 9).
  const groupTest = (cells, N, distinct) => {
    const fill = groupFiller(uses), ctx = { N };
    // complete assignments are cached by their digits: a typed array for small groups, a capped map otherwise
    const small = cells.length <= 5, memo = small ? new Uint8Array(10 ** cells.length) : new Map();
    return vals => {
      let key = 0;
      for (let j = 0; j < vals.length; j++) { const v = vals[j]; if (!v) return !distinct || distinctKnown(vals); key = key * 10 + v; }
      const m = small ? memo[key] : memo.get(key);
      if (m) return m === 1;
      const ok = !(distinct && !distinctKnown(vals)) && !!fn(fill(ctx, vals));
      if (small) memo[key] = ok ? 1 : 2; else if (memo.size < 300000) memo.set(key, ok ? 1 : 2);
      return ok;
    };
  };
  const addGroup = (X, cells, N, distinct) => X.generic(cells, groupTest(cells, N, distinct), distinct && cells.length > 5 ? 600000 : 0);
  t.build = (it, X) => {
    if (t.error || d.kind === 'global') return;
    const cells = d.kind === 'outside' ? cellsOf(t, it, X.n) : it.cells;
    if (!cells.length) return;
    if (d.unique) X.alldiff(cells);
    if (!fn) return;
    let N = it.value;
    if (N == null || N === '') { if (d.valued && d.dflt == null) return; N = d.dflt == null ? 0 : d.dflt; }
    const pair = SCOPE_NAMES[d.scope] === 'pair' ? pairFn(N) : null;
    switch (d.scope) {
      case 'adjacent': pairsAlong(cells, 1, X, pair); break;
      case 'allpairs': for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) X.rel(cells[i], cells[j], pair); break;
      case 'pair': X.rel(cells[0], cells[1], pair); break;
      case 'neighbours': for (const nb of X.orth(cells[0])) X.rel(cells[0], nb, pair); break;
      case 'cell': cells.forEach((c, i) => X.unary(c, v => !!fn({ d: v, i: i + 1, len: cells.length, N }))); break;
      default: addGroup(X, cells, N, d.unique || d.scope === 'row');   // group, row (a house: no repeats), diagonal
    }
  };
  // a whole-grid rule: applied when the puzzle switches it on (p.global[id])
  if (d.kind === 'global') t.buildGlobal = (X) => {
    if (t.error || !fn) return;
    const n = X.n, inside = (r, c) => r >= 0 && c >= 0 && r < n && c < n;
    const moves = { orthogonal: [[0, 1], [1, 0]], 'diagonal-pairs': [[1, 1], [1, -1]], king: [[0, 1], [1, 0], [1, 1], [1, -1]],
      knight: [[1, 2], [2, 1], [1, -2], [2, -1]] }[d.scope];
    if (moves) {
      const pair = pairFn(0);
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) for (const [dr, dc] of moves)
        if (inside(r + dr, c + dc)) X.rel(r * n + c, (r + dr) * n + c + dc, pair);
    } else if (d.scope === 'every-cell') {
      for (let i = 0; i < n * n; i++) {
        const ctx = { r: Math.floor(i / n) + 1, c: i % n + 1, box: X.regionOf(i) + 1 };
        X.unary(i, v => { ctx.d = v; return !!fn(ctx); });
      }
    } else if (d.scope === 'rows-columns') {
      for (let k = 0; k < n; k++) {
        const row = [], col = [];
        for (let j = 0; j < n; j++) { row.push(k * n + j); col.push(j * n + k); }
        addGroup(X, row, 0, true); addGroup(X, col, 0, true);
      }
    }
  };
  return t;
}
