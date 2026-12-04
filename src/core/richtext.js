// Formatting for the rules text and the solve messages, within what SudokuPad shows.
// SudokuPad shows the rules as plain text: it strips HTML, has no markdown bold or italic, and collapses runs of
// spaces. It keeps line breaks and blank lines, and makes [text](link) clickable for links to sudokupad.app or
// app.crackingthecryptic.com. So bold and italic are done with Unicode's mathematical sans-serif letters, and
// indents with non-breaking spaces.
import { esc } from './text.js';

// ---------- bold / italic letters ----------
// first code point of A, a and 0 in each style (italic has no digits of its own)
const STYLES = {
  bold: { A: 0x1D5D4, a: 0x1D5EE, d: 0x1D7EC },
  italic: { A: 0x1D608, a: 0x1D622, d: 0 },
  bolditalic: { A: 0x1D63C, a: 0x1D656, d: 0x1D7EC }
};
const isMath = cp => cp >= 0x1D400 && cp <= 0x1D7FF;
const plainChar = ch => isMath(ch.codePointAt(0)) ? ch.normalize('NFKC') : ch;
// the text with styled letters turned back into plain ones (nothing else changes)
export const plainText = s => [...String(s)].map(plainChar).join('');
// the text in one style ('plain', 'bold', 'italic' or 'bolditalic')
export function styleText(s, style) {
  const st = STYLES[style];
  return [...String(s)].map(ch => {
    const p = plainChar(ch), c = p.charCodeAt(0);
    if (!st) return p;
    if (c >= 65 && c <= 90) return String.fromCodePoint(st.A + c - 65);
    if (c >= 97 && c <= 122) return String.fromCodePoint(st.a + c - 97);
    if (c >= 48 && c <= 57 && st.d) return String.fromCodePoint(st.d + c - 48);
    return p;
  }).join('');
}
// the style every letter of s has, or null when they differ (or s has no letters)
export function styleOf(s) {
  let found = null;
  for (const ch of String(s)) {
    const p = plainChar(ch);
    if (!/[A-Za-z]/.test(p)) continue;
    const cp = ch.codePointAt(0);
    const style = !isMath(cp) ? 'plain' : Object.keys(STYLES).find(k => cp >= STYLES[k].A && cp < STYLES[k].a + 26) || 'other';
    if (found && found !== style) return null;
    found = style;
  }
  return found;
}

// For sites that take HTML but can't store characters beyond 3 bytes of UTF-8 (they come out as "?"):
// runs of styled letters become plain letters in <b>, <i> or <b><i>, and the remaining characters beyond U+FFFF
// (emoji such as 🟩) become numeric character references. Spaces and punctuation between letters of the same style
// stay in their run. s: HTML text.
const TAGS = { bold: ['<b>', '</b>'], italic: ['<i>', '</i>'], bolditalic: ['<b><i>', '</i></b>'] };
function charStyle(ch) {
  const cp = ch.codePointAt(0);
  if (cp >= 0x1D7EC && cp <= 0x1D7F5) return 'digit';   // bold digits, shared by bold and bold italic
  for (const k of Object.keys(STYLES)) if (cp >= STYLES[k].A && cp < STYLES[k].A + 52) return k;
  return /[\p{L}\p{N}<>&;#/=]/u.test(ch) || isMath(cp) ? 'plain' : null;   // null: space or punctuation
}
export const astralRefs = s => String(s).replace(/[\u{10000}-\u{10FFFF}]/gu, c => '&#x' + c.codePointAt(0).toString(16).toUpperCase() + ';');
// s split into runs of one style each: [{ style: 'plain' | 'bold' | 'italic' | 'bolditalic', text }], the text of
// a styled run in plain letters. A styled run starts and ends with a styled letter or digit.
export function styledRuns(s) {
  const ch = [...String(s)], sty = ch.map(charStyle), n = ch.length, runs = [];
  const near = (i, d) => { for (let j = i + d; j >= 0 && j < n; j += d) if (sty[j] && sty[j] !== 'digit') return sty[j]; return null; };
  for (let i = 0; i < n; i++) if (sty[i] === 'digit') sty[i] = near(i, -1) === 'bolditalic' || near(i, 1) === 'bolditalic' ? 'bolditalic' : 'bold';
  const fill = sty.map((x, i) => { if (x) return x; const a = near(i, -1), b = near(i, 1); return a && a === b && TAGS[a] ? a : 'plain'; });
  for (let i = 0; i < n;) {
    let j = i; while (j < n && fill[j] === fill[i]) j++;
    const part = ch.slice(i, j).join('');
    runs.push({ style: fill[i], text: fill[i] === 'plain' ? part : plainText(part) });
    i = j;
  }
  return runs;
}
export const styledToHtml = s => astralRefs(styledRuns(s).map(r => TAGS[r.style] ? TAGS[r.style][0] + r.text + TAGS[r.style][1] : r.text).join(''));
// plain text for such a site's text fields: styled letters plain, characters beyond U+FFFF left out
export const bmpText = s => plainText(s).replace(/[\u{10000}-\u{10FFFF}]\uFE0F?/gu, '').replace(/\s{2,}/g, ' ').trim();

// ---------- lines ----------
export const NBSP = '\u00a0', INDENT = NBSP.repeat(4);
const LIST = /^(?:[•◦▪▸–-]|\d{1,2}[.)]|[①-⑳])\u00a0?\s*/;
const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
// list markers: kind 'bullet', 'number' or 'circled'; applied to the non-blank lines, or taken off if they all have it
export function listLines(lines, kind) {
  const marker = k => kind === 'bullet' ? '•' : kind === 'circled' ? CIRCLED[Math.min(k, 19)] : (k + 1) + '.';
  const body = l => l.replace(/^[\u00a0 ]*/, '');
  const own = kind === 'bullet' ? /^•/ : kind === 'circled' ? /^[①-⑳]/ : /^\d{1,2}\./;
  const full = lines.filter(l => l.trim());
  const off = full.length && full.every(l => own.test(body(l)));
  let k = 0;
  return lines.map(l => {
    if (!l.trim()) return l;
    const lead = l.match(/^[\u00a0 ]*/)[0], rest = body(l).replace(LIST, '');
    return off ? lead + rest : lead + marker(k++) + NBSP + rest;
  });
}
export const indentLines = lines => lines.map(l => l.trim() ? INDENT + l : l);
export const outdentLines = lines => lines.map(l => l.replace(/^[\u00a0 ]{1,4}/, ''));

