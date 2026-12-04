// The example puzzles in the header's Examples menu.
import { newPuzzle } from '../core/puzzle.js';

const cellsOf = (s, N) => s.trim().split(/\s+/).map(t => { const m = /r(\d+)c(\d+)/.exec(t); return (m[1] - 1) * N + (m[2] - 1); });
export const EXAMPLES = {
  hh() {
    const p = newPuzzle(9);
    p.title = 'Xor hammer'; p.author = 'merk';
    ['r4c4 r4c5 r4c6 r5c6 r5c5 r5c4 r6c4 r6c5 r6c6', 'r7c3 r6c3 r7c4 r7c5 r8c4 r8c5 r8c6', 'r4c3 r3c4 r2c5 r2c4 r1c5',
      'r2c8 r3c8 r2c9 r3c9 r4c8 r5c7', 'r1c8 r1c7 r2c7 r3c6 r4c7', 'r8c3 r8c2 r9c2 r8c1 r7c2 r6c2 r5c2', 'r5c1 r4c2 r3c2 r2c3 r3c3', 'r9c7 r9c8 r8c8 r7c9 r6c9']
      .forEach(s => p.items.push({ type: 'hamming', cells: cellsOf(s, 9) }));
    ['r5c5 r6c3 r6c4 r6c5', 'r4c6 r5c6 r5c7 r6c6', 'r7c4 r8c4 r8c5 r9c4', 'r7c7 r8c7 r8c8 r9c7']
      .forEach(s => p.items.push({ type: 'xor', cells: cellsOf(s, 9).sort((a, b) => a - b), value: null }));
    p.givens[0] = 4;
    return p;
  },
  killer() {
    const p = newPuzzle(9);
    p.title = 'Killer + thermo demo (not unique: try setting it!)';
    p.items.push({ type: 'killer', cells: cellsOf('r1c1 r1c2 r2c1', 9), value: 7 });
    p.items.push({ type: 'killer', cells: cellsOf('r5c5 r5c6 r6c5 r6c6', 9), value: 30 });
    p.items.push({ type: 'thermo', cells: cellsOf('r9c1 r8c2 r7c3 r6c4 r5c4', 9) });
    p.items.push({ type: 'gwhisper', cells: cellsOf('r1c9 r2c8 r3c9 r4c8 r5c9', 9) });
    p.items.push({ type: 'renban', cells: cellsOf('r9c6 r9c7 r9c8 r9c9', 9) });
    p.items.push({ type: 'kropkiB', cells: cellsOf('r3c3 r3c4', 9) });
    p.items.push({ type: 'xvX', cells: cellsOf('r7c7 r8c7', 9) });
    p.items.push({ type: 'arrow', cells: cellsOf('r2c5 r3c6 r4c6', 9) });
    return p;
  },
  squish() {
    const p = newPuzzle(7, true);
    p.title = 'Squishdoku sandbox';
    p.items.push({ type: 'hamming', cells: cellsOf('r1c1 r2c2 r3c3 r4c4', 7) });
    p.items.push({ type: 'xor', cells: cellsOf('r6c6 r6c7 r7c6 r7c7', 7), value: null });
    return p;
  }
};
