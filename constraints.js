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
      global: {}, params: {}, items: [], custom: []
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
  // A clone's copies: the cells of the original shifted by each offset [dr, dc] (null if a copy leaves the grid).
  SV.cloneCopies = function (it, n) {
    return (it.copies || []).map(([dr, dc]) => it.cells.map(c => {
      const r = Math.floor(c / n) + dr, k = c % n + dc;
      return r >= 0 && k >= 0 && r < n && k < n ? r * n + k : null;
    }));
  };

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
      if (it.type === 'littlekiller' || (T.custom && T.def.scope === 'diagonal')) {
        if (!Array.isArray(it.d)) return out;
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
    if (it.type === 'clone') return it.cells.concat(...SV.cloneCopies(it, n).map(cp => cp.filter(c => c !== null)));
    return it.cells || [];
  };

  // ---------- settings ----------
  // Some constraints and global rules have settings that apply to all of their objects in the puzzle,
  // kept in p.params[id][key]. A missing setting uses its default, so older puzzles behave as before.
  // Types: int (min..max), ints (a list of them), groups (2+ disjoint digit groups, min..max of them), bool.
  SV.defaultGroups = D => {
    const g = Math.max(1, Math.floor(D / 3)), out = [[], [], []];
    for (let v = 1; v <= D; v++) out[Math.min(2, Math.floor((v - 1) / g))].push(v);
    return out.filter(x => x.length);
  };
  const fourGroups = D => D === 9 ? [[1, 2], [3, 4, 5], [6, 7], [8, 9]] : SV.defaultGroups(D);
  SV.PARAMS = {
    whisper: [{ key: 'diff', label: 'Minimum difference', type: 'int', min: 1, max: 8, dflt: () => 3 }],
    kropkiW: [{ key: 'diff', label: 'Difference', type: 'int', min: 1, max: 8, dflt: () => 1 },
      { key: 'override', label: 'Cells with a white dot ignore the negative black-dot rule', type: 'bool', dflt: () => true }],
    kropkiB: [{ key: 'ratio', label: 'Ratio 1 :', type: 'int', min: 2, max: 9, dflt: () => 2 },
      { key: 'override', label: 'Cells with a black dot ignore the negative white-dot rule', type: 'bool', dflt: () => true }],
    entropic: [{ key: 'groups', label: 'Digit groups', type: 'groups', min: 2, max: 5, dflt: p => SV.defaultGroups(p.digits),
      hint: 'one group per set of consecutive cells, e.g. 123/456/789 or 12/345/67/89' }],
    modular: [{ key: 'mod', label: 'Modulus', type: 'int', min: 2, max: 5, dflt: () => 3 }],
    lockout: [{ key: 'diff', label: 'Ends differ by at least', type: 'int', min: 1, max: 8, dflt: p => Math.floor(p.digits / 2) }],
    negW: [{ key: 'diffs', label: 'Forbidden differences', type: 'ints', min: 1, max: 8, dflt: p => [SV.param(p, 'kropkiW', 'diff')] }],
    negB: [{ key: 'ratios', label: 'Forbidden ratios 1 :', type: 'ints', min: 2, max: 9, dflt: p => [SV.param(p, 'kropkiB', 'ratio')] }],
    gentropy: [{ key: 'groups', label: 'Digit groups', type: 'groups', min: 2, max: 4, dflt: p => SV.defaultGroups(p.digits),
      hint: 'every 2×2 square has a digit from each group, e.g. 123/456/789' }],
    fog: [{ key: 'orth', label: 'its orthogonal neighbours', type: 'bool', dflt: () => true },
      { key: 'diag', label: 'its diagonal neighbours', type: 'bool', dflt: () => true },
      { key: 'knight', label: 'the cells a knight\'s move away', type: 'bool', dflt: () => false }]
  };
  SV.FOUR_GROUPS = fourGroups;
  SV.param = function (p, id, key) {
    const spec = (SV.PARAMS[id] || []).find(s => s.key === key);
    const v = p.params && p.params[id] ? p.params[id][key] : undefined;
    return v === undefined ? spec.dflt(p) : v;
  };
  // A setting's value as given, or undefined if it isn't valid (puzzles from links and files are untrusted).
  SV.cleanParam = function (spec, v) {
    const isInt = x => Number.isInteger(x) && x >= spec.min && x <= spec.max;
    if (spec.type === 'bool') return typeof v === 'boolean' ? v : undefined;
    if (spec.type === 'int') return isInt(v) ? v : undefined;
    if (spec.type === 'ints') {
      if (!Array.isArray(v) || v.length > 9 || !v.every(isInt)) return undefined;
      return [...new Set(v)].sort((a, b) => a - b);
    }
    if (spec.type === 'groups') {
      if (!Array.isArray(v) || v.length < spec.min || v.length > spec.max) return undefined;
      const seen = new Set();
      for (const g of v) {
        if (!Array.isArray(g) || !g.length) return undefined;
        for (const d of g) { if (!Number.isInteger(d) || d < 1 || d > 9 || seen.has(d)) return undefined; seen.add(d); }
      }
      return v.map(g => g.slice().sort((a, b) => a - b));
    }
    return undefined;
  };
  SV.cleanParams = function (raw) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const [id, specs] of Object.entries(SV.PARAMS)) {
      const r = raw[id];
      if (!r || typeof r !== 'object') continue;
      for (const spec of specs) {
        const v = SV.cleanParam(spec, r[spec.key]);
        if (v !== undefined) (out[id] = out[id] || {})[spec.key] = v;
      }
    }
    return out;
  };
  const groupsText = gs => gs.map(g => '{' + g.join(',') + '}').join(', ');
  const listOr = xs => xs.length < 2 ? String(xs[0]) : xs.slice(0, -1).join(', ') + ' or ' + xs[xs.length - 1];
  // digit -> index of its group (-1: in none)
  const groupIndex = gs => { const m = new Array(10).fill(-1); gs.forEach((g, k) => g.forEach(d => { m[d] = k; })); return m; };

  // ---------- constraint library ----------
  const T = SV.TYPES = {};
  function def(id, o) { o.id = id; T[id] = o; }
  // a type's rule text: plain, or worked out from the puzzle's settings
  SV.ruleOf = (id, p) => { const t = T[id]; return !t ? '' : typeof t.rule === 'function' ? t.rule(p) : t.rule || ''; };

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
  // Every k consecutive cells contain one digit from each of k groups: with the groups disjoint, that is the
  // same as cells fewer than k apart on the line being in different groups.
  def('entropic', {
    label: 'Entropic line', kind: 'line', group: 'Lines', color: '#f07a7a',
    rule(p) {
      const gs = SV.param(p, 'entropic', 'groups'), D = p.digits;
      const std = JSON.stringify(gs) === JSON.stringify(SV.defaultGroups(D)) && gs.length === 3;
      return std ? `Any three consecutive cells on a salmon entropic line contain one low (${gs[0].join(',')}), one middle (${gs[1].join(',')}) and one high (${gs[2].join(',')}) digit.`
        : `Any ${gs.length} consecutive cells on a salmon entropic line contain one digit from each of ${groupsText(gs)}.`;
    },
    build(it, X, p) {
      const gs = SV.param(p, 'entropic', 'groups'), gi = groupIndex(gs);
      for (const c of it.cells) X.unary(c, v => gi[v] >= 0);
      const fn = (a, b) => gi[a] !== gi[b];
      for (let dist = 1; dist < gs.length; dist++) pairsAlong(it.cells, dist, X, fn);
    }
  });
  def('modular', {
    label: 'Modular line', kind: 'line', group: 'Lines', color: '#b3854f',
    rule(p) {
      const m = SV.param(p, 'modular', 'mod'), sets = [];
      for (let r = 1; r <= m; r++) { const s = []; for (let v = r; v <= p.digits; v += m) s.push(v); if (s.length) sets.push(s); }
      return `Any ${m === 3 ? 'three' : m} consecutive cells on a brown modular line contain one digit from each of ${groupsText(sets)}.`;
    },
    build(it, X, p) {
      const m = SV.param(p, 'modular', 'mod'), fn = (a, b) => a % m !== b % m;
      for (let dist = 1; dist < m; dist++) pairsAlong(it.cells, dist, X, fn);
    }
  });
  def('parity', {
    label: 'Parity line', kind: 'line', group: 'Lines', color: '#e05b9c',
    rule: 'Adjacent digits on a magenta parity line alternate between odd and even.',
    build(it, X) { pairsAlong(it.cells, 1, X, (a, b) => (a + b) % 2 === 1); }
  });
  def('whisper', {
    label: 'Whispers', kind: 'line', group: 'Lines', color: '#7d9b2c',
    rule: p => `Adjacent digits on an olive whispers line differ by at least ${SV.param(p, 'whisper', 'diff')}.`,
    build(it, X, p) { const d = SV.param(p, 'whisper', 'diff'); pairsAlong(it.cells, 1, X, (a, b) => Math.abs(a - b) >= d); }
  });
  // digits in order with a constant difference (which may be 0)
  const sequenceOk = (vals, D) => {
    let i = -1, j = -1;
    for (let k = 0; k < vals.length; k++) if (vals[k]) { if (i < 0) i = k; else { j = k; break; } }
    if (j < 0) return true;
    const step = (vals[j] - vals[i]) / (j - i);
    if (step !== Math.floor(step)) return false;
    const a0 = vals[i] - i * step, last = a0 + (vals.length - 1) * step;
    if (a0 < 1 || a0 > D || last < 1 || last > D) return false;
    for (let k = 0; k < vals.length; k++) if (vals[k] && vals[k] !== a0 + k * step) return false;
    return true;
  };
  def('sequence', {
    label: 'Sequence line', kind: 'line', group: 'Lines', color: '#6b6bd6',
    rule: 'Digits along an indigo sequence line go up or down by the same amount each step (or stay the same), e.g. 2-5-8 or 7-6-5.',
    build(it, X) {
      const c = it.cells, D = X.D;
      for (let i = 0; i + 2 < c.length; i++) X.generic([c[i], c[i + 1], c[i + 2]], v => sequenceOk(v, D));
      if (c.length > 3) X.generic(c, v => sequenceOk(v, D));
    }
  });
  def('lockout', {
    label: 'Lockout line', kind: 'line', group: 'Lines', color: '#5f8f86',
    rule: p => `The digits in the diamonds at the ends of a lockout line differ by at least ${SV.param(p, 'lockout', 'diff')}. Digits on the line can't be between the two end digits, or equal to either of them.`,
    build(it, X, p) {
      const c = it.cells, L = c.length, m = SV.param(p, 'lockout', 'diff');
      if (L < 2) return;
      X.rel(c[0], c[L - 1], (a, b) => Math.abs(a - b) >= m);
      for (let i = 1; i < L - 1; i++) { X.rel(c[0], c[i], (a, b) => a !== b); X.rel(c[L - 1], c[i], (a, b) => a !== b); }
      if (L > 2) X.generic(c, vals => {
        const a = vals[0], b = vals[L - 1];
        if (!a || !b) return true;
        const lo = Math.min(a, b), hi = Math.max(a, b);
        for (let i = 1; i < L - 1; i++) { const v = vals[i]; if (v && v >= lo && v <= hi) return false; }
        return true;
      });
    }
  });
  def('doublearrow', {
    label: 'Double arrow', kind: 'line', group: 'Lines', color: '#9a9a9a',
    rule: 'Digits along a double arrow (a line with a circle at each end) sum to the total of the two digits in its circles.',
    build(it, X) {
      const L = it.cells.length, D = X.D;
      if (L < 3) return;
      X.generic(it.cells, vals => {
        let e = 0, eu = 0, s = 0, u = 0;
        for (const k of [0, L - 1]) { if (vals[k]) e += vals[k]; else eu++; }
        for (let i = 1; i < L - 1; i++) { if (vals[i]) s += vals[i]; else u++; }
        return Math.max(e + eu, s + u) <= Math.min(e + eu * D, s + u * D);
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
  // The clue read aloud describes the whole cage: 1522 = "one 5 and two 2s". values: [count, digit, count, digit, …]
  def('lookandsay', {
    label: 'Look-and-say cage', kind: 'cage', group: 'Cages', valued: true, digitClue: 18, color: '#8a4fbf',
    rule: 'Read the clue of a purple look-and-say cage aloud: it lists everything in the cage. E.g. 1522 means the cage holds one 5 and two 2s, and nothing else.',
    build(it, X) {
      const v = it.values || [];
      if (!v.length || v.length % 2) return;
      const need = new Array(10).fill(0);
      for (let k = 0; k < v.length; k += 2) need[v[k + 1]] += v[k];
      const total = need.reduce((a, b) => a + b, 0), L = it.cells.length;
      X.generic(it.cells, vals => {
        if (total !== L) return false;
        const have = new Array(10).fill(0); let u = 0;
        for (const x of vals) { if (x) { if (++have[x] > need[x]) return false; } else u++; }
        return true;
      });
    }
  });
  // A copy of the original's digits, in the same arrangement, at each offset in it.copies.
  def('clone', {
    label: 'Clone', kind: 'cage', group: 'Cages', color: '#d9a441',
    rule: 'Shaded areas of the same colour are clones: they contain the same digits in the same arrangement.',
    build(it, X) {
      for (const cp of SV.cloneCopies(it, X.n)) it.cells.forEach((c, k) => { if (cp[k] !== null) X.rel(c, cp[k], (a, b) => a === b); });
    }
  });

  // Dots between cells
  def('kropkiW', {
    label: 'White kropki', kind: 'edge', group: 'Dots', edgeGroup: 'kropki',
    rule: p => { const d = SV.param(p, 'kropkiW', 'diff'); return d === 1 ? 'Digits separated by a white dot are consecutive.' : `Digits separated by a white dot differ by ${d}.`; },
    build(it, X, p) { const d = SV.param(p, 'kropkiW', 'diff'); X.rel(it.cells[0], it.cells[1], (a, b) => Math.abs(a - b) === d); }
  });
  def('kropkiB', {
    label: 'Black kropki', kind: 'edge', group: 'Dots', edgeGroup: 'kropki',
    rule: p => `Digits separated by a black dot are in a 1:${SV.param(p, 'kropkiB', 'ratio')} ratio.`,
    build(it, X, p) { const r = SV.param(p, 'kropkiB', 'ratio'); X.rel(it.cells[0], it.cells[1], (a, b) => a === r * b || b === r * a); }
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
    label: 'Quadruple', kind: 'vertex', group: 'Dots', valued: true, digitClue: 4,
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
  // All the circles together: a digit in a circle says how many circles hold that digit.
  def('circle', {
    label: 'Counting circle', kind: 'cell', group: 'Cells',
    rule: 'A digit in a circle says how many circles contain that digit.',
    buildAll(items, X) {
      const cells = [...new Set(items.map(it => it.cells[0]))], D = X.D;
      X.generic(cells, vals => {
        const cnt = new Array(10).fill(0); let u = 0;
        for (const v of vals) { if (v) { if (++cnt[v] > v) return false; } else u++; }
        // fits[s]: s more circles can be filled with digits not used yet (each one then fills exactly that many circles)
        let need = 0;
        const fits = [true];
        for (let v = 1; v <= D; v++) {
          if (cnt[v]) need += v - cnt[v];
          else for (let s = 45; s >= v; s--) if (fits[s - v]) fits[s] = true;
        }
        return need <= u && !!fits[u - need];
      });
    }
  });
  // Indexers: the digit in a marked cell says where the cell's own column (row) number goes in its row (column).
  def('colindex', {
    label: 'Column indexer', kind: 'cell', group: 'Cells',
    rule: 'A digit d in a red column indexer cell in column c means that c is in column d of that row.',
    build(it, X) {
      const n = X.n, cell = it.cells[0], r = Math.floor(cell / n), c = cell % n;
      X.unary(cell, v => v <= n);
      for (let j = 0; j < n; j++) if (j !== c) X.rel(cell, r * n + j, (a, b) => a !== j + 1 || b === c + 1);
    }
  });
  def('rowindex', {
    label: 'Row indexer', kind: 'cell', group: 'Cells',
    rule: 'A digit d in a blue row indexer cell in row r means that r is in row d of that column.',
    build(it, X) {
      const n = X.n, cell = it.cells[0], r = Math.floor(cell / n), c = cell % n;
      X.unary(cell, v => v <= n);
      for (let j = 0; j < n; j++) if (j !== r) X.rel(cell, j * n + c, (a, b) => a !== j + 1 || b === r + 1);
    }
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

  def('numroom', {
    label: 'Numbered room', kind: 'outside', group: 'Outside', valued: true,
    rule: 'A clue N outside the grid with a dashed frame is a numbered room: if the first digit from that side is X, the X-th digit from that side is N.',
    build(it, X) {
      const N = it.value;
      if (N == null) return;
      const cells = SV.cellsOf(it, X.n), L = cells.length;
      X.unary(cells[0], v => v <= L && (v !== 1 || N === 1));
      for (let k = 1; k < L; k++) X.rel(cells[0], cells[k], (a, b) => a !== k + 1 || b === N);
    }
  });

  // Cosmetics: drawn only, no rule. Fog of war: what the solver sees, not a rule either.
  for (const [id, label, kind] of [['cosline', 'Line', 'line'], ['coscage', 'Cage', 'cage'], ['cossymbol', 'Symbol', 'cell'], ['costext', 'Text', 'cell'], ['cosbg', 'Background', 'cell']])
    def(id, { label, kind, group: 'Cosmetics', cosmetic: true, rule: '' });
  def('foglight', { label: 'Fog light', kind: 'cell', group: 'Fog', fog: true, rule: '' });
  def('fogtrigger', { label: 'Fog trigger', kind: 'cage', group: 'Fog', fog: true, rule: '' });
  // Styles for cosmetic objects. Every one also has a colour (#rrggbb).
  SV.COS_STYLE = {
    cosline: { width: ['medium', 'thin', 'thick'], pattern: ['solid', 'dashed', 'dotted'], ends: ['none', 'bulb', 'circles', 'arrow'] },
    coscage: { border: ['dashed', 'solid', 'none'], fill: ['none', 'light', 'strong'] },
    cossymbol: { shape: ['circle', 'square', 'diamond', 'triangle', 'star', 'cross', 'dot'], fill: ['solid', 'outline'], size: ['medium', 'small', 'large'] },
    costext: { size: ['medium', 'small', 'large'] },
    cosbg: {}
  };
  SV.COS_COLORS = { cosline: '#e0802a', coscage: '#333333', cossymbol: '#9b59b6', costext: '#1a1a1a', cosbg: '#ffe08a' };
  SV.cleanCosStyle = function (type, s) {
    s = s && typeof s === 'object' ? s : {};
    const out = { color: /^#[0-9a-fA-F]{6}$/.test(s.color) ? s.color.toLowerCase() : SV.COS_COLORS[type] };
    for (const [key, opts] of Object.entries(SV.COS_STYLE[type])) out[key] = opts.includes(s[key]) ? s[key] : opts[0];
    return out;
  };
  SV.FOG_RULE = 'Fog: the grid is hidden under fog. Placing a correct digit clears the fog around it, and some cells may clear more.';

  // ---------- custom constraints ----------
  // A custom constraint is plain data stored in the puzzle (p.custom), so it travels with share
  // links and exports. Its rule is a formula in a small language that is parsed into closures and
  // never eval'd: opening a stranger's puzzle can't run their code.

  // Which cells a formula looks at, per shape. The names a formula may use depend on this.
  SV.CUSTOM_SCOPES = {
    line: ['adjacent', 'allpairs', 'group', 'cell'],
    cage: ['group', 'allpairs', 'cell'],
    edge: ['pair'],
    cell: ['cell', 'neighbours'],
    outside: ['row', 'diagonal'],
    global: ['orthogonal', 'diagonal-pairs', 'king', 'knight', 'every-cell', 'rows-columns']
  };
  SV.SCOPE_LABELS = {
    adjacent: 'Each pair of neighbouring cells along the line (a, then b)',
    allpairs: 'Every pair of cells (a, b)',
    group: 'All the digits together',
    cell: 'Each cell on its own (d)',
    pair: 'The two cells (a = top/left, b = bottom/right)',
    neighbours: 'The marked cell (a) and each orthogonal neighbour (b)',
    row: 'The row or column it points into, read from the clue',
    diagonal: 'The diagonal its arrow points along, read from the clue (like a little killer)',
    orthogonal: 'Every pair of orthogonally neighbouring cells (a = above / left)',
    'diagonal-pairs': 'Every pair of diagonally neighbouring cells (a = the upper one)',
    king: 'Every pair of cells a king\'s move apart (a = above / left)',
    knight: 'Every pair of cells a knight\'s move apart (a = the upper one)',
    'every-cell': 'Every cell on its own (d, with its row r and column c)',
    'rows-columns': 'Every row (left to right) and every column (top to bottom), all digits together'
  };
  // Which set of names (SV.FORMULA_NAMES) a scope's formula uses.
  SV.SCOPE_NAMES = { adjacent: 'pair', allpairs: 'pair', pair: 'pair', neighbours: 'pair', orthogonal: 'pair', 'diagonal-pairs': 'pair', king: 'pair', knight: 'pair',
    cell: 'cell', 'every-cell': 'gcell', group: 'group', row: 'group', diagonal: 'group', 'rows-columns': 'group' };
  SV.FORMULA_NAMES = {
    pair: { a: 'first digit', b: 'second digit', N: 'the clue' },
    cell: { d: 'the digit', i: 'its position (1 = first)', len: 'number of cells', N: 'the clue' },
    gcell: { d: 'the digit', r: 'its row (1 = top)', c: 'its column (1 = left)', box: 'its box or region (1 = first, 0 = none)' },
    group: {
      sum: 'sum', product: 'product', min: 'smallest', max: 'largest', len: 'number of cells', xor: 'bitwise XOR of all digits',
      first: 'first digit', last: 'last digit', distinct: 'number of different digits', odd: 'how many are odd', even: 'how many are even',
      seen: 'how many digits are bigger than every digit before them (skyscrapers seen from the start)', N: 'the clue'
    }
  };
  // name: [min args, max args, group-only?]
  const FUNCS = {
    abs: [1, 1], min: [1, 9], max: [1, 9], popcount: [1, 1], prime: [1, 1], if: [3, 3],
    count: [1, 1, true], at: [1, 1, true], pos: [1, 1, true], sumrange: [2, 2, true]
  };
  const isPrime = x => { if (x < 2 || x !== Math.floor(x)) return false; for (let k = 2; k * k <= x; k++) if (x % k === 0) return false; return true; };
  const pyMod = (x, y) => x - y * Math.floor(x / y);
  const scopeNames = scope => SV.SCOPE_NAMES[scope] || 'group';

  function tokenize(src) {
    const re = /\s*(?:(\d+)|([A-Za-z_]\w*)|(\*\*|\/\/|==|!=|<>|<=|>=|&&|\|\||[-+*/%^&|!<>=(),]))/y, out = [];
    let m;
    while (re.lastIndex < src.length) {
      const at = re.lastIndex;
      if (!src.slice(at).trim()) break;
      m = re.exec(src);
      if (!m) throw new Error(`Unexpected character "${src.slice(at).trim()[0]}"`);
      if (m[1]) out.push({ t: 'num', v: +m[1] });
      else if (m[2]) out.push({ t: 'id', v: m[2] });
      else out.push({ t: 'op', v: m[3] });
    }
    return out;
  }
  // Parses a formula into a function of a context object ({a, b, N} / {d, i, len, N} / group aggregates).
  // Python-like: and/or/not, chained comparisons (1 <= d <= 3), ** power, // floor division, ^ XOR.
  SV.compileFormula = function (src, scope) {
    src = String(src == null ? '' : src);
    if (src.length > 300) throw new Error('Formula is too long (300 characters max).');
    const kind = scopeNames(scope), names = SV.FORMULA_NAMES[kind], uses = new Set();
    const toks = tokenize(src);
    if (!toks.length) throw new Error('The formula is empty.');
    let k = 0;
    const peek = () => toks[k], isOp = v => toks[k] && toks[k].t === 'op' && toks[k].v === v;
    const isWord = v => toks[k] && toks[k].t === 'id' && toks[k].v === v;
    const expect = v => { if (!isOp(v)) throw new Error(`Expected "${v}"` + (toks[k] ? ` before "${toks[k].v}"` : ' at the end')); k++; };
    const bin = (next, ops) => () => {
      let l = next();
      for (;;) {
        const op = ops.find(o => isOp(o)); if (!op) return l;
        k++; const r = next(), a = l;
        l = { '|': c => a(c) | r(c), '^': c => a(c) ^ r(c), '&': c => a(c) & r(c), '+': c => a(c) + r(c), '-': c => a(c) - r(c),
          '*': c => a(c) * r(c), '/': c => a(c) / r(c), '//': c => Math.floor(a(c) / r(c)), '%': c => pyMod(a(c), r(c)) }[op];
      }
    };
    const atom = () => {
      const t = peek();
      if (!t) throw new Error('The formula ends too early.');
      k++;
      if (t.t === 'num') { const v = t.v; return () => v; }
      if (t.t === 'op' && t.v === '(') { const e = orE(); expect(')'); return e; }
      if (t.t !== 'id') throw new Error(`Unexpected "${t.v}"`);
      if (t.v === 'true') return () => 1;
      if (t.v === 'false') return () => 0;
      if (isOp('(')) {
        const f = FUNCS[t.v];
        if (!f) throw new Error(`Unknown function "${t.v}". Functions: ${Object.keys(FUNCS).filter(n => kind === 'group' || !FUNCS[n][2]).join(', ')}.`);
        if (f[2] && kind !== 'group') throw new Error(`"${t.v}()" only works when the rule looks at all the digits together.`);
        k++;
        const args = [];
        if (!isOp(')')) { args.push(orE()); while (isOp(',')) { k++; args.push(orE()); } }
        expect(')');
        if (args.length < f[0] || args.length > f[1]) throw new Error(`"${t.v}()" takes ${f[0] === f[1] ? f[0] : f[0] + ' or more'} value${f[1] > 1 ? 's' : ''}.`);
        const [x, y, z] = args;
        switch (t.v) {
          case 'abs': return c => Math.abs(x(c));
          case 'popcount': return c => popcount(x(c) >>> 0);
          case 'prime': return c => isPrime(x(c)) ? 1 : 0;
          case 'if': return c => x(c) ? y(c) : z(c);
          case 'min': return c => Math.min(...args.map(g => g(c)));
          case 'max': return c => Math.max(...args.map(g => g(c)));
          case 'count': return c => { const v = x(c); let n = 0; for (const w of c.vals) if (w === v) n++; return n; };
          case 'at': return c => { const v = c.vals[x(c) - 1]; return v == null ? NaN : v; };
          case 'pos': return c => c.vals.indexOf(x(c)) + 1;
          // sum of the digits from position i to position j (either order, both included); NaN if out of range
          case 'sumrange': return c => {
            const i = x(c), j = y(c), lo = Math.min(i, j), hi = Math.max(i, j), vals = c.vals;
            if (!(lo >= 1 && hi <= vals.length) || lo !== Math.floor(lo) || hi !== Math.floor(hi)) return NaN;
            let s = 0; for (let q = lo - 1; q < hi; q++) s += vals[q]; return s;
          };
        }
      }
      if (!(t.v in names)) throw new Error(`Unknown name "${t.v}". You can use: ${Object.keys(names).join(', ')}.`);
      uses.add(t.v);
      const name = t.v;
      return c => c[name];
    };
    const powE = () => { const b = atom(); if (isOp('**')) { k++; const e = unE(); return c => b(c) ** e(c); } return b; };
    const unE = () => {
      if (isOp('-')) { k++; const e = unE(); return c => -e(c); }
      if (isOp('+')) { k++; return unE(); }
      return powE();
    };
    const mulE = bin(unE, ['*', '//', '/', '%']);
    const addE = bin(mulE, ['+', '-']);
    const andB = bin(addE, ['&']);
    const xorB = bin(andB, ['^']);
    const orB = bin(xorB, ['|']);
    const CMP = { '==': (x, y) => x === y, '=': (x, y) => x === y, '!=': (x, y) => x !== y, '<>': (x, y) => x !== y,
      '<': (x, y) => x < y, '<=': (x, y) => x <= y, '>': (x, y) => x > y, '>=': (x, y) => x >= y };
    const cmpE = () => {
      const first = orB(), terms = [first], ops = [];
      while (toks[k] && toks[k].t === 'op' && CMP[toks[k].v]) { ops.push(CMP[toks[k].v]); k++; terms.push(orB()); }
      if (!ops.length) return first;
      return c => { let l = terms[0](c); for (let j = 0; j < ops.length; j++) { const r = terms[j + 1](c); if (!ops[j](l, r)) return 0; l = r; } return 1; };
    };
    const notE = () => { if (isWord('not') || isOp('!')) { k++; const e = notE(); return c => e(c) ? 0 : 1; } return cmpE(); };
    const andE = () => { let l = notE(); while (isWord('and') || isOp('&&')) { k++; const a = l, r = notE(); l = c => a(c) && r(c); } return l; };
    function orE() { let l = andE(); while (isWord('or') || isOp('||')) { k++; const a = l, r = andE(); l = c => a(c) || r(c); } return l; }
    const fn = orE();
    if (k < toks.length) throw new Error(`Unexpected "${toks[k].v}"`);
    return { fn, uses };
  };

  // Fills the aggregates a "group" formula reads, for one assignment of digits. The solver calls
  // this a lot, so it reuses one context object and computes only what the formula uses.
  function groupFiller(uses) {
    const need = n => uses.has(n);
    const nSum = need('sum'), nProd = need('product'), nMin = need('min'), nMax = need('max'), nXor = need('xor'),
      nOdd = need('odd') || need('even'), nDist = need('distinct'), nSeen = need('seen');
    return (c, vals) => {
      let sum = 0, product = 1, min = 99, max = 0, xor = 0, odd = 0, seen = 0, top = 0, vis = 0;
      for (let j = 0; j < vals.length; j++) {
        const v = vals[j];
        if (nSum) sum += v; if (nProd) product *= v; if (nMin && v < min) min = v; if (nMax && v > max) max = v;
        if (nXor) xor ^= v; if (nOdd && (v & 1)) odd++; if (nDist) seen |= 1 << v;
        if (nSeen && v > top) { top = v; vis++; }
      }
      c.vals = vals; c.sum = sum; c.product = product; c.min = min; c.max = max; c.xor = xor; c.seen = vis;
      c.odd = odd; c.even = vals.length - odd; c.len = vals.length; c.first = vals[0]; c.last = vals[vals.length - 1]; c.distinct = popcount(seen);
      return c;
    };
  }

  SV.groupContext = (vals, N) => groupFiller({ has: () => true })({ N }, vals);

  // Turns a stored definition into an entry of SV.TYPES.
  function customType(d) {
    const t = { id: d.id, custom: true, def: d, label: d.label, kind: d.kind, group: 'Custom', valued: d.valued, color: d.style.color,
      rule: d.rule || `${d.label}: ${d.formula || 'digits don\'t repeat'}.` };
    if (d.kind === 'edge') t.edgeGroup = d.id;
    let fn = null, uses = null;
    if (d.formula.trim()) { try { ({ fn, uses } = SV.compileFormula(d.formula, d.scope)); } catch (e) { t.error = e.message; } }
    // pair rules only ever see digits 1..9: tabulate once so the solver's inner loops do a lookup
    const pairFn = N => {
      const tab = new Uint8Array(100);
      for (let a = 1; a <= 9; a++) for (let b = 1; b <= 9; b++) tab[a * 10 + b] = fn({ a, b, N }) ? 1 : 0;
      return (a, b) => tab[a * 10 + b] === 1;
    };
    // A group formula can only judge complete assignments. distinct: the cells can't repeat (a house,
    // or "unique"), so partial assignments with a repeat are rejected early, which makes the solver's
    // GAC enumeration cheap enough to allow a bigger budget on long groups (measured on rows of 9).
    const groupTest = (cells, N, distinct) => {
      const fill = groupFiller(uses), ctx = { N };
      // complete assignments are cached by their digits: a typed array for small groups, a capped map otherwise
      const small = cells.length <= 5, memo = small ? new Uint8Array(10 ** cells.length) : new Map();
      return vals => {
        let key = 0;
        for (let j = 0; j < vals.length; j++) { const v = vals[j]; if (!v) return !distinct || distinctKnown(vals); key = key * 10 + v; }
        const m = small ? memo[key] : memo.get(key);
        if (m) return m === 1;
        const ok = !(distinct && !distinctKnown(vals)) && !!fn(fill(ctx, vals));
        if (small) memo[key] = ok ? 1 : 2; else if (memo.size < 300000) memo.set(key, ok ? 1 : 2);
        return ok;
      };
    };
    const addGroup = (X, cells, N, distinct) => X.generic(cells, groupTest(cells, N, distinct), distinct && cells.length > 5 ? 600000 : 0);
    t.build = (it, X) => {
      if (t.error || d.kind === 'global') return;
      const cells = d.kind === 'outside' ? SV.cellsOf(it, X.n) : it.cells;
      if (!cells.length) return;
      if (d.unique) X.alldiff(cells);
      if (!fn) return;
      let N = it.value;
      if (N == null || N === '') { if (d.valued && d.dflt == null) return; N = d.dflt == null ? 0 : d.dflt; }
      const pair = SV.SCOPE_NAMES[d.scope] === 'pair' ? pairFn(N) : null;
      switch (d.scope) {
        case 'adjacent': pairsAlong(cells, 1, X, pair); break;
        case 'allpairs': for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) X.rel(cells[i], cells[j], pair); break;
        case 'pair': X.rel(cells[0], cells[1], pair); break;
        case 'neighbours': for (const nb of X.orth(cells[0])) X.rel(cells[0], nb, pair); break;
        case 'cell': cells.forEach((c, i) => X.unary(c, v => !!fn({ d: v, i: i + 1, len: cells.length, N }))); break;
        default: addGroup(X, cells, N, d.unique || d.scope === 'row');   // group, row (a house: no repeats), diagonal
      }
    };
    // a whole-grid rule: applied by buildModel when the puzzle switches it on (p.global[id])
    t.buildGlobal = (X, p) => {
      if (t.error || !fn) return;
      const n = X.n, inside = (r, c) => r >= 0 && c >= 0 && r < n && c < n;
      const moves = { orthogonal: [[0, 1], [1, 0]], 'diagonal-pairs': [[1, 1], [1, -1]], king: [[0, 1], [1, 0], [1, 1], [1, -1]],
        knight: [[1, 2], [2, 1], [1, -2], [2, -1]] }[d.scope];
      if (moves) {
        const pair = pairFn(0);
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) for (const [dr, dc] of moves)
          if (inside(r + dr, c + dc)) X.rel(r * n + c, (r + dr) * n + c + dc, pair);
      } else if (d.scope === 'every-cell') {
        for (let i = 0; i < n * n; i++) {
          const ctx = { r: Math.floor(i / n) + 1, c: i % n + 1, box: X.regionOf(i) + 1 };
          X.unary(i, v => { ctx.d = v; return !!fn(ctx); });
        }
      } else if (d.scope === 'rows-columns') {
        for (let k = 0; k < n; k++) {
          const row = [], col = [];
          for (let j = 0; j < n; j++) { row.push(k * n + j); col.push(j * n + k); }
          addGroup(X, row, 0, true); addGroup(X, col, 0, true);
        }
      }
    };
    return t;
  }

  const ENUM = {
    line: { width: ['medium', 'thin', 'thick'], pattern: ['solid', 'dashed', 'dotted'], ends: ['none', 'bulb', 'circles'] },
    cage: { border: ['dashed', 'solid', 'none'], fill: ['none', 'light', 'strong'] },
    edge: { shape: ['dot', 'ring', 'square', 'letter'] },
    cell: { shape: ['circle', 'square', 'diamond', 'tint'] },
    outside: { frame: ['none', 'circle', 'square'] },
    global: {}
  };
  SV.CUSTOM_STYLE_OPTIONS = ENUM;
  // Validates a definition from anywhere (share link, file, library): unknown fields are dropped,
  // text is length-limited and colours must be #rrggbb, so nothing can be injected into the page.
  SV.cleanCustom = function (d) {
    if (!d || typeof d !== 'object' || !SV.CUSTOM_SCOPES[d.kind]) return null;
    const id = String(d.id || '');
    if (!/^[A-Za-z][\w-]{0,39}$/.test(id) || (T[id] && !T[id].custom)) return null;
    const kind = d.kind, str = (s, n) => String(s == null ? '' : s).slice(0, n);
    const s = d.style && typeof d.style === 'object' ? d.style : {};
    const style = { color: /^#[0-9a-fA-F]{6}$/.test(s.color) ? s.color.toLowerCase() : '#888888' };
    for (const [key, opts] of Object.entries(ENUM[kind])) style[key] = opts.includes(s[key]) ? s[key] : opts[0];
    if (kind === 'cage') style.prefix = str(s.prefix, 3);
    if (kind === 'edge') style.letter = str(s.letter, 2);
    // lines and cages may take a clue and forbid repeats; outside clues always take a clue
    const canClue = kind === 'line' || kind === 'cage', valued = kind === 'outside' || (canClue && !!d.valued);
    const dflt = valued && d.dflt !== '' && d.dflt != null && Number.isFinite(+d.dflt) ? Math.round(+d.dflt) : null;
    return {
      id, label: str(d.label, 40).trim() || 'Custom constraint', kind,
      scope: SV.CUSTOM_SCOPES[kind].includes(d.scope) ? d.scope : SV.CUSTOM_SCOPES[kind][0],
      formula: str(d.formula, 300), unique: canClue && !!d.unique, valued, dflt,
      rule: str(d.rule, 600), style
    };
  };
  // Registers the puzzle's custom types (replacing those of any previous puzzle).
  SV.setCustom = function (list) {
    for (const id of Object.keys(T)) if (T[id].custom) delete T[id];
    for (const d of list || []) if (d && !T[d.id]) T[d.id] = customType(d);
  };

  // Built-in examples of custom constraints. Their ids match the old hand-coded types, so older
  // puzzles and share links that use 'hamming' / 'xor' keep working (see normalize in app.js).
  SV.CUSTOM_EXAMPLES = [
    { id: 'hamming', label: 'Hamming line', kind: 'line', scope: 'adjacent', formula: 'popcount(a ^ b) == 1',
      rule: 'Hamming lines (teal): write digits in binary, 1 = 0001 … 9 = 1001. Adjacent digits on a Hamming line differ in exactly one binary place, e.g. 5 (0101) and 7 (0111).',
      style: { color: '#14a3a3', width: 'medium', pattern: 'dashed', ends: 'none' } },
    { id: 'xor', label: 'XOR cage', kind: 'cage', scope: 'group', formula: 'xor == N', unique: true, valued: true, dflt: 0,
      rule: 'Grey XOR cages: digits don\'t repeat. Write the digits in binary and stack them: every column contains an even number of 1s, i.e. the bitwise XOR of the digits is 0. If the cage has a clue (⊕N), the XOR of its digits equals N instead.',
      style: { color: '#555555', border: 'dashed', fill: 'light', prefix: '⊕' } }
  ];

  SV.GLOBALS = [
    ['diag1', 'Diagonal ↘', 'Digits may not repeat on the ↘ diagonal.'],
    ['diag2', 'Diagonal ↗', 'Digits may not repeat on the ↗ diagonal.'],
    ['antiking', 'Anti-king', 'Cells a king\'s move apart cannot contain the same digit.'],
    ['antiknight', 'Anti-knight', 'Cells a knight\'s move apart cannot contain the same digit.'],
    ['nonconsec', 'Non-consecutive', 'Orthogonally adjacent cells cannot contain consecutive digits.'],
    ['disjoint', 'Disjoint groups', 'Cells in the same position within their boxes cannot contain the same digit.'],
    ['negW', 'Negative white dots', p => {
      const ds = SV.param(p, 'negW', 'diffs');
      return ds.length === 1 && ds[0] === 1 ? 'All possible white dots are given: neighbours with no dot are not consecutive.'
        : `All possible white dots are given: neighbours with no dot don't differ by ${listOr(ds)}.`;
    }],
    ['negB', 'Negative black dots', p => `All possible black dots are given: neighbours with no dot are not in a ${listOr(SV.param(p, 'negB', 'ratios').map(r => '1:' + r))} ratio.`],
    ['negX', 'Negative X', 'All possible X\'s are given: neighbours with no X or V do not sum to 10.'],
    ['negV', 'Negative V', 'All possible V\'s are given: neighbours with no X or V do not sum to 5.'],
    ['gentropy', 'Global entropy', p => {
      const gs = SV.param(p, 'gentropy', 'groups');
      return gs.length === 3 ? `Every 2×2 square of cells contains a low (${gs[0].join(',')}), a middle (${gs[1].join(',')}) and a high (${gs[2].join(',')}) digit.`
        : `Every 2×2 square of cells contains a digit from each of ${groupsText(gs)}.`;
    }]
  ];
  SV.globalRule = (g, p) => typeof g[2] === 'function' ? g[2](p) : g[2];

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
      // limit: how many combinations GAC may enumerate (smaller for tests that can't judge partial assignments)
      generic(cells, test, limit) { if (cells.length) add({ k: 2, cells: cells.slice(), test, limit: limit || GAC_LIMIT }); },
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
      const white = new Set(), black = new Set(), xv = new Set();
      for (const it of p.items) {
        const t = T[it.type]; if (!t || t.kind !== 'edge' || t.custom) continue;
        const key = Math.min(...it.cells) + '-' + Math.max(...it.cells);
        (it.type === 'kropkiW' ? white : it.type === 'kropkiB' ? black : xv).add(key);
      }
      // a dot of one colour can also lift the other colour's negative rule from its pair (both do by default)
      const wOver = SV.param(p, 'kropkiW', 'override'), bOver = SV.param(p, 'kropkiB', 'override');
      const diffs = SV.param(p, 'negW', 'diffs'), ratios = SV.param(p, 'negB', 'ratios');
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
        if (!inside(r + dr, c + dc)) continue;
        const a = r * n + c, b = (r + dr) * n + c + dc, key = a + '-' + b;
        if (G.negW && diffs.length && !white.has(key) && !(bOver && black.has(key))) { rule('negW'); X.rel(a, b, (x, y) => !diffs.includes(Math.abs(x - y))); }
        if (G.negB && ratios.length && !black.has(key) && !(wOver && white.has(key))) { rule('negB'); X.rel(a, b, (x, y) => !ratios.some(q => x === q * y || y === q * x)); }
        if (!xv.has(key)) {
          if (G.negX) { rule('negX'); X.rel(a, b, (x, y) => x + y !== 10); }
          if (G.negV) { rule('negV'); X.rel(a, b, (x, y) => x + y !== 5); }
        }
      }
    }
    if (G.gentropy) {
      // every 2×2 square needs a digit from each group: groups not yet seen must fit in its empty cells
      const gi = groupIndex(SV.param(p, 'gentropy', 'groups')), K = Math.max(...gi) + 1;
      rule('gentropy');
      for (let r = 0; r + 1 < n; r++) for (let c = 0; c + 1 < n; c++) {
        const a = r * n + c;
        X.generic([a, a + 1, a + n, a + n + 1], vals => {
          let seen = 0, u = 0;
          for (const v of vals) { if (v) { if (gi[v] >= 0) seen |= 1 << gi[v]; } else u++; }
          return K - POP[seen << 1] <= u;
        });
      }
    }
    for (const id of Object.keys(G)) {
      const t = T[id];
      if (G[id] && t && t.custom && t.kind === 'global') { SRC = { kind: 'global', id, name: t.label }; t.buildGlobal(X, p); }
    }
    p.items.forEach((it, ix) => { const t = T[it.type]; SRC = { kind: 'item', ix, it }; if (t && t.build) t.build(it, X, p); });
    // types whose objects make one rule together (counting circles)
    for (const id of Object.keys(T)) {
      if (!T[id].buildAll) continue;
      const its = p.items.filter(it => it.type === id);
      if (its.length) { SRC = { kind: 'global', id, name: T[id].label + 's' }; T[id].buildAll(its, X, p); }
    }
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
    // Up to con.limit (default GAC_LIMIT) combinations are always enumerated. Bigger ones are tried with a budget;
    // con.skip remembers a search-space size that ran out, so this constraint stops retrying.
    const limit = con.limit || GAC_LIMIT;
    if (prod === 1 || (prod > limit && (!deepGAC || prod >= con.skip))) return knownOnly();
    // generalized arc consistency: find one supporting completion for every candidate (memoised)
    const memo = con._m || (con._m = new Map());
    let sup = memo.get(key);
    if (sup === OVER) return knownOnly();
    if (sup === undefined) {
      // The budget counts test() calls, so a big constraint whose test rejects partial fillings early
      // (a 9-cell line inside a box) is still checked, and a loose one is given up on quickly.
      let budget = prod > limit ? GAC_BUDGET : Infinity;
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
    if (t.valued) v = t.digitClue ? ' ' + (it.values || []).join('') : it.value != null && it.value !== '' ? ' ' + it.value : '';
    if (t.kind === 'line' || t.kind === 'edge') return `${t.label}${v} ${nm(cells[0])}–${nm(cells[cells.length - 1])}`;
    if (t.kind === 'outside') {
      const [r] = it.o;
      const diag = it.type === 'littlekiller' || (t.custom && t.def.scope === 'diagonal');
      return `${t.label}${v} on ` + (diag ? `the diagonal from ${nm(cells[0])}` : r < 0 || r >= n ? `column ${cells[0] % n + 1}` : `row ${Math.floor(cells[0] / n) + 1}`);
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
    const key = JSON.stringify([p.size, p.digits, p.squish, p.regions, p.givens, p.global, p.params, p.items, p.custom]);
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
    SV.setCustom((p.custom || []).map(SV.cleanCustom).filter(Boolean));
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
    for (const g of SV.GLOBALS) if (p.global && p.global[g[0]]) out.push(SV.globalRule(g, p));
    for (const id of Object.keys(T)) if (T[id].custom && T[id].kind === 'global' && p.global && p.global[id]) out.push(T[id].rule);
    const used = new Set(p.items.map(i => i.type));
    for (const id of Object.keys(T)) if (used.has(id)) {
      let r = SV.ruleOf(id, p);
      if (!r) continue;
      if (id === 'sandwich') r = r.replace('lowest and highest digit', `1 and the ${D}`);
      out.push(r);
    }
    if (used.has('foglight') || used.has('fogtrigger')) out.push(SV.FOG_RULE);
    return out.join('\n');
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SV;
  root.SV = SV;
})(typeof self !== 'undefined' ? self : this);
