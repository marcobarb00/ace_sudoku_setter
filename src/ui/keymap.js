// Keyboard shortcuts, by action. A shortcut is a key name (as KeyboardEvent.key, case-insensitive, or
// 'Space') with optional modifiers: 'Ctrl+Z', 'Ctrl+Shift+Z', 'x'. Ctrl also means Cmd. A shortcut without
// Ctrl / Alt ignores Shift; one with Ctrl or Alt needs Shift exactly as written.
// Digits are not shortcuts: they always enter digits, with Shift / Ctrl / Ctrl+Shift choosing the entry mode.
// setKeys() replaces an action's shortcuts (e.g. from a settings panel).
export const ACTIONS = {
  undo: { label: 'Undo', keys: ['Ctrl+Z'] },
  redo: { label: 'Redo', keys: ['Ctrl+Shift+Z', 'Ctrl+Y', 'Ctrl+Shift+Y'] },
  selectAll: { label: 'Select all cells', keys: ['Ctrl+a'] },
  entryNormal: { label: 'Digit entry', keys: ['z'], solve: true },
  entryCorner: { label: 'Corner marks', keys: ['x'], solve: true },
  entryCentre: { label: 'Centre marks', keys: ['c'], solve: true },
  entryColour: { label: 'Colours', keys: ['v'], solve: true },
  entryPen: { label: 'Pen', keys: ['b'], solve: true },
  cycleEntry: { label: 'Next entry mode', keys: ['Space'], solve: true }
};
const custom = {};
export const keysFor = action => custom[action] || ACTIONS[action].keys;
export function setKeys(action, keys) { if (ACTIONS[action]) custom[action] = keys.slice(); }

function matches(e, combo) {
  const parts = combo.split('+'), key = parts.pop(), mods = new Set(parts.map(m => m.toLowerCase()));
  const ctrl = !!(e.ctrlKey || e.metaKey), alt = !!e.altKey;
  const name = e.key === ' ' ? 'space' : String(e.key).toLowerCase();
  if (name !== key.toLowerCase()) return false;
  if (mods.has('ctrl') !== ctrl) return false;
  if (mods.has('ctrl') || mods.has('alt')) return mods.has('shift') === !!e.shiftKey && (!mods.has('alt') || alt);
  return !alt;
}
// The action a key press triggers, if any. solving: include the actions that only work while solving.
export function actionFor(e, solving) {
  for (const [id, a] of Object.entries(ACTIONS)) {
    if (a.solve && !solving) continue;
    if (keysFor(id).some(k => matches(e, k))) return id;
  }
  return null;
}
