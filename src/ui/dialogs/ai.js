// The builder's "Describe it in words and let an AI write it" section. Nothing is sent anywhere: the setter
// copies a prompt into any AI chat and pastes the answer back. The prompt, examples and reference cover only
// the builder's side: drawn constraints or global rules.
import { $, esc } from '../dom.js';
import { cleanCustom, CUSTOM_EXAMPLES, CUSTOM_STYLE_OPTIONS } from '../../constraints/custom/definitions.js';
import { CUSTOM_SCOPES, SCOPE_LABELS, SCOPE_NAMES, FORMULA_NAMES } from '../../constraints/custom/formula.js';
import { customIcon } from '../../constraints/custom/look.js';
import { renderBuilder } from './builder.js';
import { B, SHAPES, KIND_LABELS, kindsFor, nameKind, usesOf, FUNC_HELP, GROUP_FUNC_HELP } from './custom-common.js';
import { openLibrary, importToLibrary, parseConstraints, problemList } from './library.js';

// Nothing is sent anywhere: the setter copies a prompt into any AI chat and pastes the answer back.
// The prompt, examples and reference cover only the builder's side: drawn constraints or global rules.
const KIND_DESC = { line: 'a line drawn through a path of cells, which has a start and an end', cage: 'a set of cells inside an outline',
  edge: 'a symbol on the border between two orthogonally neighbouring cells', cell: 'a mark inside one cell',
  outside: 'a number clue N written outside the grid, next to a row or column (or at a corner, with an arrow along a diagonal); the digits are read starting from the clue',
  global: 'a rule for the whole grid, with nothing drawn; the setter switches it on for the puzzle' };
