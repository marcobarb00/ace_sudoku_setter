// The techniques of the step-by-step solver (hints and the solve path). Each is
//   { id, name, level, whatIf?, find(state, ctx) -> step | null }
// and they are tried easiest first (lowest level), starting again from the top after every step.
// whatIf techniques assume something and follow the others (ctx.next), so they are left out inside a what-if.
// To add one: write it in this folder and list it here. A constraint type can also bring its own
// (descriptor `techniques`), which join this list by level.
import { placedDigits, nakedSingle, hiddenSingle } from './singles.js';
import { objectLogic } from './objects.js';
import { lockedCandidates } from './locked.js';
import { nakedSubset, hiddenSubset } from './subsets.js';
import { contradiction } from './contradiction.js';

export const TECHNIQUES = [
  placedDigits,
  nakedSingle,
  hiddenSingle,
  objectLogic,
  lockedCandidates,
  nakedSubset(2, 40), hiddenSubset(2, 41),
  nakedSubset(3, 50), hiddenSubset(3, 51),
  nakedSubset(4, 60), hiddenSubset(4, 61),
  contradiction
];
