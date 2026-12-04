// Undo and redo: snapshots of the puzzle while setting, of the solving state while solving.
import { app, frozen, fixSol } from './state.js';
import { puzzleChanged, solveChanged } from './actions.js';

const snapshot = () => JSON.stringify(app.st.mode === 'set' ? app.P : app.st.sol);
// call before every change
export function commit() {
  const st = app.st, u = st.undo[st.mode];
  u.push(snapshot()); if (u.length > 400) u.shift();
  st.redo[st.mode] = [];
}
function restore(s) {
  if (app.st.mode === 'set') { app.P = JSON.parse(s); app.st.selItem = null; puzzleChanged(); }
  else { app.st.sol = fixSol(JSON.parse(s)); solveChanged(); }
}
export function undo() { const st = app.st; if (frozen()) return; const u = st.undo[st.mode]; if (!u.length) return; st.redo[st.mode].push(snapshot()); restore(u.pop()); }
export function redo() { const st = app.st; if (frozen()) return; const r = st.redo[st.mode]; if (!r.length) return; st.undo[st.mode].push(snapshot()); restore(r.pop()); }
