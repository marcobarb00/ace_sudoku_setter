import { POP, bit } from '../../core/bits.js';
import { cellsText, digitList, elimText } from '../describe.js';
import { broken } from '../state.js';

function combos(arr, k, fn) {
  const pick = [];
  const rec = start => {
    if (pick.length === k) return fn(pick);
    for (let i = start; i < arr.length; i++) { pick.push(arr[i]); const r = rec(i + 1); pick.pop(); if (r) return r; }
    return null;
  };
  return rec(0);
}
const SIZE = ['', '', 'pair', 'triple', 'quad'];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// k cells of a group that can only hold k digits between them: no other cell of the group can hold those digits.
export const nakedSubset = (k, level) => ({
  id: 'naked-' + SIZE[k], name: 'Naked ' + SIZE[k], level,
  find(x) {
    const { cand, placed, n } = x;
    for (const g of x.P.groups) {
      const open = g.cells.filter(c => !placed[c]);
      if (open.length <= k) continue;
      const r = combos(open.filter(c => POP[cand[c]] <= k), k, cs => {
        let u = 0;
        for (const c of cs) u |= cand[c];
        if (POP[u] > k) return null;
        if (POP[u] < k) return broken(`In ${g.name}, ${cellsText(cs, n)} need ${k} different digits but can only be ${digitList(u)}.`, cs.slice());
        const elim = open.filter(c => !cs.includes(c) && (cand[c] & u)).map(c => [c, cand[c] & u]);
        if (!elim.length) return null;
        return { tech: 'Naked ' + SIZE[k], area: cs.slice(), place: [], elim, hint: `Look for a naked ${SIZE[k]} in ${g.name}.`,
          text: `In ${g.name}, ${cellsText(cs, n)} can only be ${digitList(u)} between them, so no other cell there can be: remove ${elimText(elim, n)}.` };
      });
      if (r) return r;
    }
    return null;
  }
});

// k digits that can only go in the same k cells of a full group: those cells can't hold anything else.
export const hiddenSubset = (k, level) => ({
  id: 'hidden-' + SIZE[k], name: cap('hidden ' + SIZE[k]), level,
  find(x) {
    const { cand, placed, n } = x;
    for (const g of x.P.full) {
      const open = g.cells.filter(c => !placed[c]);
      if (open.length <= k) continue;
      const posOf = {}, digs = [];
      for (let v = 1; v <= x.M.D; v++) {
        if (g.cells.some(c => placed[c] && cand[c] === bit(v))) continue;
        posOf[v] = open.filter(c => cand[c] & bit(v));
        if (posOf[v].length >= 2 && posOf[v].length <= k) digs.push(v);
      }
      const r = combos(digs, k, ds => {
        const cells = new Set();
        let m = 0;
        for (const v of ds) { m |= bit(v); posOf[v].forEach(c => cells.add(c)); }
        if (cells.size > k) return null;
        const cs = [...cells];
        if (cells.size < k) return broken(`In ${g.name}, ${digitList(m)} must all go in just ${cellsText(cs, n)}.`, cs);
        const elim = cs.filter(c => cand[c] & ~m).map(c => [c, cand[c] & ~m]);
        if (!elim.length) return null;
        return { tech: 'Hidden ' + SIZE[k], area: cs, place: [], elim, hint: `Look for a hidden ${SIZE[k]} in ${g.name}.`,
          text: `In ${g.name}, ${digitList(m)} can only go in ${cellsText(cs, n)}, so those cells can't be anything else: remove ${elimText(elim, n)}.` };
      });
      if (r) return r;
    }
    return null;
  }
});
