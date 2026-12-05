// Golden test for the engine: solver results, solve paths, hints, rules text, conflicts and exports for
// every fixture, compared with test/golden/engine.json. `node test/golden-engine.mjs --update` rewrites it.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import E from './engine-adapter.mjs';
import { fixtures } from './fixtures.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.join(here, 'golden', 'engine.json');
const update = process.argv.includes('--update');
const only = process.argv.find(a => a.startsWith('--only='));

const clone = x => JSON.parse(JSON.stringify(x));
const noMs = r => { const o = clone(r); delete o.ms; return o; };

function record(fx) {
  const p = fx.puzzle, out = {}, N = p.size * p.size, t0 = Date.now();
  out.rules = E.autoRules(clone(p));
  out.logic = E.run('logic', clone(p), null, {});
  const tc = E.run('tc', clone(p), null, { timeLimit: 60000 });
  assert(!tc.timedOut, fx.name + ': tc timed out');
  out.tc = noMs(tc);
  const count = E.run('count', clone(p), null, { limit: 20, timeLimit: 60000 });
  assert(!count.timedOut, fx.name + ': count timed out');
  out.count = noMs(count);
  const solve = E.run('solve', clone(p), null, { timeLimit: 60000 });
  out.solve = noMs(solve);
  const pth = E.run('path', clone(p), null, { timeLimit: 120000 });
  assert(!pth.timedOut, fx.name + ': path timed out');
  out.path = noMs(pth);
  // the difficulty suggestion: only for a puzzle with one solution (as the rating op does)
  out.rating = count.count === 1 ? E.rateSolvePath(pth) : null;
  const digits = p.givens.slice();
  out.basicCand = E.basicCand(clone(p), digits);
  out.step = noMs(E.run('step', clone(p), null, { marks: null, check: true, timeLimit: 60000 }));
  // a step from a half-solved position with the player's own (basic) marks
  if (solve.solution) {
    const values = new Array(N).fill(0);
    for (let i = 0; i < N; i += 3) if (!p.givens[i]) values[i] = solve.solution[i];
    const marks = E.basicCand(clone(p), p.givens.map((g, i) => g || values[i]));
    out.stepMid = noMs(E.run('step', clone(p), values, { marks, check: true, timeLimit: 60000 }));
    out.tcMid = noMs(E.run('tc', clone(p), values, { timeLimit: 60000 }));
    // a wrong digit: hints report the mistake, conflicts flag the cells
    const wrong = values.slice(), at = p.givens.findIndex((g, i) => !g && !values[i]);
    wrong[at] = solve.solution[at] % p.digits + 1;
    out.stepWrong = noMs(E.run('step', clone(p), wrong, { marks, check: true, timeLimit: 60000 }));
    const full = solve.solution.slice(); full[at] = wrong[at];
    out.conflicts = E.conflicts(clone(p), full);
    out.conflictsSolved = E.conflicts(clone(p), solve.solution);
    out.solutionCode = E.solutionCode(solve.solution, p.size, ['r1', 'c' + p.size]);
  }
  // exports get the puzzle as the page has it: custom definitions cleaned
  const sol = solve.count === 1 ? solve.solution : null, pc = Object.assign(clone(p), { custom: p.custom.map(E.cleanCustom).filter(Boolean) });
  out.scl = E.toSCL(clone(pc), { solution: sol });
  out.spad = E.sudokuPadUrl(clone(pc), { solution: sol });
  out.lmd = E.lmdHtml(clone(pc), { imageId: 'abc123', link: 'https://sudokupad.app/x' });
  out.discord = E.discordText(clone(pc), { link: 'https://sudokupad.app/x' });
  out.sig = E.puzzleSig(clone(p));
  if (fx.name === 'classic-easy') {
    const pd = Object.assign(clone(pc), { difficulty: '★★★☆☆ | *about 20 min*' });
    out.discordDifficulty = E.discordText(pd, { link: 'https://sudokupad.app/x', heading: false });
    out.ratingOp = noMs(E.run('rating', clone(p), null, { timeLimit: 60000 }));
    out.sigWithDifficulty = E.puzzleSig(Object.assign(clone(p), { difficulty: 'hard' }));
  }
  out._ms = Date.now() - t0;
  return clone(out);   // plain objects: some come from another realm (vm)
}

