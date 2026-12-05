// The page's state: the puzzle being set (P), its constraint types (reg), the solver's model of it, and the
// rest of what the page shows (st). Other modules read and change it through `app`.
import { newPuzzle } from '../core/puzzle.js';
import { Registry } from '../constraints/registry.js';
import { cleanStyle } from '../constraints/cosmetics.js';
import { buildModel } from '../solver/model.js';
import { geometry } from '../render/geometry.js';

// The tools that aren't constraint types.
export const BASIC_TOOLS = {
  pick: { label: 'Select object', kind: 'pick',
    help: 'Click any object (line, cage, dot, quadruple, outside clue, cell mark) to select it. Click the same spot again to cycle through objects stacked there. Type to edit its clue, <kbd>Del</kbd> removes it. Right-click deletes the object under the pointer.' },
  given: { label: 'Given digits', kind: 'select', help: 'Click or drag to select cells, then type a digit to place a given. <kbd>Del</kbd> clears.' },
  region: { label: 'Regions (jigsaw)', kind: 'select', help: 'Select cells and type <kbd>1</kbd>–<kbd>9</kbd> to put them in that region. <kbd>0</kbd> removes them from any region. Bold borders follow automatically.' }
};

// color: a bitmask of colours per cell (bit k = colour k). pen: drawn segments, keyed "a,b" with a < b,
// between cell centres (c, cell indices) or along grid lines (e, vertex indices r * (N + 1) + c), valued by pen colour
export const blankSol = n => ({ values: new Array(n * n).fill(0), corner: new Array(n * n).fill(0), center: new Array(n * n).fill(0), color: new Array(n * n).fill(0), cmask: 1, pen: { c: {}, e: {} } });
export function fixSol(s) {   // older saves kept one colour number per cell and had no pen
  if (!s.cmask) { s.color = s.color.map(k => k ? 1 << k : 0); s.cmask = 1; }
  if (!s.pen) s.pen = { c: {}, e: {} };
  return s;
}

const P0 = newPuzzle(9);
export const app = {
  P: P0,
  reg: new Registry([]),
  model: null,
  st: {
    mode: 'set', tool: 'given', sel: new Set(), selItem: null, entry: 'normal',
    sol: blankSol(9), showTC: true, tcPref: { set: true, solve: false }, showConf: true, tc: null, tcBusy: false,
    undo: { set: [], solve: [] }, redo: { set: [], solve: [] },
    hint: null, path: null, autoRemove: true, penColor: 1, wrong: new Set(), overlay: null, logic: null, drag: null,
    timer: { acc: 0, since: 0, running: false }, solved: false, paused: false, pickHits: 0,
    // the look new cosmetic objects get, per type; fog: the solution fog is cleared against
    cosStyle: {},
    fog: { key: null, sol: null, busy: false }
  },
  // modifier keys held right now: Shift shows corner entry, Ctrl/Cmd/Alt centre entry (as in the entry HUD)
  held: { shift: false, ctrl: false }
};
for (const t of app.reg.types()) if (t.cosmetic) app.st.cosStyle[t.id] = cleanStyle(t, {});

export const n = () => app.P.size;
export const NC = () => app.P.size * app.P.size;
export const geo = () => geometry(app.P.size);
export const getModel = () => app.model || (app.model = buildModel(app.P, app.reg));
export const digitAt = i => app.P.givens[i] || (app.st.mode === 'solve' ? app.st.sol.values[i] : 0);
// a tool: a constraint type, or one of the basic tools
export const tdef = id => app.reg.get(id) || BASIC_TOOLS[id];
export const toolKind = () => tdef(app.st.tool).kind;
export const frozen = () => app.st.paused && app.st.mode === 'solve';
// what new objects need from the page (core/puzzle.js newItem)
export const itemCtx = { cosStyle: type => app.st.cosStyle[type] };
