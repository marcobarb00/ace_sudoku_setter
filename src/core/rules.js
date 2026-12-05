// The rules text solvers see when the setter leaves it empty, made from the puzzle's grid, rules and objects.
import { gridTypeOf } from './grid-types.js';

export function autoRules(p, reg) {
  const out = [gridTypeOf(p).rulesIntro(p)], G = p.global || {};
  for (const t of reg.types()) if (t.kind === 'global' && !t.custom && G[t.id]) out.push(reg.ruleOf(t.id, p));
  for (const t of reg.types()) if (t.custom && t.kind === 'global' && G[t.id]) out.push(t.rule);
  const used = new Set(p.items.map(i => i.type)), extra = [];
  for (const t of reg.types()) if (used.has(t.id)) {
    let r = reg.ruleOf(t.id, p);
    if (t.puzzleRule && !extra.includes(t.puzzleRule)) extra.push(t.puzzleRule);
    if (!r) continue;
    if (t.ruleText) r = t.ruleText(r, p);
    out.push(r);
  }
  return out.concat(extra).join('\n');
}
// the rules as the puzzle shows them: the setter's own, or the automatic ones
export const rulesOf = (p, reg) => (p.rules && p.rules.trim()) || autoRules(p, reg);
