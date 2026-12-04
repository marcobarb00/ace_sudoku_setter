// The title, author and rules dialog: a small editor for the rules text, limited to what SudokuPad shows
// (core/richtext.js), the messages SudokuPad shows when the grid is full, and a preview of how SudokuPad shows them.
import { app } from '../state.js';
import { $, esc } from '../dom.js';
import { autoRules, rulesOf } from '../../core/rules.js';
import { styleText, styleOf, plainText, listLines, indentLines, outdentLines, DIVIDERS, SYMBOLS, ruleLines, lineHtml, textNotes } from '../../core/richtext.js';
import { save } from '../persist.js';
import { render } from '../board.js';
import { updateUndo } from '../actions.js';

let before = null;   // the puzzle as it was when the dialog opened: the edits undo as one step

// SudokuPad's own clean-up of each line: HTML tags removed (and "r1c1<r1c2" kept as text)
function spClean(s) {
  s = s.replace(/(r[0-9]+c[0-9]+)([<>])(?=r[0-9]+c[0-9]+)/ig, '$1 $2 ');
  const doc = new DOMParser().parseFromString(s, 'text/html');
  return (doc && doc.body && doc.body.textContent) || '';
}
const spHtml = text => text.split('\n').map(l => lineHtml(spClean(l), { spOnly: true })).join('<br>');

// the short summary in the side panel
export function updateMetaSum() {
  const P = app.P, el = $('metaSum');
  if (!el) return;
  const first = (P.rules || '').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 3).join(' · ');
  el.innerHTML = `<div><b>${esc(P.title || 'Untitled puzzle')}</b>${P.author ? ' by ' + esc(P.author) : ''}</div>` +
    `<div class="rl">${first ? esc(first) : '<i>Automatic rules</i>'}</div>`;
}

function preview() {
  const P = app.P;
  $('pvTitle').textContent = P.title ? `"${P.title}"` : 'Rules';
  $('pvAuthor').textContent = P.author ? 'by ' + P.author : '';
  const lines = ruleLines(rulesOf(P, app.reg));
  $('pvRules').innerHTML = spHtml(lines.join('\n')) + (P.rules.trim() ? '' : '<div class="none">(the automatic rules: write your own on the left)</div>');
  const notes = textNotes([P.rules, P.msgCorrect, P.msgIncorrect].filter(Boolean).join('\n'));
  $('pvNotes').innerHTML = notes.map(t => `<p>⚠ ${esc(t)}</p>`).join('');
  $('pvMsg').innerHTML = P.msgCorrect ? spHtml(P.msgCorrect.trim()) : 'You solved the puzzle!<br>The solution is correct.';
}
function changed() { save(); preview(); updateMetaSum(); }

// ---------- editing the text ----------
const ta = () => $('inRules');
// replaces [start, end) with text, through the browser's own editing so that Ctrl+Z in the text undoes it
function replaceRange(start, end, text, select) {
  const t = ta();
  t.focus(); t.setSelectionRange(start, end);
  let ok = false;
  try { ok = document.execCommand('insertText', false, text); } catch (e) { ok = false; }
  if (!ok || t.value.slice(start, start + text.length) !== text) t.setRangeText(text, start, end, 'end');
  if (select) t.setSelectionRange(select[0], select[1]);
  app.P.rules = t.value; changed();
}
// bold, italic, …: the selection (or the word at the cursor) in that style, or plain again if it already is
function inline(style) {
  const t = ta(), v = t.value;
  let s = t.selectionStart, e = t.selectionEnd;
  if (s === e) { while (s > 0 && /\S/.test(v[s - 1])) s--; while (e < v.length && /\S/.test(v[e])) e++; }
  if (s === e) return t.focus();
  const sel = v.slice(s, e);
  const out = style === 'plain' || styleOf(sel) === style ? plainText(sel) : styleText(sel, style);
  replaceRange(s, e, out, [s, s + out.length]);
}
// list markers and indents: on every line the selection touches
function lines(fn) {
  const t = ta(), v = t.value, s = t.selectionStart;
  let e = t.selectionEnd;
  if (e > s && v[e - 1] === '\n') e--;
  const ls = v.lastIndexOf('\n', s - 1) + 1, le = v.indexOf('\n', e) < 0 ? v.length : v.indexOf('\n', e);
  const out = fn(v.slice(ls, le).split('\n')).join('\n');
  replaceRange(ls, le, out, [ls, ls + out.length]);
}
// a divider on a line of its own, after the cursor's line
function divider(d) {
  const t = ta(), v = t.value, e = t.selectionEnd;
  const pos = v.indexOf('\n', e) < 0 ? v.length : v.indexOf('\n', e);
  const text = (pos > 0 && v[pos - 1] !== '\n' ? '\n' : '') + d;
  replaceRange(pos, pos, text, [pos + text.length, pos + text.length]);
}
function link() {
  const t = ta(), s = t.selectionStart, e = t.selectionEnd, label = t.value.slice(s, e).trim() || 'link text';
  const url = 'https://sudokupad.app/', text = `[${label}](${url})`, u0 = s + label.length + 3;
  replaceRange(s, e, text, [u0, u0 + url.length]);   // the address is selected, ready to paste over
}
const ACTIONS = {
  bold: () => inline('bold'), italic: () => inline('italic'), bolditalic: () => inline('bolditalic'), plain: () => inline('plain'),
  bullet: () => lines(l => listLines(l, 'bullet')), number: () => lines(l => listLines(l, 'number')),
  circled: () => lines(l => listLines(l, 'circled')), indent: () => lines(indentLines), outdent: () => lines(outdentLines), link
};

