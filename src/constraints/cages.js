// Cages and regions.
import { sumDistinct } from './helpers.js';
import { shiftedCopies } from '../core/geometry.js';
import { S } from '../render/geometry.js';
import { clueLabel } from '../render/shapes.js';

const ALL = [];
export default ALL;
const cage = d => ALL.push(Object.assign({ kind: 'cage', group: 'Cages' }, d));

cage({
  id: 'killer', label: 'Killer cage', valued: true, color: '#222',
  rule: 'Digits in a killer cage don\'t repeat and sum to the small clue in the cage\'s corner, if given.',
  build(it, X) {
    X.alldiff(it.cells);
    if (it.value) X.generic(it.cells, sumDistinct(it.value, X.D));
  },
  draw(it, g) {
    let s = `<path d="${g.cagePath(it.cells, .07 * S)}" fill="none" stroke="#222" stroke-width="1.4" stroke-dasharray="5 3.5"/>`;
    if (it.value != null && it.value !== '') s += clueLabel(g, Math.min(...it.cells), String(it.value));
    return s;
  },
  icon: '<rect x="4" y="4" width="16" height="16" fill="none" stroke="#222" stroke-width="1.3" stroke-dasharray="3 2"/><text x="6" y="11" font-size="7" font-weight="700" fill="#222">15</text>',
  toSCL(it, b) {
    const c = { cells: it.cells.map(b.rc), unique: true };
    if (b.has(it.value)) { c.value = String(it.value); if (Number.isInteger(+it.value)) c.sum = +it.value; }
    b.out.cages.push(c);
  }
});
cage({
  id: 'extraregion', label: 'Extra region', color: '#8fb4ff', layer: 'under', shading: true,
  rule: 'Digits may not repeat within a blue-shaded extra region.',
  build(it, X) { X.alldiff(it.cells); },
  draw(it, g) { let s = ''; for (const c of it.cells) { const [x, y] = g.tl(c); s += `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="#8fb4ff" fill-opacity=".3"/>`; } return s; },
  icon: '<rect x="3" y="3" width="18" height="18" fill="#8fb4ff" fill-opacity=".45"/>',
  toSCL(it, b) {
    b.fillCells(it.cells, '#8fb4ff', .3);
    b.out.cages.push({ cells: it.cells.map(b.rc), unique: true, style: 'hidden' });
  }
});
// The clue read aloud describes the whole cage: 1522 = "one 5 and two 2s". values: [count, digit, count, digit, …]
cage({
  id: 'lookandsay', label: 'Look-and-say cage', valued: true, digitClue: 18, color: '#8a4fbf',
  help: 'Drag to cage cells, then type the clue, e.g. <kbd>1</kbd><kbd>5</kbd><kbd>2</kbd><kbd>2</kbd> for one 5 and two 2s. <kbd>Backspace</kbd> removes the last digit, <kbd>Del</kbd> the cage.',
  rule: 'Read the clue of a purple look-and-say cage aloud: it lists everything in the cage. E.g. 1522 means the cage holds one 5 and two 2s, and nothing else.',
  build(it, X) {
    const v = it.values || [];
    if (!v.length || v.length % 2) return;
    const need = new Array(10).fill(0);
    for (let k = 0; k < v.length; k += 2) need[v[k + 1]] += v[k];
    const total = need.reduce((a, b) => a + b, 0), L = it.cells.length;
    X.generic(it.cells, vals => {
      if (total !== L) return false;
      const have = new Array(10).fill(0);
      for (const x of vals) if (x && ++have[x] > need[x]) return false;
      return true;
    });
  },
  draw(it, g) {
    const col = this.color;
    let s = `<path d="${g.cagePath(it.cells, .07 * S)}" fill="none" stroke="${col}" stroke-width="1.6" stroke-dasharray="1.5 3" stroke-linecap="round"/>`;
    if ((it.values || []).length) s += clueLabel(g, Math.min(...it.cells), it.values.join(''), col);
    return s;
  },
  icon: '<rect x="4" y="4" width="16" height="16" fill="none" stroke="#8a4fbf" stroke-width="1.5" stroke-dasharray="1 2.4" stroke-linecap="round"/><text x="6" y="11" font-size="6.5" font-weight="700" fill="#8a4fbf">1522</text>',
  panelNote: it => (it.values || []).length % 2 ? '<p class="bad" style="margin-top:6px">The clue needs an even number of digits: a count, then a digit.</p>' : '',
  toSCL(it, b) {
    b.out.cages.push(Object.assign({ cells: it.cells.map(b.rc), outlineC: this.color, fontC: this.color }, (it.values || []).length ? { value: it.values.join('') } : {}));
  }
});

