// Constraint types: the built-in ones (one descriptor each, in the family files of this folder, registered in
// registry.js) and the puzzle's custom ones.
export { Registry, builtin, builtins, isBuiltin } from './registry.js';
export { cellsOf, KIND_HELP } from './kinds.js';

// The tool palette: its groups, and the order of the tools in each. A built-in type that isn't listed is
// added at the end of its descriptor's `group`.
export const PALETTE = [
  ['Lines', ['thermo', 'slowthermo', 'arrow', 'doublearrow', 'renban', 'nabner', 'gwhisper', 'dwhisper', 'whisper', 'palindrome', 'zipper', 'between',
    'lockout', 'regionsum', 'entropic', 'modular', 'parity', 'sequence']],
  ['Cages', ['killer', 'extraregion', 'lookandsay', 'clone']],
  ['Dots & corners', ['kropkiW', 'kropkiB', 'xvX', 'xvV', 'quad']],
  ['Cell marks', ['odd', 'even', 'min', 'max', 'circle', 'rowindex', 'colindex']],
  ['Outside clues', ['littlekiller', 'sandwich', 'skyscraper', 'xsum', 'numroom']],
  ['Cosmetics', ['cosline', 'coscage', 'cossymbol', 'costext', 'cosbg']],
  ['Fog of war', ['foglight', 'fogtrigger']]
];
