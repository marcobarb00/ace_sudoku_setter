// Computer help: counting and showing solutions, the solve path, hints, filling candidates and checking.
import { app, n, NC, digitAt, getModel } from './state.js';
import { $, esc, out, ask } from './dom.js';
import { cellName } from '../core/geometry.js';
import { basicCand } from '../solver/basic.js';
import { jobCh, solverValues } from './solver-client.js';
import { commit } from './history.js';
import { solveChanged, scheduleTC } from './actions.js';
import { render } from './board.js';
import { clearSeen } from './entry.js';

// A step from the solver (logic/state.js): tech (technique name), hint (where to look), text (what and why),
// area (cells it's about), place [[cell, digit]], elim [[cell, mask]], chain (what-if steps).
const chainHtml = s => s.chain ? `<ol class="chain">${s.chain.map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : '';
const stepHtml = s => `<b>${esc(s.tech)}</b>: ${esc(s.text)}${chainHtml(s)}`;

async function count() {
  out('Counting…');
  const r = await jobCh.run('count', { limit: 1000, timeLimit: 20000 }, solverValues());
  if (r.cancelled) return;
  if (r.error) return out('Error: ' + r.error);
  const lim = r.count >= r.limit;
  out(`${r.timedOut ? 'Timed out after finding' : lim ? 'At least' : 'Exactly'} <b>${r.count}</b> solution${r.count === 1 ? '' : 's'}${app.st.mode === 'solve' ? ' from the current position' : ''}. <span class="muted">(${r.ms} ms)</span>`);
}
async function showSolution() {
  const { P, st } = app;
  out('Solving…');
  const r = await jobCh.run('solve', { timeLimit: 20000 }, null);
  if (r.cancelled) return;
  if (r.error) return out('Error: ' + r.error);
  if (!r.solution) return out(r.timedOut ? 'Timed out without finding a solution.' : '<b>No solution.</b>');
  const uniq = r.count === 1 ? 'It is <b>unique</b>.' : r.timedOut ? 'Uniqueness unknown (timed out).' : '<b>Not unique</b> (another solution exists).';
  if (st.mode === 'solve') {
    if (!(await ask('Fill the grid with the solution?'))) return out('');
    commit(); r.solution.forEach((v, i) => { if (!P.givens[i]) st.sol.values[i] = v; }); solveChanged(); out('Filled in a solution. ' + uniq);
  } else { st.overlay = r.solution; st.logic = null; render(); out('Showing a solution in grey (any edit hides it). ' + uniq); }
}
async function solvePath() {
  const st = app.st;
  out('Working out a solve path…');
  const r = await jobCh.run('path', { timeLimit: 30000 }, null);
  if (r.cancelled) return;
  if (r.error) return out('Error: ' + esc(r.error));
  const steps = r.steps, last = steps[steps.length - 1], counts = {};
  steps.forEach(s => { counts[s.tech] = (counts[s.tech] || 0) + 1; });
  st.path = r; st.hint = null; st.overlay = null; st.logic = r.solved ? null : r.end; render();
  const head = last && last.broken ? `<b>Contradiction</b> at step ${steps.length}: the puzzle is broken.`
    : r.solved ? `<b>Solves</b> in ${steps.length} steps, no guessing.`
    : r.timedOut ? `Timed out after ${steps.length} step${steps.length === 1 ? '' : 's'}.`
    : `<b>Stuck</b> after ${steps.length} step${steps.length === 1 ? '' : 's'}: none of the techniques applies. Purple marks show what's left.`;
  const used = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(k)} ×${v}`).join(', ');
  out(head + (used ? `<div class="muted">${used}</div>` : '') +
    (steps.length ? `<ol class="path">${steps.map((s, k) => `<li data-k="${k}">${stepHtml(s)}</li>`).join('')}</ol><div class="muted">Click a step to see the grid just before it.</div>` : ''));
  $('solverOut').querySelectorAll('ol.path > li').forEach(li => { li.onclick = () => showPathStep(+li.dataset.k, li); });
}
function showPathStep(k, li) {
  const st = app.st;
  if (!st.path) return;
  const s = st.path.steps[k];
  st.logic = s.before; st.overlay = null; st.hint = { step: s, cand: s.before, level: 2 };
  $('solverOut').querySelectorAll('ol.path > li.on').forEach(e => e.classList.remove('on'));
  li.classList.add('on'); render();
}
// Hint, in three presses: where to look, the step itself, then apply it.
// It works from the player's own centre marks (basic candidates where a cell has none).
async function hint() {
  const st = app.st, h = st.hint;
  if (h && !h.broken && h.level === 1) {
    h.level = 2; render();
    return out(stepHtml(h.step) + ` <span class="muted">Press <i>Apply step</i> to ${h.step.place.length ? 'place the green digit' : 'remove the red candidates'}.</span>`);
  }
  if (h && !h.broken && h.level === 2) return applyHint(h);
  out('Looking for the next step…');
  const r = await jobCh.run('step', { marks: st.sol.center.slice(), check: true, timeLimit: 15000 }, solverValues());
  if (r.cancelled) return;
  if (r.error) return out('Error: ' + esc(r.error));
  st.wrong.clear(); st.hint = null;
  if (r.mistakes) {
    const { digits, marks } = r.mistakes, parts = [];
    [...digits, ...marks].forEach(i => st.wrong.add(i)); render();
    if (digits.length) parts.push(`${digits.length} of your digits ${digits.length === 1 ? 'is' : 'are'} wrong`);
    if (marks.length) parts.push(`the centre marks in ${marks.map(i => cellName(i, n())).join(', ')} leave out the correct digit`);
    return out(`<b>Fix this first</b>: ${parts.join(', and ')} (shaded red). Hints follow your own pencil marks, so from here they would go wrong.` +
      (digits.length && marks.length ? ' If a wrong digit auto-removed those marks, Undo brings them back.' : ''));
  }
  if (!r.step) { render(); return out('No step found. Hints know singles, each rule\'s own logic, pointing, pairs, triples and quads, and short what-ifs; this position needs something deeper.'); }
  st.hint = { step: r.step, cand: r.cand, level: r.step.broken ? 2 : 1, broken: !!r.step.broken }; render();
  if (r.step.broken) return out(`<b>Something is wrong</b>: ${esc(r.step.text)} Check your digits and pencil marks.`);
  out(`<b>${esc(r.step.tech)}</b>: ${esc(r.step.hint)} <span class="muted">Press <i>Show step</i> for the details.</span>`);
}
function applyHint(h) {
  const st = app.st, s = h.step, sol = st.sol;
  commit();
  for (const [c, m] of s.elim) if (!digitAt(c)) sol.center[c] = h.cand[c] & ~m;
  for (const [c, v] of s.place) { sol.values[c] = v; if (st.autoRemove) clearSeen(c, v); }
  solveChanged();
  out(`Done. ${esc(s.text)} <span class="muted">Press <i>Hint</i> for the next step.</span>`);
}
// Basic candidates only: what the placed digits rule out. The rest is left to the solver (or a hint).
function fillCandidates() {
  const st = app.st, vals = [];
  for (let i = 0; i < NC(); i++) vals.push(digitAt(i));
  const bc = basicCand(getModel(), vals);
  commit();
  for (let i = 0; i < NC(); i++) if (!vals[i]) { st.sol.center[i] = bc[i]; st.sol.corner[i] = 0; }
  solveChanged();
  out('Filled centre marks with every digit that isn\'t already placed in a cell it sees (same row, column, box or no-repeat cage, or a global rule such as anti-knight). Press <i>Hint</i> for the next step.');
}
async function check() {
  const { P, st } = app;
  out('Checking…');
  const r = await jobCh.run('solve', { timeLimit: 15000 }, null);
  if (r.cancelled) return;
  st.wrong.clear();
  if (!r.solution) return out(r.timedOut ? 'The solver timed out.' : 'The puzzle has no solution.');
  let wrong = 0, filled = 0;
  for (let i = 0; i < NC(); i++) { const v = st.sol.values[i]; if (v && !P.givens[i]) { filled++; if (v !== r.solution[i]) { wrong++; st.wrong.add(i); } } }
  render();
  if (r.count > 1) return out(`The puzzle isn't unique, so this compares against one possible solution: ${wrong} of ${filled} digits differ.`);
  out(wrong ? `<b>${wrong}</b> digit${wrong > 1 ? 's are' : ' is'} wrong (shaded red).` : filled ? 'Everything so far is correct ✓' : 'Nothing entered yet.');
}

export function initHelp() {
  const st = app.st;
  $('btnCount').onclick = count;
  $('btnSolve').onclick = showSolution;
  $('btnPath').onclick = solvePath;
  $('btnHint').onclick = hint;
  $('btnFill').onclick = fillCandidates;
  $('btnCheck').onclick = check;
  $('chkTC').onchange = e => { st.showTC = st.tcPref[st.mode] = e.target.checked; scheduleTC(); render(); };
  $('chkConf').onchange = e => { st.showConf = e.target.checked; render(); };
  $('chkAuto').onchange = e => { st.autoRemove = e.target.checked; };
}
