// Clues outside the grid. They read the row or column they face, from the clue's side; a `diagonal` clue
// carries a direction (it.d) and reads that diagonal instead.
import { cellsOf } from './kinds.js';
import { sumRepeats } from './helpers.js';
import { outsideClueSvg, outsideClueSCL } from './custom/look.js';

const BASE_ICON = '<rect x="9" y="9" width="12" height="12" fill="none" stroke="#bbb"/>';

const ALL = [];
export default ALL;
const clue = d => ALL.push(Object.assign({
  kind: 'outside', group: 'Outside clues', valued: true,
  draw(it, g) { return outsideClueSvg(it, g, { frame: this.frame, diagonal: this.diagonal }); },
  toSCL(it, b) { outsideClueSCL(it, b, { frame: this.frame, diagonal: this.diagonal }); }
}, d, { icon: BASE_ICON + d.icon }));

clue({
  id: 'littlekiller', label: 'Little killer', diagonal: true, zeroClue: true,
  rule: 'A clue outside the grid gives the sum of the digits along the diagonal its arrow points along. Digits may repeat.',
  build(it, X) { if (it.value != null) X.generic(cellsOf(this, it, X.n), sumRepeats(it.value, X.D)); },
  icon: '<text x="6" y="10" font-size="8" font-weight="700" text-anchor="middle">9</text><path d="M7 7l5 5M12 12h-3.5M12 12V8.5" stroke="#222" stroke-width="1.4" fill="none"/>'
});
clue({
  id: 'sandwich', label: 'Sandwich', zeroClue: true,
  rule: 'A clue outside the grid gives the sum of the digits sandwiched between the lowest and highest digit in that row or column.',
  // in the rules text the digits are named for the grid
  ruleText: (r, p) => r.replace('lowest and highest digit', `1 and the ${p.digits}`),
  build(it, X) {
    if (it.value == null) return;
    const S = it.value, D = X.D;
    X.generic(cellsOf(this, it, X.n), vals => {
      const p1 = vals.indexOf(1), p2 = vals.indexOf(D);
      if (p1 < 0 || p2 < 0) return vals.indexOf(0) >= 0;
      const lo = Math.min(p1, p2), hi = Math.max(p1, p2);
      let s = 0, u = 0;
      for (let i = lo + 1; i < hi; i++) { if (vals[i]) s += vals[i]; else u++; }
      return u ? (s + 2 * u <= S && s + (D - 1) * u >= S) : s === S;
    });
  },
  icon: '<text x="5" y="18" font-size="9" font-weight="700" text-anchor="middle">7</text>'
});
clue({
  id: 'skyscraper', label: 'Skyscraper', frame: 'square',
  rule: 'A boxed clue outside the grid gives how many digits can be seen from that side, where larger digits hide smaller ones behind them.',
  build(it, X) {
    if (it.value == null) return;
    const V = it.value, D = X.D;
    X.generic(cellsOf(this, it, X.n), vals => {
      let mx = 0, cnt = 0, i = 0;
      for (; i < vals.length; i++) { const v = vals[i]; if (!v) break; if (v > mx) { mx = v; cnt++; } }
      if (i === vals.length || mx === D) return cnt === V;
      return cnt <= V;
    });
  },
  icon: '<rect x="1" y="11" width="8" height="8" rx="1.5" fill="none" stroke="#222"/><text x="5" y="17.5" font-size="7" font-weight="700" text-anchor="middle">3</text>'
});
clue({
  id: 'xsum', label: 'X-sum', frame: 'circle',
  rule: 'A circled clue outside the grid gives the sum of the first X digits from that side, where X is the first digit.',
  build(it, X) {
    if (it.value == null) return;
    const S = it.value, D = X.D;
    X.generic(cellsOf(this, it, X.n), vals => {
      const x = vals[0];
      if (!x) return true;
      if (x > vals.length) return false;
      let s = 0, u = 0;
      for (let i = 0; i < x; i++) { if (vals[i]) s += vals[i]; else u++; }
      return u ? (s + u <= S && s + u * D >= S) : s === S;
    });
  },
  icon: '<circle cx="5" cy="15" r="4.2" fill="none" stroke="#222"/><text x="5" y="17.5" font-size="7" font-weight="700" text-anchor="middle">8</text>'
});
clue({
  id: 'numroom', label: 'Numbered room', frame: 'dashed',
  rule: 'A clue N outside the grid with a dashed frame is a numbered room: if the first digit from that side is X, the X-th digit from that side is N.',
  build(it, X) {
    const N = it.value;
    if (N == null) return;
    const cells = cellsOf(this, it, X.n), L = cells.length;
    X.unary(cells[0], v => v <= L && (v !== 1 || N === 1));
    for (let k = 1; k < L; k++) X.rel(cells[0], cells[k], (a, b) => a !== k + 1 || b === N);
  },
  icon: '<rect x="1" y="11" width="8" height="8" rx="1.5" fill="none" stroke="#222" stroke-dasharray="2 1.4"/><text x="5" y="17.5" font-size="7" font-weight="700" text-anchor="middle">6</text>'
});
