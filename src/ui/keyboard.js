// Keyboard input: shortcuts (keymap.js), digits, editing the selected object's clue or text while setting,
// moving the selection, and tracking held modifiers for the entry HUD.
import { app, n, NC, frozen } from './state.js';
import { commit, undo, redo } from './history.js';
import { puzzleChanged, deleteSelItem } from './actions.js';
import { render } from './board.js';
import { updatePanels } from './panels/update.js';
import { applyDigit, clearCells, setEntry, cycleEntry, entryFor, paintEntry } from './entry.js';
import { actionFor } from './keymap.js';

const ENTRY = { entryNormal: 'normal', entryCorner: 'corner', entryCentre: 'center', entryColour: 'color', entryPen: 'pen' };

function setHeld(s, c) {
  const held = app.held;
  if (s === held.shift && c === held.ctrl) return;
  held.shift = s; held.ctrl = c; paintEntry();
}
// With NumLock on, Windows wraps Shift+numpad in a fake Shift release (before the key) and press (after it),
// and the numpad key arrives as End, ArrowDown, …. So a Shift release is only believed after a short wait,
// and Shift counts as held while such a numpad key is down.
const isPadNav = e => /^Numpad\d$/.test(e.code || '') && !/^\d$/.test(e.key || '');
let shiftDoubt = 0;   // 0: trust events; -1: numpad key down under Shift; else: timer for a pending Shift release
const endDoubt = () => { if (shiftDoubt > 0) clearTimeout(shiftDoubt); shiftDoubt = 0; };
function trackMods(e) {
  const c = !!(e.ctrlKey || e.metaKey || e.altKey);
  if (e.type === 'keyup' && (e.key === 'Shift' || (isPadNav(e) && shiftDoubt))) {
    endDoubt();
    shiftDoubt = setTimeout(() => { shiftDoubt = 0; setHeld(false, app.held.ctrl); }, 80);
    return setHeld(app.held.shift, c);
  }
  let s = !!e.shiftKey;
  if (e.type === 'keydown' && isPadNav(e)) { endDoubt(); shiftDoubt = -1; s = true; }
  else if (e.type === 'keydown') endDoubt();          // any other key (the real or fake Shift press included) tells the truth
  else if (shiftDoubt) s = app.held.shift;            // pointer events in between may report the faked state
  setHeld(s, c);
}

function moveSel(k, extend) {
  const st = app.st, N = n();
  let cur = [...st.sel].pop();
  if (cur == null) cur = 0;
  let r = Math.floor(cur / N), c = cur % N;
  if (k === 'ArrowUp') r = (r + N - 1) % N; if (k === 'ArrowDown') r = (r + 1) % N;
  if (k === 'ArrowLeft') c = (c + N - 1) % N; if (k === 'ArrowRight') c = (c + 1) % N;
  if (!extend) st.sel.clear();
  st.sel.delete(r * N + c); st.sel.add(r * N + c); st.selItem = null;
  render(); updatePanels();
}

