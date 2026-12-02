// Loads the engine under test and exposes the functions the golden tests use.
// Phase 0: the classic-script engine (constraints.js + export.js).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const SV = require(path.join(root, 'constraints.js'));
const ctx = { SV, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'export.js'), 'utf8') + '\nthis.EXPORT = EXPORT;', ctx);
const EXPORT = ctx.EXPORT;

export default {
  run: (op, p, values, opts) => SV.run(op, p, values, opts),
  autoRules: p => { SV.setCustom(p.custom); return SV.autoRules(p); },
  conflicts: (p, vals) => { SV.setCustom(p.custom); return [...SV.findConflicts(SV.buildModel(p), vals)].sort((a, b) => a - b); },
  basicCand: (p, digits) => { SV.setCustom(p.custom); return Array.from(SV.basicCand(SV.buildModel(p), digits)); },
  compileFormula: (src, scope) => SV.compileFormula(src, scope),
  groupContext: (vals, N) => SV.groupContext(vals, N),
  cleanCustom: d => SV.cleanCustom(d),
  toSCL: (p, opts) => { SV.setCustom(p.custom); return EXPORT.toSCL(p, opts); },
  sudokuPadUrl: (p, opts) => { SV.setCustom(p.custom); return EXPORT.sudokuPadUrl(p, opts); },
  lmdHtml: (p, o) => { SV.setCustom(p.custom); return EXPORT.lmdHtml(p, o); },
  solutionCode: (s, n, parts) => EXPORT.solutionCode(s, n, parts),
  puzzleSig: p => EXPORT.puzzleSig(p),
  lzBase64: s => EXPORT.lzBase64(s)
};