function formulas() {
  const cases = [
    ['abs(a - b) >= 5', 'adjacent'], ['popcount(a ^ b) == 1', 'adjacent'], ['a + b == N', 'pair'], ['1 <= d <= 3', 'cell'],
    ['d % 2 == 0 and not (d == 4)', 'cell'], ['2 ** d // 3 == i', 'cell'], ['if(r == c, d != 5, true)', 'every-cell'],
    ['sum == N', 'group'], ['max - min == len - 1', 'group'], ['xor == 0', 'group'], ['count(1) + pos(2) + at(1) == sumrange(1, 2)', 'group'],
    ['seen == N', 'row'], ['distinct == odd + even', 'group'], ['prime(product)', 'group'], ['min(a, b, 3) | 1 & 2', 'pair'],
    ['a <> b || a = b && !a', 'pair'], ['-a + +b - 1 // 2 % 3', 'pair'], ['first * last == N', 'rows-columns'],
    // errors
    ['', 'pair'], ['a +', 'pair'], ['foo(a)', 'pair'], ['count(a)', 'pair'], ['z == 1', 'cell'], ['abs(1, 2)', 'pair'], ['a $ b', 'pair'],
    ['(a + b', 'pair'], ['a b', 'pair'], ['x'.repeat(301), 'pair']
  ];
  const out = [];
  for (const [src, scope] of cases) {
    try {
      const { fn, uses } = E.compileFormula(src, scope), vals = [];
      if (scope === 'cell') for (let d = 1; d <= 9; d++) vals.push(fn({ d, i: 2, len: 3, N: 4 }));
      else if (scope === 'every-cell') for (let d = 1; d <= 9; d++) vals.push(fn({ d, r: 5, c: 5, box: 5 }));
      else if (['group', 'row', 'rows-columns'].includes(scope)) for (const g of [[1, 2, 3], [3, 1, 2], [9, 8], [5, 5, 5], [1, 9, 4, 6]]) vals.push(fn(E.groupContext(g, 6)));
      else for (let a = 1; a <= 9; a++) for (let b = 1; b <= 9; b++) vals.push(fn({ a, b, N: 10 }));
      out.push({ src: src.slice(0, 40), scope, uses: [...uses].sort(), vals });
    } catch (e) { out.push({ src: src.slice(0, 40), scope, error: e.message }); }
  }
  // definitions from untrusted sources
  out.push({ clean: [
    E.cleanCustom({ id: 'ok1', kind: 'line', scope: 'nope', formula: 'a<b', style: { color: '#ABCDEF', width: 'huge' }, label: ' x ' }),
    E.cleanCustom({ id: '1bad', kind: 'line' }), E.cleanCustom({ id: 'thermo', kind: 'line' }), E.cleanCustom({ id: 'k', kind: 'blob' }),
    E.cleanCustom({ id: 'c', kind: 'cage', valued: true, dflt: '7.6', unique: 1, style: { prefix: 'ABCDE', color: 'red' } }),
    E.cleanCustom({ id: 'o', kind: 'outside', dflt: '', rule: 'r'.repeat(700) }), E.cleanCustom({ id: 'e', kind: 'edge', style: { letter: 'XYZ', shape: 'letter' } })
  ] });
  out.push({ lz: E.lzBase64('hello hello hello world, ünïcødé ☃ ' + 'abc'.repeat(50)) });
  return clone(out);
}

const result = { fixtures: {}, formulas: formulas() };
for (const fx of fixtures) {
  if (fx.ui || fx.defsOnly) continue;
  if (only && fx.name !== only.slice(7)) continue;
  result.fixtures[fx.name] = record(fx);
  process.stdout.write(`${fx.name} ${result.fixtures[fx.name]._ms} ms\n`);
}
for (const r of Object.values(result.fixtures)) delete r._ms;

if (update) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(result));
  console.log('wrote', file);
} else {
  const want = JSON.parse(fs.readFileSync(file, 'utf8'));
  let bad = 0;
  const cmp = (label, a, b) => { try { assert.deepStrictEqual(a, b); } catch (e) { bad++; console.log('MISMATCH', label); console.log(e.message.slice(0, 3000)); } };
  for (const [name, got] of Object.entries(result.fixtures)) for (const key of new Set([...Object.keys(got), ...Object.keys(want.fixtures[name] || {})]))
    cmp(`${name}.${key}`, got[key], (want.fixtures[name] || {})[key]);
  if (!only) cmp('formulas', result.formulas, want.formulas);
  if (bad) { console.log(bad + ' mismatches'); process.exit(1); }
  console.log('engine golden: all match');
}
