import { bit } from '../../core/bits.js';
import { cellsText } from '../describe.js';

// A digit that must be in one group and whose places there all lie in another group can't go
// anywhere else in that second group (pointing, box/line reduction).
export const lockedCandidates = {
  id: 'locked-candidates', name: 'Locked candidates', level: 30,
  find(x) {
    const { P, cand, placed, n } = x;
    for (const A of P.full) for (let v = 1; v <= x.M.D; v++) {
      const b = bit(v), pos = [];
      let done = false;
      for (const c of A.cells) if (cand[c] & b) { if (placed[c]) { done = true; break; } pos.push(c); }
      if (done || pos.length < 2) continue;
      for (const B of P.groupsOf[pos[0]]) {
        if (B === A || !pos.every(c => B.set.has(c))) continue;
        const cells = B.cells.filter(c => !A.set.has(c) && !placed[c] && (cand[c] & b));
        if (!cells.length) continue;
        const tech = A.rank === 0 && (B.rank === 1 || B.rank === 2) ? 'Pointing' : (A.rank === 1 || A.rank === 2) && B.rank === 0 ? 'Box/line reduction' : 'Locked candidates';
        return { tech, area: pos, place: [], elim: cells.map(c => [c, b]), hint: `Look at where ${v} can go in ${A.name}.`,
          text: `In ${A.name}, ${v} can only go in ${cellsText(pos, n)}, which are all in ${B.name}. So ${v} can't go anywhere else in ${B.name}: remove it from ${cellsText(cells, n)}.` };
      }
    }
    return null;
  }
};
