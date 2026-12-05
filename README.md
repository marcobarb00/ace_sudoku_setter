# Ace Sudoku Setter

A browser app for setting and solving variant sudoku, in the spirit of f-puzzles. You draw constraints on a grid, and a built-in solver shows true candidates live, counts solutions and checks whether the puzzle is unique while you set it.

It's plain HTML and JavaScript: no build step, no dependencies, no server.

**Try it:** https://marcobarb00.github.io/ace_sudoku_setter/

## Running it locally

The page loads its code as ES modules, which browsers only allow over HTTP, so serve the folder:

```sh
python serve.py
```

then open http://localhost:8000. Opening `index.html` straight from disk (a `file://` page) doesn't work.

`serve.py` is `python -m http.server` that tells the browser to check every file for changes. With a plain static server the browser may keep old copies of the script files after you update the code, and run a mix of old and new code; if that happens, reload with Ctrl+Shift+R (Cmd+Shift+R on a Mac).

The solver runs in a background Web Worker; if a browser can't start it, the page runs the solver itself and long searches can briefly freeze it.

## Setting a puzzle

Pick a tool on the left, then:

| Tool type | How |
|---|---|
| Select object | click any object to select it (click again to cycle through stacked objects); type to edit its clue, Del removes |
| Given digits | select cells (drag; Ctrl/Shift adds), type a digit; Del clears |
| Regions (jigsaw) | select cells, type 1–9 to assign a region, 0 to remove |
| Lines | drag through cell centres (diagonals ok, drag back to undo a step). Click a line to select it, Del removes |
| Cages | drag to cage cells, type the clue (multi-digit ok). Click to select; Backspace edits, Del removes |
| Look-and-say cage | drag to cage cells, type the clue digit by digit (1522 = one 5 and two 2s) |
| Clone | drag to mark the original; with it selected, click an empty cell to add a copy there (the clicked cell is the copy of the original's top-left cell). Right-click a copy to remove it |
| Dots (kropki, X, V) | click the border between two cells to toggle |
| Quadruple | click a grid intersection, type up to 4 digits |
| Cell marks | click/drag to toggle |
| Outside clues | click a cell outside the grid, type the clue. Little killer: click again to rotate the arrow |
| Cosmetic symbol / text | click a cell to add one and select it; type the text. Change the look in the panel on the right |
| Fog trigger | drag from the trigger cell over the cells it reveals |

Right-click deletes the current tool's item under the pointer. Ctrl+Z / Ctrl+Y undo and redo.

Objects of the same type can't be stacked: a line can't run along a segment of another line of its type (crossing and branching are fine), and cages of the same type can't share cells. Cosmetics and fog objects are exempt.

### Supported constraints

- **Lines:** thermometer, slow thermo, arrow, double arrow, renban, nabner, German whispers, Dutch whispers, whispers (any difference), palindrome, zipper, between line, lockout line, region sum line, entropic, modular, parity line, sequence line
- **Cages and regions:** killer cage, extra region, look-and-say cage, clone, jigsaw regions
- **Dots and vertices:** white/black kropki, X/V, quadruple
- **Cell marks:** odd, even, minimum, maximum, counting circle, row indexer, column indexer
- **Outside clues:** little killer, sandwich, skyscraper, X-sum, numbered room
- **Global rules:** diagonals, anti-king, anti-knight, non-consecutive, disjoint groups, negative kropki and negative X/V, global entropy
- **Grids:** 4×4 to 9×9, plus **Squishdoku** (7×7 grid, digits 1–9, nine overlapping 3×3 boxes)

The newer ones:

- **Double arrow:** the digits on the line sum to the total of the two circled digits at its ends.
- **Lockout line:** the digits in the diamonds at its ends differ by at least 4 (on 9×9), and no digit on the line is between them or equal to either.
- **Sequence line:** the digits go up or down by the same amount each step, or stay the same (2-5-8, 7-6-5, 3-3-3).
- **Look-and-say cage:** the clue, read aloud, lists everything in the cage: 1522 is one 5 and two 2s, and nothing else.
- **Clone:** the original area and each of its copies hold the same digits in the same arrangement.
- **Counting circle:** a digit in a circle says how many circles hold that digit. All the circles in the puzzle count together.
- **Row / column indexer:** a digit d in a column indexer cell in column c means c is in column d of that row (rows likewise).
- **Numbered room:** if the first digit from the clue's side is X, the X-th digit from that side is the clue.
- **Global entropy:** every 2×2 square has a low, a middle and a high digit.

### Settings

Some constraints have settings that apply to all of their objects in the puzzle. Select the tool to see them under its help text. Settings of global rules appear below the rule list when the rule is on. The rules text shown to solvers follows the settings.

- **Whispers:** the minimum difference (German and Dutch whispers keep 5 and 4).
- **White / black kropki:** the difference and the ratio, and whether a dot of one colour exempts its pair from the other colour's negative rule (on by default, as before).
- **Negative white / black dots:** which differences or ratios are forbidden between cells without a dot (by default the dot's own).
- **Entropic line** and **global entropy:** the digit groups, e.g. `123/456/789`. An entropic line with four groups needs one digit from each in any four consecutive cells.
- **Modular line:** the modulus (3 or 4, up to 5).
- **Lockout line:** how far apart the end digits must be.

### Cosmetics

**Line**, **Cage**, **Symbol**, **Text** and **Background** are drawn but have no rule. Each object keeps its own look: colour, thickness, pattern and ends for lines (including an arrowhead), border and fill for cages (with a label), shape, fill and size for symbols, size for text. Select one to change its look; new objects take the look shown under the tool's help.

### Fog of war

With **Fog light** and **Fog trigger** objects in the puzzle, the grid starts under fog while solving. A correct digit clears its cell and, by default, its 3×3 neighbourhood (the tool's settings choose orthogonal neighbours, diagonal neighbours and knight's-move cells). Givens count as correct digits, fog lights start clear, and a trigger cell clears its own area instead of its neighbours. Givens and drawn clues under fog stay hidden; outside clues stay visible. Since "correct" means "matches the solution", fog needs a unique solution: the app works it out when you switch to solving. While setting, choosing a fog tool shades where the fog starts. The solver ignores fog.

### Title, author and rules

**Title, author & rules…** (right panel, while setting) opens an editor for the text solvers see. Leave the rules empty to use the automatic ones, or start from them with **Insert automatic rules**. SudokuPad shows the rules as plain text, without HTML or markdown, so the toolbar only offers what survives the trip:

- **B**, **I**, **BI** (Ctrl+B, Ctrl+I, Ctrl+Shift+B/I): bold and italic made of Unicode letters, the only kind SudokuPad shows. **Aa** turns them plain again. Accented letters have no bold or italic form and stay plain.
- Blank lines, divider lines, bulleted and numbered lists, and **⇥ / ⇤** indents (SudokuPad ignores ordinary spaces at the start of a line, so indents use non-breaking spaces).
- Symbols: arrows, maths, marks, coloured squares and circles (handy for naming coloured lines), shapes.
- **Link**: `[text](https://sudokupad.app/…)`. SudokuPad only makes links to sudokupad.app clickable; others show as plain text.
- In the Logic Masters text, bold and italic become `<b>` and `<i>`, and emoji become HTML character codes: the portal can't store these characters and would show them as "?". Emoji in the title are left out.
- Messages SudokuPad shows when the grid is full: one when it's right, one when it's wrong. SudokuPad only checks the answer of a puzzle with a unique solution. The app shows them too when you solve here.

The preview shows the text as SudokuPad will, and warns about anything SudokuPad would drop. Closing the editor makes all its changes one undo step.

### Custom constraints

Under **Custom** in the tool palette, **+ New…** opens a builder where you make your own drawn constraint without writing code (global rules have their own button, below):

- **Shape:** line, cage, dot between two cells, or cell mark.
- **What the rule looks at:** each pair of neighbouring cells on a line, every pair of cells, all the digits together, each cell on its own, or a marked cell and its orthogonal neighbours.
- **Formula:** a condition that is true when the digits are allowed, e.g. `abs(a - b) >= 5`, `sum == N`, `max - min == len - 1`, `popcount(a ^ b) == 1`. The builder lists the names you can use and shows live which digit pairs, digits or sample groups the formula allows.
- Options for "digits can't repeat" and a clue **N** (with a value to use when the clue is left empty), plus colour, line style, cage border/fill, dot shape or cell shape, and the rule text solvers see.

Two more shapes cover the rest of the usual variant toolbox:

- **Outside clue:** a number N next to a row or column. The formula reads the row from the clue's side (e.g. sandwich `sumrange(pos(1), pos(len)) - 1 - len == N`, skyscraper `seen == N`, X-sum `sumrange(1, first) == N`). It can also read a diagonal from a clue with an arrow (little killer `sum == N`); click the clue again to rotate the arrow. The frame can be none, a circle or a square.
- **Global rule:** applies to the whole grid, with nothing to draw. It looks at every orthogonal, diagonal, king's-move or knight's-move pair (anti-knight `a != b`, non-consecutive `abs(a - b) != 1`), at every cell with its row `r`, column `c` and `box`, or at every row and column. You make these with **+ Custom rule…** under **Global rules**, which opens the builder for global rules only, just as **+ New…** only makes drawn constraints. The library has one button for each: **New constraint…** and **New global rule…**. Rules appear under **Global rules**, each with a switch, **✎** (edit) and **✕** (delete).

When a rule looks at all the digits together, it can also use `seen` (how many digits are bigger than all before them), `pos(v)` (where v is) and `sumrange(i, j)` (sum of the digits from position i to j). For rows, the builder shows sample rows and the clues they would give. Formula versions of sandwich, skyscraper, X-sum, little killer, anti-knight, anti-king and non-consecutive give the same results as the built-ins. A formula can only judge a complete row, so expect some of them, skyscraper especially, to be slower than the built-in versions on open grids.

The definition is stored inside the puzzle, so it travels with share links, exports and autosave. No server is involved. Formulas are parsed by the app and never run as code, so opening someone else's puzzle is safe. The solver, true candidates and rule-break highlighting work for custom constraints like for built-in ones.

Constraints you create are also saved to **your library** (in this browser). **Library…** adds them to other puzzles. It also holds two examples:

- **Hamming line** (teal, dashed centre): `popcount(a ^ b) == 1`, so adjacent digits differ in exactly one binary place (1 = 0001 … 9 = 1001).
- **XOR cage** (grey): no repeats and `xor == N` with N = 0 when there's no clue, i.e. each binary column has an even number of 1s.

Older puzzles and links that use Hamming lines or XOR cages still open; the examples are added to them automatically.

Select a custom tool to see **Edit…** and **Delete** in the tool panel. Editing changes the constraint everywhere it's drawn (its shape is locked once something uses it). Deleting also removes the objects drawn with it. Both can be undone. If the puzzle's copy differs from your library's, or isn't in your library (e.g. it came from someone's link), **Save to library** / **Update library** appears too.

In **Library…**, **Export library** downloads your constraints as a `.json` file, and **Import file…** adds constraints from such a file, from a puzzle export, or from a single constraint. Re-importing updates entries instead of duplicating them. Entries with an unknown shape or a broken formula are skipped and listed.

Both builders start with a collapsible section, **Describe it in words and let an AI write it**, where any AI chat writes the constraint for you. It covers only what that builder makes: drawn constraints from **+ New…**, global rules from **+ Custom rule…**.

1. Describe the constraint (or click **Try an example**) and click **Copy prompt**. The prompt explains the JSON format, the scopes, the names and the formula language, with examples, all limited to that builder's side. It's generated from the app's own definitions, so it stays in sync.
2. Paste it into the chat, then paste the reply back. Prose around the JSON and `` ```json `` fences are fine.
3. **Fill in the form** puts the answer into the builder below. There you can check what it allows, fix anything, and add it to the puzzle. A reply containing several constraints goes into your library instead. An answer of the other kind (a line in the global-rule builder, say) is refused with a pointer to the right button.

Inside the section, **What you can make, with examples** is a reference: the shapes, what their rules can look at, and the names and functions a formula can use. Then a worked example you can try with one click (a renban line, `max - min == len - 1` with no repeats, or non-consecutive, `abs(a - b) != 1`), then familiar constraints written as formulas: thermometer, German whispers, arrow, killer cage, kropki dots, X, odd cell, minimum cell, sandwich, skyscraper, X-sum, little killer and anti-knight. They give the same true candidates as the built-in versions.

Nothing is sent from the site; the copy and paste are done by you.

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
- **Export** has four tabs:
  - **File (.json)** saves the puzzle to load later with **Import**.
  - **SudokuPad** makes a link that opens the puzzle on sudokupad.app, with its lines, cages, dots, clues, cosmetics, title and rules drawn as here, and its fog lights and triggers. SudokuPad always clears the 3×3 area around a correct digit, so a different fog setting is flagged. The puzzle is stored in the link. If the puzzle has a unique solution, the link includes it, so SudokuPad tells solvers when they've solved it. Because the whole puzzle is in the link, it is long. For a short link (sudokupad.app/abc123), open the puzzle in SudokuPad, choose Settings → Import/Export → Create Short URL, and paste the link into the export dialog. The short link is saved with the puzzle; if you edit the puzzle afterwards, it is flagged as out of date, since it would open the old version.
  - **Logic Masters** prepares an entry for the Logic Masters puzzle portal: a PNG of the puzzle (givens and clues only, 400–1000 px, within the portal's 1000 px limit) to upload, the puzzle text in the portal's HTML with an `<img:ID>` placeholder for the uploaded image and an optional SudokuPad link (the short link when there is an up-to-date one), and a solution code from one or two rows or columns of the solution, with English and German descriptions.
  - **Discord** makes a post to paste into Discord: the title (as a heading or in bold), the author, a link to solve it on SudokuPad (at the top, so it sits above the pasted picture), your difficulty estimate hidden in a spoiler (`||★★★☆☆||`; type your own or pick one, and it is saved with the puzzle) and the rules. For a puzzle with one solution, the tab suggests a star rating from the solver's solve path: ★ singles only, ★★ constraint logic or locked candidates, ★★★ pairs, triples or quads, ★★★★ what-ifs, ★★★★★ many or long what-ifs, or a puzzle the solver gets stuck on. **Use** puts it in the difficulty field. The solver can't tell how hard a step is to spot, so treat it as a starting point. Bold and italic become Discord's `**bold**` and `*italic*`, and characters Discord reads as formatting are escaped. A message holds 2000 characters (4000 with Nitro), so the long SudokuPad link usually doesn't fit: make a short one in the SudokuPad tab. **Copy picture** puts the puzzle image on the clipboard to paste into the same message; **Download PNG** saves it.
- Your work autosaves in the browser's local storage.

## Project layout

No build step and no dependencies: `index.html` loads `src/ui/main.js` as an ES module, and the solver runs `src/worker.js` in a module worker.

| Folder | Contents |
|---|---|
| `src/core/` | the puzzle format and its cleaning (`puzzle.js`), grid types (`grid-types.js`: classic, Squishdoku), settings (`params.js`), rules text and its formatting (`richtext.js`), bitmasks and geometry |
| `src/constraints/` | one descriptor per constraint, by family (`lines.js`, `cages.js`, `dots.js`, `cells.js`, `outside.js`, `cosmetics.js`, `globals.js`), what each kind of shape has in common (`kinds.js`), the registry (`registry.js`), and custom constraints (`custom/`: the formula language, definitions, their look) |
| `src/solver/` | the model built from the descriptors, propagation, search, and the operations the worker runs (`ops.js`) |
| `src/logic/` | the step-by-step solver for hints and the solve path: the position (`state.js`), the engine and the techniques (`techniques/`), the difficulty suggestion (`rating.js`) |
| `src/render/` | drawing the puzzle as SVG (the board and the exported image), tool icons |
| `src/export/` | SudokuPad links, Logic Masters text, Discord post, share links, PNG |
| `src/ui/` | the page: state, undo, autosave, the board, pointer and keyboard input (`keymap.js` holds the shortcuts), entry, timer, computer help, the side panels (`panels/`) and the dialogs (`dialogs/`) |
| `test/` | golden tests of the engine and of the page (see `test/README.md`) |

Run the tests with `npm test` (Node 20+; the page test uses Playwright's Chromium).

## Adding a constraint

A constraint is one descriptor object in the family file of its shape, e.g. `src/constraints/lines.js`. Everything about it is there: its label and palette group, its rule text, the rule itself for the solver, how it's drawn, its tool icon and its SudokuPad export. Its shape (`kind`: line, cage, edge, vertex, cell, outside, global) gives the rest: how it's drawn with the tools, hit-tested, highlighted and named in solve steps (`src/constraints/kinds.js`).

The rule (`build(it, X, p)`) uses three primitives:

- `X.alldiff(cells)`: no repeats
- `X.rel(a, b, (x, y) => …)`: a rule between two cells. Lines made of pairwise rules (`pairsAlong` in `helpers.js`) also get a stronger "within one box" check automatically.
- `X.generic(cells, vals => …)`: any rule. `vals` has 0 for unknown cells; return `false` only when the known digits already break the rule. The more partial fillings it rejects, the bigger the groups the solver can check in full.

A rule made by all the objects of a type together (counting circles) uses `buildAll(items, X, p)` instead; a global rule uses `buildGlobal(X, p)`. Settings go in `params` and are read with `param(p, id, key)`; `rule` can then be a function of the puzzle.

The look: `draw(it, g)` returns SVG (`g` has the grid geometry: `tl`, `ctr`, `cagePath`, …), `icon` the palette icon on a 24×24 box, `toSCL(it, b)` the SudokuPad drawing (`b` has SudokuPad's shapes: `line`, `disc`, `square`, `text`, …). A built-in line needs none of these: it is drawn from its `color` and `look` (`width`, `bulb`, `ends`, …). Optional fields change how its tool behaves (`help`, `exclusive`, `overlap`, `clickAdds`, `diagonal`, `zeroClue`, …: see the comment at the top of `src/ui/pointer.js`).

Then add its id to `PALETTE` in `src/constraints/index.js` where it should appear in the tool palette (unlisted types go at the end of their group). The solver derives propagation, true candidates, hints, the solve path and rule-break highlighting from the descriptor.

## Adding a solving technique

A technique is `{ id, name, level, find(state, ctx) }` in `src/logic/techniques/`, listed in `techniques/index.js`. Techniques are tried easiest first (lowest `level`), starting again from the top after every step. `find` looks at the position (`state.cand`, `state.placed`, the no-repeat groups `state.P.groups` and the objects `state.P.objects`) and returns a step: `{ tech, hint, text, area, place: [[cell, digit]], elim: [[cell, mask]] }`, or `null`. A technique that assumes something and follows the other techniques sets `whatIf: true` and calls `ctx.next(state)`. A constraint type can bring its own techniques in its descriptor's `techniques`.

## Adding a grid type

A grid type (`src/core/grid-types.js`) says what the no-repeat areas besides rows and columns are, how its regions are drawn and exported, and how the rules text starts. The puzzle format records it (`squish: true` for Squishdoku), and `gridTypeOf` reads it back.
