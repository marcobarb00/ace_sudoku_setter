// What every constraint of a kind (shape) has in common: which cells it covers, how it's hit-tested and
// highlighted, its tool help, and the default look of built-in lines. A descriptor overrides what differs.
//   line: a path through cell centres (it.cells, in order)       cage: a set of cells (it.cells)
//   edge: two orthogonal neighbours (it.cells = [a, b], a < b)   vertex: a grid intersection (it.v = [r, c])
//   cell: one cell (it.cells = [i])                              outside: a clue outside the grid (it.o = [r, c], it.d)
//   global: a rule for the whole grid, nothing drawn
import { cellsFromOutside } from '../core/geometry.js';
import { S, MG, f } from '../render/geometry.js';
import { diamondSvg, pathD } from '../render/shapes.js';

export const KINDS = ['line', 'cage', 'edge', 'vertex', 'cell', 'outside', 'global'];

// how a tool of each kind is used
export const KIND_HELP = {
  line: 'Drag through cell centres to draw (diagonal steps are fine; drag back to undo a step). Click a line to select it, <kbd>Del</kbd> removes it. Right-click a cell deletes this tool\'s lines there.',
  cage: 'Drag to cage cells, then type the clue (two digits for 10+). Click a cage to select it: <kbd>Backspace</kbd> edits the clue, <kbd>Del</kbd> removes it.',
  edge: 'Click on the border between two cells to toggle. Right-click removes.',
  cell: 'Click or drag over cells to toggle the mark.',
  vertex: 'Click where four cells meet, then type the digits (up to four). <kbd>Backspace</kbd> removes the last one.',
  outside: 'Click a cell outside the grid, then type the clue.'
};

// The grid cells an object covers (for vertex and outside objects they are derived).
export function cellsOf(t, it, n) {
  if (!t) return it.cells || [];
  if (t.cellsOf) return t.cellsOf(it, n);
  if (t.kind === 'vertex') {
    const [r, c] = it.v;
    return [(r - 1) * n + c - 1, (r - 1) * n + c, r * n + c - 1, r * n + c];
  }
  if (t.kind === 'outside') return cellsFromOutside(it.o, t.diagonal ? (it.d || 0) : null, n);
  return it.cells || [];
}

// ---------- built-in lines: drawn from `look` ----------
// look: { width (of a cell), opacity, bulb (thermometer bulb), dots (slow thermo), ends: 'circles' | 'diamonds' }
export function lineSvg(t, it, g) {
  const L = t.look || {}, col = t.color, w = (L.width || .2) * S, pts = it.cells.map(g.ctr), d = pathD(pts);
  let s = '';
  if (L.bulb) s += `<circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="${.36 * S}" fill="${col}"/>`;
  s += `<path d="${d}" fill="none" stroke="${col}" stroke-opacity="${L.opacity || .9}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (L.dots) s += `<path d="${d}" fill="none" stroke="#fff" stroke-width="${.07 * S}" stroke-dasharray="0 ${.16 * S}" stroke-linecap="round"/>`;
  if (L.ends === 'circles') for (const p of [pts[0], pts[pts.length - 1]]) s += `<circle cx="${p[0]}" cy="${p[1]}" r="${.38 * S}" fill="#fff" stroke="${col}" stroke-width="3"/>`;
  if (L.ends === 'diamonds') for (const p of [pts[0], pts[pts.length - 1]]) s += diamondSvg(p[0], p[1], .4 * S, col);
  return s;
}
export function lineIcon(t) {
  const L = t.look || {}, col = t.color || '#444', w = Math.max(2, (L.width || .2) * 14);
  let b = `<path d="M5 18L11 9L19 13" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (L.bulb) b = `<circle cx="5" cy="18" r="4" fill="${col}"/>` + b;
  if (L.ends === 'circles') b += `<circle cx="5" cy="18" r="3.5" fill="#fff" stroke="${col}" stroke-width="1.6"/><circle cx="19" cy="13" r="3.5" fill="#fff" stroke="${col}" stroke-width="1.6"/>`;
  return b;
}
export function lineSCL(t, it, b) {
  const L = t.look || {}, col = t.color, w = (L.width || .2) * b.CELL, pts = it.cells.map(b.ctr);
  if (L.bulb) b.disc(b.out.underlays, pts[0], .72, b.hexA(col));
  b.line(pts, b.hexA(col, L.opacity || .9), w);
  if (L.dots) b.line(pts, '#ffffffff', .07 * b.CELL, { 'stroke-dasharray': `0 ${b.r3(.16 * b.CELL)}` });
  if (L.ends === 'circles') for (const p of [pts[0], pts[pts.length - 1]]) b.disc(b.out.overlays, p, .76, '#ffffffff', col, 3);
  if (L.ends === 'diamonds') for (const p of [pts[0], pts[pts.length - 1]]) b.square(b.out.overlays, p, .566, '#ffffffff', col, 3, { angle: 45 });
}

