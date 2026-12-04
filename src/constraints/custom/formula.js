// The formula language of custom constraints: a condition parsed into closures, never eval'd, so opening a
// stranger's puzzle can't run their code. Python-like: and/or/not, chained comparisons (1 <= d <= 3),
// ** power, // floor division, ^ XOR.
import { popcount } from '../../core/bits.js';

// Which cells a formula looks at, per shape. The names a formula may use depend on this.
export const CUSTOM_SCOPES = {
  line: ['adjacent', 'allpairs', 'group', 'cell'],
  cage: ['group', 'allpairs', 'cell'],
  edge: ['pair'],
  cell: ['cell', 'neighbours'],
  outside: ['row', 'diagonal'],
  global: ['orthogonal', 'diagonal-pairs', 'king', 'knight', 'every-cell', 'rows-columns']
};
export const SCOPE_LABELS = {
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
// Which set of names (FORMULA_NAMES) a scope's formula uses.
export const SCOPE_NAMES = { adjacent: 'pair', allpairs: 'pair', pair: 'pair', neighbours: 'pair', orthogonal: 'pair', 'diagonal-pairs': 'pair', king: 'pair', knight: 'pair',
  cell: 'cell', 'every-cell': 'gcell', group: 'group', row: 'group', diagonal: 'group', 'rows-columns': 'group' };
export const FORMULA_NAMES = {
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
export const scopeNames = scope => SCOPE_NAMES[scope] || 'group';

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
export function compileFormula(src, scope) {
  src = String(src == null ? '' : src);
  if (src.length > 300) throw new Error('Formula is too long (300 characters max).');
  const kind = scopeNames(scope), names = FORMULA_NAMES[kind], uses = new Set();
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
}

// Fills the aggregates a "group" formula reads, for one assignment of digits. The solver calls
// this a lot, so it reuses one context object and computes only what the formula uses.
export function groupFiller(uses) {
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

export const groupContext = (vals, N) => groupFiller({ has: () => true })({ N }, vals);
