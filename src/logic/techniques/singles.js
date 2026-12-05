import { DIG, POP, bit } from '../../core/bits.js';
import { cellName } from '../../core/geometry.js';
import { seenElims } from '../../solver/basic.js';
import { elimText } from '../describe.js';

// Candidates that a placed digit already rules out (checked after digits are placed).
export const placedDigits = {
  id: 'placed-digits', name: 'Placed digits', level: 0,
  find(x) {
    if (!x.dirty) return null;
    const { M, cand, placed } = x, elim = new Map(), area = [];
    for (let i = 0; i < M.N; i++) if (placed[i]) {
      let used = false;
      for (const [c, m] of seenElims(M, i, DIG[cand[i]][0])) if (!placed[c] && (cand[c] & m)) { elim.set(c, (elim.get(c) || 0) | (cand[c] & m)); used = true; }
      if (used) area.push(i);
    }
    if (!elim.size) { x.dirty = false; return null; }
    const e = [...elim];
    return { tech: 'Placed digits', area, place: [], elim: e,
      hint: 'Some pencil marks still contain a digit that is already placed in a cell they can see.',
      text: `These candidates are already placed in a cell they can see: remove ${elimText(e, x.n)}.` };
  }
};

export const nakedSingle = {
  id: 'naked-single', name: 'Naked single', level: 10,
  find(x) {
    for (let i = 0; i < x.M.N; i++) if (!x.placed[i] && POP[x.cand[i]] === 1) {
      const v = DIG[x.cand[i]][0], nm = cellName(i, x.n);
      return { tech: 'Naked single', area: [i], place: [[i, v]], elim: [], hint: `${nm} has only one candidate left.`, text: `${nm} can only be ${v}.` };
    }
    return null;
  }
};

export const hiddenSingle = {
  id: 'hidden-single', name: 'Hidden single', level: 11,
  find(x) {
    for (const g of x.P.full) for (let v = 1; v <= x.M.D; v++) {
      let cnt = 0, at = -1;
      for (const c of g.cells) if (x.cand[c] & bit(v)) { if (x.placed[c]) { cnt = -1; break; } cnt++; at = c; }
      if (cnt === 1) return { tech: 'Hidden single', area: g.cells, place: [[at, v]], elim: [],
        hint: `Look at ${g.name}: one digit has only one place left there.`, text: `In ${g.name}, ${v} can only go in ${cellName(at, x.n)}.` };
    }
    return null;
  }
};
