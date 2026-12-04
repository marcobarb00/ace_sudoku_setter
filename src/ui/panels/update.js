// Brings the side panels up to date: mode, global rules, rules text, the tool's help and settings, and the
// panel of the selected object.
import { app, n, tdef, toolKind } from '../state.js';
import { $, esc, out } from '../dom.js';
import { KIND_HELP } from '../../constraints/kinds.js';
import { rulesOf } from '../../core/rules.js';
import { lineHtml } from '../../core/richtext.js';
import { updateMetaSum } from '../dialogs/info.js';
import { cellName } from '../../core/geometry.js';
import { libLoad, libSave } from '../persist.js';
import { commit } from '../history.js';
import { puzzleChanged, deleteSelItem, updateUndo } from '../actions.js';
import { paramsHtml, bindParams, hasParams, styleHtml, bindStyle } from './settings.js';
import { openBuilder, deleteCustomType } from '../dialogs/builder.js';

export function updatePanels() {
  const { P, st, reg } = app, set = st.mode === 'set';
  document.body.className = set ? 'mode-set' : 'mode-solve';
  $('modeSet').classList.toggle('on', set); $('modeSolve').classList.toggle('on', !set);
  $('setPanel').hidden = !set; $('solvePanel').hidden = set;
  $('metaSet').hidden = !set; $('rulesView').hidden = set;
  document.querySelectorAll('#globals input[data-g]').forEach(inp => {
    const t = reg.get(inp.dataset.g);
    inp.checked = !!P.global[inp.dataset.g];
    inp.disabled = !!(t && t.available && !t.available(P));
    if (t && !t.custom) inp.parentElement.title = reg.ruleOf(t.id, P);
  });
  const gp = $('globalParams'), withParams = reg.types().filter(t => t.kind === 'global' && !t.custom && P.global[t.id] && hasParams(t.id));
  if (gp) {
    gp.innerHTML = withParams.map(t => `<div class="pbox"><b>${esc(t.label)}</b>${paramsHtml(t.id)}</div>`).join('');
    gp.hidden = !withParams.length; bindParams(gp);
  }
  document.querySelectorAll('#tools .tool[data-tool]').forEach(b => { const t = reg.get(b.dataset.tool); if (t && !t.custom) b.title = reg.ruleOf(t.id, P) || t.label; });
  $('inTitle').value = P.title; $('inAuthor').value = P.author; $('inRules').value = P.rules;
  $('inMsgOk').value = P.msgCorrect || ''; $('inMsgBad').value = P.msgIncorrect || '';
  updateMetaSum();
  // the rules as solvers see them: a paragraph per line, a blank line as a gap, [text](link) as a link
  const lines = rulesOf(P, reg).replace(/^\s*\n|\s+$/g, '').split('\n');
  $('rulesText').innerHTML = lines.map(l => l.trim() ? `<p>${lineHtml(l)}</p>` : '<p class="gap"></p>').join('');
  // tool help + selected item
  const th = $('toolHelp'), ip = $('itemPanel');
  if (set) toolHelp(th); else th.hidden = true;
  const it = set ? st.selItem : null;
  if (it) itemPanel(ip, it); else ip.hidden = true;
  updateUndo();
}

function toolHelp(th) {
  const { P, st, reg } = app, t = reg.get(st.tool), d = tdef(st.tool);
  let h = t ? t.help || KIND_HELP[toolKind()] : d.help;
  if (t && t.diagonal) h += ' Click it again to rotate the arrow.';
  const rule = t ? reg.ruleOf(st.tool, P) || t.puzzleRule || '' : '';
  th.innerHTML = `<h3>${esc(d.label)}</h3><p>${h}</p>` + (rule ? `<p class="muted" style="margin-top:6px">${esc(rule)}</p>` : '');
  // settings: the tool's own (shared by the fog tools), or the look of the next cosmetic object
  const pid = t ? t.paramsId || t.id : st.tool;
  if (hasParams(pid)) {
    th.insertAdjacentHTML('beforeend', `<div class="pbox"><b>${t.paramsTitle || 'Settings for the whole puzzle'}</b>${paramsHtml(pid)}</div>`);
    bindParams(th);
  }
  if (t && t.cosmetic) {
    th.insertAdjacentHTML('beforeend', `<div class="pbox"><b>Look of new ${esc(d.label.toLowerCase())}s</b>${styleHtml(t, st.cosStyle[st.tool])}</div>`);
    bindStyle(th, (key, v) => { st.cosStyle[st.tool][key] = v; });
  }
  if (t && t.custom) {
    const def = t.def, inLib = libLoad().find(x => x.id === def.id);
    const libLabel = !inLib ? 'Save to library' : JSON.stringify(inLib) !== JSON.stringify(def) ? 'Update library' : '';
    th.insertAdjacentHTML('beforeend', (t.error ? `<p class="bad" style="margin-top:6px">Formula error: ${esc(t.error)}</p>` : '') +
      `<div class="row" style="margin-top:8px"><button type="button" id="thEdit">Edit…</button><button type="button" id="thDel">Delete</button>` +
      (libLabel ? `<button type="button" id="thLib">${libLabel}</button>` : '') + '</div>');
    $('thEdit').onclick = () => openBuilder(def, true);
    $('thDel').onclick = () => deleteCustomType(def.id);
    if (libLabel) $('thLib').onclick = () => { libSave(def); updatePanels(); out(`Saved “${esc(def.label)}” to your library.`); };
  }
  th.hidden = false;
}

// the selected object: its clue or text, its look (cosmetics), notes from its type, and Delete
function itemPanel(ip, it) {
  const st = app.st, t = app.reg.get(it.type);
  let val = '', more = '';
  if (t.valued) val = t.digitClue
    ? `<input id="ipVal" value="${(it.values || []).join('')}" placeholder="digits" maxlength="${t.digitClue}">`
    : `<input id="ipVal" type="number" min="0" max="999" value="${it.value == null ? '' : it.value}" placeholder="${t.custom && t.def.dflt != null ? t.def.dflt : 'clue'}">`;
  if (t.text) val = `<input id="ipText" value="${esc(it.text)}" maxlength="12" placeholder="${t.kind === 'cage' ? 'label' : 'text'}">`;
  if (t.panelNote) more += t.panelNote(it, n(), i => cellName(i, n()));
  if (t.cosmetic) more += `<div class="pbox">${styleHtml(t, it.style)}</div>`;
  const cycle = st.tool === 'pick' && st.pickHits > 1 ? `<p class="muted" style="margin-top:6px">${st.pickHits} objects here: click again for the next one.</p>` : '';
  ip.innerHTML = `<h3>Selected: ${esc(t.label)}</h3><div class="row">${val}<button id="ipDel">Delete</button></div>${more}${cycle}`;
  ip.hidden = false;
  $('ipDel').onclick = deleteSelItem;
  const iv = $('ipVal');
  if (iv) iv.onchange = () => {
    commit();
    if (t.digitClue) it.values = iv.value.replace(/[^1-9]/g, '').slice(0, t.digitClue).split('').map(Number);
    else it.value = iv.value === '' ? null : Math.max(0, Math.min(999, parseInt(iv.value, 10) || 0));
    puzzleChanged();
  };
  if (t.text) $('ipText').onchange = e => { commit(); it.text = e.target.value.slice(0, 12); puzzleChanged(); };
  if (t.cosmetic) bindStyle(ip, (key, v) => { commit(); it.style = Object.assign({}, it.style, { [key]: v }); st.cosStyle[it.type] = Object.assign({}, it.style); puzzleChanged(); });
}
