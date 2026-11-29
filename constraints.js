/* Ace Sudoku Setter engine — puzzle model, constraint library and solver.
 * Shared by the page (app.js) and the background solver (worker.js).
 * Candidates are bitmasks: bit v set  <=>  digit v still possible (v = 1..9).
 */
(function (root) {
  'use strict';
  const SV = {};

  // ---------- bit tables ----------
  const POP = new Uint8Array(1024), DIG = new Array(1024);
  for (let m = 0; m < 1024; m++) {
    const d = [];
    for (let v = 1; v <= 9; v++) if (m & (1 << v)) d.push(v);
    DIG[m] = d; POP[m] = d.length;
  }
  SV.POP = POP; SV.DIG = DIG;
  const popcount = x => { let c = 0; while (x) { c += x & 1; x >>= 1; } return c; };
  SV.popcount = popcount;
  SV.binary = v => v.toString(2).padStart(4, '0');

  // ---------- geometry ----------
  SV.BOX = { 4: [2, 2], 6: [2, 3], 8: [2, 4], 9: [3, 3] };
  SV.defaultRegions = function (n) {
    const b = SV.BOX[n], out = new Array(n * n).fill(-1);
    if (!b) return out;
    const [bh, bw] = b, perRow = n / bw;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++)
      out[r * n + c] = Math.floor(r / bh) * perRow + Math.floor(c / bw);
    return out;
  };
  SV.newPuzzle = function (n, squish) {
    if (squish) n = 7;
    n = n || 9;
    return {
      v: 1, title: '', author: '', rules: '',
      size: n, digits: squish ? 9 : n, squish: !!squish,
      regions: squish ? new Array(49).fill(-1) : SV.defaultRegions(n),
      givens: new Array(n * n).fill(0),
      global: {}, items: []
    };
  };
  SV.SQUISH_OFFSETS = [0, 2, 4];
  SV.squishBoxes = function () {
    const boxes = [];
    for (const br of SV.SQUISH_OFFSETS) for (const bc of SV.SQUISH_OFFSETS) {
      const b = [];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) b.push((br + r) * 7 + bc + c);
      boxes.push(b);
    }
    return boxes;
  };
  SV.cellName = (i, n) => 'r' + (Math.floor(i / n) + 1) + 'c' + (i % n + 1);

  // Cells covered by an item (for vertex / outside items they are derived).
  SV.cellsOf = function (it, n) {
    const T = SV.TYPES[it.type];
    if (!T) return it.cells || [];
    if (T.kind === 'vertex') {
      const [r, c] = it.v;
      return [(r - 1) * n + c - 1, (r - 1) * n + c, r * n + c - 1, r * n + c];
    }
    if (T.kind === 'outside') {
      let [r, c] = it.o; const out = [];
      const inside = (r, c) => r >= 0 && c >= 0 && r < n && c < n;
      if (it.type === 'littlekiller') {
        const [dr, dc] = it.d;
        r += dr; c += dc;
        while (inside(r, c)) { out.push(r * n + c); r += dr; c += dc; }
        return out;
      }
      if (r < 0) for (let k = 0; k < n; k++) out.push(k * n + c);
      else if (r >= n) for (let k = n - 1; k >= 0; k--) out.push(k * n + c);
      else if (c < 0) for (let k = 0; k < n; k++) out.push(r * n + k);
      else for (let k = n - 1; k >= 0; k--) out.push(r * n + k);
      return out;
    }
    return it.cells || [];
  };

  // ---------- constraint library ----------
  const T = SV.TYPES = {};
  function def(id, o) { o.id = id; T[id] = o; }

  function distinctKnown(vals) {
    let seen = 0;
    for (const v of vals) if (v) { if (seen & (1 << v)) return false; seen |= 1 << v; }
    return true;
  }
  const sumRepeats = (S, D) => vals => {
    let s = 0, u = 0;
    for (const v of vals) { if (v) s += v; else u++; }
    return u ? (s + u <= S && s + u * D >= S) : s === S;
  };
  const sumDistinct = (S, D) => vals => {
    if (!distinctKnown(vals)) return false;
    let s = 0, u = 0;
    for (const v of vals) { if (v) s += v; else u++; }
    if (!u) return s === S;
    return s + u * (u + 1) / 2 <= S && s + u * D - u * (u - 1) / 2 >= S;
  };
  function pairsAlong(cells, dist, X, fn) {
    for (let i = 0; i + dist < cells.length; i++) X.rel(cells[i], cells[i + dist], fn);
    if (dist === 1) X.chain(cells, fn);
  }

  // Lines
  def('thermo', {
    label: 'Thermometer', kind: 'line', group: 'Lines', color: '#c4c4c4',
    rule: 'Digits along a thermometer strictly increase from the bulb end.',
    build(it, X) { pairsAlong(it.cells, 1, X, (a, b) => a < b); }
  });
  def('slowthermo', {
    label: 'Slow thermo', kind: 'line', group: 'Lines', color: '#c4c4c4',
    rule: 'Digits along a slow thermometer (dotted) increase or stay the same from the bulb end.',
    build(it, X) { pairsAlong(it.cells, 1, X, (a, b) => a <= b); }
  });
  def('arrow', {
    label: 'Arrow', kind: 'line', group: 'Lines', color: '#9a9a9a',
    rule: 'Digits along an arrow sum to the digit in its circle. Digits may repeat on an arrow if allowed by other rules.',
    build(it, X) {
      const D = X.D;
      X.generic(it.cells, vals => {
        const b = vals[0]; let s = 0, u = 0;
        for (let i = 1; i < vals.length; i++) { const v = vals[i]; if (v) s += v; else u++; }
        if (b) return u ? (s + u <= b && s + u * D >= b) : s === b;
        return s + u <= D;
      });
    }
  });
  def('renban', {
    label: 'Renban', kind: 'line', group: 'Lines', color: '#d68cf0',
    rule: 'Purple renban lines contain a set of non-repeating consecutive digits, in any order.',
    build(it, X) {
      const L = it.cells.length;
      X.alldiff(it.cells);
      X.generic(it.cells, vals => {
        let mn = 99, mx = 0;
        for (const v of vals) if (v) { if (v < mn) mn = v; if (v > mx) mx = v; }
        return !mx || mx - mn <= L - 1;
      });
    }
  });
  def('nabner', {
    label: 'Nabner', kind: 'line', group: 'Lines', color: '#f2c94c',
    rule: 'Yellow nabner lines contain non-repeating digits, no two of which are consecutive.',
    build(it, X) {
      const c = it.cells;
      for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) X.rel(c[i], c[j], (a, b) => Math.abs(a - b) > 1);
    }
  });
  def('gwhisper', {
    label: 'German whispers', kind: 'line', group: 'Lines', color: '#5ec23c',
    rule: 'Adjacent digits on a green German whispers line differ by at least 5.',
    build(it, X) { pairsAlong(it.cells, 1, X, (a, b) => Math.abs(a - b) >= 5); }
  });
  def('dwhisper', {
    label: 'Dutch whispers', kind: 'line', group: 'Lines', color: '#f28c28',
    rule: 'Adjacent digits on an orange Dutch whispers line differ by at least 4.',
    build(it, X) { pairsAlong(it.cells, 1, X, (a, b) => Math.abs(a - b) >= 4); }
  });
  def('palindrome', {
    label: 'Palindrome', kind: 'line', group: 'Lines', color: '#a4a4a4',
    rule: 'Grey palindrome lines read the same in both directions.',
    build(it, X) {
      const c = it.cells, L = c.length;
      for (let i = 0; i < L - 1 - i; i++) X.rel(c[i], c[L - 1 - i], (a, b) => a === b);
    }
  });
  def('zipper', {
    label: 'Zipper', kind: 'line', group: 'Lines', color: '#b8a3ea',
    rule: 'On a lavender zipper line, digits the same distance from the centre sum to the same total. On an odd-length line, that total is the centre digit.',
    build(it, X) {
      const L = it.cells.length, D = X.D, odd = L % 2 === 1, mid = (L - 1) >> 1;
      X.generic(it.cells, vals => {
        let t = odd ? (vals[mid] || 0) : 0;
        for (let i = 0; i < L - 1 - i; i++) {
          const a = vals[i], b = vals[L - 1 - i];
          if (a && b) { if (!t) t = a + b; else if (a + b !== t) return false; }
        }
        if (t) {
          if (odd && t > D) return false;
          for (let i = 0; i < L - 1 - i; i++) {
            const a = vals[i], b = vals[L - 1 - i], k = a || b;
            if ((a && !b) || (b && !a)) { if (k >= t || t - k > D) return false; }
          }
        }
        return true;
      });
    }
  });
  def('between', {
    label: 'Between line', kind: 'line', group: 'Lines', color: '#7cc2ef',
    rule: 'Digits on a between line lie strictly between the digits in the two circles at its ends.',
    build(it, X) {
      const L = it.cells.length;
      if (L < 3) return;
      X.generic(it.cells, vals => {
        const a = vals[0], b = vals[L - 1];
        let mn = 99, mx = 0;
        for (let i = 1; i < L - 1; i++) { const v = vals[i]; if (v) { if (v < mn) mn = v; if (v > mx) mx = v; } }
        if (a && b) {
          const lo = Math.min(a, b), hi = Math.max(a, b);
          if (hi - lo < 2) return false;
          return !mx || (mn > lo && mx < hi);
        }
        const e = a || b;
        if (e && mx) return e < mn || e > mx;
        return true;
      });
    }
  });
  def('regionsum', {
    label: 'Region sum line', kind: 'line', group: 'Lines', color: '#4b8fe2',
    rule: 'On a blue region sum line, the digits in each box the line passes through have the same sum.',
    build(it, X) {
      const segs = []; let cur = null, last = null;
      it.cells.forEach((cell, k) => {
        const reg = X.regionOf(cell);
        if (cur === null || reg !== last) { cur = []; segs.push(cur); last = reg; }
        cur.push(k);
      });
      if (segs.length < 2) return;
      const D = X.D;
      X.generic(it.cells, vals => {
        let t = 0;
        for (const s of segs) {
          let sum = 0, u = 0;
          for (const k of s) { if (vals[k]) sum += vals[k]; else u++; }
          if (!u) { if (!t) t = sum; else if (sum !== t) return false; }
        }
        if (t) for (const s of segs) {
          let sum = 0, u = 0;
          for (const k of s) { if (vals[k]) sum += vals[k]; else u++; }
          if (u && (sum + u > t || sum + u * D < t)) return false;
        }
        return true;
      });
    }
  });
  def('entropic', {
    label: 'Entropic line', kind: 'line', group: 'Lines', color: '#f07a7a',
    rule: 'Any three consecutive cells on a salmon entropic line contain one low (1–3), one middle (4–6) and one high (7–9) digit.',
    build(it, X) {
      const g = Math.max(1, Math.floor(X.D / 3)), cat = v => Math.min(2, Math.floor((v - 1) / g));
      const fn = (a, b) => cat(a) !== cat(b);
      pairsAlong(it.cells, 1, X, fn); pairsAlong(it.cells, 2, X, fn);
    }
  });
  def('modular', {
    label: 'Modular line', kind: 'line', group: 'Lines', color: '#b3854f',
    rule: 'Any three consecutive cells on a brown modular line contain one digit from each of {1,4,7}, {2,5,8} and {3,6,9}.',
    build(it, X) {
      const fn = (a, b) => a % 3 !== b % 3;
      pairsAlong(it.cells, 1, X, fn); pairsAlong(it.cells, 2, X, fn);
    }
  });
  def('parity', {
    label: 'Parity line', kind: 'line', group: 'Lines', color: '#e05b9c',
    rule: 'Adjacent digits on a magenta parity line alternate between odd and even.',
    build(it, X) { pairsAlong(it.cells, 1, X, (a, b) => (a + b) % 2 === 1); }
  });

  // Custom binary constraints
  def('hamming', {
    label: 'Hamming line', kind: 'line', group: 'Binary', color: '#14a3a3',
    rule: 'Hamming lines (teal): write digits in binary, 1 = 0001 … 9 = 1001. Adjacent digits on a Hamming line differ in exactly one binary place, e.g. 5 (0101) and 7 (0111).',
    build(it, X) { pairsAlong(it.cells, 1, X, (a, b) => popcount(a ^ b) === 1); }
  });
  def('xor', {
    label: 'XOR cage', kind: 'cage', group: 'Binary', valued: true, color: '#777',
    rule: 'Grey XOR cages: digits don\'t repeat. Write the digits in binary and stack them: every column contains an even number of 1s, i.e. the bitwise XOR of the digits is 0. If the cage has a clue (⊕N), the XOR of its digits equals N instead.',
    build(it, X) {
      const t = it.value || 0;
      X.alldiff(it.cells);
      X.generic(it.cells, vals => {
        if (!distinctKnown(vals)) return false;
        let x = 0;
        for (const v of vals) { if (!v) return true; x ^= v; }
        return x === t;
      });
    }
  });

  // Cages / regions
  def('killer', {
    label: 'Killer cage', kind: 'cage', group: 'Cages', valued: true, color: '#222',
    rule: 'Digits in a killer cage don\'t repeat and sum to the small clue in the cage\'s corner, if given.',
    build(it, X) {
      X.alldiff(it.cells);
      if (it.value) X.generic(it.cells, sumDistinct(it.value, X.D));
    }
  });
  def('extraregion', {
    label: 'Extra region', kind: 'cage', group: 'Cages', color: '#8fb4ff',
    rule: 'Digits may not repeat within a blue-shaded extra region.',
    build(it, X) { X.alldiff(it.cells); }
  });

  // Dots between cells
  def('kropkiW', {
    label: 'White kropki', kind: 'edge', group: 'Dots', edgeGroup: 'kropki',
    rule: 'Digits separated by a white dot are consecutive.',
    build(it, X) { X.rel(it.cells[0], it.cells[1], (a, b) => Math.abs(a - b) === 1); }
  });
  def('kropkiB', {
    label: 'Black kropki', kind: 'edge', group: 'Dots', edgeGroup: 'kropki',
    rule: 'Digits separated by a black dot are in a 1:2 ratio.',
    build(it, X) { X.rel(it.cells[0], it.cells[1], (a, b) => a === 2 * b || b === 2 * a); }
  });
  def('xvX', {
    label: 'X (sum 10)', kind: 'edge', group: 'Dots', edgeGroup: 'xv',
    rule: 'Digits joined by an X sum to 10.',
    build(it, X) { X.rel(it.cells[0], it.cells[1], (a, b) => a + b === 10); }
  });
  def('xvV', {
    label: 'V (sum 5)', kind: 'edge', group: 'Dots', edgeGroup: 'xv',
    rule: 'Digits joined by a V sum to 5.',
    build(it, X) { X.rel(it.cells[0], it.cells[1], (a, b) => a + b === 5); }
  });
  def('quad', {
    label: 'Quadruple', kind: 'vertex', group: 'Dots', valued: true,
    rule: 'Digits in a circle at an intersection appear in at least one of the four surrounding cells (as many times as listed).',
    build(it, X) {
      const need = new Array(10).fill(0);
      for (const v of it.values || []) need[v]++;
      if (!(it.values || []).length) return;
      X.generic(SV.cellsOf(it, X.n), vals => {
        const have = new Array(10).fill(0); let u = 0;
        for (const v of vals) { if (v) have[v]++; else u++; }
        let miss = 0;
        for (let d = 1; d <= 9; d++) if (need[d] > have[d]) miss += need[d] - have[d];
        return miss <= u;
      });
    }
  });

  // Cell marks
  def('odd', {
    label: 'Odd', kind: 'cell', group: 'Cells', rule: 'Cells with grey circles contain odd digits.',
    build(it, X) { X.unary(it.cells[0], v => v % 2 === 1); }
  });
  def('even', {
    label: 'Even', kind: 'cell', group: 'Cells', rule: 'Cells with grey squares contain even digits.',
    build(it, X) { X.unary(it.cells[0], v => v % 2 === 0); }
  });
  def('min', {
    label: 'Minimum', kind: 'cell', group: 'Cells', rule: 'A blue minimum cell is smaller than all of its orthogonal neighbours.',
    build(it, X) { for (const nb of X.orth(it.cells[0])) X.rel(it.cells[0], nb, (a, b) => a < b); }
  });
  def('max', {
    label: 'Maximum', kind: 'cell', group: 'Cells', rule: 'A red maximum cell is larger than all of its orthogonal neighbours.',
    build(it, X) { for (const nb of X.orth(it.cells[0])) X.rel(it.cells[0], nb, (a, b) => a > b); }
  });

  // Outside clues
  def('littlekiller', {
    label: 'Little killer', kind: 'outside', group: 'Outside', valued: true,
    rule: 'A clue outside the grid gives the sum of the digits along the diagonal its arrow points along. Digits may repeat.',
    build(it, X) { if (it.value != null) X.generic(SV.cellsOf(it, X.n), sumRepeats(it.value, X.D)); }
  });
  def('sandwich', {
    label: 'Sandwich', kind: 'outside', group: 'Outside', valued: true,
    rule: 'A clue outside the grid gives the sum of the digits sandwiched between the lowest and highest digit in that row or column.',
    build(it, X) {
      if (it.value == null) return;
      const S = it.value, D = X.D;
      X.generic(SV.cellsOf(it, X.n), vals => {
        const p1 = vals.indexOf(1), p2 = vals.indexOf(D);
        if (p1 < 0 || p2 < 0) return vals.indexOf(0) >= 0;
        const lo = Math.min(p1, p2), hi = Math.max(p1, p2);
        let s = 0, u = 0;
        for (let i = lo + 1; i < hi; i++) { if (vals[i]) s += vals[i]; else u++; }
        return u ? (s + 2 * u <= S && s + (D - 1) * u >= S) : s === S;
      });
    }
  });
  def('skyscraper', {
    label: 'Skyscraper', kind: 'outside', group: 'Outside', valued: true,
    rule: 'A boxed clue outside the grid gives how many digits can be seen from that side, where larger digits hide smaller ones behind them.',
    build(it, X) {
      if (it.value == null) return;
      const V = it.value, D = X.D;
      X.generic(SV.cellsOf(it, X.n), vals => {
        let mx = 0, cnt = 0, i = 0;
        for (; i < vals.length; i++) { const v = vals[i]; if (!v) break; if (v > mx) { mx = v; cnt++; } }
        if (i === vals.length || mx === D) return cnt === V;
        return cnt <= V;
      });
    }
  });
  def('xsum', {
    label: 'X-sum', kind: 'outside', group: 'Outside', valued: true,
    rule: 'A circled clue outside the grid gives the sum of the first X digits from that side, where X is the first digit.',
    build(it, X) {
      if (it.value == null) return;
      const S = it.value, D = X.D;
      X.generic(SV.cellsOf(it, X.n), vals => {
        const x = vals[0];
        if (!x) return true;
        if (x > vals.length) return false;
        let s = 0, u = 0;
        for (let i = 0; i < x; i++) { if (vals[i]) s += vals[i]; else u++; }
        return u ? (s + u <= S && s + u * D >= S) : s === S;
      });
    }
  });

  SV.GLOBALS = [
    ['diag1', 'Diagonal ↘', 'Digits may not repeat on the ↘ diagonal.'],
    ['diag2', 'Diagonal ↗', 'Digits may not repeat on the ↗ diagonal.'],
    ['antiking', 'Anti-king', 'Cells a king\'s move apart cannot contain the same digit.'],
    ['antiknight', 'Anti-knight', 'Cells a knight\'s move apart cannot contain the same digit.'],
    ['nonconsec', 'Non-consecutive', 'Orthogonally adjacent cells cannot contain consecutive digits.'],
    ['disjoint', 'Disjoint groups', 'Cells in the same position within their boxes cannot contain the same digit.'],
    ['negW', 'Negative white dots', 'All possible white dots are given: neighbours with no dot are not consecutive.'],
    ['negB', 'Negative black dots', 'All possible black dots are given: neighbours with no dot are not in a 1:2 ratio.'],
    ['negX', 'Negative X', 'All possible X\'s are given: neighbours with no X or V do not sum to 10.'],
    ['negV', 'Negative V', 'All possible V\'s are given: neighbours with no X or V do not sum to 5.']
  ];

  // ---------- model ----------
  SV.buildModel = function (p) {
    const n = p.size, D = p.digits, N = n * n;
    const FULL = ((1 << (D + 1)) - 1) & ~1;
    const M = { n, D, N, FULL, cons: [], cellCons: [], unary: new Uint16Array(N).fill(FULL), unaries: [] };
    const inside = (r, c) => r >= 0 && c >= 0 && r < n && c < n;
    // every constraint remembers what made it (a house, a global rule or a drawn item), so steps can name it
    let SRC = null;
    const add = con => { con.src = SRC; M.cons.push(con); };
    const house = name => { SRC = { kind: 'house', name }; };
    const rowH = [], colH = [], boxH = [];
    for (let i = 0; i < N; i++) {
      rowH.push(Math.floor(i / n)); colH.push(i % n);
      const r = Math.floor(i / n), c = i % n;
      boxH.push(p.squish ? -1 : p.regions[i]);
    }
    const houseOf = [rowH, colH, boxH];
    const X = {
      n, D,
      alldiff(cells) { if (cells.length > 1) add({ k: 0, cells: cells.slice(), full: cells.length === D }); },
      rel(a, b, fn) {
        if (a === b) return;
        const fwd = new Uint16Array(10), rev = new Uint16Array(10);
        for (let x = 1; x <= D; x++) for (let y = 1; y <= D; y++) if (fn(x, y)) { fwd[x] |= 1 << y; rev[y] |= 1 << x; }
        add({ k: 1, cells: [a, b], fwd, rev });
      },
      generic(cells, test) { if (cells.length) add({ k: 2, cells: cells.slice(), test }); },
      // Runs of a line that stay inside one house: digits there are distinct, so check
      // "distinct + adjacent relation" together (much stronger than pair-by-pair).
      chain(cells, fn) {
        if (cells.length < 3) return;
        for (const H of houseOf) {
          let start = 0;
          for (let i = 1; i <= cells.length; i++) {
            if (i === cells.length || H[cells[i]] < 0 || H[cells[i]] !== H[cells[start]]) {
              if (H[cells[start]] >= 0 && i - start >= 3) {
                const run = cells.slice(start, i);
                add({ k: 2, cells: run, natural: true, test: vals => {
                  if (!distinctKnown(vals)) return false;
                  for (let j = 0; j + 1 < vals.length; j++) { const a = vals[j], b = vals[j + 1]; if (a && b && !fn(a, b)) return false; }
                  return true;
                } });
              }
              start = i;
            }
          }
        }
      },
      unary(cell, fn) { let m = 0; for (let v = 1; v <= D; v++) if (fn(v)) m |= 1 << v; M.unary[cell] &= m; M.unaries.push({ cell, mask: m, src: SRC }); },
      regionOf(cell) {
        if (p.squish) { const r = Math.floor(cell / n), c = cell % n; return Math.floor(r / 3) * 3 + Math.floor(c / 3); }
        return p.regions[cell];
      },
      orth(cell) {
        const r = Math.floor(cell / n), c = cell % n, out = [];
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) if (inside(r + dr, c + dc)) out.push((r + dr) * n + c + dc);
        return out;
      }
    };
    // houses
    for (let r = 0; r < n; r++) { const row = []; for (let c = 0; c < n; c++) row.push(r * n + c); house(`row ${r + 1}`); X.alldiff(row); }
    for (let c = 0; c < n; c++) { const col = []; for (let r = 0; r < n; r++) col.push(r * n + c); house(`column ${c + 1}`); X.alldiff(col); }
    if (p.squish) SV.squishBoxes().forEach((b, k) => { house(`box ${k + 1}`); X.alldiff(b); });
    else {
      const groups = {}, boxes = !!SV.BOX[n] && JSON.stringify(p.regions) === JSON.stringify(SV.defaultRegions(n));
      p.regions.forEach((g, i) => { if (g >= 0) (groups[g] = groups[g] || []).push(i); });
      Object.keys(groups).forEach(g => { house(`${boxes ? 'box' : 'region'} ${+g + 1}`); X.alldiff(groups[g]); });
    }
    const G = p.global || {};
    if (G.diag1) { const d = []; for (let i = 0; i < n; i++) d.push(i * n + i); house('the ↘ diagonal'); X.alldiff(d); }
    if (G.diag2) { const d = []; for (let i = 0; i < n; i++) d.push(i * n + (n - 1 - i)); house('the ↗ diagonal'); X.alldiff(d); }
    const rule = id => { SRC = { kind: 'global', id, name: SV.GLOBALS.find(g => g[0] === id)[1] }; };
    const neighbourRel = (moves, fn) => {
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) for (const [dr, dc] of moves) {
        const r2 = r + dr, c2 = c + dc;
        if (inside(r2, c2) && r2 * n + c2 > r * n + c) X.rel(r * n + c, r2 * n + c2, fn);
      }
    };
    const neq = (a, b) => a !== b;
    if (G.antiking) { rule('antiking'); neighbourRel([[1, 1], [1, -1]], neq); }
    if (G.antiknight) { rule('antiknight'); neighbourRel([[1, 2], [2, 1], [1, -2], [2, -1]], neq); }
    if (G.nonconsec) { rule('nonconsec'); neighbourRel([[0, 1], [1, 0]], (a, b) => Math.abs(a - b) !== 1); }
    if (G.disjoint && !p.squish && SV.BOX[n]) {
      const [bh, bw] = SV.BOX[n], groups = {};
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        const key = (r % bh) * bw + (c % bw);
        (groups[key] = groups[key] || []).push(r * n + c);
      }
      Object.keys(groups).forEach(k => { house(`disjoint group ${+k + 1}`); X.alldiff(groups[k]); });
    }
    if (G.negW || G.negB || G.negX || G.negV) {
      const kro = new Set(), xv = new Set();
      for (const it of p.items) {
        const t = T[it.type]; if (!t || t.kind !== 'edge') continue;
        const key = Math.min(...it.cells) + '-' + Math.max(...it.cells);
        (t.edgeGroup === 'kropki' ? kro : xv).add(key);
      }
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
        if (!inside(r + dr, c + dc)) continue;
        const a = r * n + c, b = (r + dr) * n + c + dc, key = a + '-' + b;
        if (!kro.has(key)) {
          if (G.negW) { rule('negW'); X.rel(a, b, (x, y) => Math.abs(x - y) !== 1); }
          if (G.negB) { rule('negB'); X.rel(a, b, (x, y) => x !== 2 * y && y !== 2 * x); }
        }
        if (!xv.has(key)) {
          if (G.negX) { rule('negX'); X.rel(a, b, (x, y) => x + y !== 10); }
          if (G.negV) { rule('negV'); X.rel(a, b, (x, y) => x + y !== 5); }
        }
      }
    }
    p.items.forEach((it, ix) => { const t = T[it.type]; SRC = { kind: 'item', ix, it }; if (t && t.build) t.build(it, X, p); });
    for (let i = 0; i < N; i++) M.cellCons.push([]);
    M.cons.forEach((con, ci) => { for (const c of con.cells) M.cellCons[c].push(ci); });
    M.inQ = new Uint8Array(M.cons.length);
    return M;
  };

  // ---------- propagation ----------
  const GAC_LIMIT = 200000;          // combinations that are always enumerated
  const GAC_BUDGET = 40000;          // test() calls a bigger enumeration may spend
  const OVER = { over: true };       // memo marker / exception: the enumeration ran out of budget
  // Budgeted enumeration is worth it once per position (logic, hints, the root of a search),
  // not at every search node, where the extra cost outweighs the pruning.
  let deepGAC = false;
  const deeply = fn => { const was = deepGAC; deepGAC = true; try { return fn(); } finally { deepGAC = was; } };

  function pruneAlldiff(con, cand) {
    const cells = con.cells, k = cells.length;
    let changed = true;
    while (changed) {
      changed = false;
      let union = 0;
      for (let i = 0; i < k; i++) {
        const m = cand[cells[i]];
        if (!m) return false;
        union |= m;
        if (POP[m] === 1) {
          for (let j = 0; j < k; j++) {
            if (j === i) continue;
            const o = cand[cells[j]];
            if (o & m) {
              const nm = o & ~m;
              if (!nm) return false;
              cand[cells[j]] = nm; changed = true;
            }
          }
        }
      }
      if (POP[union] < k) return false;
      if (!changed && k > 3) {
        // naked subsets (pairs / triples / quads)
        for (let i = 0; i < k && !changed; i++) {
          const m = cand[cells[i]], p = POP[m];
          if (p < 2 || p > 4 || p >= k) continue;
          let cnt = 0;
          for (let j = 0; j < k; j++) if (!(cand[cells[j]] & ~m)) cnt++;
          if (cnt > p) return false;
          if (cnt === p) {
            for (let j = 0; j < k; j++) {
              const o = cand[cells[j]];
              if ((o & ~m) && (o & m)) { cand[cells[j]] = o & ~m; changed = true; }
            }
          }
        }
      }
      if (con.full) {
        for (const d of DIG[union]) {
          const bit = 1 << d; let cnt = 0, where = -1;
          for (let i = 0; i < k; i++) if (cand[cells[i]] & bit) { cnt++; where = i; if (cnt > 1) break; }
          if (cnt === 1 && cand[cells[where]] !== bit) { cand[cells[where]] = bit; changed = true; }
        }
      }
    }
    return true;
  }

  function pruneRel(con, cand) {
    const a = con.cells[0], b = con.cells[1];
    let ca = cand[a], cb = cand[b], s = 0;
    for (const v of DIG[cb]) s |= con.rev[v];
    ca &= s; if (!ca) return false;
    s = 0;
    for (const v of DIG[ca]) s |= con.fwd[v];
    cb &= s; if (!cb) return false;
    cand[a] = ca; cand[b] = cb;
    return true;
  }

  function pruneGeneric(con, cand) {
    const cells = con.cells, k = cells.length, test = con.test;
    const vals = con._v || (con._v = new Array(k).fill(0));
    let prod = 1, key = '';
    for (let i = 0; i < k; i++) { const m = cand[cells[i]], p = POP[m]; if (!p) return false; prod *= p; key += m + ','; }
    const knownOnly = () => {
      for (let i = 0; i < k; i++) { const m = cand[cells[i]]; vals[i] = POP[m] === 1 ? DIG[m][0] : 0; }
      return test(vals);
    };
    // Up to GAC_LIMIT combinations are always enumerated. Bigger ones are tried with a budget;
    // con.skip remembers a search-space size that ran out, so this constraint stops retrying.
    if (prod === 1 || (prod > GAC_LIMIT && (!deepGAC || prod >= con.skip))) return knownOnly();
    // generalized arc consistency: find one supporting completion for every candidate (memoised)
    const memo = con._m || (con._m = new Map());
    let sup = memo.get(key);
    if (sup === OVER) return knownOnly();
    if (sup === undefined) {
      // The budget counts test() calls, so a big constraint whose test rejects partial fillings early
      // (a 9-cell line inside a box) is still checked, and a loose one is given up on quickly.
      let budget = prod > GAC_LIMIT ? GAC_BUDGET : Infinity;
      const tst = () => { if (--budget < 0) throw OVER; return test(vals); };
      sup = new Array(k).fill(0);
      const order = con.natural ? cells.map((_, i) => i) : cells.map((_, i) => i).sort((x, y) => POP[cand[cells[x]]] - POP[cand[cells[y]]]);
      vals.fill(0);
      const rec = d => {
        if (d === k) { for (let j = 0; j < k; j++) sup[j] |= 1 << vals[j]; return true; }
        const i = order[d];
        if (vals[i]) return rec(d + 1);
        const dv = DIG[cand[cells[i]]];
        for (let q = 0; q < dv.length; q++) {
          vals[i] = dv[q];
          if (tst() && rec(d + 1)) { vals[i] = 0; return true; }
        }
        vals[i] = 0;
        return false;
      };
      try {
        for (let i = 0; i < k; i++) {
          for (const v of DIG[cand[cells[i]]]) {
            if (sup[i] & (1 << v)) continue;
            vals[i] = v;
            if (tst()) rec(0);
            vals[i] = 0;
          }
          if (!sup[i]) { sup = null; break; }
        }
      } catch (e) {
        if (e !== OVER) throw e;
        con.skip = prod / 4; sup = OVER;
      }
      if (memo.size > 20000) memo.clear();
      memo.set(key, sup);
      if (sup === OVER) return knownOnly();
    }
    if (!sup) return false;
    for (let i = 0; i < k; i++) {
      const nm = cand[cells[i]] & sup[i];
      if (!nm) return false;
      cand[cells[i]] = nm;
    }
    return true;
  }
  const PRUNE = [pruneAlldiff, pruneRel, pruneGeneric];

  function propagate(M, cand, start) {
    const q = [], inQ = M.inQ;
    inQ.fill(0);
    if (start == null) for (let i = M.cons.length - 1; i >= 0; i--) { q.push(i); inQ[i] = 1; }
    else for (const c of start) for (const ci of M.cellCons[c]) if (!inQ[ci]) { inQ[ci] = 1; q.push(ci); }
    const old = [];
    while (q.length) {
      const ci = q.pop(); inQ[ci] = 0;
      const con = M.cons[ci], cells = con.cells;
      for (let i = 0; i < cells.length; i++) old[i] = cand[cells[i]];
      if (!PRUNE[con.k](con, cand)) return false;
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        if (cand[c] !== old[i]) {
          const lst = M.cellCons[c];
          for (let j = 0; j < lst.length; j++) { const cj = lst[j]; if (cj !== ci && !inQ[cj]) { inQ[cj] = 1; q.push(cj); } }
        }
      }
    }
    return true;
  }
  SV.propagate = propagate;

  SV.initialCand = function (M, p, values) {
    const cand = new Uint16Array(M.N);
    for (let i = 0; i < M.N; i++) {
      let m = M.unary[i];
      const g = p.givens[i] || (values && values[i]) || 0;
      if (g) m &= 1 << g;
      cand[i] = m;
    }
    return cand;
  };

  // ---------- search ----------
  const TIMEOUT = { timeout: true }, RESTART = { restart: true };
  let seed = 12345;
  const rnd = k => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % k; };
  function search(M, cand, S) {
    // S: {limit, deadline, onSol, count, nodes, nodeLimit?, rand?}
    if ((++S.nodes & 255) === 0 && Date.now() > S.deadline) throw TIMEOUT;
    if (S.nodeLimit && S.nodes > S.nodeLimit) throw RESTART;
    let best = -1, bp = 99;
    const N = M.N, off = S.rand ? rnd(N) : 0;
    for (let k = 0; k < N; k++) {
      const i = k + off < N ? k + off : k + off - N, p = POP[cand[i]];
      if (p > 1 && p < bp) { bp = p; best = i; if (p === 2) break; }
    }
    if (best < 0) { S.count++; if (S.onSol) S.onSol(cand); return S.count >= S.limit; }
    const dv = DIG[cand[best]], L = dv.length, r0 = S.rand ? rnd(L) : 0;
    for (let q = 0; q < L; q++) {
      const v = dv[(q + r0) % L];
      const c2 = cand.slice();
      c2[best] = 1 << v;
      if (propagate(M, c2, [best]) && search(M, c2, S)) return true;
    }
    return false;
  }
  // Find one solution with randomized restarts (avoids heavy-tailed searches).
  // Returns true/false; a false is a proof (the last attempt ran without a node limit or finished under it).
  function findOne(M, cand, deadline, onSol) {
    for (let lim = 64; ; lim *= 2) {
      const S = { limit: 1, deadline, count: 0, nodes: 0, onSol, rand: true, nodeLimit: lim > 200000 ? 0 : lim };
      try { search(M, cand.slice(), S); return S.count > 0; }
      catch (e) { if (e !== RESTART) throw e; }
    }
  }

  const toDigits = cand => Array.from(cand, m => DIG[m][0] || 0);

  // ---------- seen cells and basic candidates ----------
  // What placing v in a cell rules out right away: v in every no-repeat group it is in, and
  // whatever a global pair rule (anti-knight, non-consecutive, …) forbids next to it.
  SV.seenElims = function (M, cell, v) {
    const out = new Map(), b = 1 << v;
    for (const ci of M.cellCons[cell]) {
      const con = M.cons[ci];
      if (con.k === 0) { for (const c of con.cells) if (c !== cell) out.set(c, (out.get(c) || 0) | b); }
      else if (con.k === 1 && con.src && con.src.kind === 'global') {
        const first = con.cells[0] === cell, other = first ? con.cells[1] : con.cells[0];
        const rm = M.FULL & ~(first ? con.fwd[v] : con.rev[v]);
        if (rm) out.set(other, (out.get(other) || 0) | rm);
      }
    }
    return out;
  };
  // "Fill candidates": every digit a placed digit doesn't rule out. No constraint logic.
  SV.basicCand = function (M, digits) {
    const cand = new Uint16Array(M.N).fill(M.FULL);
    for (let i = 0; i < M.N; i++) if (digits[i]) cand[i] = 1 << digits[i];
    for (let i = 0; i < M.N; i++) if (digits[i]) for (const [c, m] of SV.seenElims(M, i, digits[i])) if (!digits[c]) cand[c] &= ~m;
    return cand;
  };

  // ---------- step-by-step logic (hints and the solve path) ----------
  // One deduction at a time, easiest technique first, starting again from the top after every
  // step, like HoDoKu, SudokuWiki and Rangsk's solver. Each step says what it found and why.
  const bit = v => 1 << v;
  const digitList = m => DIG[m].join(',');
  // compact cell names: r2c45 = r2c4 and r2c5, r13c6 = r1c6 and r3c6
  function cellsText(cells, n) {
    const rows = new Map(), byCols = new Map();
    for (const c of [...cells].sort((a, b) => a - b)) { const r = Math.floor(c / n) + 1; if (!rows.has(r)) rows.set(r, []); rows.get(r).push(c % n + 1); }
    for (const [r, cs] of rows) { const k = cs.join(''); if (!byCols.has(k)) byCols.set(k, []); byCols.get(k).push(r); }
    return [...byCols].map(([cs, rs]) => `r${rs.join('')}c${cs}`).join(', ');
  }
  function elimText(elims, n) {
    const g = new Map();
    for (const [c, m] of elims) { if (!g.has(m)) g.set(m, []); g.get(m).push(c); }
    return [...g].map(([m, cs]) => `${digitList(m)} from ${cellsText(cs, n)}`).join('; ');
  }
  function itemName(it, n) {
    const t = T[it.type], cells = SV.cellsOf(it, n), nm = i => SV.cellName(i, n);
    let v = '';
    if (t.valued) v = it.type === 'quad' ? ' ' + (it.values || []).join('') : it.value != null && it.value !== '' ? ' ' + it.value : '';
    if (t.kind === 'line' || t.kind === 'edge') return `${t.label}${v} ${nm(cells[0])}–${nm(cells[cells.length - 1])}`;
    if (t.kind === 'outside') {
      const [r] = it.o;
      return `${t.label}${v} on ` + (it.type === 'littlekiller' ? `the diagonal from ${nm(cells[0])}` : r < 0 || r >= n ? `column ${cells[0] % n + 1}` : `row ${Math.floor(cells[0] / n) + 1}`);
    }
    if (t.kind === 'cell') return `${t.label} cell ${nm(cells[0])}`;
    return `${t.label}${v} at ${cellsText(cells, n)}`;
  }

  // Groups (no-repeat sets) and objects (everything else, one per drawn item or global rule), per model.
  function prepare(M) {
    if (M._prep) return M._prep;
    const n = M.n;
    const rank = s => s.kind !== 'house' ? 4 : /^(box|region)/.test(s.name) ? 0 : /^row/.test(s.name) ? 1 : /^column/.test(s.name) ? 2 : 3;
    const groups = [];
    for (const con of M.cons) if (con.k === 0) groups.push({ cells: con.cells, set: new Set(con.cells), full: con.cells.length === M.D,
      name: con.src.kind === 'house' ? con.src.name : itemName(con.src.it, n), rank: rank(con.src) });
    groups.sort((a, b) => a.rank - b.rank || a.cells.length - b.cells.length);
    const groupsOf = Array.from({ length: M.N }, () => []);
    groups.forEach(g => g.cells.forEach(c => groupsOf[c].push(g)));
    const objs = new Map();
    const objOf = s => {
      const key = s.kind === 'item' ? 'i' + s.ix : 'g' + s.id;
      if (!objs.has(key)) objs.set(key, { global: s.kind === 'global', name: s.kind === 'item' ? itemName(s.it, n) : s.name,
        tech: s.kind === 'item' ? T[s.it.type].label : s.name, cons: [], unaries: [], cells: new Set() });
      return objs.get(key);
    };
    M.cons.forEach((con, ci) => { if (con.src.kind === 'house') return; const o = objOf(con.src); o.cons.push(ci); con.cells.forEach(c => o.cells.add(c)); });
    for (const u of M.unaries) if (u.src && u.src.kind !== 'house') { const o = objOf(u.src); o.unaries.push(u); o.cells.add(u.cell); }
    const objects = [...objs.values()].map(o => Object.assign(o, { cells: [...o.cells] })).sort((a, b) => a.cells.length - b.cells.length);
    return (M._prep = { groups, full: groups.filter(g => g.full), groupsOf, objects });
  }

  // x: { M, P, n, cand, placed, dirty, deadline }. placed = the cell's digit is written in (given, entered or deduced).
  const broken = (text, area) => ({ tech: 'Contradiction', broken: true, text, hint: text, area, place: [], elim: [] });
  function brokenState(x) {
    const { M, P, cand, placed, n } = x;
    for (let i = 0; i < M.N; i++) if (!cand[i]) return broken(`${SV.cellName(i, n)} has no candidates left.`, [i]);
    for (const g of P.groups) {
      let seen = 0;
      for (const c of g.cells) if (placed[c]) { if (seen & cand[c]) return broken(`${DIG[cand[c]][0]} appears twice in ${g.name}.`, g.cells); seen |= cand[c]; }
    }
    for (const g of P.full) {
      let u = 0;
      for (const c of g.cells) u |= cand[c];
      if (u !== M.FULL) return broken(`${g.name} has nowhere to put ${digitList(M.FULL & ~u)}.`, g.cells);
    }
    return null;
  }
  function tSeen(x) {
    const { M, cand, placed } = x, elim = new Map(), area = [];
    for (let i = 0; i < M.N; i++) if (placed[i]) {
      let used = false;
      for (const [c, m] of SV.seenElims(M, i, DIG[cand[i]][0])) if (!placed[c] && (cand[c] & m)) { elim.set(c, (elim.get(c) || 0) | (cand[c] & m)); used = true; }
      if (used) area.push(i);
    }
    if (!elim.size) return null;
    const e = [...elim];
    return { tech: 'Placed digits', area, place: [], elim: e,
      hint: 'Some pencil marks still contain a digit that is already placed in a cell they can see.',
      text: `These candidates are already placed in a cell they can see: remove ${elimText(e, x.n)}.` };
  }
  function tNakedSingle(x) {
    for (let i = 0; i < x.M.N; i++) if (!x.placed[i] && POP[x.cand[i]] === 1) {
      const v = DIG[x.cand[i]][0], nm = SV.cellName(i, x.n);
      return { tech: 'Naked single', area: [i], place: [[i, v]], elim: [], hint: `${nm} has only one candidate left.`, text: `${nm} can only be ${v}.` };
    }
    return null;
  }
  function tHiddenSingle(x) {
    for (const g of x.P.full) for (let v = 1; v <= x.M.D; v++) {
      let cnt = 0, at = -1;
      for (const c of g.cells) if (x.cand[c] & bit(v)) { if (x.placed[c]) { cnt = -1; break; } cnt++; at = c; }
      if (cnt === 1) return { tech: 'Hidden single', area: g.cells, place: [[at, v]], elim: [],
        hint: `Look at ${g.name}: one digit has only one place left there.`, text: `In ${g.name}, ${v} can only go in ${SV.cellName(at, x.n)}.` };
    }
    return null;
  }
  // Each drawn object (and each global rule) on its own, using the same pruning the solver uses,
  // repeated until it finds nothing more. Smallest objects first.
  function tObjects(x) {
    const { M, cand, n } = x;
    for (const o of x.P.objects) {
      const c2 = cand.slice(), touched = new Set();
      for (const u of o.unaries) c2[u.cell] &= u.mask;
      let ok = o.cells.every(c => c2[c]);
      for (let pass = 0; ok && pass < 50; pass++) {
        let changed = false;
        for (const ci of o.cons) {
          const con = M.cons[ci], before = con.cells.map(c => c2[c]);
          if (!PRUNE[con.k](con, c2)) { ok = false; con.cells.forEach(c => touched.add(c)); break; }
          if (con.cells.some((c, j) => c2[c] !== before[j])) { changed = true; con.cells.forEach(c => touched.add(c)); }
        }
        if (!changed) break;
      }
      const area = o.global ? [...touched] : o.cells;
      if (!ok) return broken(`The ${o.name} can't be completed with the current candidates.`, area);
      const elim = [];
      for (const c of o.cells) { const gone = cand[c] & ~c2[c]; if (gone) elim.push([c, gone]); }
      if (!elim.length) continue;
      const many = o.cells.length > 1;
      return { tech: o.tech, area: o.global ? [...new Set(area.concat(elim.map(e => e[0])))] : area, place: [], elim,
        hint: o.global ? `Think about the ${o.name.toLowerCase()} rule.` : `Look at the ${o.name}.`,
        text: `${o.global ? `The ${o.name.toLowerCase()} rule` : `The ${o.name}`}${many ? ': checking every way to fill it with the current candidates' : ''} rules out ${elimText(elim, n)}.` };
    }
    return null;
  }
  // A digit that must be in one group and whose places there all lie in another group can't go
  // anywhere else in that second group (pointing, box/line reduction).
  function tLocked(x) {
    const { P, cand, placed, n } = x;
    for (const A of P.full) for (let v = 1; v <= x.M.D; v++) {
      const b = bit(v), pos = [];
      let done = false;
      for (const c of A.cells) if (cand[c] & b) { if (placed[c]) { done = true; break; } pos.push(c); }
      if (done || pos.length < 2) continue;
      for (const B of P.groupsOf[pos[0]]) {
        if (B === A || !pos.every(c => B.set.has(c))) continue;
        const cells = B.cells.filter(c => !A.set.has(c) && !placed[c] && (cand[c] & b));
        if (!cells.length) continue;
        const tech = A.rank === 0 && (B.rank === 1 || B.rank === 2) ? 'Pointing' : (A.rank === 1 || A.rank === 2) && B.rank === 0 ? 'Box/line reduction' : 'Locked candidates';
        return { tech, area: pos, place: [], elim: cells.map(c => [c, b]), hint: `Look at where ${v} can go in ${A.name}.`,
          text: `In ${A.name}, ${v} can only go in ${cellsText(pos, n)}, which are all in ${B.name}. So ${v} can't go anywhere else in ${B.name}: remove it from ${cellsText(cells, n)}.` };
      }
    }
    return null;
  }
  function combos(arr, k, fn) {
    const pick = [];
    const rec = start => {
      if (pick.length === k) return fn(pick);
      for (let i = start; i < arr.length; i++) { pick.push(arr[i]); const r = rec(i + 1); pick.pop(); if (r) return r; }
      return null;
    };
    return rec(0);
  }
  const SIZE = ['', '', 'pair', 'triple', 'quad'];
  function tNakedSubset(x, k) {
    const { cand, placed, n } = x;
    for (const g of x.P.groups) {
      const open = g.cells.filter(c => !placed[c]);
      if (open.length <= k) continue;
      const r = combos(open.filter(c => POP[cand[c]] <= k), k, cs => {
        let u = 0;
        for (const c of cs) u |= cand[c];
        if (POP[u] > k) return null;
        if (POP[u] < k) return broken(`In ${g.name}, ${cellsText(cs, n)} need ${k} different digits but can only be ${digitList(u)}.`, cs.slice());
        const elim = open.filter(c => !cs.includes(c) && (cand[c] & u)).map(c => [c, cand[c] & u]);
        if (!elim.length) return null;
        return { tech: 'Naked ' + SIZE[k], area: cs.slice(), place: [], elim, hint: `Look for a naked ${SIZE[k]} in ${g.name}.`,
          text: `In ${g.name}, ${cellsText(cs, n)} can only be ${digitList(u)} between them, so no other cell there can be: remove ${elimText(elim, n)}.` };
      });
      if (r) return r;
    }
    return null;
  }
  function tHiddenSubset(x, k) {
    const { cand, placed, n } = x;
    for (const g of x.P.full) {
      const open = g.cells.filter(c => !placed[c]);
      if (open.length <= k) continue;
      const posOf = {}, digs = [];
      for (let v = 1; v <= x.M.D; v++) {
        if (g.cells.some(c => placed[c] && cand[c] === bit(v))) continue;
        posOf[v] = open.filter(c => cand[c] & bit(v));
        if (posOf[v].length >= 2 && posOf[v].length <= k) digs.push(v);
      }
      const r = combos(digs, k, ds => {
        const cells = new Set();
        let m = 0;
        for (const v of ds) { m |= bit(v); posOf[v].forEach(c => cells.add(c)); }
        if (cells.size > k) return null;
        const cs = [...cells];
        if (cells.size < k) return broken(`In ${g.name}, ${digitList(m)} must all go in just ${cellsText(cs, n)}.`, cs);
        const elim = cs.filter(c => cand[c] & ~m).map(c => [c, cand[c] & ~m]);
        if (!elim.length) return null;
        return { tech: 'Hidden ' + SIZE[k], area: cs, place: [], elim, hint: `Look for a hidden ${SIZE[k]} in ${g.name}.`,
          text: `In ${g.name}, ${digitList(m)} can only go in ${cellsText(cs, n)}, so those cells can't be anything else: remove ${elimText(elim, n)}.` };
      });
      if (r) return r;
    }
    return null;
  }
  // Last resort: assume one candidate, follow the simple steps above until the rules break,
  // and report the shortest such chain found.
  function tContradiction(x) {
    const { M, n } = x, fails = [];
    // quick filter: propagation finds which candidates break; those that break after changing the
    // fewest cells usually have the shortest explanation
    for (let i = 0; i < M.N && Date.now() < x.deadline; i++) if (!x.placed[i]) for (const v of DIG[x.cand[i]]) {
      const c2 = x.cand.slice(); c2[i] = bit(v);
      if (propagate(M, c2, [i])) continue;
      let size = POP[x.cand[i]];
      for (let j = 0; j < M.N; j++) if (c2[j] !== x.cand[j]) size++;
      fails.push({ i, v, size });
    }
    fails.sort((a, b) => a.size - b.size);
    const trace = (f, cap) => {
      const y = Object.assign({}, x, { cand: x.cand.slice(), placed: x.placed.slice(), dirty: false });
      place(y, f.i, f.v);
      const chain = [];
      while (chain.length < cap) {
        const s = nextStep(y, false);
        if (!s) return null;
        if (s.broken) return { i: f.i, v: f.v, chain, end: s };
        chain.push(s); applyStep(y, s);
      }
      return null;
    };
    let best = null;
    for (const f of fails.slice(0, 12)) {
      if (Date.now() > x.deadline) break;
      const t = trace(f, best ? best.chain.length : 40);
      if (t) best = t;
      if (best && best.chain.length <= 1) break;
    }
    // no short chain: explain one long one rather than give up
    for (const f of best ? [] : fails.slice(0, 3)) if ((best = trace(f, 400))) break;
    if (!best) return null;
    const nm = SV.cellName(best.i, n);
    return { tech: 'Contradiction', area: [best.i], place: [], elim: [[best.i, bit(best.v)]],
      chain: best.chain.map(s => s.text).concat(best.end.text),
      hint: `Try a what-if: what happens if ${nm} is ${best.v}?`,
      text: `If ${nm} were ${best.v}, these steps follow and the rules break, so ${nm} can't be ${best.v}.` };
  }
  function place(x, c, v) {
    x.cand[c] = bit(v); x.placed[c] = 1;
    for (const [c2, m] of SV.seenElims(x.M, c, v)) if (!x.placed[c2]) x.cand[c2] &= ~m;
  }
  function applyStep(x, s) {
    for (const [c, m] of s.elim) x.cand[c] &= ~m;
    for (const [c, v] of s.place) place(x, c, v);
  }
  function nextStep(x, withContradiction) {
    const bad = brokenState(x);
    if (bad) return bad;
    if (x.dirty) { const s = tSeen(x); if (s) return s; x.dirty = false; }
    return tNakedSingle(x) || tHiddenSingle(x) || tObjects(x) || tLocked(x) ||
      tNakedSubset(x, 2) || tHiddenSubset(x, 2) || tNakedSubset(x, 3) || tHiddenSubset(x, 3) ||
      tNakedSubset(x, 4) || tHiddenSubset(x, 4) || (withContradiction ? tContradiction(x) : null);
  }

  // The position a hint works from: placed digits, the player's centre marks where there are any,
  // and basic candidates elsewhere.
  function startState(M, p, values, marks, deadline) {
    const digits = p.givens.map((g, i) => g || (values && values[i]) || 0);
    const cand = SV.basicCand(M, digits), placed = new Uint8Array(M.N);
    for (let i = 0; i < M.N; i++) { if (digits[i]) placed[i] = 1; else if (marks && marks[i]) cand[i] = marks[i] & M.FULL; }
    return { M, P: prepare(M), n: M.n, cand, placed, digits, dirty: true, deadline };
  }
  let solCache = { key: null, sol: null };
  function uniqueSolution(p, deadline) {
    const key = JSON.stringify([p.size, p.digits, p.squish, p.regions, p.givens, p.global, p.items]);
    if (solCache.key === key) return solCache.sol;
    const M = SV.buildModel(p), cand = SV.initialCand(M, p, null);
    let sol = null;
    if (deeply(() => propagate(M, cand, null))) {
      const S = { limit: 2, deadline, count: 0, nodes: 0, onSol: c => { if (!sol) sol = toDigits(c); } };
      try { search(M, cand, S); } catch (e) { if (e === TIMEOUT) return null; throw e; }
      if (S.count !== 1) sol = null;
    }
    solCache = { key, sol };
    return sol;
  }
  function stepOp(op, p, values, opts) {
    const t0 = Date.now(), deadline = t0 + (opts.timeLimit || 10000);
    const M = SV.buildModel(p);
    if (op === 'step') {
      const x = startState(M, p, values, opts.marks, deadline), cand = Array.from(x.cand);
      if (opts.check) {
        // hints follow the player's own marks, so make sure those still allow the solution
        const sol = uniqueSolution(p, Math.min(deadline, Date.now() + 5000));
        if (sol) {
          const digits = [], marks = [];
          for (let i = 0; i < M.N; i++) {
            if (p.givens[i]) continue;
            if (x.digits[i]) { if (x.digits[i] !== sol[i]) digits.push(i); }
            else if (opts.marks && opts.marks[i] && !(opts.marks[i] & bit(sol[i]))) marks.push(i);
          }
          if (digits.length || marks.length) return { mistakes: { digits, marks } };
        }
      }
      return { step: deeply(() => nextStep(x, true)), cand, ms: Date.now() - t0 };
    }
    // path: from the givens to the end, recording every step and the candidates before it
    const x = startState(M, p, null, null, deadline), steps = [];
    let timedOut = false;
    deeply(() => {
      while (!x.placed.every(Boolean)) {
        if (Date.now() > deadline) { timedOut = true; break; }
        const s = nextStep(x, true);
        if (!s) break;
        s.before = Array.from(x.cand);
        steps.push(s);
        if (s.broken) break;
        applyStep(x, s);
      }
    });
    return { steps, solved: x.placed.every(Boolean), timedOut, end: Array.from(x.cand), ms: Date.now() - t0 };
  }

  SV.run = function (op, p, values, opts) {
    opts = opts || {};
    if (op === 'step' || op === 'path') return stepOp(op, p, values, opts);
    const M = SV.buildModel(p);
    const cand = SV.initialCand(M, p, values);
    const deadline = Date.now() + (opts.timeLimit || 10000);
    const t0 = Date.now();
    const ok = deeply(() => propagate(M, cand, null));
    if (op === 'logic') return { ok, cand: Array.from(cand) };
    if (!ok) return { count: 0, found: new Array(M.N).fill(0), solution: null, ms: Date.now() - t0 };

    if (op === 'count' || op === 'solve') {
      const S = { limit: op === 'solve' ? 2 : (opts.limit || 1000), deadline, count: 0, nodes: 0, sol: null };
      S.onSol = c => { if (!S.sol) S.sol = toDigits(c); };
      let timedOut = false;
      try { search(M, cand, S); } catch (e) { if (e === TIMEOUT) timedOut = true; else throw e; }
      return { count: S.count, solution: S.sol, timedOut, limit: S.limit, nodes: S.nodes, ms: Date.now() - t0 };
    }

    if (op === 'tc') {
      const found = new Uint16Array(M.N);
      const mark = c => { for (let i = 0; i < M.N; i++) found[i] |= c[i]; };
      let timedOut = false, count = 0, solution = null;
      try {
        count = findOne(M, cand, deadline, c => { mark(c); solution = toDigits(c); }) ? 1 : 0;
        if (count > 0) {
          for (let i = 0; i < M.N; i++) for (const v of DIG[cand[i]]) {
            if (found[i] & (1 << v)) continue;
            if (!(cand[i] & (1 << v))) continue;
            const c2 = cand.slice(); c2[i] = 1 << v;
            let okv = propagate(M, c2, [i]);
            if (okv) {
              if (findOne(M, c2, deadline, mark)) count = 2; else okv = false;
            }
            if (!okv) { cand[i] &= ~(1 << v); propagate(M, cand, [i]); }
          }
        }
      } catch (e) { if (e === TIMEOUT) timedOut = true; else throw e; }
      return { found: Array.from(found), count, solution: count === 1 ? solution : null, timedOut, ms: Date.now() - t0 };
    }
    throw new Error('unknown op ' + op);
  };

  // ---------- conflicts (for highlighting) ----------
  SV.findConflicts = function (M, vals) {
    const bad = new Set();
    for (let i = 0; i < M.N; i++) if (vals[i] && !(M.unary[i] & (1 << vals[i]))) bad.add(i);
    for (const con of M.cons) {
      const cells = con.cells;
      if (con.k === 0) {
        const seen = {};
        for (const c of cells) { const v = vals[c]; if (!v) continue; if (seen[v] != null) { bad.add(c); bad.add(seen[v]); } else seen[v] = c; }
      } else if (con.k === 1) {
        const a = vals[cells[0]], b = vals[cells[1]];
        if (a && b && !(con.fwd[a] & (1 << b))) { bad.add(cells[0]); bad.add(cells[1]); }
      } else {
        const v = cells.map(c => vals[c]);
        if (v.some(x => x) && !con.test(v)) cells.forEach(c => { if (vals[c]) bad.add(c); });
      }
    }
    return bad;
  };

  // ---------- rules text ----------
  SV.autoRules = function (p) {
    const out = [], D = p.digits, n = p.size;
    if (p.squish) out.push('Squishdoku: place the digits 1–9 once each in every 3×3 box (the nine boxes overlap). Digits may not repeat in any row or column.');
    else {
      const hasRegions = p.regions.some(r => r >= 0);
      out.push(`Normal sudoku rules apply: place the digits 1–${D} once each in every row, column${hasRegions ? ' and ' + (SV.BOX[n] && JSON.stringify(p.regions) === JSON.stringify(SV.defaultRegions(n)) ? 'box' : 'bold region') : ''}.`);
    }
    for (const [k, , txt] of SV.GLOBALS) if (p.global && p.global[k]) out.push(txt);
    const used = new Set(p.items.map(i => i.type));
    for (const id of Object.keys(T)) if (used.has(id)) {
      let r = T[id].rule;
      if (id === 'sandwich') r = r.replace('lowest and highest digit', `1 and the ${D}`);
      out.push(r);
    }
    return out.join('\n');
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SV;
  root.SV = SV;
})(typeof self !== 'undefined' ? self : this);
