// Constraint types. A built-in type is one descriptor object (see README "Adding a constraint"); a puzzle's
// custom types are made from the definitions stored in the puzzle. A Registry holds both for one puzzle.
import { registerParams } from '../core/params.js';
import { customType } from './custom/custom-type.js';
import LINES from './lines.js';
import CAGES from './cages.js';
import DOTS from './dots.js';
import CELLS from './cells.js';
import OUTSIDE from './outside.js';
import COSMETICS from './cosmetics.js';
import GLOBALS from './globals.js';

// The built-in types, in this order: the order of the rules text, of the model and of the global rules list.
const BUILTIN = new Map();
for (const d of [...LINES, ...CAGES, ...DOTS, ...CELLS, ...OUTSIDE, ...COSMETICS, ...GLOBALS]) {
  if (BUILTIN.has(d.id)) throw new Error('duplicate constraint id ' + d.id);
  BUILTIN.set(d.id, d);
  // settings declared in `params` are stored under `paramsId` (default: the type's id)
  if (d.params) registerParams(d.paramsId || d.id, d.params);
}
export const isBuiltin = id => BUILTIN.has(id);
export const builtin = id => BUILTIN.get(id);
export const builtins = () => [...BUILTIN.values()];

// The types a puzzle can use: every built-in type, then the puzzle's custom types in their order.
export class Registry {
  constructor(customDefs) {
    this.map = new Map(BUILTIN);
    this.customDefs = [];
    for (const d of customDefs || []) if (d && !this.map.has(d.id)) { this.map.set(d.id, customType(d)); this.customDefs.push(d); }
  }
  get(id) { return this.map.get(id); }
  has(id) { return this.map.has(id); }
  ids() { return [...this.map.keys()]; }
  types() { return [...this.map.values()]; }
  // a type's rule text: plain, or worked out from the puzzle's settings
  ruleOf(id, p) { const t = this.map.get(id); return !t ? '' : typeof t.rule === 'function' ? t.rule(p) : t.rule || ''; }
}
