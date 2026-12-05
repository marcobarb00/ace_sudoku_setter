// What happens after the puzzle or the solving state changes, and the page-wide actions (mode, tool, loading).
import { app, n, NC, blankSol, tdef } from './state.js';
import { $, out } from './dom.js';
import { Registry } from '../constraints/registry.js';
import { normalize } from '../core/puzzle.js';
import { save } from './persist.js';
import { tcCh, solverValues } from './solver-client.js';
import { commit } from './history.js';
import { render, renderStatus } from './board.js';
import { buildTools, buildGlobals } from './panels/palette.js';
import { updatePanels } from './panels/update.js';
import { buildNumpad } from './entry.js';
import { timerRun, setPaused, checkSolved } from './timer.js';

let customSig = '';
export function puzzleChanged() {
  const { P, st } = app;
  if (!Array.isArray(P.custom)) P.custom = [];
  if (!P.params || typeof P.params !== 'object') P.params = {};
  app.reg = new Registry(P.custom);
  if (!tdef(st.tool)) st.tool = 'pick';
  const sig = JSON.stringify(P.custom);
  if (sig !== customSig) { customSig = sig; buildTools(); buildGlobals(); }
  app.model = null; st.overlay = null; st.logic = null; st.hint = null; st.path = null; st.wrong.clear();
  if (st.sol.values.length !== NC()) st.sol = blankSol(n());
  if (st.selItem && !P.items.includes(st.selItem)) st.selItem = null;
  save(); scheduleTC(); render(); updatePanels();
}
export function solveChanged() {
  const st = app.st;
  st.hint = null; st.logic = null; st.wrong.clear();
  save(); checkSolved(); scheduleTC(); render(); updateUndo();
}
export function updateUndo() { const st = app.st; $('btnUndo').disabled = !st.undo[st.mode].length; $('btnRedo').disabled = !st.redo[st.mode].length; }

// live true candidates, recomputed shortly after every change
let tcTimer = null;
export function scheduleTC() {
  const st = app.st;
  st.tc = null;
  clearTimeout(tcTimer); tcCh.cancel();
  if (!st.showTC) { st.tcBusy = false; renderStatus(); return; }
  st.tcBusy = true; renderStatus();
  tcTimer = setTimeout(async () => {
    const r = await tcCh.run('tc', { timeLimit: 15000 }, solverValues());
    if (r.cancelled) return;
    st.tcBusy = false;
    if (r.error) { out('Solver error: ' + r.error); renderStatus(); return; }
    st.tc = r; render();
  }, 140);
}

export function selectTool(id) {
  const st = app.st;
  st.tool = id; st.selItem = null;
  if (tdef(id).kind !== 'select') st.sel.clear();
  document.querySelectorAll('.tool').forEach(x => x.classList.toggle('on', x.dataset.tool === id));
  save(); updatePanels(); render();
}
export function deleteSelItem() {
  const st = app.st;
  if (!st.selItem) return;
  commit(); app.P.items = app.P.items.filter(x => x !== st.selItem); st.selItem = null; puzzleChanged();
}

export function setMode(m) {
  const st = app.st;
  if (st.mode === m) return;
  st.mode = m; st.sel.clear(); st.selItem = null; st.overlay = null; st.logic = null; st.hint = null; st.path = null; st.wrong.clear();
  setPaused(false);
  if (m === 'solve') { timerRun(true); checkSolved(); } else timerRun(false);
  st.showTC = st.tcPref[m]; $('chkTC').checked = st.showTC;
  save(); updatePanels(); buildNumpad(); scheduleTC(); render(); out('');
}

// mode: open in this mode ('set' / 'solve'), or keep the current one
export function loadPuzzle(p, mode) {
  const st = app.st;
  if (st.mode === 'set') commit();
  setPaused(false);
  app.P = normalize(p); st.sol = blankSol(app.P.size); st.selItem = null; st.sel.clear();
  st.timer = { acc: 0, since: 0, running: false }; st.solved = false; st.undo.solve = []; st.redo.solve = [];
  puzzleChanged();
  if (mode) { st.mode = mode === 'solve' ? 'set' : 'solve'; setMode(mode); }
  buildNumpad();
}
