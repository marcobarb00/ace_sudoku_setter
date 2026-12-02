// The constraint library (custom constraints kept in this browser): adding them to the puzzle, importing and
// exporting them, and reading constraint definitions from text (files, an AI's answer).
import { app } from '../state.js';
import { $, esc, out, downloadJSON } from '../dom.js';
import { cleanCustom, CUSTOM_EXAMPLES } from '../../constraints/custom/definitions.js';
import { CUSTOM_SCOPES, compileFormula } from '../../constraints/custom/formula.js';
import { isBuiltin } from '../../constraints/registry.js';
import { customIcon } from '../../constraints/custom/look.js';
import { libLoad, libStore } from '../persist.js';
import { commit } from '../history.js';
import { puzzleChanged, selectTool, setMode } from '../actions.js';
import { openBuilder } from './builder.js';
import { blankDraft, newId, KIND_LABELS } from './custom-common.js';

export function addCustomToPuzzle(def) {
  if (app.st.mode !== 'set') setMode('set');
  const fresh = !app.P.custom.some(x => x.id === def.id);
  if (fresh) {
    commit(); app.P.custom.push(JSON.parse(JSON.stringify(def)));
    if (def.kind === 'global') app.P.global[def.id] = true;   // a rule you add is meant to apply
    puzzleChanged();
  }
  if (def.kind === 'global') out(`Global rule “${esc(def.label)}” is ${fresh ? 'on' : 'already in the puzzle'}: see Global rules.`);
  else selectTool(def.id);
}
export function openLibrary() { $('libMsg').innerHTML = ''; renderLibrary(); $('dlgLib').showModal(); }
export function renderLibrary() {
  const mine = libLoad(), examples = CUSTOM_EXAMPLES.map(cleanCustom);
  const row = (d, removable) => {
    const inPuzzle = app.P.custom.some(x => x.id === d.id);
    return `<div class="librow"><span class="libicon">${customIcon(d)}</span>
      <div class="libtxt"><b>${esc(d.label)}</b><span class="muted">${esc(KIND_LABELS[d.kind])} · <span class="mono">${esc(d.formula || 'digits don\'t repeat')}</span></span></div>
      <button type="button" data-add="${esc(d.id)}"${inPuzzle ? ' disabled' : ''}>${inPuzzle ? 'In puzzle' : 'Add'}</button>
      ${removable ? `<button type="button" data-del="${esc(d.id)}" title="Remove from my library">✕</button>` : ''}</div>`;
  };
  const box = $('libList');
  box.innerHTML = `<h4>My constraints</h4>` +
    (mine.length ? mine.map(d => row(d, true)).join('') : '<p class="muted">Nothing yet. Constraints you create are saved here.</p>') +
    `<h4>Examples</h4>` + examples.map(d => row(d, false)).join('');
  box.querySelectorAll('[data-add]').forEach(b => b.onclick = () => {
    const def = mine.concat(examples).find(x => x.id === b.dataset.add);
    if (def) { addCustomToPuzzle(def); renderLibrary(); }
  });
  box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { libStore(mine.filter(x => x.id !== b.dataset.del)); renderLibrary(); });
  $('libExport').disabled = !mine.length;
}

