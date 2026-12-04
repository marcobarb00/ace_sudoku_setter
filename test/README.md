# Tests

Golden ("snapshot") tests: they record what the app does and fail when anything changes.

| Command | What it checks |
|---|---|
| `node test/golden-engine.mjs` | the solver, true candidates, solve paths, hints, rule-break detection, rules text, formulas and exports, for every fixture |
| `node test/golden-ui.mjs` | the page in Chromium (Playwright): every fixture in set and solve mode, every tool's panel, exports, and scripted setting, custom-constraint and solving sessions |

When a change is meant to alter the output, check the reported differences, then rewrite the snapshots with `--update` (`--only=<fixture or scenario>` limits a run to one).

`fixtures.mjs` holds the test puzzles. `fixtures-gen.json` is static data: items made to agree with the solution of the `classic-easy` puzzle, so those fixtures are solvable and quick.
