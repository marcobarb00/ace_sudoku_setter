// What the page keeps in the browser: the puzzle and the solving state (autosave), and the constraint library.
import { app } from './state.js';
import { cleanCustom } from '../constraints/custom/definitions.js';
import { out } from './dom.js';

const STORE = 'acesudokusetter.v1', OLD_STORE = 'gridsmith.v1', LIB_STORE = 'acesudokusetter.library.v1';

export function save() {
  const { P, st } = app;
  try { localStorage.setItem(STORE, JSON.stringify({ P, sol: st.sol, mode: st.mode, tool: st.tool })); } catch (e) { /* storage unavailable */ }
}
export function loadSaved() {
  try { return JSON.parse(localStorage.getItem(STORE) || localStorage.getItem(OLD_STORE) || 'null'); } catch (e) { return null; }
}

// the constraint library: custom definitions kept in this browser
export function libLoad() {
  try { const a = JSON.parse(localStorage.getItem(LIB_STORE) || '[]'); return Array.isArray(a) ? a.map(cleanCustom).filter(Boolean) : []; }
  catch (e) { return []; }
}
export function libStore(list) {
  try { localStorage.setItem(LIB_STORE, JSON.stringify(list)); }
  catch (e) { out('Couldn\'t save to your library: browser storage is unavailable.'); }
}
export function libSave(def) { libStore(libLoad().filter(x => x.id !== def.id).concat([def])); }