// ---------- inserts ----------
// about 20 characters: wide enough to read as a line, narrow enough not to wrap in SudokuPad's rules box
export const DIVIDERS = [
  ['Thin line', '────────────────────'],
  ['Thick line', '━━━━━━━━━━━━━━━━━━━━'],
  ['Double line', '════════════════════'],
  ['Dashed line', '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄'],
  ['Dots', '• • • • • • • • • • •'],
  ['Stars', '✦ ✦ ✦'],
  ['Wave', '〰〰〰〰〰〰〰〰〰〰']
];
export const SYMBOLS = [
  ['Arrows', '→ ← ↑ ↓ ↔ ↗ ↘ ↙ ↖ ⇒ ⇔'],
  ['Maths', '≠ ≤ ≥ ± × ÷ − ∑ √ ∞ ½ ² ³ °'],
  ['Marks', '• ◦ ▪ ▸ … ✓ ✗ ★ ☆ ♦ ♥ ⚠ ❗ ❓ 💡'],
  ['Colours', '🟥 🟧 🟨 🟩 🟦 🟪 🟫 ⬛ ⬜ 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪'],
  ['Shapes', '○ ● □ ■ △ ▲ ◇ ◆ ⬡ ⬢']
];

// ---------- links ----------
// the links SudokuPad makes clickable in the rules
export const SP_LINK = /^https:\/\/(?:(?:(?:alpha|beta)\.)?sudokupad\.app|app\.crackingthecryptic\.com)/;
export const MD_LINK = /\[([^\]\n]{1,500})\]\((https?:\/\/[^)\s]{1,2000})\)/g;
export const linksIn = s => [...String(s).matchAll(MD_LINK)].map(m => ({ text: m[1], url: m[2], sp: SP_LINK.test(m[2]) }));

// One line as HTML: escaped, with [text](link) made into links (for SudokuPad: only the links it allows).
export function lineHtml(line, { spOnly = false } = {}) {
  return esc(line).replace(MD_LINK, (m, text, url) => spOnly && !SP_LINK.test(url) ? m
    : `<a href="${url}" target="_blank" rel="noopener">${text}</a>`);
}

// The rules as lines for SudokuPad: blank lines at the ends dropped, plain spaces at the line ends trimmed (SudokuPad
// would collapse them anyway). SudokuPad strips spaces after "rules:", so a blank line or one starting with
// non-breaking spaces (an indent) starts with a zero-width space to keep it.
export function ruleLines(text) {
  const lines = String(text || '').split(/\r?\n/).map(l => l.replace(/^[ \t]+|[ \t]+$/g, ''));
  while (lines.length && !lines[0]) lines.shift();
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  return lines.map(l => !l || /^\s/.test(l) ? '\u200b' + l : l);
}

// What SudokuPad will do differently from what the text looks like here, as short notes.
export function textNotes(text) {
  const s = String(text || ''), notes = [];
  if (/<\/?[a-z][^>]*>/i.test(s)) notes.push('SudokuPad removes HTML tags such as <b>: use the B and I buttons for bold and italic.');
  if (/^ {2,}\S/m.test(s) || /\S {2,}\S/.test(s)) notes.push('SudokuPad squeezes runs of spaces into one: use Indent to indent a line.');
  const bad = linksIn(s).filter(l => !l.sp);
  if (bad.length) notes.push(`SudokuPad only makes links to sudokupad.app clickable, so ${bad.length === 1 ? 'this link shows' : 'these links show'} as plain text: ${bad.map(l => l.url).join(', ')}`);
  return notes;
}
