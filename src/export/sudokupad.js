// SudokuPad links: the puzzle in SudokuPad's SCL format, compressed into the link.
// SCL places everything in cell units as [row, col]; the centre of r1c1 is [0.5, 0.5]. Each constraint type
// draws itself with the helpers below (its descriptor's toSCL); the grid type draws the regions.
import { lzBase64 } from './lz.js';
import { gridTypeOf } from '../core/grid-types.js';
import { rulesOf } from '../core/rules.js';
import { ruleLines } from '../core/richtext.js';
import { isSudokuPadUrl } from '../core/puzzle.js';

export { isSudokuPadUrl };
const CELL = 64;   // SudokuPad sizes lines, borders and fonts in pixels of a 64-pixel cell, as this app does
// Under- and overlays with an opaque colour are drawn half transparent by SudokuPad, so colours carry an alpha byte.
const hexA = (col, a = 1) => {
  let h = String(col).replace('#', '');
  if (h.length === 3) h = h.replace(/./g, ch => ch + ch);
  return '#' + h.slice(0, 6) + Math.round(a * 255).toString(16).padStart(2, '0');
};
const r3 = v => Math.round(v * 1000) / 1000;
const pt = (r, c) => [r3(r), r3(c)];

// The drawing helpers a constraint's toSCL(it, b) gets.
function builder(N) {
  const out = { cellSize: 50, cells: [], regions: [], cages: [], lines: [], arrows: [], underlays: [], overlays: [] };
  const rc = i => [Math.floor(i / N), i % N];
  const b = {
    N, CELL, out, rc, pt, hexA, r3,
    ctr: i => { const [r, c] = rc(i); return pt(r + .5, c + .5); },
    cname: i => { const [r, c] = rc(i); return `r${r + 1}c${c + 1}`; },
    has: v => v != null && v !== '',
    line: (wayPoints, color, thickness, extra) => out.lines.push(Object.assign({ wayPoints, color, thickness: r3(thickness) }, extra)),
    disc: (where, center, d, fill, border, bw, extra) => where.push(Object.assign({ center, width: d, height: d, rounded: true, backgroundColor: fill },
      border ? { borderColor: border, borderSize: bw } : {}, extra)),
    square: (where, center, s, fill, border, bw, extra) => where.push(Object.assign({ center, width: s, height: s, rounded: false, backgroundColor: fill },
      border ? { borderColor: border, borderSize: bw } : {}, extra)),
    // SudokuPad adds 4 to an overlay's font size
    text: (center, s, px, color, extra) => out.overlays.push(Object.assign({ center, width: .3, height: .3, backgroundColor: 'none', text: String(s), fontSize: Math.round(px) - 4, color: color || '#1a1a1a' }, extra)),
    // a clue in the top-left corner of a cell, as on killer cages
    label: (cell, s, color) => out.cages.push(Object.assign({ cells: [rc(cell)], value: String(s), style: 'hidden' }, color ? { fontC: color } : {})),
    fillCells: (cells, col, a) => { for (const c of cells) b.square(out.underlays, b.ctr(c), 1, hexA(col, a)); },
    // the point R (in cells) from `from` toward `toward`
    arrowFrom: (from, toward, R) => {
      const L = Math.hypot(toward[0] - from[0], toward[1] - from[1]);
      return pt(from[0] + (toward[0] - from[0]) / L * R, from[1] + (toward[1] - from[1]) / L * R);
    },
    // a cage outline as line segments, inset by m (cells), traced like the grid's own drawing
    outline(cells, m) {
      const set = new Set(cells), segs = [];
      const in_ = (r, c) => r >= 0 && c >= 0 && r < N && c < N && set.has(r * N + c);
      for (const i of cells) {
        const [r, c] = rc(i), hs = (dr, dc) => in_(r + dr, c + dc), x0 = c, y0 = r, x1 = c + 1, y1 = r + 1;
        if (!hs(-1, 0)) segs.push([pt(y0 + m, !hs(0, -1) ? x0 + m : hs(-1, -1) ? x0 - m : x0), pt(y0 + m, !hs(0, 1) ? x1 - m : hs(-1, 1) ? x1 + m : x1)]);
        if (!hs(1, 0)) segs.push([pt(y1 - m, !hs(0, -1) ? x0 + m : hs(1, -1) ? x0 - m : x0), pt(y1 - m, !hs(0, 1) ? x1 - m : hs(1, 1) ? x1 + m : x1)]);
        if (!hs(0, -1)) segs.push([pt(!hs(-1, 0) ? y0 + m : hs(-1, -1) ? y0 - m : y0, x0 + m), pt(!hs(1, 0) ? y1 - m : hs(1, -1) ? y1 + m : y1, x0 + m)]);
        if (!hs(0, 1)) segs.push([pt(!hs(-1, 0) ? y0 + m : hs(-1, 1) ? y0 - m : y0, x1 - m), pt(!hs(1, 0) ? y1 - m : hs(1, 1) ? y1 + m : y1, x1 - m)]);
      }
      return segs;
    }
  };
  return b;
}