// Setting: keys edit the selected object (its clue, digits or text), or the selected cells' givens / regions.
function setKey(e, digit) {
  const { P, st, reg } = app, it = st.selItem, k = e.key;
  if (k === 'Escape') { st.selItem = null; st.sel.clear(); render(); updatePanels(); return; }
  if (it) {
    const t = reg.get(it.type);
    // text objects take any character; Backspace deletes one, and the object itself once it's empty
    if (t.text && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (k.length === 1 && it.text.length < 12) { e.preventDefault(); commit(); it.text += k; puzzleChanged(); return; }
      if (k === 'Backspace' && it.text) { e.preventDefault(); commit(); it.text = it.text.slice(0, -1); puzzleChanged(); return; }
    }
    if (k === 'Delete' || (k === 'Backspace' && !t.valued)) { e.preventDefault(); deleteSelItem(); return; }
    if (!t.valued) return;
    if (t.digitClue) {
      if (digit != null && digit >= 1 && (it.values || []).length < t.digitClue) { commit(); it.values.push(digit); puzzleChanged(); }
      else if (k === 'Backspace') {
        e.preventDefault(); commit();
        // a quadruple goes with its last digit; a look-and-say cage only when Backspace is pressed on an empty clue
        if (t.deleteWithLastDigit || !it.values.length) { it.values.pop(); if (!it.values.length) P.items = P.items.filter(x => x !== it); }
        else it.values.pop();
        puzzleChanged();
      }
      return;
    }
    if (digit != null) {
      commit();
      const nv = (it.value || 0) * 10 + digit;
      it.value = nv > 999 ? digit : nv;
      if (it.value === 0 && !t.zeroClue) it.value = null;
      puzzleChanged();
    } else if (k === 'Backspace') {
      e.preventDefault(); commit();
      if (it.value == null) P.items = P.items.filter(x => x !== it);
      else it.value = it.value >= 10 ? Math.floor(it.value / 10) : null;
      puzzleChanged();
    }
    return;
  }
  if (!st.sel.size) return;
  const cells = [...st.sel];
  if (st.tool === 'region') {
    if (digit != null || k === 'Delete' || k === 'Backspace') {
      e.preventDefault(); commit();
      const g = digit ? digit - 1 : -1;
      cells.forEach(i => P.regions[i] = g); puzzleChanged();
    }
    return;
  }
  if (digit != null && digit >= 1 && digit <= P.digits) {
    commit();
    const all = cells.every(i => P.givens[i] === digit);
    cells.forEach(i => P.givens[i] = all ? 0 : digit);
    puzzleChanged();
  } else if (k === 'Delete' || k === 'Backspace' || digit === 0) {
    e.preventDefault(); commit(); cells.forEach(i => P.givens[i] = 0); puzzleChanged();
  }
}

function solveKey(e, digit, shift, action) {
  const st = app.st, k = e.key.toLowerCase();
  if (k === 'escape') { st.sel.clear(); render(); return; }
  if (ENTRY[action]) { setEntry(ENTRY[action]); return; }
  if (action === 'cycleEntry') { e.preventDefault(); cycleEntry(); return; }
  if (digit != null) {
    e.preventDefault();
    applyDigit(entryFor(shift, e.ctrlKey || e.metaKey || e.altKey), digit);
  } else if (k === 'delete' || k === 'backspace') { e.preventDefault(); clearCells(); }
}

function onKey(e) {
  const st = app.st, tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
  if (e.target.closest && e.target.closest('dialog[open]')) return;   // keys in a dialog are the dialog's
  if (frozen()) return;
  const solving = st.mode === 'solve', action = actionFor(e, solving), k = e.key;
  if (action === 'undo') { e.preventDefault(); undo(); return; }
  if (action === 'redo') { e.preventDefault(); redo(); return; }
  // Shift+numpad with NumLock on arrives as End, ArrowDown, … with Shift reported as released: treat it as Shift+digit
  let digit = null, padShift = false;
  const m = /^(Digit|Numpad)(\d)$/.exec(e.code);
  if (m) { digit = +m[2]; padShift = m[1] === 'Numpad' && !/^\d$/.test(k); }
  else if (/^\d$/.test(k)) digit = +k;
  if (action === 'selectAll') { e.preventDefault(); for (let i = 0; i < NC(); i++) st.sel.add(i); render(); return; }
  if (k.startsWith('Arrow') && !padShift) { e.preventDefault(); moveSel(k, e.shiftKey || e.ctrlKey || e.metaKey); return; }
  if (solving) solveKey(e, digit, e.shiftKey || padShift, action); else setKey(e, digit);
}

export function initKeyboard() {
  document.addEventListener('keydown', trackMods, true);
  document.addEventListener('keyup', trackMods, true);
  window.addEventListener('pointermove', trackMods, true);
  window.addEventListener('pointerdown', trackMods, true);
  window.addEventListener('blur', () => { endDoubt(); setHeld(false, false); });
  document.addEventListener('keydown', onKey);
}