// ---------- selection highlight ----------
export function highlightSvg(t, it, g) {
  const k = t.kind, O = '#ff7a00';
  if (k === 'line') { const pts = it.cells.map(g.ctr); return `<path d="M${pts.map(p => p.join(' ')).join('L')}" fill="none" stroke="${O}" stroke-width="3" stroke-dasharray="6 4" stroke-linecap="round"/>`; }
  if (k === 'cage' || k === 'cell') return `<path d="${g.cagePath(cellsOf(t, it, g.n), .03 * S)}" fill="none" stroke="${O}" stroke-width="3"/>`;
  if (k === 'edge') { const [a, b] = it.cells.map(g.ctr); return `<circle cx="${(a[0] + b[0]) / 2}" cy="${(a[1] + b[1]) / 2}" r="${.22 * S}" fill="none" stroke="${O}" stroke-width="3"/>`; }
  if (k === 'vertex') return `<circle cx="${MG + it.v[1] * S}" cy="${MG + it.v[0] * S}" r="${.3 * S}" fill="none" stroke="${O}" stroke-width="3"/>`;
  const [x, y] = g.outCtr(it.o[0], it.o[1]);
  return `<rect x="${x - S / 2 + 3}" y="${y - S / 2 + 3}" width="${S - 6}" height="${S - 6}" rx="6" fill="none" stroke="${O}" stroke-width="3"/>` +
    `<path d="${g.cagePath(cellsOf(t, it, g.n), .03 * S)}" fill="none" stroke="${O}" stroke-width="2" stroke-dasharray="4 4"/>`;
}

// ---------- hit-testing for the Select object tool ----------
// p: { gx, gy (in cells from the grid's corner), r, c, i, inside }. Returns where the object stacks when it is
// under the pointer, topmost first: 0 dots, quadruples and outside clues, 1 lines, 2 cages, 3 shading and marks; -1: missed.
function distToPath(p, cells, n) {
  const pts = cells.map(i => [i % n + .5, Math.floor(i / n) + .5]);
  if (pts.length === 1) return Math.hypot(p.gx - pts[0][0], p.gy - pts[0][1]);
  let best = Infinity;
  for (let k = 1; k < pts.length; k++) {
    const [ax, ay] = pts[k - 1], [bx, by] = pts[k], dx = bx - ax, dy = by - ay;
    const q = Math.max(0, Math.min(1, ((p.gx - ax) * dx + (p.gy - ay) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(p.gx - ax - q * dx, p.gy - ay - q * dy));
  }
  return best;
}
export function hitLayer(t, it, p, n, setting) {
  const k = t.kind;
  if (k === 'vertex') return Math.abs(p.gy - it.v[0]) < .3 && Math.abs(p.gx - it.v[1]) < .3 ? 0 : -1;
  if (k === 'edge') {
    const [a, b] = it.cells, r1 = Math.floor(a / n), c1 = a % n, r2 = Math.floor(b / n), c2 = b % n;
    return Math.hypot(p.gy - (r1 + r2 + 1) / 2, p.gx - (c1 + c2 + 1) / 2) < .22 ? 0 : -1;
  }
  if (k === 'outside') return it.o[0] === p.r && it.o[1] === p.c ? 0 : -1;
  if (!p.inside) return -1;
  if (k === 'line') return distToPath(p, it.cells, n) < .32 ? 1 : -1;
  if (t.fog && !setting) return -1;
  if (k === 'cage' && !t.shading) return cellsOf(t, it, n).includes(p.i) ? 2 : -1;
  return it.cells.includes(p.i) ? 3 : -1;
}

// the drawing pass an object goes in: under the grid lines, lines, cages, marks on edges / corners / outside, on top
export function layerOf(t) {
  if (t.layer) return t.layer;
  return t.kind === 'cell' ? 'under' : t.kind === 'line' ? 'line' : t.kind === 'cage' ? 'cage' : 'mark';
}
