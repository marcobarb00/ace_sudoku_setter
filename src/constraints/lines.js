// Line constraints. Each is drawn from its `color` and `look` unless it has its own `draw`.
import { pairsAlong, sequenceOk } from './helpers.js';
import { param, defaultGroups, groupIndex } from '../core/params.js';
import { groupsText } from '../core/text.js';
import { KIND_HELP, lineSvg, lineSCL, lineIcon } from './kinds.js';
import { S, f } from '../render/geometry.js';
import { pathD, toward } from '../render/shapes.js';

const ALL = [];
export default ALL;
// drawn, shown in the palette and exported from `color` and `look` (see kinds.js) unless the type has its own
const line = d => ALL.push(Object.assign({ kind: 'line', group: 'Lines',
  draw(it, g) { return lineSvg(this, it, g); }, toSCL(it, b) { lineSCL(this, it, b); }, icon: t => lineIcon(t) }, d));

line({
  id: 'thermo', label: 'Thermometer', color: '#c4c4c4', look: { width: .3, bulb: true },
  rule: 'Digits along a thermometer strictly increase from the bulb end.',
  build(it, X) { pairsAlong(it.cells, 1, X, (a, b) => a < b); }
});
line({
  id: 'slowthermo', label: 'Slow thermo', color: '#c4c4c4', look: { width: .3, bulb: true, dots: true },
  rule: 'Digits along a slow thermometer (dotted) increase or stay the same from the bulb end.',
  build(it, X) { pairsAlong(it.cells, 1, X, (a, b) => a <= b); }
});
line({
  id: 'arrow', label: 'Arrow', color: '#9a9a9a', look: { width: .05 },
  rule: 'Digits along an arrow sum to the digit in its circle. Digits may repeat on an arrow if allowed by other rules.',
  build(it, X) {
    const D = X.D;
    X.generic(it.cells, vals => {
      const b = vals[0]; let s = 0, u = 0;
      for (let i = 1; i < vals.length; i++) { const v = vals[i]; if (v) s += v; else u++; }
      if (b) return u ? (s + u <= b && s + u * D >= b) : s === b;
      return s + u <= D;
    });
  },
  draw(it, g) {
    const col = this.color, pts = it.cells.map(g.ctr), [bx, by] = pts[0], R = .38 * S;
    let s = `<circle cx="${bx}" cy="${by}" r="${R}" fill="#fff" fill-opacity=".6" stroke="${col}" stroke-width="3"/>`;
    if (pts.length > 1) {
      const ps = [toward(pts[0], pts[1], R)].concat(pts.slice(1));
      s += `<path d="${pathD(ps)}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
      const [ex, ey] = ps[ps.length - 1], [px, py] = ps[ps.length - 2];
      const a = Math.atan2(ey - py, ex - px), h = .24 * S;
      const p1 = [ex - h * Math.cos(a - .55), ey - h * Math.sin(a - .55)], p2 = [ex - h * Math.cos(a + .55), ey - h * Math.sin(a + .55)];
      s += `<path d="M${f(p1[0])} ${f(p1[1])}L${f(ex)} ${f(ey)}L${f(p2[0])} ${f(p2[1])}" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    return s;
  },
  icon: t => `<circle cx="5" cy="18" r="3.5" fill="none" stroke="${t.color}" stroke-width="2"/><path d="M8 14L11 9L19 13M15 10l4 3-4.5 1" fill="none" stroke="${t.color}" stroke-width="2" stroke-linecap="round"/>`,
  toSCL(it, b) {
    const col = this.color, pts = it.cells.map(b.ctr);
    b.disc(b.out.overlays, pts[0], .76, b.hexA('#ffffff', .6), col, 3);
    if (pts.length > 1) b.out.arrows.push({ wayPoints: [b.arrowFrom(pts[0], pts[1], .38)].concat(pts.slice(1)), color: col, thickness: 3, headLength: .3 });
  }
});
line({
  id: 'renban', label: 'Renban', color: '#d68cf0', look: { width: .3, opacity: .72 },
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
line({
  id: 'nabner', label: 'Nabner', color: '#f2c94c', look: { width: .3 },
  rule: 'Yellow nabner lines contain non-repeating digits, no two of which are consecutive.',
  build(it, X) {
    const c = it.cells;
    for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) X.rel(c[i], c[j], (a, b) => Math.abs(a - b) > 1);
  }
});
line({
  id: 'gwhisper', label: 'German whispers', color: '#5ec23c', look: { width: .2 },
  rule: 'Adjacent digits on a green German whispers line differ by at least 5.',
  build(it, X) { pairsAlong(it.cells, 1, X, (a, b) => Math.abs(a - b) >= 5); }
});
line({
  id: 'dwhisper', label: 'Dutch whispers', color: '#f28c28', look: { width: .2 },
  rule: 'Adjacent digits on an orange Dutch whispers line differ by at least 4.',
  build(it, X) { pairsAlong(it.cells, 1, X, (a, b) => Math.abs(a - b) >= 4); }
});
line({
  id: 'palindrome', label: 'Palindrome', color: '#a4a4a4', look: { width: .2 },
  rule: 'Grey palindrome lines read the same in both directions.',
  build(it, X) {
    const c = it.cells, L = c.length;
    for (let i = 0; i < L - 1 - i; i++) X.rel(c[i], c[L - 1 - i], (a, b) => a === b);
  }
});
line({
  id: 'zipper', label: 'Zipper', color: '#b8a3ea', look: { width: .2 },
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
line({
  id: 'between', label: 'Between line', color: '#7cc2ef', look: { width: .08, ends: 'circles' },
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
line({
  id: 'regionsum', label: 'Region sum line', color: '#4b8fe2', look: { width: .12 },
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
line({
  id: 'entropic', label: 'Entropic line', color: '#f07a7a', look: { width: .2 },
  params: [{ key: 'groups', label: 'Digit groups', type: 'groups', min: 2, max: 5, dflt: p => defaultGroups(p.digits),
    hint: 'one group per set of consecutive cells, e.g. 123/456/789 or 12/345/67/89' }],
  rule(p) {
    const gs = param(p, 'entropic', 'groups'), D = p.digits;
    const std = JSON.stringify(gs) === JSON.stringify(defaultGroups(D)) && gs.length === 3;
    return std ? `Any three consecutive cells on a salmon entropic line contain one low (${gs[0].join(',')}), one middle (${gs[1].join(',')}) and one high (${gs[2].join(',')}) digit.`
      : `Any ${gs.length} consecutive cells on a salmon entropic line contain one digit from each of ${groupsText(gs)}.`;
  },
  build(it, X, p) {
    const gs = param(p, 'entropic', 'groups'), gi = groupIndex(gs);
    for (const c of it.cells) X.unary(c, v => gi[v] >= 0);
    const fn = (a, b) => gi[a] !== gi[b];
    for (let dist = 1; dist < gs.length; dist++) pairsAlong(it.cells, dist, X, fn);
  }
});
line({
  id: 'modular', label: 'Modular line', color: '#b3854f', look: { width: .2 },
  params: [{ key: 'mod', label: 'Modulus', type: 'int', min: 2, max: 5, dflt: () => 3 }],
  rule(p) {
    const m = param(p, 'modular', 'mod'), sets = [];
    for (let r = 1; r <= m; r++) { const s = []; for (let v = r; v <= p.digits; v += m) s.push(v); if (s.length) sets.push(s); }
    return `Any ${m === 3 ? 'three' : m} consecutive cells on a brown modular line contain one digit from each of ${groupsText(sets)}.`;
  },
  build(it, X, p) {
    const m = param(p, 'modular', 'mod'), fn = (a, b) => a % m !== b % m;
    for (let dist = 1; dist < m; dist++) pairsAlong(it.cells, dist, X, fn);
  }
});
line({
  id: 'parity', label: 'Parity line', color: '#e05b9c', look: { width: .12 },
  rule: 'Adjacent digits on a magenta parity line alternate between odd and even.',
  build(it, X) { pairsAlong(it.cells, 1, X, (a, b) => (a + b) % 2 === 1); }
});
line({
  id: 'whisper', label: 'Whispers', color: '#7d9b2c', look: { width: .2 },
  params: [{ key: 'diff', label: 'Minimum difference', type: 'int', min: 1, max: 8, dflt: () => 3 }],
  rule: p => `Adjacent digits on an olive whispers line differ by at least ${param(p, 'whisper', 'diff')}.`,
  build(it, X, p) { const d = param(p, 'whisper', 'diff'); pairsAlong(it.cells, 1, X, (a, b) => Math.abs(a - b) >= d); }
});
line({
  id: 'sequence', label: 'Sequence line', color: '#6b6bd6', look: { width: .15 },
  rule: 'Digits along an indigo sequence line go up or down by the same amount each step (or stay the same), e.g. 2-5-8 or 7-6-5.',
  build(it, X) {
    const c = it.cells, D = X.D;
    for (let i = 0; i + 2 < c.length; i++) X.generic([c[i], c[i + 1], c[i + 2]], v => sequenceOk(v, D));
    if (c.length > 3) X.generic(c, v => sequenceOk(v, D));
  }
});
line({
  id: 'lockout', label: 'Lockout line', color: '#5f8f86', look: { width: .12, ends: 'diamonds' },
  help: KIND_HELP.line + ' The diamonds go at both ends.',
  params: [{ key: 'diff', label: 'Ends differ by at least', type: 'int', min: 1, max: 8, dflt: p => Math.floor(p.digits / 2) }],
  rule: p => `The digits in the diamonds at the ends of a lockout line differ by at least ${param(p, 'lockout', 'diff')}. Digits on the line can't be between the two end digits, or equal to either of them.`,
  build(it, X, p) {
    const c = it.cells, L = c.length, m = param(p, 'lockout', 'diff');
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
  },
  icon: '<path d="M5 18L11 9L19 13" fill="none" stroke="#5f8f86" stroke-width="2.2"/><path d="M5 13.5L9.5 18L5 22.5L.5 18Z" fill="#fff" stroke="#5f8f86" stroke-width="1.6"/><path d="M19 8.5L23.5 13L19 17.5L14.5 13Z" fill="#fff" stroke="#5f8f86" stroke-width="1.6"/>'
});
line({
  id: 'doublearrow', label: 'Double arrow', color: '#9a9a9a', look: { width: .05 },
  help: KIND_HELP.line + ' The circles go at both ends.',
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
  },
  // a thin line between two circles, starting and ending at their edges
  draw(it, g) {
    const col = this.color, pts = it.cells.map(g.ctr), R = .38 * S, a = pts[0], b = pts[pts.length - 1];
    let s = '';
    if (pts.length > 1) {
      const ps = [toward(a, pts[1], R)].concat(pts.slice(1, -1), [toward(b, pts[pts.length - 2], R)]);
      s += `<path d="${pathD(ps)}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    for (const p of pts.length > 1 ? [a, b] : [a]) s += `<circle cx="${p[0]}" cy="${p[1]}" r="${R}" fill="#fff" fill-opacity=".6" stroke="${col}" stroke-width="3"/>`;
    return s;
  },
  icon: '<path d="M8.5 15.5L15.5 8.5" stroke="#9a9a9a" stroke-width="2"/><circle cx="6" cy="18" r="3.5" fill="#fff" stroke="#9a9a9a" stroke-width="2"/><circle cx="18" cy="6" r="3.5" fill="#fff" stroke="#9a9a9a" stroke-width="2"/>',
  toSCL(it, b) {
    const col = this.color, pts = it.cells.map(b.ctr), R = .38;
    if (pts.length > 1) b.line([b.arrowFrom(pts[0], pts[1], R)].concat(pts.slice(1, -1), [b.arrowFrom(pts[pts.length - 1], pts[pts.length - 2], R)]), col, 3);
    for (const p of pts.length > 1 ? [pts[0], pts[pts.length - 1]] : [pts[0]]) b.disc(b.out.overlays, p, .76, b.hexA('#ffffff', .6), col, 3);
  }
});