function openInfo() {
  const P = app.P;
  before = JSON.stringify(P);
  $('inTitle').value = P.title; $('inAuthor').value = P.author; $('inRules').value = P.rules;
  $('inMsgOk').value = P.msgCorrect || ''; $('inMsgBad').value = P.msgIncorrect || '';
  preview();
  $('dlgInfo').showModal();
}

export function initInfo() {
  $('btnInfo').onclick = openInfo;
  $('dlgInfo').addEventListener('close', () => {
    const st = app.st;
    if (before && st.mode === 'set' && JSON.stringify(app.P) !== before) {
      st.undo.set.push(before); if (st.undo.set.length > 400) st.undo.set.shift();
      st.redo.set = []; updateUndo();
    }
    before = null;
  });
  $('inTitle').oninput = e => { app.P.title = e.target.value; changed(); render(); };
  $('inAuthor').oninput = e => { app.P.author = e.target.value; changed(); render(); };
  $('inRules').oninput = e => { app.P.rules = e.target.value; changed(); };
  for (const [id, key] of [['inMsgOk', 'msgCorrect'], ['inMsgBad', 'msgIncorrect']]) {
    $(id).oninput = e => { if (e.target.value.trim()) app.P[key] = e.target.value; else delete app.P[key]; changed(); };
  }
  $('btnAutoRules').onclick = () => { const t = ta(); replaceRange(0, t.value.length, autoRules(app.P, app.reg)); };
  document.querySelectorAll('#rtBar [data-rt]').forEach(b => {
    b.onmousedown = e => e.preventDefault();   // keep the selection in the text
    b.onclick = () => ACTIONS[b.dataset.rt]();
  });
  $('inRules').addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'b' || k === 'i') { e.preventDefault(); inline(e.shiftKey ? 'bolditalic' : k === 'b' ? 'bold' : 'italic'); }
  });
  // the divider and symbol menus insert their choice, then go back to their label
  const dv = $('rtDivider'), sy = $('rtSymbol');
  dv.innerHTML = '<option value="">Divider…</option>' + DIVIDERS.map(([name, d]) => `<option value="${esc(d)}">${esc(name)}: ${esc(d.slice(0, 8))}</option>`).join('');
  sy.innerHTML = '<option value="">Symbol…</option>' + SYMBOLS.map(([name, list]) =>
    `<optgroup label="${esc(name)}">${list.split(' ').map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</optgroup>`).join('');
  dv.onchange = () => { const d = dv.value; dv.value = ''; if (d) divider(d); };
  sy.onchange = () => { const c = sy.value; sy.value = ''; if (c) { const t = ta(); replaceRange(t.selectionStart, t.selectionEnd, c, [t.selectionStart + c.length, t.selectionStart + c.length]); } };
}
