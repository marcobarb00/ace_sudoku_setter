// The custom constraint builder: a form that makes or edits a custom constraint (constraints/custom), with a
// live check of the formula. Its "let an AI write it" section is in ai.js.
import { app } from '../state.js';
import { $, esc, ask } from '../dom.js';
import { cleanCustom } from '../../constraints/custom/definitions.js';
import { CUSTOM_SCOPES, SCOPE_LABELS, FORMULA_NAMES, compileFormula, groupContext } from '../../constraints/custom/formula.js';
import { CUSTOM_STYLE_OPTIONS } from '../../constraints/custom/definitions.js';
import { customIcon } from '../../constraints/custom/look.js';
import { libLoad, libSave } from '../persist.js';
import { commit } from '../history.js';
import { puzzleChanged, selectTool } from '../actions.js';
import { addCustomToPuzzle } from './library.js';
import { resetAI } from './ai.js';
import { B, KIND_LABELS, FUNC_HELP, GROUP_FUNC_HELP, nameKind, newId, sideOf, kindsFor, usesOf, blankDraft } from './custom-common.js';


const STYLE_LABELS = { width: 'Thickness', pattern: 'Pattern', ends: 'Ends', border: 'Border', fill: 'Fill', shape: 'Shape', frame: 'Frame' };
const OPTION_LABELS = { medium: 'Medium', thin: 'Thin', thick: 'Thick', solid: 'Solid', dashed: 'Dashed centre', dotted: 'Dotted centre',
  none: 'None', bulb: 'Bulb at the start', circles: 'Circles at both ends', light: 'Light tint', strong: 'Strong tint',
  dot: 'Filled dot', ring: 'Hollow dot', square: 'Square', letter: 'Letter', circle: 'Circle', diamond: 'Diamond', tint: 'Shade the cell' };
const PLACEHOLDER = { adjacent: 'abs(a - b) >= 3', allpairs: 'a + b != 10', pair: 'a + b == 7', neighbours: 'a > b', cell: 'd % 3 == 0', group: 'sum % 5 == 0',
  row: 'sumrange(1, first) == N', diagonal: 'sum == N', orthogonal: 'abs(a - b) != 1', 'diagonal-pairs': 'a != b', king: 'a != b', knight: 'a != b',
  'every-cell': 'not (r == c and d == 5)', 'rows-columns': 'first + last != 10' };
const FORMULA_HELP = `<div class="fhelp">
  <p>Write a condition that is true when the digits are allowed.</p>
  <p><b>Maths</b> <code>+ - * /</code>, <code>//</code> whole division, <code>%</code> remainder, <code>**</code> power, brackets.<br>
  <b>Compare</b> <code>== != &lt; &lt;= &gt; &gt;=</code>, also chained: <code>1 &lt;= d &lt;= 3</code>.<br>
  <b>Logic</b> <code>and or not</code> (or <code>&amp;&amp; || !</code>).<br>
  <b>Binary</b> <code>^</code> XOR, <code>&amp;</code> AND, <code>|</code> OR, on digits written in binary (1 = 0001 … 9 = 1001).<br>
  <b>Functions</b> <code>abs(x)</code>, <code>min(x, y, …)</code>, <code>max(…)</code>, <code>popcount(x)</code> (how many binary 1s), <code>prime(x)</code>, <code>if(cond, x, y)</code>.
  When the rule looks at all the digits together, also <code>count(v)</code> (how many cells hold v), <code>at(k)</code> (the k-th digit), <code>pos(v)</code> (where v is, 1 = first, 0 = not there) and <code>sumrange(i, j)</code> (sum of the digits from position i to j).</p>
  <p><b>Examples</b><br>
  <code>abs(a - b) &gt;= 5</code> neighbours on a line differ by at least 5<br>
  <code>a + b == 10</code> a dot whose two digits sum to 10<br>
  <code>popcount(a ^ b) == 1</code> Hamming line<br>
  <code>max - min == len - 1</code> renban (tick “Digits can't repeat”)<br>
  <code>sum == N</code> a cage that sums to its clue<br>
  <code>d % 2 == 0</code> an even cell<br>
  <code>a &lt; b</code> a minimum cell (marked cell and each neighbour)<br>
  <code>sumrange(pos(1), pos(len)) - 1 - len == N</code> a sandwich clue (outside clue, row read from the clue)<br>
  <code>seen == N</code> a skyscraper clue<br>
  <code>a != b</code> anti-knight (global rule, knight's move pairs)</p></div>`;