// The puzzle in SCL. opts.solution: the unique solution, if known (SudokuPad then checks the answer).
export function toSCL(P, reg, opts = {}) {
  const N = P.size, b = builder(N), out = b.out, G = P.global || {};
  const meta = (k, v) => { if (v) out.cages.push({ value: k + ': ' + v }); };
  for (let r = 0; r < N; r++) out.cells.push(Array.from({ length: N }, (_, c) => P.givens[r * N + c] ? { value: P.givens[r * N + c] } : {}));
  gridTypeOf(P).toSCL(P, b);
  // metadata: title, author, one entry per line of the rules (blank lines too), the messages SudokuPad shows when
  // the grid is full (right or wrong), and the solution
  meta('title', P.title);
  meta('author', P.author);
  for (const line of ruleLines(rulesOf(P, reg))) meta('rules', line);
  meta('msgcorrect', (P.msgCorrect || '').trim());
  meta('msgincorrect', (P.msgIncorrect || '').trim());
  if (opts.solution) meta('solution', opts.solution.join(''));
  // global rules: drawn (diagonals), or named where SudokuPad knows them; the others are in the rules text
  const on = reg.types().filter(t => t.kind === 'global' && !t.custom && G[t.id]);
  for (const t of on) if (t.toSCL) t.toSCL(P, b);
  const glob = on.filter(t => t.sudokuPad).map(t => t.sudokuPad);
  if (glob.length) out.global = glob;
  for (const it of P.items) {
    const t = reg.get(it.type);
    if (t && !t.fog && t.toSCL) t.toSCL(it, b);
  }
  // whole-puzzle parts (fog)
  for (const t of reg.types()) if (t.toSCLPuzzle && P.items.some(it => it.type === t.id)) t.toSCLPuzzle(P, b);
  for (const key of ['lines', 'arrows', 'underlays', 'overlays']) if (!out[key].length) delete out[key];
  return out;
}
// the puzzle id SudokuPad uses ('scl' + compressed puzzle), and the link that opens it
export const sudokuPadId = (P, reg, opts) => 'scl' + lzBase64(JSON.stringify(toSCL(P, reg, opts)));
export const sudokuPadUrl = (P, reg, opts) => 'https://sudokupad.app/?puzzleid=' + encodeURIComponent(sudokuPadId(P, reg, opts));

// A fingerprint of the puzzle, to tell whether a short link was made for the puzzle as it is now.
export function puzzleSig(P) {
  const str = JSON.stringify(Object.assign({}, P, { spLink: undefined, difficulty: undefined }));
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
// (the difficulty is left out: it isn't part of the SudokuPad puzzle)
// whether the puzzle's short link opens the puzzle as it is now: 'ok', 'stale' or 'none'
export const shortLinkState = P => !P.spLink ? 'none' : P.spLink.sig === puzzleSig(P) ? 'ok' : 'stale';
