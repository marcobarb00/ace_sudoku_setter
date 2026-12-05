// Settings that apply to all objects of a constraint type (or to a global rule) in a puzzle, kept in
// p.params[id][key]. A missing setting uses its default, so older puzzles behave as before.
// Types: int (min..max), ints (a list of them), groups (2+ disjoint digit groups, min..max of them), bool.
// Constraint descriptors declare their settings (`params`); they are collected here.
export const PARAMS = {};
export function registerParams(id, specs) { if (!PARAMS[id]) PARAMS[id] = specs; }

export function param(p, id, key) {
  const spec = (PARAMS[id] || []).find(s => s.key === key);
  const v = p.params && p.params[id] ? p.params[id][key] : undefined;
  return v === undefined ? spec.dflt(p) : v;
}

// A setting's value as given, or undefined if it isn't valid (puzzles from links and files are untrusted).
export function cleanParam(spec, v) {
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
}
// Keeps the stored order, so a puzzle cleaned again is unchanged (its fingerprint too, see export/sudokupad.js).
export function cleanParams(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of Object.keys(raw)) {
    const specs = PARAMS[id], r = raw[id];
    if (!specs || !r || typeof r !== 'object') continue;
    for (const spec of specs) {
      const v = cleanParam(spec, r[spec.key]);
      if (v !== undefined) (out[id] = out[id] || {})[spec.key] = v;
    }
  }
  return out;
}

// digit groups: low / middle / high thirds by default
export const defaultGroups = D => {
  const g = Math.max(1, Math.floor(D / 3)), out = [[], [], []];
  for (let v = 1; v <= D; v++) out[Math.min(2, Math.floor((v - 1) / g))].push(v);
  return out.filter(x => x.length);
};
// digit -> index of its group (-1: in none)
export const groupIndex = gs => { const m = new Array(10).fill(-1); gs.forEach((g, k) => g.forEach(d => { m[d] = k; })); return m; };
