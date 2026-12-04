// The page: wires every part up, then opens the puzzle from a share link or from the last session.
import '../constraints/index.js';
import { app, tdef, fixSol, blankSol, NC } from './state.js';
import { $, ask } from './dom.js';
import { normalize } from '../core/puzzle.js';
import { autoRules } from '../core/rules.js';
import { Registry } from '../constraints/registry.js';
import { save, loadSaved } from './persist.js';
import { commit, undo, redo } from './history.js';
import { puzzleChanged, solveChanged, setMode } from './actions.js';
import { render } from './board.js';
import { initPointer } from './pointer.js';
import { initKeyboard } from './keyboard.js';
import { initEntry, buildNumpad } from './entry.js';
import { initTimer, setPaused, timerRun } from './timer.js';
import { initHelp } from './help.js';
import { buildTools, buildGlobals } from './panels/palette.js';
import { updatePanels } from './panels/update.js';
import { initLibrary } from './dialogs/library.js';
import { initAI } from './dialogs/ai.js';
import { initExport } from './dialogs/export.js';
import { initPuzzleDialogs, loadFromHash } from './dialogs/puzzle.js';

function initHeader() {
  const st = app.st;
  $('modeSet').onclick = () => setMode('set');
  $('modeSolve').onclick = () => setMode('solve');
  $('btnUndo').onclick = undo; $('btnRedo').onclick = redo;
  $('btnPause').onclick = () => setPaused(!st.paused);
  $('btnResume').onclick = () => { setPaused(false); $('grid').focus({ preventScroll: true }); };
  $('btnRestart').onclick = async () => {
    if (!(await ask('Clear all your digits, marks and colours and restart the timer?'))) return;
    setPaused(false); commit(); st.sol = blankSol(app.P.size); st.timer = { acc: 0, since: 0, running: false }; st.solved = false; timerRun(true); solveChanged();
  };
  $('inTitle').oninput = e => { app.P.title = e.target.value; save(); render(); };
  $('inAuthor').oninput = e => { app.P.author = e.target.value; save(); render(); };
  $('inRules').oninput = e => { app.P.rules = e.target.value; save(); };
  $('btnAutoRules').onclick = () => { app.P.rules = autoRules(app.P, app.reg); $('inRules').value = app.P.rules; save(); };
}

initPointer(); initKeyboard(); initEntry(); initTimer(); initHelp(); initHeader();
initLibrary(); initAI(); initExport(); initPuzzleDialogs();
buildTools(); buildGlobals(); buildNumpad();
(async () => {
  if (!(await loadFromHash())) {
    try {
      const saved = loadSaved();
      if (saved && saved.P) {
        app.P = normalize(saved.P);
        app.reg = new Registry(app.P.custom);
        const st = app.st;
        if (saved.sol && saved.sol.values && saved.sol.values.length === NC()) st.sol = fixSol(saved.sol); else st.sol = blankSol(app.P.size);
        if (saved.tool && tdef(saved.tool)) st.tool = saved.tool;
        buildTools();
        if (saved.mode === 'solve') { st.mode = 'set'; setMode('solve'); }
      }
    } catch (e) { /* ignore */ }
  }
  puzzleChanged(); updatePanels(); buildNumpad();
})();
