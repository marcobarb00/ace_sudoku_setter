// A difficulty suggestion from the solve path (logic/engine.js solvePath): one to five stars, from the hardest
// technique the path needs, and for what-ifs, how many and how long they are. It knows nothing about how hard a
// step is to spot, so it is a starting point for the setter's own estimate.
const STARS = k => '★'.repeat(k) + '☆'.repeat(5 - k);
const LEVELS = [
  [11, 1, 'singles only'],
  [30, 2, 'constraint logic or locked candidates'],
  [99, 3, 'pairs, triples or quads'],
  [Infinity, 4, 'what-ifs']
];

// path: { steps, solved, timedOut }. Returns { stars (1-5, or 0 for none), text ('★★★☆☆'), why }.
export function rateSolvePath(path) {
  const steps = path.steps || [], last = steps[steps.length - 1];
  if (last && last.broken) return { stars: 0, text: '', why: 'The solver finds a contradiction: the puzzle is broken.' };
  if (path.timedOut) return { stars: 0, text: '', why: `The solver ran out of time after ${steps.length} step${steps.length === 1 ? '' : 's'}.` };
  const top = Math.max(0, ...steps.map(s => s.level || 0));
  let [, stars, what] = LEVELS.find(([max]) => top <= max);
  const hardest = steps.filter(s => (s.level || 0) === top);
  const names = [...new Set(hardest.map(s => s.tech))].slice(0, 3).join(', ');
  let why = `Hardest steps: ${what} (${names}${hardest.length > 1 ? `, ${hardest.length} times` : ''}); ${steps.length} steps in all.`;
  if (stars === 4) {
    const longest = Math.max(...hardest.map(s => (s.chain || []).length));
    if (hardest.length >= 4 || longest >= 10) stars = 5;
    why = `Needs ${hardest.length} what-if${hardest.length > 1 ? 's' : ''}, the longest ${longest} step${longest === 1 ? '' : 's'} deep; ${steps.length} steps in all.`;
  }
  if (!path.solved) {
    stars = 5;
    why = `The solver gets stuck after ${steps.length} step${steps.length === 1 ? '' : 's'}: it needs logic beyond the solver's techniques.`;
  }
  if (!steps.length && path.solved) stars = 1;
  return { stars, text: STARS(stars), why };
}
