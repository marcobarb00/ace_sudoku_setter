# Ace Sudoku Setter

A browser app for setting and solving variant sudoku, in the spirit of f-puzzles. You draw constraints on a grid, and a built-in solver shows true candidates live, counts solutions and checks whether the puzzle is unique while you set it.

It's plain HTML and JavaScript: no build step, no dependencies, no server.

**Try it:** https://marcobarb00.github.io/ace_sudoku_setter/

## Running it locally

Clone the repo and open `index.html` in a browser. That's enough for everything to work.

The solver normally runs in a background Web Worker, but browsers block workers on `file://` pages, so when opened directly it falls back to the main thread and long searches can briefly freeze the page. To avoid that, serve the folder over HTTP with any static server, for example:

```sh
python -m http.server
```

then open http://localhost:8000.

## Setting a puzzle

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

Right-click deletes the current tool's item under the pointer. Ctrl+Z / Ctrl+Y undo and redo.

Objects of the same type can't be stacked: a line can't run along a segment of another line of its type (crossing and branching are fine), and cages of the same type can't share cells.

### Supported constraints

- **Lines:** thermometer, slow thermo, arrow, renban, nabner, German whispers, Dutch whispers, palindrome, zipper, between line, region sum line, entropic, modular, parity line
- **Cages and regions:** killer cage, extra region, jigsaw regions
- **Dots and vertices:** white/black kropki, X/V, quadruple
- **Cell marks:** odd, even, minimum, maximum
- **Outside clues:** little killer, sandwich, skyscraper, X-sum
- **Global rules:** diagonals, anti-king, anti-knight, non-consecutive, disjoint groups, negative kropki and negative X/V
- **Grids:** 4×4 to 9×9, plus **Squishdoku** (7×7 grid, digits 1–9, nine overlapping 3×3 boxes)

Two binary constraints that aren't found elsewhere:

- **Hamming line** (teal, dashed centre): adjacent digits differ in exactly one binary place (1 = 0001 … 9 = 1001).
- **XOR cage** (grey): no repeats, and the bitwise XOR of the digits is 0, i.e. each binary column has an even number of 1s. With a clue N, the XOR equals N.

## Solving and computer help

- **Solve mode:** Digit / Corner / Centre / Colour / Pen entry (Z X C V B, or Space to cycle; hold Shift for corner, Ctrl/Alt for centre, Ctrl+Shift for colour, which also works when clicking the numpad, and the entry panel follows the held keys). A cell can hold several colours, shown as wedges. Selecting a digit highlights every cell with that digit and the digit in pencil marks; double-click selects every cell with the same digit or colours. The pen draws between cell centres (drag from a centre) or along grid lines (drag from a corner); drawing over a line or right-dragging erases, and digits pick the pen colour. Delete/Backspace removes one layer at a time: the digit (the pencil marks under it come back), then corner marks, then centre marks, then colours. Pausing the timer hides the grid. Rule-break highlighting.
- **True candidates (live):** recomputed in the background after every change. Shows every digit that appears in at least one solution and reports whether the puzzle has a unique solution, several, or none. On by default while setting, off while solving.
- **Count solutions** and **Show solution**.
- **Fill candidates** writes every digit that no placed digit rules out (same row, column, box or no-repeat cage, or a global rule such as anti-knight) into the centre marks. It applies no constraint logic, so you, or the hints, do the solving.
- **Auto-remove pencil marks** (on by default): placing a digit removes it from the marks of every cell it sees.
- **Hint** works from your own centre marks (basic candidates where a cell has none) and finds the easiest next step, in three presses: where to look, then the step itself with removed candidates in red and placed digits in green, then **Apply step**. If your digits or marks already rule out the solution, it shows where instead.
- **Solve path** (while setting) solves the puzzle step by step from the givens and lists every step with its reason. Click a step to see the grid just before it. The count of each technique gives a rough idea of difficulty, and the path shows where the puzzle needs a what-if.
- **Check** compares your digits with the solution.

Steps are tried easiest first, starting again from the top after each one: naked and hidden singles, each drawn object or global rule on its own ("checking every way to fill this line with the current candidates rules out…"), pointing and box/line reduction, naked and hidden pairs, triples and quads, and finally a short what-if ("if r6c6 were 8, these steps follow and the rules break"). The what-if only uses the simpler steps and the shortest chain found is reported.

## Saving and sharing

- **Share link** encodes the whole puzzle (deflate-compressed) in the URL hash. The link opens in solve mode.
- **Export / Import** save and load `.json` files.
- Your work autosaves in the browser's local storage.

## Project layout

| File | Contents |
|---|---|
| `index.html` | page markup |
| `style.css` | styles |
| `app.js` | UI: drawing, tools, input, solve mode, sharing |
| `constraints.js` | constraint definitions and the solver |
| `worker.js` | runs the solver in a background thread |

## Adding a constraint

Every rule lives in `constraints.js` as one `def(...)` entry: a label, how it's drawn (`kind`: line / cage / edge / cell / vertex / outside) and a `build` function that expresses the rule with three primitives:

- `X.alldiff(cells)`: no repeats
- `X.rel(a, b, (x, y) => …)`: a rule between two cells. Lines made of pairwise rules also get a stronger "within one box" check automatically.
- `X.generic(cells, vals => …)`: any rule. `vals` has 0 for unknown cells; return `false` only when the known digits already break the rule. The more partial fillings it rejects, the bigger the groups the solver can check in full (it stops after a fixed number of calls).

The solver derives propagation, true candidates, hints, the solve path and rule-break highlighting from that definition. A new line type is drawn automatically from its `color`; set its stroke width in `LINE_W` and add it to `TOOL_GROUPS` in `app.js` so it appears in the tool palette.
