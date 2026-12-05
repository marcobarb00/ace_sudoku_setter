// The operations the page asks of the solver (in the worker, or on the main thread as a fallback).
//   logic: candidates after propagation        count / solve: solutions (solve stops at 2)
//   tc: true candidates (every digit in at least one solution) and whether the solution is unique
//   step: the next hint from the player's position        path: the solve path from the givens
//   rating: a difficulty suggestion from the solve path
import '../constraints/index.js';
import { DIG } from '../core/bits.js';
import { Registry } from '../constraints/registry.js';
import { cleanCustom } from '../constraints/custom/definitions.js';
import { buildModel, initialCand } from './model.js';
import { propagate, deeply } from './propagate.js';
import { search, findOne, toDigits, TIMEOUT } from './search.js';
import { hintStep, solvePath } from '../logic/engine.js';
import { rateSolvePath } from '../logic/rating.js';

export const registryFor = p => new Registry((p.custom || []).map(cleanCustom).filter(Boolean));

// The unique solution (null if there's none, several, or the search timed out: then info.timedOut), cached for the
// last puzzle.
let solCache = { key: null, sol: null };
function uniqueSolution(p, reg, deadline, info) {
  const key = JSON.stringify([p.size, p.digits, p.squish, p.regions, p.givens, p.global, p.params, p.items, p.custom]);
  if (solCache.key === key) return solCache.sol;
  const M = buildModel(p, reg), cand = initialCand(M, p, null);
  let sol = null;
  if (deeply(() => propagate(M, cand, null))) {
    const S = { limit: 2, deadline, count: 0, nodes: 0, onSol: c => { if (!sol) sol = toDigits(c); } };
    try { search(M, cand, S); } catch (e) { if (e === TIMEOUT) { if (info) info.timedOut = true; return null; } throw e; }
    if (S.count !== 1) sol = null;
  }
  solCache = { key, sol };
  return sol;
}

export function run(op, p, values, opts) {
  opts = opts || {};
  const reg = registryFor(p), t0 = Date.now(), deadline = t0 + (opts.timeLimit || 10000);
  if (op === 'step') {
    // hints follow the player's own marks, so with check, first make sure those still allow the solution
    const sol = opts.check ? uniqueSolution(p, reg, Math.min(deadline, Date.now() + 5000)) : null;
    const r = deeply(() => hintStep(p, reg, values, opts.marks, deadline, sol));
    return r.mistakes ? r : Object.assign(r, { ms: Date.now() - t0 });
  }
  if (op === 'path') return Object.assign(deeply(() => solvePath(p, reg, deadline)), { ms: Date.now() - t0 });
  if (op === 'rating') {
    // stuck on a puzzle with several solutions says nothing about difficulty
    const info = {}, sol = uniqueSolution(p, reg, Math.min(deadline, Date.now() + 15000), info);
    const r = !sol ? { stars: 0, text: '', why: info.timedOut ? 'The solver ran out of time checking the solution.' : 'A rating needs a puzzle with exactly one solution.' }
      : rateSolvePath(deeply(() => solvePath(p, reg, deadline)));
    return Object.assign(r, { ms: Date.now() - t0 });
  }
  const M = buildModel(p, reg);
  const cand = initialCand(M, p, values);
  const ok = deeply(() => propagate(M, cand, null));
  if (op === 'logic') return { ok, cand: Array.from(cand) };
  if (!ok) return { count: 0, found: new Array(M.N).fill(0), solution: null, ms: Date.now() - t0 };

  if (op === 'count' || op === 'solve') {
    const S = { limit: op === 'solve' ? 2 : (opts.limit || 1000), deadline, count: 0, nodes: 0, sol: null };
    S.onSol = c => { if (!S.sol) S.sol = toDigits(c); };
    let timedOut = false;
    try { search(M, cand, S); } catch (e) { if (e === TIMEOUT) timedOut = true; else throw e; }
    return { count: S.count, solution: S.sol, timedOut, limit: S.limit, nodes: S.nodes, ms: Date.now() - t0 };
  }

  if (op === 'tc') {
    const found = new Uint16Array(M.N);
    const mark = c => { for (let i = 0; i < M.N; i++) found[i] |= c[i]; };
    let timedOut = false, count = 0, solution = null;
    try {
      count = findOne(M, cand, deadline, c => { mark(c); solution = toDigits(c); }) ? 1 : 0;
      if (count > 0) {
        for (let i = 0; i < M.N; i++) for (const v of DIG[cand[i]]) {
          if (found[i] & (1 << v)) continue;
          if (!(cand[i] & (1 << v))) continue;
          const c2 = cand.slice(); c2[i] = 1 << v;
          let okv = propagate(M, c2, [i]);
          if (okv) {
            if (findOne(M, c2, deadline, mark)) count = 2; else okv = false;
          }
          if (!okv) { cand[i] &= ~(1 << v); propagate(M, cand, [i]); }
        }
      }
    } catch (e) { if (e === TIMEOUT) timedOut = true; else throw e; }
    return { found: Array.from(found), count, solution: count === 1 ? solution : null, timedOut, ms: Date.now() - t0 };
  }
  throw new Error('unknown op ' + op);
}
