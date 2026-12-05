// Custom constraint definitions: plain data stored in the puzzle (p.custom), so they travel with share links
// and exports. Definitions from anywhere (link, file, library, an AI's answer) go through cleanCustom.
import { CUSTOM_SCOPES } from './formula.js';
import { isBuiltin } from '../registry.js';

const ENUM = {
  line: { width: ['medium', 'thin', 'thick'], pattern: ['solid', 'dashed', 'dotted'], ends: ['none', 'bulb', 'circles'] },
  cage: { border: ['dashed', 'solid', 'none'], fill: ['none', 'light', 'strong'] },
  edge: { shape: ['dot', 'ring', 'square', 'letter'] },
  cell: { shape: ['circle', 'square', 'diamond', 'tint'] },
  outside: { frame: ['none', 'circle', 'square'] },
  global: {}
};
export const CUSTOM_STYLE_OPTIONS = ENUM;
// Validates a definition from anywhere (share link, file, library): unknown fields are dropped,
// text is length-limited and colours must be #rrggbb, so nothing can be injected into the page.
export function cleanCustom(d) {
  if (!d || typeof d !== 'object' || !CUSTOM_SCOPES[d.kind]) return null;
  const id = String(d.id || '');
  if (!/^[A-Za-z][\w-]{0,39}$/.test(id) || isBuiltin(id)) return null;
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
    scope: CUSTOM_SCOPES[kind].includes(d.scope) ? d.scope : CUSTOM_SCOPES[kind][0],
    formula: str(d.formula, 300), unique: canClue && !!d.unique, valued, dflt,
    rule: str(d.rule, 600), style
  };
}

// Built-in examples of custom constraints. Their ids match the old hand-coded types, so older
// puzzles and share links that use 'hamming' / 'xor' keep working (see normalize in core/puzzle.js).
export const CUSTOM_EXAMPLES = [
  { id: 'hamming', label: 'Hamming line', kind: 'line', scope: 'adjacent', formula: 'popcount(a ^ b) == 1',
    rule: 'Hamming lines (teal): write digits in binary, 1 = 0001 … 9 = 1001. Adjacent digits on a Hamming line differ in exactly one binary place, e.g. 5 (0101) and 7 (0111).',
    style: { color: '#14a3a3', width: 'medium', pattern: 'dashed', ends: 'none' } },
  { id: 'xor', label: 'XOR cage', kind: 'cage', scope: 'group', formula: 'xor == N', unique: true, valued: true, dflt: 0,
    rule: 'Grey XOR cages: digits don\'t repeat. Write the digits in binary and stack them: every column contains an even number of 1s, i.e. the bitwise XOR of the digits is 0. If the cage has a clue (⊕N), the XOR of its digits equals N instead.',
    style: { color: '#555555', border: 'dashed', fill: 'light', prefix: '⊕' } }
];