// ---------- custom constraints: import / export ----------
const LIB_FORMAT = 'ace-sudoku-constraints';
const validId = id => typeof id === 'string' && /^[A-Za-z][\w-]{0,39}$/.test(id) && !isBuiltin(id);
// Reads constraint definitions from text: a library export, a puzzle export (its constraints), one
// definition, a list, or an AI's reply (JSON inside prose or a ```json block). Returns
// [{def, error}] where def has been through cleanCustom and error says what's wrong with its formula.
export function parseConstraints(text) {
  const src = String(text || '').trim();
  if (!src) throw new Error('There is nothing to read.');
  const tries = [src], fence = /```[a-z]*\s*([\s\S]*?)```/i.exec(src);
  if (fence) tries.push(fence[1]);
  const a = src.search(/[{[]/), b = Math.max(src.lastIndexOf('}'), src.lastIndexOf(']'));
  if (a >= 0 && b > a) tries.push(src.slice(a, b + 1));
  let data;
  for (const t of tries) { try { data = JSON.parse(t); break; } catch (e) { /* try the next way */ } }
  if (data === undefined || data === null || typeof data !== 'object') throw new Error('That isn\'t a constraint in JSON format.');
  if (!Array.isArray(data) && typeof data.error === 'string' && !data.kind) throw new Error('The AI says it can\'t do this: ' + data.error.slice(0, 400));
  const list = Array.isArray(data) ? data : Array.isArray(data.constraints) ? data.constraints : Array.isArray(data.custom) ? data.custom : [data];
  if (!list.length) throw new Error('The file has no constraints in it.');
  return list.slice(0, 200).map((raw, k) => {
    const name = raw && typeof raw.label === 'string' && raw.label.trim() ? `“${raw.label.trim().slice(0, 40)}”` : `Constraint ${k + 1}`;
    if (!raw || typeof raw !== 'object' || !CUSTOM_SCOPES[raw.kind]) return { name, error: 'its kind must be line, cage, edge or cell' };
    if (raw.scope != null && !CUSTOM_SCOPES[raw.kind].includes(raw.scope))
      return { name, error: `scope "${String(raw.scope).slice(0, 20)}" doesn't exist for ${raw.kind === 'edge' ? 'an' : 'a'} ${raw.kind} (use ${CUSTOM_SCOPES[raw.kind].join(', ')})` };
    const def = cleanCustom({ ...raw, id: validId(raw.id) ? raw.id : newId() });
    let error = null;
    if (!def.formula.trim()) { if (!def.unique) error = 'it has no formula'; }
    else { try { compileFormula(def.formula, def.scope); } catch (e) { error = 'formula error: ' + e.message; } }
    return { name, def, error };
  });
}
export const problemList = bad => bad.map(x => `${esc(x.name)}: ${esc(x.error)}`).join('<br>');
export function importToLibrary(text, source) {
  let res;
  try { res = parseConstraints(text); } catch (e) { $('libMsg').innerHTML = `<span class="bad">${esc(source)}: ${esc(e.message)}</span>`; return; }
  const good = res.filter(x => !x.error), bad = res.filter(x => x.error), lib = libLoad();
  let added = 0, updated = 0;
  for (const { def } of good) {
    const k = lib.findIndex(x => x.id === def.id);
    if (k >= 0) { lib[k] = def; updated++; } else { lib.push(def); added++; }
  }
  if (good.length) libStore(lib);
  renderLibrary();
  const parts = [added && `${added} added`, updated && `${updated} updated`].filter(Boolean).join(', ');
  $('libMsg').innerHTML = (good.length ? `<span class="ok">✓</span> ${esc(source)}: ${parts}.` : `<span class="bad">${esc(source)}: nothing imported.</span>`) +
    (bad.length ? `<br><span class="bad">Skipped ${bad.length}:</span><br>${problemList(bad)}` : '');
}
export function initLibrary() {
  $('libNew').onclick = () => openBuilder();
  $('libNewRule').onclick = () => openBuilder(blankDraft('global'));
  $('libExport').onclick = () => {
    const mine = libLoad();
    downloadJSON({ format: LIB_FORMAT, version: 1, constraints: mine }, 'my-constraints.acesudoku-constraints.json');
    $('libMsg').textContent = `Exported ${mine.length} constraint${mine.length > 1 ? 's' : ''}.`;
  };
  $('libFile').onchange = async e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    if (file.size > 2e6) { $('libMsg').innerHTML = '<span class="bad">That file is too big to be a constraint library.</span>'; return; }
    importToLibrary(await file.text(), file.name);
  };
}