// openBuilder() starts a blank drawn constraint, openBuilder(blankDraft('global')) a blank global rule;
// openBuilder(def) starts a new one from def; openBuilder(def, true) edits the puzzle's existing type def.
export function openBuilder(def, edit) {
  $('dlgLib').close();
  B.editing = edit ? def.id : null;
  B.draft = def ? JSON.parse(JSON.stringify(def)) : blankDraft('line');
  B.shapes = sideOf(B.draft.kind); B.note = '';
  if (def && !edit) B.draft.id = newId();
  resetAI(); renderBuilder(); $('dlgCustom').showModal(); $('cfLabel').focus(); $('dlgCustom').scrollTop = 0;
}
export function renderBuilder() {
  const d = B.draft, canClue = d.kind === 'line' || d.kind === 'cage';
  const used = B.editing ? usesOf(B.editing) : 0, inLib = libLoad().some(x => x.id === d.id);
  const dfltField = `<label>With no clue, N =<input data-f="dflt" type="number" value="${d.dflt == null ? '' : d.dflt}" placeholder="empty: skip the formula"></label>`;
  const opts = (arr, cur, lab) => arr.map(v => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(lab[v])}</option>`).join('');
  const styleRows = Object.entries(CUSTOM_STYLE_OPTIONS[d.kind]).map(([key, arr]) =>
    `<label>${STYLE_LABELS[key]}<select data-s="${key}">${opts(arr, d.style[key], OPTION_LABELS)}</select></label>`).join('') +
    (d.kind === 'cage' ? `<label>Clue prefix<input data-s="prefix" maxlength="3" value="${esc(d.style.prefix)}" placeholder="optional, e.g. ⊕"></label>` : '') +
    (d.kind === 'edge' && d.style.shape === 'letter' ? `<label>Letter<input data-s="letter" maxlength="2" value="${esc(d.style.letter)}"></label>` : '');
  const kinds = kindsFor(B.shapes), isGlobal = d.kind === 'global';
  const shapeField = kinds.length < 2 ? '' :
    `<label>Shape<select data-f="kind"${used ? ` disabled title="${used} object${used > 1 ? 's use' : ' uses'} this constraint, so its shape can't change"` : ''}>${opts(kinds, d.kind, KIND_LABELS)}</select></label>`;
  $('cfHead').innerHTML = `
    <h3>${B.editing ? 'Edit' : 'New'} ${isGlobal ? 'global rule' : 'custom constraint'}</h3>
    ${isGlobal ? '<p class="muted cintro">A rule that applies across the whole grid, such as anti-knight or non-consecutive. Once added, it appears under <b>Global rules</b>, where you can switch it on and off. To make a line, cage or other drawn constraint, use <b>+ New…</b> under <b>Custom</b>.</p>'
      : '<p class="muted cintro">A constraint you draw on the grid. To make a global rule, use <b>+ Custom rule…</b> under <b>Global rules</b>.</p>'}
    ${B.note ? `<p class="cnote">${esc(B.note)}</p>` : ''}`;
  $('customForm').innerHTML = `
    <div class="cform">
      <label${shapeField ? '' : ' class="span"'}>Name<input id="cfLabel" data-f="label" maxlength="40" value="${esc(d.label)}" placeholder="${isGlobal ? 'e.g. Anti-consecutive' : 'e.g. Fives line'}" autocomplete="off"></label>
      ${shapeField}
      <label class="span">The rule looks at<select data-f="scope">${opts(CUSTOM_SCOPES[d.kind], d.scope, SCOPE_LABELS)}</select></label>
      <label class="span">Formula: true when the digits are allowed<input id="cfFormula" data-f="formula" class="mono" maxlength="300" value="${esc(d.formula)}" placeholder="${PLACEHOLDER[d.scope]}" autocomplete="off" spellcheck="false"></label>
      <div class="span muted" id="cfNames"></div>
      <div class="span" id="cfCheck"></div>
      ${canClue ? `<label class="chk span"><input type="checkbox" data-f="unique"${d.unique ? ' checked' : ''}> Digits can't repeat</label>
      <label class="chk"><input type="checkbox" data-f="valued"${d.valued ? ' checked' : ''}> Takes a clue <b>N</b></label>
      ${d.valued ? dfltField : '<span></span>'}` : ''}
      ${d.kind === 'outside' ? `<p class="span muted">Every outside clue has a number <b>N</b>; the digits are read starting from the clue.</p>${dfltField}<span></span>` : ''}
      ${isGlobal ? '' : `
      <h4 class="span">Look</h4>
      <label>Colour<input type="color" data-s="color" value="${d.style.color}"></label>
      ${styleRows}
      <div class="span cpreview"><span id="cfIcon"></span><span class="muted">Tool icon preview</span></div>`}
      <label class="span">Rule text for solvers<textarea data-f="rule" rows="3" maxlength="600" placeholder="Leave empty to use “Name: formula”.">${esc(d.rule)}</textarea></label>
      <details class="span"><summary>Formula help</summary>${FORMULA_HELP}</details>
    </div>
    <label class="chk"><input type="checkbox" id="cfLib"${!B.editing || inLib ? ' checked' : ''}> ${inLib ? 'Also update it in my library' : 'Also save to my library'}</label>
    <div class="row end"><button value="cancel">Cancel</button><button type="button" id="cfOk" class="accent">${B.editing ? 'Save changes' : 'Add to puzzle'}</button></div>`;
  $('customForm').querySelectorAll('[data-f],[data-s]').forEach(el =>
    el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input', builderInput));
  $('cfOk').onclick = builderSave;
  refreshBuilder();
}
function builderInput(e) {
  const el = e.target, f = el.dataset.f, k = el.dataset.s;
  if (k) B.draft.style[k] = el.value;
  else B.draft[f] = el.type === 'checkbox' ? el.checked : el.value;
  if (f === 'kind') {
    const { id, label, formula, rule } = B.draft;
    B.draft = Object.assign(blankDraft(el.value), { id, label, formula, rule });
  }
  // these change which fields the form shows
  if (f === 'kind' || f === 'scope' || f === 'valued' || k === 'shape') { renderBuilder(); return; }
  refreshBuilder();
}
// Live feedback: names you can use, whether the formula parses, and what it allows.
function builderCheck() {
  const d = B.draft, nk = nameKind(d.scope), D = app.P.digits;
  const names = Object.entries(FORMULA_NAMES[nk]).filter(([n]) => n !== 'N' || d.valued);
  $('cfNames').innerHTML = 'You can use ' + names.map(([n, what]) => `<code>${n}</code> ${esc(what)}`).join(', ') +
    `; functions ${esc(FUNC_HELP)}${nk === 'group' ? ', ' + GROUP_FUNC_HELP : ''}.`;
  if (!d.formula.trim()) {
    if (d.unique) return { ok: true, html: '<span class="muted">No formula: only “digits can\'t repeat” applies.</span>' };
    return { ok: false, html: `<span class="muted">Write a formula${d.kind === 'line' || d.kind === 'cage' ? ' (or tick “Digits can\'t repeat”)' : ''}.</span>` };
  }
  let c;
  try { c = compileFormula(d.formula, d.scope); } catch (e) { return { ok: false, html: `<span class="bad">✗ ${esc(e.message)}</span>` }; }
  const N = d.dflt === '' || d.dflt == null || !Number.isFinite(+d.dflt) ? 0 : Math.round(+d.dflt);
  const withN = c.uses.has('N') ? ` with N = ${N}` : '';
  const list = (arr, max) => `<span class="mono">${arr.slice(0, max).join('  ')}${arr.length > max ? '  …' : ''}</span>`;
  if (nk === 'pair') {
    const okp = [];
    for (let a = 1; a <= D; a++) for (let b = 1; b <= D; b++) if (c.fn({ a, b, N })) okp.push(a + '-' + b);
    if (!okp.length) return { ok: true, html: `<span class="bad">No pair of digits satisfies this${withN}.</span>` };
    return { ok: true, html: `<span class="ok">✓</span> ${okp.length} of ${D * D} (a, b) pairs allowed${withN}: ${list(okp, 36)}` };
  }
  if (nk === 'cell') {
    const okd = [];
    for (let v = 1; v <= D; v++) if (c.fn({ d: v, i: 1, len: 1, N })) okd.push(v);
    if (!okd.length) return { ok: true, html: `<span class="bad">No digit satisfies this${withN}.</span>` };
    return { ok: true, html: `<span class="ok">✓</span> Allowed digits${withN}${c.uses.has('i') || c.uses.has('len') ? ' (for the first cell)' : ''}: ${list(okd, 9)}` };
  }
  if (nk === 'gcell') {
    const n0 = app.P.size, regions = app.P.squish ? null : app.P.regions, parts = []; let empty = 0;
    for (let i = 0; i < n0 * n0; i++) {
      const ctx = { r: Math.floor(i / n0) + 1, c: i % n0 + 1, box: regions ? regions[i] + 1 : 0 }, okd = [];
      for (let v = 1; v <= D; v++) { ctx.d = v; if (c.fn(ctx)) okd.push(v); }
      if (!okd.length) empty++;
      if ([0, n0 - 1, Math.floor(n0 * n0 / 2), n0 * n0 - 1].includes(i)) parts.push(`r${ctx.r}c${ctx.c}: ${list(okd, 9)}`);
    }
    return { ok: true, html: (empty ? `<span class="bad">${empty} cell${empty > 1 ? 's allow' : ' allows'} no digit at all.</span> ` : '<span class="ok">✓</span> ') + 'Allowed digits, e.g. ' + parts.join('; ') };
  }
  if (d.scope === 'row' || d.scope === 'diagonal' || d.scope === 'rows-columns') return { ok: true, html: sampleRows(c, d.scope) };
  // group: show sample 3-cell combinations
  const okg = []; let total = 0;
  for (let a = 1; a <= D; a++) for (let b = 1; b <= D; b++) for (let e = 1; e <= D; e++) {
    const v = [a, b, e];
    if (d.unique && (a === b || a === e || b === e)) continue;
    if (d.unique && !(a < b && b < e)) continue;   // with no repeats, list each set once
    total++;
    if (c.fn(groupContext(v, N))) okg.push(v.join(''));
  }
  return { ok: true, html: `<span class="ok">✓</span> For example, with 3 cells ${okg.length} of ${total} ${d.unique ? 'digit sets' : 'combinations'} are allowed${withN}` + (okg.length ? `: ${list(okg, 20)}` : '.') };
}
// For rules that read a whole row/column (outside clues, global rules): try a few sample rows
// and say which clues N they give, so a setter can check e.g. a sandwich formula at a glance.
function sampleRows(c, scope) {
  const D = app.P.digits, len = app.P.size, rows = [];
  let seed = 7; const rnd = k => (seed = (seed * 1103515245 + 12345) % 2147483648) % k;
  const perm = () => { const a = []; for (let v = 1; v <= D; v++) a.push(v); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, len); };
  if (scope === 'diagonal') for (const k of [len, 5, 3]) { const a = []; for (let i = 0; i < k; i++) a.push(1 + rnd(D)); rows.push(a); }
  else { rows.push(perm(), perm(), perm(), perm()); }
  const ranges = ns => { const out = []; for (let i = 0; i < ns.length; i++) { let j = i; while (j + 1 < ns.length && ns[j + 1] === ns[j] + 1) j++; out.push(j > i ? ns[i] + '–' + ns[j] : String(ns[i])); i = j; } return out.join(', '); };
  const lines = rows.map(v => {
    if (!c.uses.has('N')) return `<span class="mono">${v.join(' ')}</span> → ${c.fn(groupContext(v, 0)) ? '<span class="ok">allowed</span>' : '<span class="bad">not allowed</span>'}`;
    const ns = []; for (let N = 0; N <= 99; N++) if (c.fn(groupContext(v, N))) ns.push(N);
    return `<span class="mono">${v.join(' ')}</span> → ${ns.length ? 'N = ' + ranges(ns) : '<span class="bad">no clue fits</span>'}`;
  });
  return `<span class="ok">✓</span> ${scope === 'rows-columns' ? 'Sample rows:' : 'Sample digits, read from the clue:'}<br>${lines.join('<br>')}`;
}
function refreshBuilder() {
  const r = builderCheck();
  $('cfCheck').innerHTML = r.html;
  $('cfOk').disabled = !r.ok;
  if ($('cfIcon')) $('cfIcon').innerHTML = customIcon(cleanCustom(Object.assign({}, B.draft, { label: 'x' })));
  $('cfLabel').classList.remove('err');
}
function builderSave() {
  if (!B.draft.label.trim()) { $('cfLabel').classList.add('err'); $('cfLabel').focus(); return; }
  if (!builderCheck().ok) return;
  const def = cleanCustom(B.draft);
  if (!def) return;
  if ($('cfLib').checked) libSave(def);
  $('dlgCustom').close();
  const k = B.editing ? app.P.custom.findIndex(x => x.id === B.editing) : -1;
  if (k < 0) { addCustomToPuzzle(def); return; }
  if (JSON.stringify(app.P.custom[k]) !== JSON.stringify(def)) { commit(); app.P.custom[k] = def; puzzleChanged(); }
  if (def.kind !== 'global') selectTool(def.id);
}
// Removes a custom type and every object drawn with it (one undo step brings both back).
export async function deleteCustomType(id) {
  const def = app.P.custom.find(x => x.id === id), used = usesOf(id);
  if (!def) return;
  const what = used ? ` and the ${used} object${used > 1 ? 's' : ''} drawn with it` : '';
  if (!(await ask(`Delete the ${def.kind === 'global' ? 'global rule' : 'custom constraint'} “${def.label}”${what} from this puzzle?${libLoad().some(x => x.id === id) ? ' Your library keeps its copy.' : ''} You can undo this.`))) return;
  commit();
  app.P.items = app.P.items.filter(it => it.type !== id);
  app.P.custom = app.P.custom.filter(x => x.id !== id);
  delete app.P.global[id];
  app.st.selItem = null;
  puzzleChanged();
}
