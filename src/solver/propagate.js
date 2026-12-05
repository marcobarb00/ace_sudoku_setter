// Constraint propagation. A model (model.js) holds constraints of three kinds:
//   k 0: alldiff (no repeats)   k 1: a relation between two cells (fwd / rev tables)   k 2: generic (a test function)
// Each pruner removes candidates the constraint rules out and returns false on a contradiction.
import { POP, DIG } from '../core/bits.js';

export const GAC_LIMIT = 200000;   // combinations that are always enumerated
const GAC_BUDGET = 40000;          // test() calls a bigger enumeration may spend
const OVER = { over: true };       // memo marker / exception: the enumeration ran out of budget
// Budgeted enumeration is worth it once per position (logic, hints, the root of a search),
// not at every search node, where the extra cost outweighs the pruning.
let deepGAC = false;
export const deeply = fn => { const was = deepGAC; deepGAC = true; try { return fn(); } finally { deepGAC = was; } };

function pruneAlldiff(con, cand) {
  const cells = con.cells, k = cells.length;
  let changed = true;
  while (changed) {
    changed = false;
    let union = 0;
    for (let i = 0; i < k; i++) {
      const m = cand[cells[i]];
      if (!m) return false;
      union |= m;
      if (POP[m] === 1) {
        for (let j = 0; j < k; j++) {
          if (j === i) continue;
          const o = cand[cells[j]];
          if (o & m) {
            const nm = o & ~m;
            if (!nm) return false;
            cand[cells[j]] = nm; changed = true;
          }
        }
      }
    }
    if (POP[union] < k) return false;
    if (!changed && k > 3) {
      // naked subsets (pairs / triples / quads)
      for (let i = 0; i < k && !changed; i++) {
        const m = cand[cells[i]], p = POP[m];
        if (p < 2 || p > 4 || p >= k) continue;
        let cnt = 0;
        for (let j = 0; j < k; j++) if (!(cand[cells[j]] & ~m)) cnt++;
        if (cnt > p) return false;
        if (cnt === p) {
          for (let j = 0; j < k; j++) {
            const o = cand[cells[j]];
            if ((o & ~m) && (o & m)) { cand[cells[j]] = o & ~m; changed = true; }
          }
        }
      }
    }
    if (con.full) {
      for (const d of DIG[union]) {
        const bit = 1 << d; let cnt = 0, where = -1;
        for (let i = 0; i < k; i++) if (cand[cells[i]] & bit) { cnt++; where = i; if (cnt > 1) break; }
        if (cnt === 1 && cand[cells[where]] !== bit) { cand[cells[where]] = bit; changed = true; }
      }
    }
  }
  return true;
}

function pruneRel(con, cand) {
  const a = con.cells[0], b = con.cells[1];
  let ca = cand[a], cb = cand[b], s = 0;
  for (const v of DIG[cb]) s |= con.rev[v];
  ca &= s; if (!ca) return false;
  s = 0;
  for (const v of DIG[ca]) s |= con.fwd[v];
  cb &= s; if (!cb) return false;
  cand[a] = ca; cand[b] = cb;
  return true;
}

function pruneGeneric(con, cand) {
  const cells = con.cells, k = cells.length, test = con.test;
  const vals = con._v || (con._v = new Array(k).fill(0));
  let prod = 1, key = '';
  for (let i = 0; i < k; i++) { const m = cand[cells[i]], p = POP[m]; if (!p) return false; prod *= p; key += m + ','; }
  const knownOnly = () => {
    for (let i = 0; i < k; i++) { const m = cand[cells[i]]; vals[i] = POP[m] === 1 ? DIG[m][0] : 0; }
    return test(vals);
  };
  // Up to con.limit (default GAC_LIMIT) combinations are always enumerated. Bigger ones are tried with a budget;
  // con.skip remembers a search-space size that ran out, so this constraint stops retrying.
  const limit = con.limit || GAC_LIMIT;
  if (prod === 1 || (prod > limit && (!deepGAC || prod >= con.skip))) return knownOnly();
  // generalized arc consistency: find one supporting completion for every candidate (memoised)
  const memo = con._m || (con._m = new Map());
  let sup = memo.get(key);
  if (sup === OVER) return knownOnly();
  if (sup === undefined) {
    // The budget counts test() calls, so a big constraint whose test rejects partial fillings early
    // (a 9-cell line inside a box) is still checked, and a loose one is given up on quickly.
    let budget = prod > limit ? GAC_BUDGET : Infinity;
    const tst = () => { if (--budget < 0) throw OVER; return test(vals); };
    sup = new Array(k).fill(0);
    const order = con.natural ? cells.map((_, i) => i) : cells.map((_, i) => i).sort((x, y) => POP[cand[cells[x]]] - POP[cand[cells[y]]]);
    vals.fill(0);
    const rec = d => {
      if (d === k) { for (let j = 0; j < k; j++) sup[j] |= 1 << vals[j]; return true; }
      const i = order[d];
      if (vals[i]) return rec(d + 1);
      const dv = DIG[cand[cells[i]]];
      for (let q = 0; q < dv.length; q++) {
        vals[i] = dv[q];
        if (tst() && rec(d + 1)) { vals[i] = 0; return true; }
      }
      vals[i] = 0;
      return false;
    };
    try {
      for (let i = 0; i < k; i++) {
        for (const v of DIG[cand[cells[i]]]) {
          if (sup[i] & (1 << v)) continue;
          vals[i] = v;
          if (tst()) rec(0);
          vals[i] = 0;
        }
        if (!sup[i]) { sup = null; break; }
      }
    } catch (e) {
      if (e !== OVER) throw e;
      con.skip = prod / 4; sup = OVER;
    }
    if (memo.size > 20000) memo.clear();
    memo.set(key, sup);
    if (sup === OVER) return knownOnly();
  }
  if (!sup) return false;
  for (let i = 0; i < k; i++) {
    const nm = cand[cells[i]] & sup[i];
    if (!nm) return false;
    cand[cells[i]] = nm;
  }
  return true;
}
export const PRUNE = [pruneAlldiff, pruneRel, pruneGeneric];

// Prunes until nothing changes. start: the cells that changed (null: check every constraint).
export function propagate(M, cand, start) {
  const q = [], inQ = M.inQ;
  inQ.fill(0);
  if (start == null) for (let i = M.cons.length - 1; i >= 0; i--) { q.push(i); inQ[i] = 1; }
  else for (const c of start) for (const ci of M.cellCons[c]) if (!inQ[ci]) { inQ[ci] = 1; q.push(ci); }
  const old = [];
  while (q.length) {
    const ci = q.pop(); inQ[ci] = 0;
    const con = M.cons[ci], cells = con.cells;
    for (let i = 0; i < cells.length; i++) old[i] = cand[cells[i]];
    if (!PRUNE[con.k](con, cand)) return false;
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (cand[c] !== old[i]) {
        const lst = M.cellCons[c];
        for (let j = 0; j < lst.length; j++) { const cj = lst[j]; if (cj !== ci && !inQ[cj]) { inQ[cj] = 1; q.push(cj); } }
      }
    }
  }
  return true;
}
