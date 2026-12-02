// The solver's model of a puzzle: every rule expressed with three primitives (see propagate.js).
// Every constraint remembers what made it (src: a house, a global rule or a drawn item), so steps can name it.
import { distinctKnown } from '../core/bits.js';
import { gridTypeOf } from '../core/grid-types.js';
import { orthNeighbours } from '../core/geometry.js';
import { GAC_LIMIT } from './propagate.js';

export function buildModel(p, reg) {
  const n = p.size, D = p.digits, N = n * n, grid = gridTypeOf(p);
  const FULL = ((1 << (D + 1)) - 1) & ~1;
  const M = { n, D, N, FULL, cons: [], cellCons: [], unary: new Uint16Array(N).fill(FULL), unaries: [] };
  let SRC = null;
  const add = con => { con.src = SRC; M.cons.push(con); };
  const rowH = [], colH = [], runH = [];
  for (let i = 0; i < N; i++) { rowH.push(Math.floor(i / n)); colH.push(i % n); runH.push(grid.runRegionOf(p, i)); }
  const houseOf = [rowH, colH, runH];
  const X = {
    n, D,
    alldiff(cells) { if (cells.length > 1) add({ k: 0, cells: cells.slice(), full: cells.length === D }); },
    rel(a, b, fn) {
      if (a === b) return;
      const fwd = new Uint16Array(10), rev = new Uint16Array(10);
      for (let x = 1; x <= D; x++) for (let y = 1; y <= D; y++) if (fn(x, y)) { fwd[x] |= 1 << y; rev[y] |= 1 << x; }
      add({ k: 1, cells: [a, b], fwd, rev });
    },
    // test(vals): vals has 0 for unknown cells; false only when the known digits already break the rule.
    // limit: how many combinations GAC may enumerate (smaller for tests that can't judge partial assignments)
    generic(cells, test, limit) { if (cells.length) add({ k: 2, cells: cells.slice(), test, limit: limit || GAC_LIMIT }); },
    // Runs of a line that stay inside one house: digits there are distinct, so check
    // "distinct + adjacent relation" together (much stronger than pair-by-pair).
    chain(cells, fn) {
      if (cells.length < 3) return;
      for (const H of houseOf) {
        let start = 0;
        for (let i = 1; i <= cells.length; i++) {
          if (i === cells.length || H[cells[i]] < 0 || H[cells[i]] !== H[cells[start]]) {
            if (H[cells[start]] >= 0 && i - start >= 3) {
              const run = cells.slice(start, i);
              add({ k: 2, cells: run, natural: true, test: vals => {
                if (!distinctKnown(vals)) return false;
                for (let j = 0; j + 1 < vals.length; j++) { const a = vals[j], b = vals[j + 1]; if (a && b && !fn(a, b)) return false; }
                return true;
              } });
            }
            start = i;
          }
        }
      }
    },
    unary(cell, fn) { let m = 0; for (let v = 1; v <= D; v++) if (fn(v)) m |= 1 << v; M.unary[cell] &= m; M.unaries.push({ cell, mask: m, src: SRC }); },
    regionOf: cell => grid.regionOf(p, cell),
    orth: cell => orthNeighbours(cell, n),
    // what the constraints added next are named after in solve steps: a house (row 3, the ↘ diagonal, …),
    // or a global rule (for rules built together, see buildTogether)
    house(name) { SRC = { kind: 'house', name }; },
    rule(id) { SRC = { kind: 'global', id, name: reg.get(id).label }; }
  };
  // houses
  for (let r = 0; r < n; r++) { const row = []; for (let c = 0; c < n; c++) row.push(r * n + c); X.house(`row ${r + 1}`); X.alldiff(row); }
  for (let c = 0; c < n; c++) { const col = []; for (let r = 0; r < n; r++) col.push(r * n + c); X.house(`column ${c + 1}`); X.alldiff(col); }
  for (const h of grid.houses(p)) { X.house(h.name); X.alldiff(h.cells); }
  // global rules: the built-in ones in their order, then the puzzle's own in the order they were switched on.
  // Rules with a shared buildTogether(X, p) are built by one call, which reads p.global itself.
  const G = p.global || {}, together = new Set();
  const types = reg.types();
  for (const t of types) if (t.kind === 'global' && !t.custom && G[t.id]) {
    if (t.buildTogether) { if (!together.has(t.buildTogether)) { together.add(t.buildTogether); t.buildTogether(X, p); } continue; }
    X.rule(t.id); t.buildGlobal(X, p);
  }
  for (const id of Object.keys(G)) {
    const t = reg.get(id);
    if (G[id] && t && t.custom && t.kind === 'global') { SRC = { kind: 'global', id, name: t.label }; t.buildGlobal(X, p); }
  }
  p.items.forEach((it, ix) => { const t = reg.get(it.type); SRC = { kind: 'item', ix, it }; if (t && t.build) t.build(it, X, p); });
  // types whose objects make one rule together (counting circles)
  for (const t of types) {
    if (!t.buildAll) continue;
    const its = p.items.filter(it => it.type === t.id);
    if (its.length) { SRC = { kind: 'global', id: t.id, name: t.label + 's' }; t.buildAll(its, X, p); }
  }
  for (let i = 0; i < N; i++) M.cellCons.push([]);
  M.cons.forEach((con, ci) => { for (const c of con.cells) M.cellCons[c].push(ci); });
  M.inQ = new Uint8Array(M.cons.length);
  return M;
}

// The starting candidates: the rules on single cells, and the givens (and the player's digits, if any).
export function initialCand(M, p, values) {
  const cand = new Uint16Array(M.N);
  for (let i = 0; i < M.N; i++) {
    let m = M.unary[i];
    const g = p.givens[i] || (values && values[i]) || 0;
    if (g) m &= 1 << g;
    cand[i] = m;
  }
  return cand;
}