const AI_EXAMPLES = {
  drawn: [
    'A line where digits alternate between odd and even, and neighbouring digits differ by at least 3.',
    'A letter R on the border between two cells: one of the two digits is exactly three times the other.',
    'A cage whose digits don\'t repeat and add up to a prime number.',
    'A line with a clue N: the digits on it add up to N times the number of cells on the line.',
    'A cell marked with a diamond contains a digit that is larger than all of its orthogonal neighbours.'
  ],
  global: [
    'Cells a king\'s move apart can\'t contain digits that add up to 10.',
    'Diagonally neighbouring cells can\'t contain consecutive digits.',
    'No 1 may be placed on either of the grid\'s two main diagonals.',
    'In every row and column, the first and last digits differ by at least 2.'
  ]
};
const AI_PLACEHOLDER = {
  drawn: 'e.g. A line where digits alternate between odd and even, and neighbouring digits differ by at least 3.',
  global: 'e.g. Cells a king\'s move apart can\'t contain digits that add up to 10.'
};
// Well-known constraints written as custom definitions: they show the setter (and the AI) how each
// shape and scope is used. The first one is the worked example in the dialog.
const AI_REFERENCE = [
  { desc: 'A line where the digits are a set of consecutive digits, in any order, with no repeats.',
    why: '<b>Shape</b> line, because it\'s drawn through cells. <b>Looks at</b> all the digits together, because “consecutive” is about the whole set, not neighbouring pairs. <b>Digits can\'t repeat</b> is ticked. <b>Formula</b> <code>max - min == len - 1</code>: with no repeats, the digits are consecutive exactly when largest − smallest = number of cells − 1 (e.g. 4 cells holding 3 5 6 4: 6 − 3 = 4 − 1).',
    def: { label: 'Renban line', kind: 'line', scope: 'group', formula: 'max - min == len - 1', unique: true,
      rule: 'Purple renban lines: digits on a line don\'t repeat and form a set of consecutive digits, in any order.', style: { color: '#c77dff', width: 'thick' } } },
  { desc: 'Digits increase along the line, starting from the bulb.',
    def: { label: 'Thermometer', kind: 'line', scope: 'adjacent', formula: 'a < b',
      rule: 'Grey thermometers: digits increase from the bulb end.', style: { color: '#9a9a9a', width: 'thick', ends: 'bulb' } } },
  { desc: 'Neighbouring digits on the line differ by at least 5.',
    def: { label: 'German whispers', kind: 'line', scope: 'adjacent', formula: 'abs(a - b) >= 5',
      rule: 'Green lines: neighbouring digits differ by at least 5.', style: { color: '#3dbb4a' } } },
  { desc: 'The digit in the bulb (the first cell) equals the sum of the other digits on the line.',
    def: { label: 'Arrow', kind: 'line', scope: 'group', formula: 'first == sum - first',
      rule: 'Arrows: the digit in the circle (first cell) equals the sum of the digits along the arrow.', style: { color: '#777777', width: 'thin', ends: 'circles' } } },
  { desc: 'Digits in the cage don\'t repeat and add up to the clue.',
    def: { label: 'Killer cage', kind: 'cage', scope: 'group', formula: 'sum == N', unique: true, valued: true,
      rule: 'Killer cages: digits don\'t repeat and sum to the clue.', style: { color: '#333333' } } },
  { desc: 'A white dot between two cells: their digits are consecutive.',
    def: { label: 'White kropki', kind: 'edge', scope: 'pair', formula: 'abs(a - b) == 1',
      rule: 'White dot: the two digits are consecutive.', style: { color: '#222222', shape: 'ring' } } },
  { desc: 'A black dot between two cells: one digit is double the other.',
    def: { label: 'Black kropki', kind: 'edge', scope: 'pair', formula: 'a == 2 * b or b == 2 * a',
      rule: 'Black dot: one digit is double the other.', style: { color: '#222222', shape: 'dot' } } },
  { desc: 'An X between two cells: their digits add up to 10.',
    def: { label: 'X sum', kind: 'edge', scope: 'pair', formula: 'a + b == 10',
      rule: 'X: the two digits sum to 10.', style: { color: '#222222', shape: 'letter', letter: 'X' } } },
  { desc: 'A grey circle in a cell: the digit is odd.',
    def: { label: 'Odd cell', kind: 'cell', scope: 'cell', formula: 'd % 2 == 1',
      rule: 'A digit in a grey circle is odd.', style: { color: '#9a9a9a', shape: 'circle' } } },
  { desc: 'A blue cell: its digit is smaller than each orthogonal neighbour.',
    def: { label: 'Minimum cell', kind: 'cell', scope: 'neighbours', formula: 'a < b',
      rule: 'A digit in a blue cell is smaller than all its orthogonal neighbours.', style: { color: '#7fb0ff', shape: 'tint' } } },
  { desc: 'A clue outside the grid gives the sum of the digits between the 1 and the 9 in that row or column.',
    def: { label: 'Sandwich', kind: 'outside', scope: 'row', formula: 'sumrange(pos(1), pos(len)) - 1 - len == N',
      rule: 'A clue outside the grid gives the sum of the digits sandwiched between the 1 and the 9 in that row or column.', style: { color: '#222222', frame: 'none' } } },
  { desc: 'A boxed clue gives how many digits are seen from that side, where bigger digits hide smaller ones.',
    def: { label: 'Skyscraper', kind: 'outside', scope: 'row', formula: 'seen == N',
      rule: 'A boxed clue gives how many digits can be seen from that side; larger digits hide smaller ones behind them.', style: { color: '#222222', frame: 'square' } } },
  { desc: 'A circled clue gives the sum of the first X digits from that side, where X is the first digit.',
    def: { label: 'X-sum', kind: 'outside', scope: 'row', formula: 'sumrange(1, first) == N',
      rule: 'A circled clue gives the sum of the first X digits from that side, where X is the first of them.', style: { color: '#222222', frame: 'circle' } } },
  { desc: 'A clue with an arrow gives the sum of the digits along that diagonal.',
    def: { label: 'Little killer', kind: 'outside', scope: 'diagonal', formula: 'sum == N',
      rule: 'A clue with an arrow gives the sum of the digits along the diagonal it points along. Digits may repeat.', style: { color: '#222222' } } },
  { desc: 'Cells a knight\'s move apart can\'t hold the same digit.',
    def: { label: 'Anti-knight', kind: 'global', scope: 'knight', formula: 'a != b',
      rule: 'Cells a knight\'s move apart cannot contain the same digit.' } },
  { desc: 'Orthogonally neighbouring cells can\'t hold consecutive digits.',
    why: '<b>Shape</b> global rule, because it applies everywhere and nothing is drawn. <b>Looks at</b> every pair of orthogonally neighbouring cells, so the formula sees two digits <code>a</code> and <code>b</code>. <b>Formula</b> <code>abs(a - b) != 1</code>: the two digits must not differ by exactly 1.',
    def: { label: 'Non-consecutive', kind: 'global', scope: 'orthogonal', formula: 'abs(a - b) != 1',
      rule: 'Orthogonally adjacent cells cannot contain consecutive digits.' } }
].map(r => Object.assign(r, { def: cleanCustom(Object.assign({ id: 'ref' }, r.def)) }));
const stripId = d => { const { id, ...rest } = d; return rest; };
const NAME_LIST = { pair: 'a, b', cell: 'd, i, len', gcell: 'd, r, c, box', group: 'sum, product, min, max, len, xor, first, last, distinct, odd, even, seen, ' + GROUP_FUNC_HELP };
// The reference shown in the dialog: every shape, what its rule can look at, the names, and examples.
const refsFor = side => AI_REFERENCE.filter(r => SHAPES[side](r.def.kind));
function renderAIRef() {
  const refs = refsFor(B.shapes), ex = refs.find(r => r.why);
  const rows = Object.entries(CUSTOM_SCOPES).filter(([k]) => SHAPES[B.shapes](k)).map(([k, scopes]) => `<tr><th>${esc(KIND_LABELS[k])}</th><td>` +
    scopes.map(s => `${esc(SCOPE_LABELS[s].replace(/ \(.*\)$/, ''))}: <code>${NAME_LIST[nameKind(s)]}</code>`).join('<br>') + '</td></tr>').join('');
  const more = refs.filter(r => r !== ex).map(r => `<tr><td><span class="libicon">${customIcon(r.def)}</span></td><td><b>${esc(r.def.label)}</b><br><span class="muted">${esc(r.desc)}</span></td>` +
    `<td>${esc(KIND_LABELS[r.def.kind])} · ${esc(SCOPE_LABELS[r.def.scope].replace(/ \(.*\)$/, '').toLowerCase())}${r.def.unique ? ' · no repeats' : ''}${r.def.valued ? ' · clue N' : ''}<br><code>${esc(r.def.formula)}</code></td></tr>`).join('');
  $('aiRef').innerHTML = `
    <p>${B.shapes === 'global' ? 'A global rule is the cells it <b>looks at</b> and a <b>formula</b> that\'s true when the digits are allowed. It can look at:'
      : 'A constraint is a <b>shape</b>, the cells its rule <b>looks at</b>, and a <b>formula</b> that\'s true when the digits are allowed. These are all the possibilities:'}</p>
    <table class="reftab"><tr><th>Shape</th><th>The rule looks at: names the formula can use</th></tr>${rows}</table>
    <p>${B.shapes === 'global' ? '' : 'Lines and cages can also forbid repeats and take a clue <code>N</code>. '}Formulas use maths <code>+ - * / // % **</code>, comparisons <code>== != &lt; &lt;= &gt; &gt;=</code>,
    <code>and or not</code>, binary <code>^ &amp; |</code> and the functions <code>${esc(FUNC_HELP)}</code>.</p>
    <h4>Example: ${esc(ex.def.label.toLowerCase())}</h4>
    <div class="refex"><span class="libicon">${customIcon(ex.def)}</span><div>
      <p><b>Description:</b> ${esc(ex.desc)}</p><p>${ex.why}</p>
      <pre class="mono">${esc(JSON.stringify(stripId(ex.def), null, 1))}</pre>
      <button type="button" id="aiTryRef">Try this example</button> <span class="muted">fills both steps above, then click “Fill in the form”</span></div></div>
    <h4>Other familiar ${B.shapes === 'global' ? 'global rules' : 'constraints'} as formulas</h4>
    <table class="reftab more">${more}</table>`;
  $('aiTryRef').onclick = () => {
    $('aiDesc').value = ex.def.label + ': ' + ex.desc; refreshAIPrompt();
    $('aiAnswer').value = '```json\n' + JSON.stringify(stripId(ex.def), null, 2) + '\n```';
    $('aiAnswer').scrollIntoView({ block: 'center' });
  };
}
function aiPrompt(desc) {
  const side = B.shapes, ok = SHAPES[side], isGlobal = side === 'global', allowed = kindsFor(side);
  const kinds = Object.entries(CUSTOM_SCOPES).filter(([k]) => ok(k)).map(([k, scopes]) => `- "${k}": ${KIND_DESC[k]}. Scopes:\n` +
    scopes.map(s => `    - "${s}": ${SCOPE_LABELS[s]}`).join('\n')).join('\n');
  const byNames = {};
  const scopes = new Set(allowed.flatMap(k => CUSTOM_SCOPES[k]));
  for (const [sc, nk] of Object.entries(SCOPE_NAMES)) if (scopes.has(sc)) (byNames[nk] = byNames[nk] || []).push(sc);
  const names = Object.entries(byNames).map(([nk, scs]) =>
    `- scope ${scs.join(', ')}: ` + Object.entries(FORMULA_NAMES[nk]).map(([v, what]) => `${v} (${what})`).join(', ') +
    (nk === 'group' ? ', plus the functions count(v) = how many cells hold v, at(k) = the k-th digit (1 = first), pos(v) = position of digit v (1 = first, 0 if absent), sumrange(i, j) = sum of the digits from position i to position j' : '')).join('\n');
  const styles = Object.entries(CUSTOM_STYLE_OPTIONS).filter(([k]) => ok(k) && k !== 'global').map(([k, o]) => `- ${k}: color "#rrggbb", ` +
    Object.entries(o).map(([key, vals]) => `${key} ${vals.map(v => `"${v}"`).join('|')}`).join(', ') +
    (k === 'cage' ? ', prefix (up to 3 characters shown before the clue, e.g. "⊕")' : k === 'edge' ? ', letter (up to 2 characters, used when shape is "letter")' : '')).join('\n');
  const examples = refsFor(side).map(r => `${r.def.label}: ${r.desc}\n${JSON.stringify(stripId(r.def))}`)
    .concat(CUSTOM_EXAMPLES.map(cleanCustom).filter(d => ok(d.kind)).map(d => `${d.label}:\n${JSON.stringify(stripId(d))}`));
  const what = isGlobal ? 'global rule (a rule that applies to the whole grid, with nothing drawn)' : 'constraint';
  return `I'm setting a sudoku in Ace Sudoku Setter, a web app where a setter can define their own constraint as JSON with a small formula language. Turn the ${what} I describe into that JSON.

My ${isGlobal ? 'global rule' : 'constraint'}: ${desc.trim() || `[DESCRIBE YOUR ${isGlobal ? 'GLOBAL RULE' : 'CONSTRAINT'} HERE]`}

Reply with a single JSON object in a \`\`\`json code block and nothing else. If it can't be written in this format (for example it ${isGlobal ? 'needs cells that none of the scopes below cover' : 'links cells that no single shape covers'}, or needs information other than the digits), reply with {"error": "short reason"} instead.

The object has these fields:
- "label": short name, at most 40 characters.
- "kind": ${isGlobal ? '"global"' : allowed.map(k => `"${k}"`).join(', ').replace(/, ([^,]*)$/, ' or $1') + ' (see below)'}.
- "scope": which digits the formula looks at; it must be one of the scopes listed for the kind.
- "formula": a condition, at most 300 characters, that is TRUE when the digits are allowed. It may be "" if "unique" is true and nothing else is needed.
${isGlobal ? '' : `- "unique": true if digits can't repeat on the object (line and cage only).
- "valued": true if each object carries a number clue N (line and cage; outside clues always have N). The formula can then use N.
- "dflt": the value N takes when the setter leaves the clue empty, or null to not apply the formula to objects with no clue.
`}- "rule": the rule as the solver will read it, one to three sentences${isGlobal ? '' : ', naming the colour or look'}.
${isGlobal ? '' : `- "style": how it is drawn (see below).
`}

Kinds and their scopes:
${kinds}

Names a formula may use, by scope:
${names}

Formula language:
- Integers only, no strings or lists. Digits are 1 to 9 (smaller grids use 1 to the grid size).
- Maths: + - * / (exact division), // (whole division), % (remainder), ** (power), brackets.
- Compare: == != < <= > >=, also chained as in 1 <= d <= 3.
- Logic: and, or, not (or && || !), true, false.
- Binary: ^ (XOR), & (AND), | (OR) on digits written in binary.
- Functions: abs(x), min(x, y, ...), max(x, y, ...), popcount(x) (number of 1 bits), prime(x) (true if x is prime), if(condition, x, y).
- For pair scopes the formula is checked for every pair of cells the scope gives, in that order (for "adjacent", a is the cell nearer the start of the line). For "cell" and "every-cell" it is checked on each cell separately. For "group", "row", "diagonal" and "rows-columns" it is checked once all the cells are filled; for "row" and "diagonal" the digits are in order starting from the clue, and len is the number of cells read.
- Prefer the simplest scope that works: "adjacent"/"pair"/"cell" rules help the solver far more than "group" rules.

${isGlobal ? '' : `Style options, by kind:
${styles}

`}Examples: well-known ${isGlobal ? 'global rules' : 'constraints'} written in this format (each is a description, then its JSON):

${examples.join('\n\n')}`;
}
let aiExample = 0;
// A fresh, closed AI section for the side the builder opened on.
export function resetAI() {
  $('cfAI').open = false; $('cfAI').querySelectorAll('details').forEach(x => x.open = false);
  $('aiDesc').value = ''; $('aiAnswer').value = ''; $('aiMsg').innerHTML = '';
  $('aiDesc').placeholder = AI_PLACEHOLDER[B.shapes];
  renderAIRef(); refreshAIPrompt();
}
const refreshAIPrompt = () => { $('aiPrompt').value = aiPrompt($('aiDesc').value); };
export function initAI() {
  $('aiDesc').oninput = refreshAIPrompt;
  $('cfAI').ontoggle = () => { if ($('cfAI').open) $('aiDesc').focus({ preventScroll: true }); };
  $('aiExample').onclick = () => { const l = AI_EXAMPLES[B.shapes]; $('aiDesc').value = l[aiExample++ % l.length]; refreshAIPrompt(); };
  $('aiCopy').onclick = async () => {
    refreshAIPrompt();
    const t = $('aiPrompt');
    try { await navigator.clipboard.writeText(t.value); } catch (e) { t.closest('details').open = true; t.select(); document.execCommand && document.execCommand('copy'); }
    $('aiCopy').textContent = 'Copied ✓'; setTimeout(() => $('aiCopy').textContent = 'Copy prompt', 1500);
  };
  $('aiReview').onclick = () => {
    let res;
    try { res = parseConstraints($('aiAnswer').value); } catch (e) { $('aiMsg').innerHTML = `<span class="bad">${esc(e.message)}</span>`; return; }
    const usable = res.filter(x => x.def);
    if (!usable.length) { $('aiMsg').innerHTML = `<span class="bad">${problemList(res)}</span>`; return; }
    if (res.length > 1) { $('dlgCustom').close(); openLibrary(); importToLibrary($('aiAnswer').value, 'Pasted text'); return; }
    const def = usable[0].def;
    if (!SHAPES[B.shapes](def.kind)) {
      $('aiMsg').innerHTML = `<span class="bad">The answer is ${B.shapes === 'global' ? `a ${esc(KIND_LABELS[def.kind].toLowerCase())}, not a global rule: make it with <b>+ New…</b> under <b>Custom</b>`
        : `a global rule: make it with <b>+ Custom rule…</b> under <b>Global rules</b>`}, or ask the AI again.</span>`;
      return;
    }
    if (B.editing && usesOf(B.editing) && def.kind !== B.draft.kind) {
      $('aiMsg').innerHTML = `<span class="bad">The answer is a ${esc(KIND_LABELS[def.kind].toLowerCase())}, but objects on the grid already use this ${esc(KIND_LABELS[B.draft.kind].toLowerCase())}, so its shape can't change.</span>`;
      return;
    }
    // fill the form; the live check shows any formula error and lets you fix it
    B.draft = Object.assign(JSON.parse(JSON.stringify(def)), { id: B.draft.id });
    B.note = 'Filled in from the AI\'s answer. Check it, then click “' + (B.editing ? 'Save changes' : 'Add to puzzle') + '”.';
    $('cfAI').open = false; renderBuilder(); $('dlgCustom').scrollTop = 0;
  };
}
