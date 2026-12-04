import { PRUNE } from '../../solver/propagate.js';
import { elimText } from '../describe.js';
import { broken } from '../state.js';

// Each drawn object (and each global rule) on its own, using the same pruning the solver uses, repeated until
// it finds nothing more. Smallest objects first. The step is named after the object's type.
export const objectLogic = {
  id: 'object-logic', name: 'Constraint logic', level: 20,
  find(x) {
    const { M, cand, n } = x;
    for (const o of x.P.objects) {
      const c2 = cand.slice(), touched = new Set();
      for (const u of o.unaries) c2[u.cell] &= u.mask;
      let ok = o.cells.every(c => c2[c]);
      for (let pass = 0; ok && pass < 50; pass++) {
        let changed = false;
        for (const ci of o.cons) {
          const con = M.cons[ci], before = con.cells.map(c => c2[c]);
          if (!PRUNE[con.k](con, c2)) { ok = false; con.cells.forEach(c => touched.add(c)); break; }
          if (con.cells.some((c, j) => c2[c] !== before[j])) { changed = true; con.cells.forEach(c => touched.add(c)); }
        }
        if (!changed) break;
      }
      const area = o.global ? [...touched] : o.cells;
      if (!ok) return broken(`The ${o.name} can't be completed with the current candidates.`, area);
      const elim = [];
      for (const c of o.cells) { const gone = cand[c] & ~c2[c]; if (gone) elim.push([c, gone]); }
      if (!elim.length) continue;
      const many = o.cells.length > 1;
      return { tech: o.tech, area: o.global ? [...new Set(area.concat(elim.map(e => e[0])))] : area, place: [], elim,
        hint: o.global ? `Think about the ${o.name.toLowerCase()} rule.` : `Look at the ${o.name}.`,
        text: `${o.global ? `The ${o.name.toLowerCase()} rule` : `The ${o.name}`}${many ? ': checking every way to fill it with the current candidates' : ''} rules out ${elimText(elim, n)}.` };
    }
    return null;
  }
};
