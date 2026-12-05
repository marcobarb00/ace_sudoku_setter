// The puzzle as stored (autosave, share links, files):
//   { v, title, author, rules, msgCorrect?, msgIncorrect?, difficulty?, size, digits, squish, regions, givens, global, params, items, custom, spLink? }
// regions[i]: the region (box) of cell i, -1 for none. givens[i]: 0 or a digit. global: { ruleId: true }.
// params: settings per constraint type (core/params.js). items: drawn objects, each { type, … } with the fields
// its kind uses (constraints/kinds.js). custom: definitions of the puzzle's custom constraints.
// msgCorrect / msgIncorrect: what SudokuPad says when the grid is full and right / wrong (only when set).
// difficulty: the setter's difficulty estimate, for the Discord post (only when set).
// spLink: a SudokuPad short link and the fingerprint of the puzzle it was made for.
import { gridTypeOf, GRID_TYPES } from './grid-types.js';
import { cleanParams } from './params.js';
import { Registry } from '../constraints/registry.js';
import { cleanCustom, CUSTOM_EXAMPLES } from '../constraints/custom/definitions.js';

export function newPuzzle(n, squish) {
  const grid = squish ? GRID_TYPES.squish : GRID_TYPES.classic, b = grid.blank(n || 9);
  return Object.assign({ v: 1, title: '', author: '', rules: '' }, b,
    { givens: new Array(b.size * b.size).fill(0), global: {}, params: {}, items: [], custom: [] });
}

// A SudokuPad short link (sudokupad.app/abc123), made in SudokuPad and pasted into the export dialog
export const isSudokuPadUrl = s => /^https?:\/\/(www\.)?sudokupad\.app\/[^\s<>"']+$/.test(String(s || '').trim()) && String(s).length <= 300;

// A puzzle from anywhere (a share link, a file, autosave) with only valid fields: they are untrusted.
export function normalize(p) {
  const q = newPuzzle(p.squish ? 7 : (p.size || 9), !!p.squish);
  q.title = p.title || ''; q.author = p.author || ''; q.rules = p.rules || '';
  for (const k of ['msgCorrect', 'msgIncorrect']) if (typeof p[k] === 'string' && p[k].trim()) q[k] = p[k].slice(0, 500);
  if (typeof p.difficulty === 'string' && p.difficulty.trim()) q.difficulty = p.difficulty.trim().slice(0, 100);
  q.digits = p.digits || q.digits;
  if (Array.isArray(p.regions) && p.regions.length === q.size * q.size) q.regions = p.regions.slice();
  if (Array.isArray(p.givens) && p.givens.length === q.size * q.size) q.givens = p.givens.map(v => +v || 0);
  q.global = Object.assign({}, p.global || {});
  q.params = cleanParams(p.params);
  // custom constraint definitions (validated), plus the built-in examples older puzzles relied on
  const custom = [], items = Array.isArray(p.items) ? p.items : [];
  for (const d of Array.isArray(p.custom) ? p.custom : []) { const c = cleanCustom(d); if (c && !custom.some(x => x.id === c.id)) custom.push(c); }
  const used = new Set(items.map(it => it && it.type));
  for (const ex of CUSTOM_EXAMPLES) if (used.has(ex.id) && !custom.some(x => x.id === ex.id)) custom.push(cleanCustom(ex));
  q.custom = custom;
  const sl = p.spLink;
  if (sl && isSudokuPadUrl(sl.url) && typeof sl.sig === 'string') q.spLink = { url: sl.url.trim(), sig: sl.sig.slice(0, 16) };
  const reg = new Registry(custom);
  q.items = items.map(it => cleanItem(it, q.size, reg)).filter(Boolean);
  return q;
}

// Keeps only the fields each kind of item uses, as numbers.
export function cleanItem(it, n, reg) {
  const t = it && typeof it === 'object' ? reg.get(it.type) : null;
  if (!t || t.kind === 'global') return null;
  const k = t.kind, NN = n * n, int = v => Number.isFinite(+v) ? Math.round(+v) : null;
  const out = { type: it.type };
  if (k === 'vertex') { out.v = (it.v || []).slice(0, 2).map(int); out.values = (it.values || []).map(int).filter(v => v >= 1 && v <= 9).slice(0, 4); return out.v.length === 2 && !out.v.includes(null) ? out : null; }
  if (k === 'outside') {
    out.o = (it.o || []).slice(0, 2).map(int); if (out.o.length !== 2 || out.o.includes(null)) return null;
    if (Array.isArray(it.d)) out.d = it.d.slice(0, 2).map(int);
    if (t.diagonal && !(out.d && out.d.length === 2 && out.d.every(v => v === 1 || v === -1))) return null;
  } else {
    out.cells = (Array.isArray(it.cells) ? it.cells : []).map(int).filter(c => c !== null && c >= 0 && c < NN);
    if (!out.cells.length) return null;
  }
  if ('value' in it) out.value = it.value == null || it.value === '' ? null : int(it.value);
  if (t.digitClue) out.values = (Array.isArray(it.values) ? it.values : []).map(int).filter(v => v >= 1 && v <= 9).slice(0, t.digitClue);
  if (t.clean) t.clean(it, out, n, int);
  return out;
}

// A new object of a type, with the fields its kind needs. ctx.cosStyle(type): the look new cosmetic objects get.
export function newItem(reg, type, fields, ctx) {
  const t = reg.get(type), it = Object.assign({ type }, fields);
  if (t.digitClue) it.values = []; else if (t.valued) it.value = null;
  if (t.init) t.init(it, ctx);
  return it;
}

export const isFogged = (p, reg) => p.items.some(it => { const t = reg.get(it.type); return t && t.fog; });
export { gridTypeOf };
