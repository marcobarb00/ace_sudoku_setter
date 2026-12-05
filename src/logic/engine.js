// The step-by-step solver: hints from the player's position, and the solve path from the givens.
import { bit } from '../core/bits.js';
import { buildModel } from '../solver/model.js';
import { startState, brokenState, applyStep } from './state.js';
import { TECHNIQUES } from './techniques/index.js';

// The techniques for a puzzle: the built-in ones and any its constraint types bring, easiest first.
export function techniquesFor(reg) {
  const extra = reg.types().flatMap(t => t.techniques || []);
  return extra.length ? TECHNIQUES.concat(extra).sort((a, b) => a.level - b.level) : TECHNIQUES;
}

// The easiest next step (or a broken position), or null when none of the techniques applies. The step gets its
// technique's level.
// whatIf: also try the what-if techniques.
export function nextStep(x, techniques, whatIf) {
  const bad = brokenState(x);
  if (bad) return bad;
  const ctx = { next: y => nextStep(y, techniques, false) };
  for (const t of techniques) {
    if (t.whatIf && !whatIf) continue;
    const s = t.find(x, ctx);
    if (s) { s.level = t.level; return s; }
  }
  return null;
}

// One step from the player's position (values: their digits; marks: their centre marks).
// check: first make sure their digits and marks still allow the solution (solution: the unique one, if known).
export function hintStep(p, reg, values, marks, deadline, solution) {
  const M = buildModel(p, reg), x = startState(M, reg, p, values, marks, deadline), cand = Array.from(x.cand);
  if (solution) {
    const digits = [], wrongMarks = [];
    for (let i = 0; i < M.N; i++) {
      if (p.givens[i]) continue;
      if (x.digits[i]) { if (x.digits[i] !== solution[i]) digits.push(i); }
      else if (marks && marks[i] && !(marks[i] & bit(solution[i]))) wrongMarks.push(i);
    }
    if (digits.length || wrongMarks.length) return { mistakes: { digits, marks: wrongMarks } };
  }
  return { step: nextStep(x, techniquesFor(reg), true), cand };
}

// From the givens to the end, recording every step and the candidates before it.
export function solvePath(p, reg, deadline) {
  const M = buildModel(p, reg), x = startState(M, reg, p, null, null, deadline), steps = [], techniques = techniquesFor(reg);
  let timedOut = false;
  while (!x.placed.every(Boolean)) {
    if (Date.now() > deadline) { timedOut = true; break; }
    const s = nextStep(x, techniques, true);
    if (!s) break;
    s.before = Array.from(x.cand);
    steps.push(s);
    if (s.broken) break;
    applyStep(x, s);
  }
  return { steps, solved: x.placed.every(Boolean), timedOut, end: Array.from(x.cand) };
}
