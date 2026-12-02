// The position the step-by-step solver works on, and the moves it makes.
//   x: { M (model), P (prepared groups and objects), reg, n, cand, placed, digits, dirty, deadline }
//   placed[i]: the cell's digit is written in (given, entered or deduced). dirty: digits were placed since
//   the last check for candidates they rule out.
// A step: { tech (technique name, or the object's), hint (where to look), text (what and why), area (cells it's
// about), place [[cell, digit]], elim [[cell, mask]], chain? (a what-if's steps), broken? (a contradiction) }.
import { DIG, bit } from '../core/bits.js';
import { cellName } from '../core/geometry.js';
import { seenElims, basicCand } from '../solver/basic.js';
import { itemName, digitList } from './describe.js';

export const broken = (text, area) => ({ tech: 'Contradiction', broken: true, text, hint: text, area, place: [], elim: [] });

// Groups (no-repeat sets) and objects (everything else, one per drawn item or global rule), per model.
export function prepare(M, reg) {
  if (M._prep) return M._prep;
  const n = M.n;
  const rank = s => s.kind !== 'house' ? 4 : /^(box|region)/.test(s.name) ? 0 : /^row/.test(s.name) ? 1 : /^column/.test(s.name) ? 2 : 3;
  const nameOf = it => itemName(reg.get(it.type), it, n);
  const groups = [];
  for (const con of M.cons) if (con.k === 0) groups.push({ cells: con.cells, set: new Set(con.cells), full: con.cells.length === M.D,
    name: con.src.kind === 'house' ? con.src.name : nameOf(con.src.it), rank: rank(con.src) });
  groups.sort((a, b) => a.rank - b.rank || a.cells.length - b.cells.length);
  const groupsOf = Array.from({ length: M.N }, () => []);
  groups.forEach(g => g.cells.forEach(c => groupsOf[c].push(g)));
  const objs = new Map();
  const objOf = s => {
    const key = s.kind === 'item' ? 'i' + s.ix : 'g' + s.id;
    if (!objs.has(key)) objs.set(key, { global: s.kind === 'global', name: s.kind === 'item' ? nameOf(s.it) : s.name,
      tech: s.kind === 'item' ? reg.get(s.it.type).label : s.name, cons: [], unaries: [], cells: new Set() });
    return objs.get(key);
  };
  M.cons.forEach((con, ci) => { if (con.src.kind === 'house') return; const o = objOf(con.src); o.cons.push(ci); con.cells.forEach(c => o.cells.add(c)); });
  for (const u of M.unaries) if (u.src && u.src.kind !== 'house') { const o = objOf(u.src); o.unaries.push(u); o.cells.add(u.cell); }
  const objects = [...objs.values()].map(o => Object.assign(o, { cells: [...o.cells] })).sort((a, b) => a.cells.length - b.cells.length);
  return (M._prep = { groups, full: groups.filter(g => g.full), groupsOf, objects });
}

// The position a hint works from: placed digits, the player's centre marks where there are any,
// and basic candidates elsewhere.
export function startState(M, reg, p, values, marks, deadline) {
  const digits = p.givens.map((g, i) => g || (values && values[i]) || 0);
  const cand = basicCand(M, digits), placed = new Uint8Array(M.N);
  for (let i = 0; i < M.N; i++) { if (digits[i]) placed[i] = 1; else if (marks && marks[i]) cand[i] = marks[i] & M.FULL; }
  return { M, reg, P: prepare(M, reg), n: M.n, cand, placed, digits, dirty: true, deadline };
}
export const copyState = x => Object.assign({}, x, { cand: x.cand.slice(), placed: x.placed.slice(), dirty: false });

export function place(x, c, v) {
  x.cand[c] = bit(v); x.placed[c] = 1;
  for (const [c2, m] of seenElims(x.M, c, v)) if (!x.placed[c2]) x.cand[c2] &= ~m;
}
export function applyStep(x, s) {
  for (const [c, m] of s.elim) x.cand[c] &= ~m;
  for (const [c, v] of s.place) place(x, c, v);
}

// A broken position: a cell with no candidates, a digit twice in a group, or a digit with no place in a full group.
export function brokenState(x) {
  const { M, P, cand, placed, n } = x;
  for (let i = 0; i < M.N; i++) if (!cand[i]) return broken(`${cellName(i, n)} has no candidates left.`, [i]);
  for (const g of P.groups) {
    let seen = 0;
    for (const c of g.cells) if (placed[c]) { if (seen & cand[c]) return broken(`${DIG[cand[c]][0]} appears twice in ${g.name}.`, g.cells); seen |= cand[c]; }
  }
  for (const g of P.full) {
    let u = 0;
    for (const c of g.cells) u |= cand[c];
    if (u !== M.FULL) return broken(`${g.name} has nowhere to put ${digitList(M.FULL & ~u)}.`, g.cells);
  }
  return null;
}
