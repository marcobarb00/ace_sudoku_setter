// Backtracking search over the candidates, propagating after every choice.
import { POP, DIG } from '../core/bits.js';
import { propagate } from './propagate.js';

export const TIMEOUT = { timeout: true };
const RESTART = { restart: true };
let seed = 12345;
const rnd = k => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % k; };

// S: {limit, deadline, onSol, count, nodes, nodeLimit?, rand?}. Returns true once S.limit solutions are found.
export function search(M, cand, S) {
  if ((++S.nodes & 255) === 0 && Date.now() > S.deadline) throw TIMEOUT;
  if (S.nodeLimit && S.nodes > S.nodeLimit) throw RESTART;
  let best = -1, bp = 99;
  const N = M.N, off = S.rand ? rnd(N) : 0;
  for (let k = 0; k < N; k++) {
    const i = k + off < N ? k + off : k + off - N, p = POP[cand[i]];
    if (p > 1 && p < bp) { bp = p; best = i; if (p === 2) break; }
  }
  if (best < 0) { S.count++; if (S.onSol) S.onSol(cand); return S.count >= S.limit; }
  const dv = DIG[cand[best]], L = dv.length, r0 = S.rand ? rnd(L) : 0;
  for (let q = 0; q < L; q++) {
    const v = dv[(q + r0) % L];
    const c2 = cand.slice();
    c2[best] = 1 << v;
    if (propagate(M, c2, [best]) && search(M, c2, S)) return true;
  }
  return false;
}
// Find one solution with randomized restarts (avoids heavy-tailed searches).
// Returns true/false; a false is a proof (the last attempt ran without a node limit or finished under it).
export function findOne(M, cand, deadline, onSol) {
  for (let lim = 64; ; lim *= 2) {
    const S = { limit: 1, deadline, count: 0, nodes: 0, onSol, rand: true, nodeLimit: lim > 200000 ? 0 : lim };
    try { search(M, cand.slice(), S); return S.count > 0; }
    catch (e) { if (e !== RESTART) throw e; }
  }
}
export const toDigits = cand => Array.from(cand, m => DIG[m][0] || 0);
