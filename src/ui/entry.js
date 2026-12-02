// Solving: entering digits, pencil marks and colours, the entry modes and the numpad.
import { app, frozen, digitAt, getModel } from './state.js';
import { $ } from './dom.js';
import { commit } from './history.js';
import { solveChanged, updateUndo } from './actions.js';
import { save } from './persist.js';
import { render } from './board.js';
import { seenElims } from '../solver/basic.js';

export const COLORS = ['', '#cfcfcf', '#ff9e9e', '#ffc98a', '#fff07a', '#b9ee9e', '#a3d9ff', '#c6b0ff', '#ffb3e6', '#8f8f8f'];
export const PEN = ['', '#2e9e44', '#d62828', '#1d5fd1', '#e08a00', '#8a3fd1', '#e0458f', '#1a1a1a', '#0f9b9b', '#8f8f8f'];
export const ENTRY_ORDER = ['normal', 'corner', 'center', 'color', 'pen'];

// the entry mode a digit goes in with these modifiers held: Ctrl+Shift colour, Ctrl/Cmd/Alt centre, Shift corner
export const entryFor = (shift, ctrl) => ctrl && shift ? 'color' : ctrl ? 'center' : shift ? 'corner' : app.st.entry;
export const liveEntry = () => entryFor(app.held.shift, app.held.ctrl);
export function setEntry(m) { app.st.entry = m; paintEntry(); }
export function cycleEntry() { setEntry(ENTRY_ORDER[(ENTRY_ORDER.indexOf(app.st.entry) + 1) % ENTRY_ORDER.length]); }

export function applyDigit(mode, d) {
  const { P, st } = app, sol = st.sol, sel = [...st.sel];
  if (frozen()) return;
  if (mode === 'pen') { if (d >= 1 && d <= 9) { st.penColor = d; paintEntry(); } return; }
  if (!sel.length) return;
  if (mode === 'color') {   // toggle colour d: added to every selected cell, or removed if they all have it
    const bit = 1 << d, all = sel.every(i => sol.color[i] & bit);
    commit(); sel.forEach(i => sol.color[i] = d === 0 ? 0 : all ? sol.color[i] & ~bit : sol.color[i] | bit); solveChanged(); return;
  }
  if (d < 1 || d > P.digits) return;
  const cells = sel.filter(i => !P.givens[i]);
  if (!cells.length) return;
  commit();
  if (mode === 'normal') {
    const all = cells.every(i => sol.values[i] === d);
    cells.forEach(i => sol.values[i] = all ? 0 : d);
    if (!all && st.autoRemove) cells.forEach(i => clearSeen(i, d));
  } else {
    const arr = sol[mode], bit = 1 << d, open = cells.filter(i => !sol.values[i]);
    if (!open.length) { st.undo.solve.pop(); return; }
    const all = open.every(i => arr[i] & bit);
    open.forEach(i => arr[i] = all ? arr[i] & ~bit : arr[i] | bit);
  }
  solveChanged();
}
// auto-remove: a placed digit takes itself out of the pencil marks of every cell it sees
export function clearSeen(cell, d) {
  const sol = app.st.sol;
  for (const [c, m] of seenElims(getModel(), cell, d)) if (!digitAt(c)) { sol.center[c] &= ~m; sol.corner[c] &= ~m; }
}
// Delete / Backspace peels one layer off the selection: digits (the marks under them show again),
// then corner marks, then centre marks, then colours. In colour mode it clears colours only, in pen mode all pen lines.
export function clearCells() {
  const { P, st } = app, sol = st.sol, sel = [...st.sel];
  if (frozen()) return;
  if (st.entry === 'pen') {
    if (!Object.keys(sol.pen.c).length && !Object.keys(sol.pen.e).length) return;
    commit(); sol.pen = { c: {}, e: {} }; save(); updateUndo(); render(); return;
  }
  if (!sel.length) return;
  const free = sel.filter(i => !P.givens[i]);
  const layers = st.entry === 'color' ? [[sol.color, sel]] : [[sol.values, free], [sol.corner, free], [sol.center, free], [sol.color, sel]];
  const hit = layers.find(([arr, cells]) => cells.some(i => arr[i]));
  if (!hit) return;
  commit(); hit[1].forEach(i => hit[0][i] = 0);
  solveChanged();
}

// the entry HUD (mode buttons + numpad) follows the held modifiers: Shift shows corner, Ctrl centre
export function buildNumpad() {
  const box = $('numpad'); box.innerHTML = '';
  for (let d = 1; d <= 9; d++) {
    const b = document.createElement('button');
    b.dataset.d = d;
    b.onmousedown = e => e.preventDefault();   // keep keyboard focus on the grid
    b.onclick = e => applyDigit(entryFor(e.shiftKey, e.ctrlKey || e.metaKey || e.altKey), d);
    box.appendChild(b);
  }
  paintEntry();
}
export function paintEntry() {
  const st = app.st, m = liveEntry(), color = m === 'color', pen = m === 'pen';
  document.querySelectorAll('#entryModes button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  const box = $('numpad'); box.className = 'numpad m-' + m;
  box.querySelectorAll('button').forEach(b => {
    const d = +b.dataset.d;
    b.classList.toggle('cur', pen && d === st.penColor);
    if (color) { b.style.background = COLORS[d]; b.innerHTML = '&nbsp;'; b.disabled = false; }
    else if (pen) { b.style.background = ''; b.innerHTML = `<span class="pensw" style="background:${PEN[d]}"></span>`; b.disabled = false; }
    else { b.style.background = ''; b.textContent = d; b.disabled = d > app.P.digits; }
  });
  $('btnDel').textContent = st.entry === 'pen' ? 'Clear pen' : 'Delete';
}
export function initEntry() {
  document.querySelectorAll('#entryModes button').forEach(b => { b.onmousedown = e => e.preventDefault(); b.onclick = () => setEntry(b.dataset.m); });
  $('btnDel').onclick = clearCells;
}