// A clone's copies: the cells of the original shifted by each offset [dr, dc] (null if a copy leaves the grid).
export const cloneCopies = (it, n) => shiftedCopies(it.cells, it.copies, n);
const cloneParts = (it, n) => [it.cells].concat(cloneCopies(it, n).map(cp => cp.filter(c => c !== null)));
// A copy of the original's digits, in the same arrangement, at each offset in it.copies.
cage({
  id: 'clone', label: 'Clone', color: '#d9a441', copies: true,
  help: 'Drag to mark the original area. Then, with it selected, click an empty cell to put a copy there: the clicked cell becomes the copy of the original\'s top-left cell. Right-click a copy to remove it, the original to remove the whole clone.',
  rule: 'Shaded areas of the same colour are clones: they contain the same digits in the same arrangement.',
  cellsOf: (it, n) => it.cells.concat(...cloneCopies(it, n).map(cp => cp.filter(c => c !== null))),
  init(it) { it.copies = []; },
  // copies: offsets [dr, dc] that keep the whole area inside the grid, each once
  clean(it, out, n, int) {
    const seen = new Set();
    out.copies = (Array.isArray(it.copies) ? it.copies : []).filter(o => Array.isArray(o) && o.length === 2).map(o => o.map(int))
      .filter(([dr, dc]) => dr !== null && dc !== null && (dr || dc) && !seen.has(dr + ',' + dc) && seen.add(dr + ',' + dc))
      .filter(o => shiftedCopies(out.cells, [o], n)[0].every(c => c !== null)).slice(0, 12);
  },
  build(it, X) {
    for (const cp of cloneCopies(it, X.n)) it.cells.forEach((c, k) => { if (cp[k] !== null) X.rel(c, cp[k], (a, b) => a === b); });
  },
  // the original and each copy tinted, each part outlined
  draw(it, g) {
    const col = this.color;
    let s = '';
    cloneParts(it, g.n).forEach((cells, k) => {
      for (const c of cells) { const [x, y] = g.tl(c); s += `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="${col}" fill-opacity="${k ? .22 : .32}"/>`; }
      s += `<path d="${g.cagePath(cells, .05 * S)}" fill="none" stroke="${col}" stroke-width="2"${k ? ' stroke-dasharray="6 3"' : ''}/>`;
    });
    return s;
  },
  icon: '<rect x="2.5" y="2.5" width="9" height="9" fill="#d9a441" fill-opacity=".45" stroke="#d9a441" stroke-width="1.4"/><rect x="12.5" y="12.5" width="9" height="9" fill="#d9a441" fill-opacity=".3" stroke="#d9a441" stroke-width="1.4" stroke-dasharray="2.5 1.5"/>',
  panelNote: it => `<p class="muted" style="margin-top:6px">${it.copies.length ? `${it.copies.length} cop${it.copies.length > 1 ? 'ies' : 'y'}. ` : 'No copies yet. '}` +
    'With the Clone tool, click an empty cell to add a copy there (it becomes the copy of the top-left cell); right-click a copy to remove it.</p>',
  toSCL(it, b) {
    cloneParts(it, b.N).forEach((cells, j) => {
      b.fillCells(cells, this.color, j ? .22 : .32);
      for (const sg of b.outline(cells, .05)) b.line(sg, this.color, 2, Object.assign({ 'stroke-linecap': 'square' }, j ? { 'stroke-dasharray': '6 3' } : {}));
    });
  }
});
