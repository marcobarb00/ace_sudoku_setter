# Ace Sudoku Setter

A browser app for setting and solving variant sudoku, in the spirit of f-puzzles. Pure HTML/JS, no build step, no server: it runs on GitHub Pages as-is.

## Put it on GitHub Pages

1. Create a new repository on GitHub (e.g. `ace-sudoku-setter`).
2. Upload these files to the root of the repo: `index.html`, `style.css`, `app.js`, `constraints.js`, `worker.js` (and this README).
3. In the repo go to **Settings → Pages**, set **Source: Deploy from a branch**, branch `main`, folder `/ (root)`, and save.
4. After a minute the app is live at `https://<your-username>.github.io/<repo-name>/`.

You can also just open `index.html` locally. The solver then runs on the main thread instead of in a background worker (browsers block workers on `file://`), so long searches can briefly freeze the page.

## Setting

Pick a tool on the left, then:

| Tool type | How |
|---|---|
| Select object | click any object to select it (click again to cycle through stacked objects); type to edit its clue, Del removes |
| Given digits | select cells (drag; Ctrl/Shift adds), type a digit; Del clears |
| Regions (jigsaw) | select cells, type 1–9 to assign a region, 0 to remove |
| Lines | drag through cell centres (diagonals ok, drag back to undo a step). Click a line to select it, Del removes |
| Cages | drag to cage cells, type the clue (multi-digit ok). Click to select; Backspace edits, Del removes |
| Dots (kropki, X, V) | click the border between two cells to toggle |
| Quadruple | click a grid intersection, type up to 4 digits |
| Cell marks | click/drag to toggle |
| Outside clues | click a cell outside the grid, type the clue. Little killer: click again to rotate the arrow |

Objects of the same type can't be stacked: a line can't run along a segment of another line of its type (crossing and branching are fine), and cages of the same type can't share cells.

Right-click deletes the current tool's item under the pointer. Ctrl+Z / Ctrl+Y undo/redo.

**Constraints included:** thermometer, slow thermo, arrow, renban, nabner, German whispers, Dutch whispers, palindrome, zipper, between line, region sum line, entropic, modular, parity line, killer cage, extra region, white/black kropki, X/V, quadruple, odd, even, minimum, maximum, little killer, sandwich, skyscraper, X-sum, plus global diagonals, anti-king, anti-knight, non-consecutive, disjoint groups and negative kropki/XV constraints. Grids 4×4 to 9×9, jigsaw regions, and **Squishdoku** (7×7, digits 1–9, nine overlapping 3×3 boxes).

**Custom binary constraints:**
- **Hamming line** (teal, dashed centre): adjacent digits differ in exactly one binary place (1 = 0001 … 9 = 1001).
- **XOR cage** (grey): no repeats; the bitwise XOR of the digits is 0, i.e. each binary column has an even number of 1s. With a clue N, the XOR equals N.

## Solving and computer help

- Solve mode: Digit / Corner / Centre / Colour entry (Z X C V or Space to switch; Shift = corner, Ctrl/Alt = centre), timer, rule-break highlighting.
- **True candidates (live):** recomputed in the background after every change. It shows every digit that appears in at least one solution and reports unique / multiple / no solution. On by default while setting, off while solving.
- **Count solutions**, **Show solution**, **Logic pass** (propagation only, no guessing: shows how far the puzzle falls without bifurcation), **Hint**, **Fill candidates**, **Check**.

## Sharing

**Share link** puts the whole puzzle (deflate-compressed) in the URL hash. The link opens in solve mode. **Export/Import** save and load `.json` files. Your work also autosaves in the browser.

## Adding a constraint

Every rule lives in `constraints.js` as one `def(...)` entry: a label, how it's drawn (`kind`: line / cage / edge / cell / vertex / outside) and a `build` function that expresses the rule with three primitives:

- `X.alldiff(cells)`: no repeats
- `X.rel(a, b, (x, y) => …)`: a rule between two cells (lines made of pairwise rules also get a stronger "within one box" check automatically)
- `X.generic(cells, vals => …)`: any rule. `vals` has 0 for unknown cells; return `false` only when the known digits already break the rule

The solver derives propagation, true candidates and rule-break highlighting from that. A new line type is drawn automatically from its `color`; set its stroke width in `LINE_W` and add it to `TOOL_GROUPS` in `app.js` so it appears in the tool palette.
