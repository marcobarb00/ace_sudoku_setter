// Loads the engine under test and exposes the functions the golden tests use.
import { run, registryFor } from '../src/solver/ops.js';
import { buildModel } from '../src/solver/model.js';
import { findConflicts, basicCand } from '../src/solver/basic.js';
import { compileFormula, groupContext } from '../src/constraints/custom/formula.js';
import { cleanCustom } from '../src/constraints/custom/definitions.js';
import { autoRules } from '../src/core/rules.js';
import { toSCL, sudokuPadUrl, puzzleSig } from '../src/export/sudokupad.js';
import { lmdHtml, solutionCode } from '../src/export/logicmasters.js';
import { lzBase64 } from '../src/export/lz.js';
import { discordText } from '../src/export/discord.js';
import { rateSolvePath } from '../src/logic/rating.js';

export default {
  run,
  autoRules: p => autoRules(p, registryFor(p)),
  conflicts: (p, vals) => [...findConflicts(buildModel(p, registryFor(p)), vals)].sort((a, b) => a - b),
  basicCand: (p, digits) => Array.from(basicCand(buildModel(p, registryFor(p)), digits)),
  compileFormula,
  groupContext,
  cleanCustom,
  toSCL: (p, opts) => toSCL(p, registryFor(p), { solution: opts.solution }),
  sudokuPadUrl: (p, opts) => sudokuPadUrl(p, registryFor(p), { solution: opts.solution }),
  lmdHtml: (p, o) => lmdHtml(p, registryFor(p), o),
  discordText: (p, o) => discordText(p, registryFor(p), o),
  rateSolvePath,
  solutionCode,
  puzzleSig,
  lzBase64
};
