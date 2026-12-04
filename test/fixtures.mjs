// Test puzzles that together use every constraint type, global rule, setting and grid size.
// Plain data, independent of the app's code, so the same fixtures check the app before and after changes.

import fs from 'node:fs';

const BOX = { 4: [2, 2], 6: [2, 3], 8: [2, 4], 9: [3, 3] };
function regions(n) {
  const b = BOX[n], out = new Array(n * n).fill(-1);
  if (!b) return out;
  const [bh, bw] = b, perRow = n / bw;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) out[r * n + c] = Math.floor(r / bh) * perRow + Math.floor(c / bw);
  return out;
}
function blank(n = 9, squish = false) {
  if (squish) n = 7;
  return { v: 1, title: '', author: '', rules: '', size: n, digits: squish ? 9 : n, squish, regions: squish ? new Array(49).fill(-1) : regions(n),
    givens: new Array(n * n).fill(0), global: {}, params: {}, items: [], custom: [] };
}
const cells = (s, n = 9) => s.trim().split(/\s+/).map(t => { const m = /r(\d+)c(\d+)/.exec(t); return (m[1] - 1) * n + (m[2] - 1); });
const givens = (p, str) => { [...str].forEach((ch, i) => { p.givens[i] = ch === '.' ? 0 : +ch; }); return p; };
const make = (n, fn, squish) => { const p = blank(n, squish); fn(p); return p; };
const add = (p, type, s, extra) => p.items.push(Object.assign({ type, cells: cells(s, p.size) }, extra));

// Items made to agree with the solution of classic-easy (static data, see test/README.md), so these are solvable and quick.
const GEN = JSON.parse(fs.readFileSync(new URL('./fixtures-gen.json', import.meta.url), 'utf8'));

