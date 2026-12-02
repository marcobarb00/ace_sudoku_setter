import { DIG, POP, bit } from '../../core/bits.js';
import { cellName } from '../../core/geometry.js';
import { propagate } from '../../solver/propagate.js';
import { place, applyStep, copyState } from '../state.js';

// Last resort: assume one candidate, follow the simpler steps until the rules break, and report the shortest
// such chain found. ctx.next(state) finds the next step without what-ifs.
export const contradiction = {
  id: 'contradiction', name: 'Contradiction', level: 100, whatIf: true,
  find(x, ctx) {
    const { M, n } = x, fails = [];
    // quick filter: propagation finds which candidates break; those that break after changing the
    // fewest cells usually have the shortest explanation
    for (let i = 0; i < M.N && Date.now() < x.deadline; i++) if (!x.placed[i]) for (const v of DIG[x.cand[i]]) {
      const c2 = x.cand.slice(); c2[i] = bit(v);
      if (propagate(M, c2, [i])) continue;
      let size = POP[x.cand[i]];
      for (let j = 0; j < M.N; j++) if (c2[j] !== x.cand[j]) size++;
      fails.push({ i, v, size });
    }
    fails.sort((a, b) => a.size - b.size);
    const trace = (f, cap) => {
      const y = copyState(x);
      place(y, f.i, f.v);
      const chain = [];
      while (chain.length < cap) {
        const s = ctx.next(y);
        if (!s) return null;
        if (s.broken) return { i: f.i, v: f.v, chain, end: s };
        chain.push(s); applyStep(y, s);
      }
      return null;
    };
    let best = null;
    for (const f of fails.slice(0, 12)) {
      if (Date.now() > x.deadline) break;
      const t = trace(f, best ? best.chain.length : 40);
      if (t) best = t;
      if (best && best.chain.length <= 1) break;
    }
    // no short chain: explain one long one rather than give up
    for (const f of best ? [] : fails.slice(0, 3)) if ((best = trace(f, 400))) break;
    if (!best) return null;
    const nm = cellName(best.i, n);
    return { tech: 'Contradiction', area: [best.i], place: [], elim: [[best.i, bit(best.v)]],
      chain: best.chain.map(s => s.text).concat(best.end.text),
      hint: `Try a what-if: what happens if ${nm} is ${best.v}?`,
      text: `If ${nm} were ${best.v}, these steps follow and the rules break, so ${nm} can't be ${best.v}.` };
  }
};