export const fixtures = [
  { name: 'classic-easy', puzzle: make(9, p => {
    p.title = 'Classic easy';
    givens(p, '..3.2.6..9..3.5..1..18.64....81.29..7.......8..67.82....26.95..8..2.3..9..5.1.3..');
  }) },
  { name: 'classic-pairs', puzzle: make(9, p => {
    p.title = 'Classic with pairs';
    givens(p, '4.....938.32.941...953..24.37.6.9..4529..16736.47.3.9.957..83....39..4..24..3.7.9');
  }) },
  { name: 'miracle', puzzle: make(9, p => {
    p.title = 'Miracle'; p.author = 'test';
    p.global = { antiking: true, antiknight: true, nonconsec: true };
    p.givens[4 * 9 + 2] = 1; p.givens[5 * 9 + 6] = 2;
  }) },
  { name: 'outside', puzzle: make(6, p => {
    p.items.push({ type: 'sandwich', o: [-1, 1], value: 7 });
    p.items.push({ type: 'skyscraper', o: [2, -1], value: 3 });
    p.items.push({ type: 'xsum', o: [6, 3], value: 10 });
    p.items.push({ type: 'numroom', o: [4, 6], value: 5 });
    p.items.push({ type: 'littlekiller', o: [-1, -1], d: [1, 1], value: 21 });
    p.items.push({ type: 'littlekiller', o: [6, 2], d: [-1, 1], value: null });
    p.items.push({ type: 'sandwich', o: [0, 6], value: 0 });
  }) },
  { name: 'globals', puzzle: make(9, p => {
    p.global = { diag1: true, diag2: true, disjoint: true, negW: true, negB: true, negX: true, negV: true };
    add(p, 'kropkiW', 'r1c1 r1c2'); add(p, 'kropkiB', 'r1c2 r2c2'); add(p, 'kropkiB', 'r5c5 r5c6'); add(p, 'kropkiW', 'r5c6 r6c6');
    add(p, 'xvX', 'r9c9 r9c8'); add(p, 'xvV', 'r8c8 r9c8');
    p.givens[0] = 3;
  }) },
  { name: 'gentropy', puzzle: make(6, p => {
    p.global = { gentropy: true, antiking: true };
    p.givens[0] = 1; p.givens[7] = 4;
  }) },
  { name: 'params', puzzle: make(9, p => {
    p.params = { whisper: { diff: 4 }, kropkiW: { diff: 2, override: false }, kropkiB: { ratio: 3, override: false },
      entropic: { groups: [[1, 2], [3, 4, 5], [6, 7], [8, 9]] }, modular: { mod: 4 }, lockout: { diff: 5 },
      negW: { diffs: [2, 3] }, negB: { ratios: [3] } };
    p.global = { negW: true, negB: true };
    add(p, 'whisper', 'r1c1 r1c2 r1c3'); add(p, 'kropkiW', 'r5c1 r5c2'); add(p, 'kropkiB', 'r5c2 r6c2');
    add(p, 'entropic', 'r9c1 r9c2 r9c3 r9c4 r9c5'); add(p, 'modular', 'r3c5 r3c6 r3c7 r3c8 r3c9'); add(p, 'lockout', 'r7c7 r7c8 r8c8');
  }) },
  { name: 'custom-defs', defsOnly: true, puzzle: make(9, p => {
    const C = (id, label, kind, scope, formula, extra = {}) => p.custom.push(Object.assign({ id, label, kind, scope, formula, unique: false, valued: false, dflt: null, rule: '', style: { color: '#336699' } }, extra));
    C('cAdj', 'Diff line', 'line', 'adjacent', 'abs(a - b) >= 3', { style: { color: '#e0802a', width: 'thick', pattern: 'dashed', ends: 'bulb' } });
    C('cAll', 'Sum-not-10 line', 'line', 'allpairs', 'a + b != 10', { style: { color: '#118811', width: 'thin', pattern: 'dotted', ends: 'circles' } });
    C('cGrp', 'Sum line', 'line', 'group', 'sum == N', { valued: true, dflt: 15 });
    C('cCell', 'Small line', 'line', 'cell', 'd <= len + 2');
    C('cCage', 'Prime cage', 'cage', 'group', 'prime(sum)', { unique: true, style: { color: '#aa3344', border: 'solid', fill: 'light', prefix: 'P' } });
    C('cCageV', 'Product cage', 'cage', 'group', 'product == N', { unique: true, valued: true, style: { color: '#554433', border: 'dashed', fill: 'strong', prefix: '×' } });
    C('cCagePair', 'Pair cage', 'cage', 'allpairs', 'abs(a - b) != 1', { style: { color: '#777777', border: 'none', fill: 'light', prefix: '' } });
    C('cCageCell', 'Odd cage', 'cage', 'cell', 'd % 2 == 1');
    C('cEdge', 'Triple dot', 'edge', 'pair', 'a == 3 * b or b == 3 * a', { style: { color: '#2a6fdb', shape: 'letter', letter: 'R' } });
    C('cEdge2', 'Sum 7', 'edge', 'pair', 'a + b == 7', { style: { color: '#2a6fdb', shape: 'square' } });
    C('cMark', 'Big', 'cell', 'cell', 'd >= 6', { style: { color: '#9b59b6', shape: 'diamond' } });
    C('cNb', 'Peak', 'cell', 'neighbours', 'a > b', { style: { color: '#9b59b6', shape: 'tint' } });
    C('cRow', 'Sandwich f', 'outside', 'row', 'sumrange(pos(1), pos(len)) - 1 - len == N', { valued: true, style: { color: '#222222', frame: 'square' } });
    C('cDiag', 'LK f', 'outside', 'diagonal', 'sum == N', { valued: true, style: { color: '#aa2222', frame: 'none' } });
    C('gOrth', 'No sum 10', 'global', 'orthogonal', 'a + b != 10');
    C('gKing', 'King', 'global', 'king', 'a != b');
    C('gCell', 'No 5 centre', 'global', 'every-cell', 'not (r == 5 and c == 5 and d == 5)');
    C('gRows', 'Ends', 'global', 'rows-columns', 'abs(first - last) >= 1');
    C('gKnight', 'Knight off', 'global', 'knight', 'a != b');
    C('gDiag', 'Diag pairs', 'global', 'diagonal-pairs', 'a != b');
    C('cBroken', 'Broken', 'line', 'adjacent', 'a + ');
    p.global = { gOrth: true, gCell: true, gRows: true, gDiag: true };
    add(p, 'cAdj', 'r1c1 r1c2 r1c3'); add(p, 'cAll', 'r2c1 r2c2 r3c3'); add(p, 'cGrp', 'r4c1 r4c2 r4c3', { value: 12 });
    add(p, 'cGrp', 'r6c1 r6c2', { value: null }); add(p, 'cCell', 'r9c1 r9c2');
    add(p, 'cCage', 'r1c5 r1c6'); add(p, 'cCageV', 'r2c5 r2c6', { value: 12 }); add(p, 'cCagePair', 'r3c5 r3c6'); add(p, 'cCageCell', 'r4c5');
    add(p, 'cEdge', 'r5c5 r5c6'); add(p, 'cEdge2', 'r6c5 r7c5'); add(p, 'cMark', 'r8c5'); add(p, 'cNb', 'r9c9');
    p.items.push({ type: 'cRow', o: [-1, 7], value: 10 });
    p.items.push({ type: 'cDiag', o: [9, -1], d: [-1, 1], value: 30 });
    add(p, 'cBroken', 'r7c7 r7c8');
  }) },
  { name: 'cosmetic-fog', puzzle: make(9, p => {
    p.title = 'Fog and cosmetics'; p.rules = 'Custom rules text.\nSecond paragraph.';
    givens(p, '..3.2.6..9..3.5..1..18.64....81.29..7.......8..67.82....26.95..8..2.3..9..5.1.3..');
    p.params = { fog: { knight: true, diag: false } };
    add(p, 'cosline', 'r1c1 r2c2 r3c2', { style: { color: '#e0802a', width: 'thick', pattern: 'dotted', ends: 'arrow' } });
    add(p, 'cosline', 'r9c1 r9c2', { style: { color: '#123456', width: 'thin', pattern: 'dashed', ends: 'circles' } });
    add(p, 'coscage', 'r4c4 r4c5', { style: { color: '#333333', border: 'solid', fill: 'light' }, text: 'AB' });
    add(p, 'cossymbol', 'r6c6', { style: { color: '#9b59b6', shape: 'star', fill: 'solid', size: 'large' } });
    add(p, 'cossymbol', 'r6c7', { style: { color: '#9b59b6', shape: 'triangle', fill: 'outline', size: 'small' } });
    add(p, 'cossymbol', 'r6c8', { style: { color: '#22aa22', shape: 'diamond', fill: 'solid', size: 'medium' } });
    add(p, 'cossymbol', 'r7c6', { style: { color: '#22aa22', shape: 'cross', fill: 'outline', size: 'medium' } });
    add(p, 'costext', 'r7c7', { style: { color: '#1a1a1a', size: 'large' }, text: 'Hello' });
    add(p, 'cosbg', 'r8c8', { style: { color: '#ffe08a' } });
    add(p, 'foglight', 'r1c9'); add(p, 'foglight', 'r2c9');
    add(p, 'fogtrigger', 'r5c5 r5c6 r5c7 r4c7');
    add(p, 'killer', 'r9c8 r9c9', { value: 10 });
  }) },
  { name: 'size4', puzzle: make(4, p => { p.givens[0] = 1; p.givens[5] = 3; add(p, 'thermo', 'r4c1 r4c2 r4c3'); }) },
  { name: 'size5-regions', puzzle: make(5, p => {
    p.regions = [0, 0, 0, 1, 1, 0, 0, 1, 1, 1, 2, 2, 3, 3, 3, 2, 2, 4, 4, 3, 2, 4, 4, 4, 3];
    p.givens[0] = 1; add(p, 'renban', 'r5c1 r5c2 r5c3');
  }) },
  { name: 'size7-noregions', puzzle: make(7, p => { add(p, 'killer', 'r1c1 r1c2', { value: 13 }); p.global = { diag1: true }; }) },
  { name: 'size8', puzzle: make(8, p => { p.givens[9] = 8; add(p, 'gwhisper', 'r1c1 r2c2 r3c3'); }) },
  { name: 'squish', puzzle: make(7, p => {
    p.title = 'Squish';
    add(p, 'killer', 'r1c1 r1c2', { value: 17 }); add(p, 'kropkiW', 'r4c4 r4c5');
    p.items.push({ type: 'quad', v: [3, 3], values: [9] });
    givens(p, '8.1....2..8...3.5..8...3.97...7.5...2....7...4...');
  }, true) },
  // legacy: items of the old built-in Hamming and XOR types with no definitions (normalize adds them)
  ...Object.entries(GEN).map(([name, puzzle]) => ({ name, puzzle })),
  // every custom global rule on, on a small grid
  { name: 'custom-globals6', puzzle: make(6, p => {
    const C = (id, scope, formula) => p.custom.push({ id, label: id, kind: 'global', scope, formula, unique: false, valued: false, dflt: null, rule: '', style: { color: '#888888' } });
    C('gOrth', 'orthogonal', 'a + b != 7'); C('gKing', 'king', 'a != b'); C('gDiagP', 'diagonal-pairs', 'abs(a - b) != 5');
    C('gKnight', 'knight', 'a + b != 3'); C('gCell', 'every-cell', 'not (r == 1 and d == 6)'); C('gRows', 'rows-columns', 'first != 1');
    p.global = { gOrth: true, gKing: true, gDiagP: true, gKnight: true, gCell: true, gRows: true };
    p.givens[0] = 2;
  }) },
  { name: 'legacy-hamming', ui: true, puzzle: make(9, p => {
    add(p, 'hamming', 'r1c1 r1c2 r1c3'); add(p, 'xor', 'r5c5 r5c6 r6c5', { value: null });
  }) }
];
