/* Ace Sudoku Setter — UI: drawing, setting tools, solving, solver aids, sharing. */
(() => {
  'use strict';
  const S = 64, MG = S;                 // cell size and outer margin (one cell, for outside clues)
  const $ = id => document.getElementById(id);
  const svg = $('grid');
  const T = SV.TYPES;
  const COLORS = ['', '#cfcfcf', '#ff9e9e', '#ffc98a', '#fff07a', '#b9ee9e', '#a3d9ff', '#c6b0ff', '#ffb3e6', '#8f8f8f'];
  const PEN = ['', '#2e9e44', '#d62828', '#1d5fd1', '#e08a00', '#8a3fd1', '#e0458f', '#1a1a1a', '#0f9b9b', '#8f8f8f'];
  const ENTRY_ORDER = ['normal', 'corner', 'center', 'color', 'pen'];
  const STORE = 'acesudokusetter.v1', OLD_STORE = 'gridsmith.v1', LIB_STORE = 'acesudokusetter.library.v1';

  const TOOL_GROUPS = [
    ['Basics', ['pick', 'given', 'region']],
    ['Lines', ['thermo', 'slowthermo', 'arrow', 'doublearrow', 'renban', 'nabner', 'gwhisper', 'dwhisper', 'whisper', 'palindrome', 'zipper', 'between',
      'lockout', 'regionsum', 'entropic', 'modular', 'parity', 'sequence']],
    ['Cages', ['killer', 'extraregion', 'lookandsay', 'clone']],
    ['Dots & corners', ['kropkiW', 'kropkiB', 'xvX', 'xvV', 'quad']],
    ['Cell marks', ['odd', 'even', 'min', 'max', 'circle', 'rowindex', 'colindex']],
    ['Outside clues', ['littlekiller', 'sandwich', 'skyscraper', 'xsum', 'numroom']],
    ['Cosmetics', ['cosline', 'coscage', 'cossymbol', 'costext', 'cosbg']],
    ['Fog of war', ['foglight', 'fogtrigger']]
  ];
  const BASIC = { pick: { label: 'Select object', kind: 'pick' }, given: { label: 'Given digits', kind: 'select' }, region: { label: 'Regions (jigsaw)', kind: 'select' } };
  const LINE_W = { thermo: .3, slowthermo: .3, renban: .3, nabner: .3, gwhisper: .2, dwhisper: .2, whisper: .2, palindrome: .2, zipper: .2,
    entropic: .2, modular: .2, parity: .12, regionsum: .12, sequence: .15, lockout: .12, between: .08, arrow: .05, doublearrow: .05 };
  const HELP = {
    pick: 'Click any object (line, cage, dot, quadruple, outside clue, cell mark) to select it. Click the same spot again to cycle through objects stacked there. Type to edit its clue, <kbd>Del</kbd> removes it. Right-click deletes the object under the pointer.',
    select: 'Click or drag to select cells, then type a digit to place a given. <kbd>Del</kbd> clears.',
    region: 'Select cells and type <kbd>1</kbd>–<kbd>9</kbd> to put them in that region. <kbd>0</kbd> removes them from any region. Bold borders follow automatically.',
    line: 'Drag through cell centres to draw (diagonal steps are fine; drag back to undo a step). Click a line to select it, <kbd>Del</kbd> removes it. Right-click a cell deletes this tool\'s lines there.',
    cage: 'Drag to cage cells, then type the clue (two digits for 10+). Click a cage to select it: <kbd>Backspace</kbd> edits the clue, <kbd>Del</kbd> removes it.',
    edge: 'Click on the border between two cells to toggle. Right-click removes.',
    cell: 'Click or drag over cells to toggle the mark.',
    vertex: 'Click where four cells meet, then type the digits (up to four). <kbd>Backspace</kbd> removes the last one.',
    outside: 'Click a cell outside the grid, then type the clue.'
  };
  // help for tools that work differently from the rest of their kind
  const TOOL_HELP = {
    lookandsay: 'Drag to cage cells, then type the clue, e.g. <kbd>1</kbd><kbd>5</kbd><kbd>2</kbd><kbd>2</kbd> for one 5 and two 2s. <kbd>Backspace</kbd> removes the last digit, <kbd>Del</kbd> the cage.',
    clone: 'Drag to mark the original area. Then, with it selected, click an empty cell to put a copy there: the clicked cell becomes the copy of the original\'s top-left cell. Right-click a copy to remove it, the original to remove the whole clone.',
    doublearrow: HELP.line + ' The circles go at both ends.',
    lockout: HELP.line + ' The diamonds go at both ends.',
    circle: 'Click or drag over cells to put a counting circle in them. All the circles in the puzzle count together.',
    rowindex: 'Click or drag over cells to mark them as row indexers.',
    colindex: 'Click or drag over cells to mark them as column indexers.',
    numroom: 'Click a cell outside the grid, then type the clue.',
    cosline: HELP.line.replace('Right-click a cell deletes this tool\'s lines there.', 'Lines may overlap. Right-click a cell deletes a line there.'),
    coscage: 'Drag to outline cells. Click a cage to select it, then type a label (letters too). <kbd>Del</kbd> removes it.',
    cossymbol: 'Click a cell to put a symbol in it. Click it again to select it and change its look. Right-click removes it.',
    costext: 'Click a cell, then type the text (letters, digits, symbols; up to 12 characters). <kbd>Backspace</kbd> deletes the last character. Right-click removes it.',
    cosbg: 'Click or drag over cells to shade them in the colour below. Shading a cell again in the same colour removes it.',
    foglight: 'Click or drag over cells that start without fog. Givens also clear the fog around them, like correct digits.',
    fogtrigger: 'Drag from a trigger cell over the cells it reveals: when the trigger gets its correct digit, those cells clear (instead of its neighbours). Triggers may overlap.'
  };
  // cosmetics and fog objects may overlap others of their type
  const overlapOk = type => !!(T[type] && (T[type].cosmetic || T[type].fog));
  const COS_LABELS = { width: 'Thickness', pattern: 'Pattern', ends: 'Ends', border: 'Border', fill: 'Fill', shape: 'Shape', size: 'Size' };
  const COS_OPTIONS = { medium: 'Medium', thin: 'Thin', thick: 'Thick', small: 'Small', large: 'Large', solid: 'Solid', dashed: 'Dashed', dotted: 'Dotted',
    none: 'None', bulb: 'Bulb at the start', circles: 'Circles at both ends', arrow: 'Arrowhead at the end', light: 'Light tint', strong: 'Strong tint',
    outline: 'Outline', circle: 'Circle', square: 'Square', diamond: 'Diamond', triangle: 'Triangle', star: 'Star', cross: 'Cross', dot: 'Small dot' };

  // ---------- state ----------
  let P = SV.newPuzzle(9);
  const st = {
    mode: 'set', tool: 'given', sel: new Set(), selItem: null, entry: 'normal',
    sol: null, showTC: true, tcPref: { set: true, solve: false }, showConf: true, tc: null, tcBusy: false,
    undo: { set: [], solve: [] }, redo: { set: [], solve: [] },
    hint: null, path: null, autoRemove: true, penColor: 1, wrong: new Set(), overlay: null, logic: null, drag: null,
    timer: { acc: 0, since: 0, running: false }, solved: false, paused: false,
    // the look new cosmetic objects get; fog: the solution fog is cleared against
    cosStyle: Object.fromEntries(Object.keys(SV.COS_STYLE).map(t => [t, SV.cleanCosStyle(t, {})])),
    fog: { key: null, sol: null, busy: false }
  };
  // modifier keys held right now: Shift shows corner entry, Ctrl/Cmd/Alt centre entry (as in the entry HUD)
  const held = { shift: false, ctrl: false };
  let model = null;
  const n = () => P.size, NC = () => P.size * P.size;
  // color: a bitmask of colours per cell (bit k = colour k). pen: drawn segments, keyed "a,b" with a < b,
  // between cell centres (c, cell indices) or along grid lines (e, vertex indices r * (N + 1) + c), valued by pen colour
  const blankSol = () => ({ values: new Array(NC()).fill(0), corner: new Array(NC()).fill(0), center: new Array(NC()).fill(0), color: new Array(NC()).fill(0), cmask: 1, pen: { c: {}, e: {} } });
  function fixSol(s) {   // older saves kept one colour number per cell and had no pen
    if (!s.cmask) { s.color = s.color.map(k => k ? 1 << k : 0); s.cmask = 1; }
    if (!s.pen) s.pen = { c: {}, e: {} };
    return s;
  }
  st.sol = blankSol();
  const getModel = () => model || (model = SV.buildModel(P));
  const digitAt = i => P.givens[i] || (st.mode === 'solve' ? st.sol.values[i] : 0);
  const tdef = id => T[id] || BASIC[id];
  const toolKind = () => tdef(st.tool).kind;
  // little killers and custom outside clues that read a diagonal: they carry a direction (it.d)
  const isDiagClue = type => type === 'littlekiller' || !!(T[type] && T[type].custom && T[type].def.scope === 'diagonal');

  // ---------- persistence ----------
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify({ P, sol: st.sol, mode: st.mode, tool: st.tool })); } catch (e) { /* storage unavailable */ }
  }
  function normalize(p) {
    const q = SV.newPuzzle(p.squish ? 7 : (p.size || 9), !!p.squish);
    q.title = p.title || ''; q.author = p.author || ''; q.rules = p.rules || '';
    q.digits = p.digits || q.digits;
    if (Array.isArray(p.regions) && p.regions.length === q.size * q.size) q.regions = p.regions.slice();
    if (Array.isArray(p.givens) && p.givens.length === q.size * q.size) q.givens = p.givens.map(v => +v || 0);
    q.global = Object.assign({}, p.global || {});
    q.params = SV.cleanParams(p.params);
    // custom constraint definitions (validated), plus the built-in examples older puzzles relied on
    const custom = [], items = Array.isArray(p.items) ? p.items : [];
    for (const d of Array.isArray(p.custom) ? p.custom : []) { const c = SV.cleanCustom(d); if (c && !custom.some(x => x.id === c.id)) custom.push(c); }
    const used = new Set(items.map(it => it && it.type));
    for (const ex of SV.CUSTOM_EXAMPLES) if (used.has(ex.id) && !custom.some(x => x.id === ex.id)) custom.push(SV.cleanCustom(ex));
    q.custom = custom;
    // a SudokuPad short link, with the fingerprint of the puzzle it was made for
    const sl = p.spLink;
    if (sl && EXPORT.isSudokuPadUrl(sl.url) && typeof sl.sig === 'string') q.spLink = { url: sl.url.trim(), sig: sl.sig.slice(0, 16) };
    SV.setCustom(custom);
    q.items = items.map(it => cleanItem(it, q.size * q.size)).filter(Boolean);
    return q;
  }
  // Keeps only the fields each kind of item uses, as numbers: puzzles from links and files are untrusted.
  function cleanItem(it, NN) {
    if (!it || typeof it !== 'object' || !T[it.type] || T[it.type].kind === 'global') return null;
    const t = T[it.type], k = t.kind, int = v => Number.isFinite(+v) ? Math.round(+v) : null, N = Math.round(Math.sqrt(NN));
    const out = { type: it.type };
    if (k === 'vertex') { out.v = (it.v || []).slice(0, 2).map(int); out.values = (it.values || []).map(int).filter(v => v >= 1 && v <= 9).slice(0, 4); return out.v.length === 2 && !out.v.includes(null) ? out : null; }
    if (k === 'outside') {
      out.o = (it.o || []).slice(0, 2).map(int); if (out.o.length !== 2 || out.o.includes(null)) return null;
      if (Array.isArray(it.d)) out.d = it.d.slice(0, 2).map(int);
      if (isDiagClue(it.type) && !(out.d && out.d.length === 2 && out.d.every(v => v === 1 || v === -1))) return null;
    } else {
      out.cells = (Array.isArray(it.cells) ? it.cells : []).map(int).filter(c => c !== null && c >= 0 && c < NN);
      if (!out.cells.length) return null;
    }
    if ('value' in it) out.value = it.value == null || it.value === '' ? null : int(it.value);
    if (t.digitClue) out.values = (Array.isArray(it.values) ? it.values : []).map(int).filter(v => v >= 1 && v <= 9).slice(0, t.digitClue);
    if (it.type === 'clone') {
      // copies: offsets [dr, dc] that keep the whole area inside the grid, each once
      const seen = new Set();
      out.copies = (Array.isArray(it.copies) ? it.copies : []).filter(o => Array.isArray(o) && o.length === 2).map(o => o.map(int))
        .filter(([dr, dc]) => dr !== null && dc !== null && (dr || dc) && !seen.has(dr + ',' + dc) && seen.add(dr + ',' + dc))
        .filter(o => SV.cloneCopies({ cells: out.cells, copies: [o] }, N)[0].every(c => c !== null)).slice(0, 12);
    }
    if (t.cosmetic) out.style = SV.cleanCosStyle(it.type, it.style);
    if (it.type === 'costext' || it.type === 'coscage') out.text = String(it.text == null ? '' : it.text).slice(0, 12);
    return out;
  }
  // a new object of a type, with the fields its kind needs
  function newItem(type, o) {
    const t = T[type], it = Object.assign({ type }, o);
    if (t.digitClue) it.values = []; else if (t.valued) it.value = null;
    if (t.cosmetic) it.style = Object.assign({}, st.cosStyle[type]);
    if (type === 'costext' || type === 'coscage') it.text = '';
    if (type === 'clone') it.copies = [];
    return it;
  }
  // the cells an object covers on the grid (a clone's copies included)
  const cellsAt = it => it.type === 'clone' ? SV.cellsOf(it, n()) : it.cells || [];

  // ---------- undo ----------
  const snapshot = () => JSON.stringify(st.mode === 'set' ? P : st.sol);
  function commit() {
    const u = st.undo[st.mode];
    u.push(snapshot()); if (u.length > 400) u.shift();
    st.redo[st.mode] = [];
  }
  function restore(s) {
    if (st.mode === 'set') { P = JSON.parse(s); st.selItem = null; puzzleChanged(); }
    else { st.sol = fixSol(JSON.parse(s)); solveChanged(); }
  }
  const frozen = () => st.paused && st.mode === 'solve';
  function undo() { if (frozen()) return; const u = st.undo[st.mode]; if (!u.length) return; st.redo[st.mode].push(snapshot()); restore(u.pop()); }
  function redo() { if (frozen()) return; const r = st.redo[st.mode]; if (!r.length) return; st.undo[st.mode].push(snapshot()); restore(r.pop()); }

  let customSig = '';
  function puzzleChanged() {
    if (!Array.isArray(P.custom)) P.custom = [];
    if (!P.params || typeof P.params !== 'object') P.params = {};
    SV.setCustom(P.custom);
    if (!tdef(st.tool)) st.tool = 'pick';
    const sig = JSON.stringify(P.custom);
    if (sig !== customSig) { customSig = sig; buildTools(); buildGlobals(); }
    model = null; st.overlay = null; st.logic = null; st.hint = null; st.path = null; st.wrong.clear();
    if (st.sol.values.length !== NC()) st.sol = blankSol();
    if (st.selItem && !P.items.includes(st.selItem)) st.selItem = null;
    save(); scheduleTC(); render(); updatePanels();
  }
  function solveChanged() {
    st.hint = null; st.logic = null; st.wrong.clear();
    save(); checkSolved(); scheduleTC(); render(); updateUndo();
  }
  function updateUndo() { $('btnUndo').disabled = !st.undo[st.mode].length; $('btnRedo').disabled = !st.redo[st.mode].length; }

  // ---------- solver channels ----------
  class Channel {
    constructor() { this.w = null; this.cb = null; this.sync = false; this.id = 0; }
    start() {
      try {
        this.w = new Worker('worker.js');
        this.w.onmessage = e => { if (e.data.id !== this.id) return; const cb = this.cb; this.cb = null; if (cb) cb(e.data); };
        this.w.onerror = ev => {
          if (ev && ev.preventDefault) ev.preventDefault();
          this.w = null; this.sync = true;
          const cb = this.cb; this.cb = null; if (cb) cb(this.runSync(this.last));
        };
      } catch (e) { this.w = null; this.sync = true; }
    }
    runSync(msg) {
      try { return SV.run(msg.op, msg.puzzle, msg.values, Object.assign({}, msg.opts, { timeLimit: Math.min(4000, (msg.opts || {}).timeLimit || 4000) })); }
      catch (e) { return { error: String(e) }; }
    }
    run(op, opts, values) {
      this.cancel();
      const msg = { id: ++this.id, op, puzzle: JSON.parse(JSON.stringify(P)), values: values || null, opts: opts || {} };
      this.last = msg;
      return new Promise(res => {
        if (!this.sync && !this.w) this.start();
        if (this.sync) { this.cb = res; setTimeout(() => { if (this.cb === res && this.id === msg.id) { this.cb = null; res(this.runSync(msg)); } }, 30); return; }
        this.cb = res;
        this.w.postMessage(msg);
      });
    }
    cancel() {
      if (this.cb) { const cb = this.cb; this.cb = null; cb({ cancelled: true }); if (this.w) { this.w.terminate(); this.w = null; } }
    }
  }
  const tcCh = new Channel(), jobCh = new Channel(), fogCh = new Channel();
  let tcTimer = null;
  const solverValues = () => st.mode === 'solve' ? st.sol.values.slice() : null;

  function scheduleTC() {
    st.tc = null;
    clearTimeout(tcTimer); tcCh.cancel();
    if (!st.showTC) { st.tcBusy = false; renderStatus(); return; }
    st.tcBusy = true; renderStatus();
    tcTimer = setTimeout(async () => {
      const r = await tcCh.run('tc', { timeLimit: 15000 }, solverValues());
      if (r.cancelled) return;
      st.tcBusy = false;
      if (r.error) { out('Solver error: ' + r.error); renderStatus(); return; }
      st.tc = r; render();
    }, 140);
  }

  // ---------- geometry helpers ----------
  const rc = i => [Math.floor(i / n()), i % n()];
  const tl = i => { const [r, c] = rc(i); return [MG + c * S, MG + r * S]; };
  const ctr = i => { const [x, y] = tl(i); return [x + S / 2, y + S / 2]; };
  const outCtr = (r, c) => [MG + c * S + S / 2, MG + r * S + S / 2];
  const f = v => Math.round(v * 10) / 10;
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  function cagePath(cells, m) {
    const N = n(), set = new Set(cells);
    const has = (r, c) => r >= 0 && c >= 0 && r < N && c < N && set.has(r * N + c);
    let d = '';
    for (const i of cells) {
      const [r, c] = rc(i), [x0, y0] = tl(i), x1 = x0 + S, y1 = y0 + S;
      const hs = (dr, dc) => has(r + dr, c + dc);
      if (!hs(-1, 0)) { const xs = !hs(0, -1) ? x0 + m : hs(-1, -1) ? x0 - m : x0; const xe = !hs(0, 1) ? x1 - m : hs(-1, 1) ? x1 + m : x1; d += `M${f(xs)} ${f(y0 + m)}H${f(xe)}`; }
      if (!hs(1, 0)) { const xs = !hs(0, -1) ? x0 + m : hs(1, -1) ? x0 - m : x0; const xe = !hs(0, 1) ? x1 - m : hs(1, 1) ? x1 + m : x1; d += `M${f(xs)} ${f(y1 - m)}H${f(xe)}`; }
      if (!hs(0, -1)) { const ys = !hs(-1, 0) ? y0 + m : hs(-1, -1) ? y0 - m : y0; const ye = !hs(1, 0) ? y1 - m : hs(1, -1) ? y1 + m : y1; d += `M${f(x0 + m)} ${f(ys)}V${f(ye)}`; }
      if (!hs(0, 1)) { const ys = !hs(-1, 0) ? y0 + m : hs(-1, 1) ? y0 - m : y0; const ye = !hs(1, 0) ? y1 - m : hs(1, 1) ? y1 + m : y1; d += `M${f(x1 - m)} ${f(ys)}V${f(ye)}`; }
    }
    return d;
  }

  // ---------- drawing items ----------
  function lineSvg(it) {
    const t = T[it.type];
    if (t.custom) return customLineSvg(it, t.def.style);
    if (it.type === 'cosline') return customLineSvg(it, it.style || st.cosStyle.cosline);
    const col = t.color, w = (LINE_W[it.type] || .2) * S;
    const pts = it.cells.map(ctr);
    if (it.type === 'doublearrow') {
      // a thin line between two circles, starting and ending at their edges
      const R = .38 * S, a = pts[0], b = pts[pts.length - 1];
      let s = '';
      if (pts.length > 1) {
        const edge = (p, q) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + (q[0] - p[0]) / L * R, p[1] + (q[1] - p[1]) / L * R]; };
        const ps = [edge(a, pts[1])].concat(pts.slice(1, -1), [edge(b, pts[pts.length - 2])]);
        s += `<path d="M${ps.map(p => f(p[0]) + ' ' + f(p[1])).join('L')}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
      }
      for (const p of pts.length > 1 ? [a, b] : [a]) s += `<circle cx="${p[0]}" cy="${p[1]}" r="${R}" fill="#fff" fill-opacity=".6" stroke="${col}" stroke-width="3"/>`;
      return s;
    }
    if (it.type === 'arrow') {
      const [bx, by] = pts[0], R = .38 * S;
      let s = `<circle cx="${bx}" cy="${by}" r="${R}" fill="#fff" fill-opacity=".6" stroke="${col}" stroke-width="3"/>`;
      if (pts.length > 1) {
        const [x1, y1] = pts[1], L = Math.hypot(x1 - bx, y1 - by);
        const start = [bx + (x1 - bx) / L * R, by + (y1 - by) / L * R];
        const ps = [start].concat(pts.slice(1));
        s += `<path d="M${ps.map(p => f(p[0]) + ' ' + f(p[1])).join('L')}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`;
        const [ex, ey] = ps[ps.length - 1], [px, py] = ps[ps.length - 2];
        const a = Math.atan2(ey - py, ex - px), h = .24 * S;
        const p1 = [ex - h * Math.cos(a - .55), ey - h * Math.sin(a - .55)], p2 = [ex - h * Math.cos(a + .55), ey - h * Math.sin(a + .55)];
        s += `<path d="M${f(p1[0])} ${f(p1[1])}L${f(ex)} ${f(ey)}L${f(p2[0])} ${f(p2[1])}" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
      }
      return s;
    }
    const d = 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
    const op = it.type === 'renban' ? .72 : .9;
    let s = '';
    if (it.type === 'thermo' || it.type === 'slowthermo') s += `<circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="${.36 * S}" fill="${col}"/>`;
    s += `<path d="${d}" fill="none" stroke="${col}" stroke-opacity="${op}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (it.type === 'slowthermo') s += `<path d="${d}" fill="none" stroke="#fff" stroke-width="${.07 * S}" stroke-dasharray="0 ${.16 * S}" stroke-linecap="round"/>`;
    if (it.type === 'between') for (const p of [pts[0], pts[pts.length - 1]]) s += `<circle cx="${p[0]}" cy="${p[1]}" r="${.38 * S}" fill="#fff" stroke="${col}" stroke-width="3"/>`;
    if (it.type === 'lockout') for (const p of [pts[0], pts[pts.length - 1]]) s += diamondSvg(p[0], p[1], .4 * S, col);
    return s;
  }
  const diamondSvg = (x, y, r, col) => `<path d="M${f(x)} ${f(y - r)}L${f(x + r)} ${f(y)}L${f(x)} ${f(y + r)}L${f(x - r)} ${f(y)}Z" fill="#fff" stroke="${col}" stroke-width="3" stroke-linejoin="round"/>`;
  function cageSvg(it) {
    if (T[it.type].custom) return customCageSvg(it, T[it.type].def.style);
    if (it.type === 'coscage') { const cs = it.style || st.cosStyle.coscage; return customCageSvg(Object.assign({}, it, { value: it.text || null }), Object.assign({ prefix: '' }, cs)); }
    if (it.type === 'clone') return cloneSvg(it);
    if (it.type === 'fogtrigger') return fogTriggerSvg(it);
    let s = '';
    if (it.type === 'lookandsay') {
      const col = T.lookandsay.color;
      s += `<path d="${cagePath(it.cells, .07 * S)}" fill="none" stroke="${col}" stroke-width="1.6" stroke-dasharray="1.5 3" stroke-linecap="round"/>`;
      if ((it.values || []).length) s += clueLabel(Math.min(...it.cells), it.values.join(''), col);
      return s;
    }
    if (it.type === 'extraregion') { for (const c of it.cells) { const [x, y] = tl(c); s += `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="#8fb4ff" fill-opacity=".3"/>`; } return s; }
    s += `<path d="${cagePath(it.cells, .07 * S)}" fill="none" stroke="#222" stroke-width="1.4" stroke-dasharray="5 3.5"/>`;
    if (it.value != null && it.value !== '') {
      s += clueLabel(Math.min(...it.cells), String(it.value));
    }
    return s;
  }
  function edgeSvg(it) {
    const [a, b] = it.cells.map(ctr), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
    if (T[it.type].custom) return customEdgeSvg(x, y, T[it.type].def.style);
    if (it.type === 'kropkiW') return `<circle cx="${x}" cy="${y}" r="${.12 * S}" fill="#fff" stroke="#222" stroke-width="1.8"/>`;
    if (it.type === 'kropkiB') return `<circle cx="${x}" cy="${y}" r="${.12 * S}" fill="#222"/>`;
    const L = it.type === 'xvX' ? 'X' : 'V';
    return `<text x="${x}" y="${y + .12 * S}" font-size="${.34 * S}" text-anchor="middle" class="clue halo">${L}</text>`;
  }
  function vertexSvg(it) {
    const [r, c] = it.v, x = MG + c * S, y = MG + r * S, vals = it.values || [];
    let s = `<circle cx="${x}" cy="${y}" r="${.23 * S}" fill="#fff" stroke="#222" stroke-width="1.5"/>`;
    const fs = .17 * S;
    const pos = vals.length <= 1 ? [[0, 0]] : vals.length === 2 ? [[-.08, 0], [.08, 0]] : [[-.08, -.075], [.08, -.075], [-.08, .085], [.08, .085]];
    vals.forEach((v, k) => { const [dx, dy] = pos[k] || [0, 0]; s += `<text x="${x + dx * S}" y="${y + dy * S + fs * .36}" font-size="${fs}" text-anchor="middle" class="clue">${v}</text>`; });
    return s;
  }
  function outsideSvg(it) {
    const [r, c] = it.o, [x, y] = outCtr(r, c), v = it.value == null ? '' : String(it.value);
    let s = '';
    if (it.type === 'numroom') s += `<rect x="${x - .26 * S}" y="${y - .26 * S}" width="${.52 * S}" height="${.52 * S}" rx="4" fill="none" stroke="#222" stroke-width="1.5" stroke-dasharray="4 3"/>`;
    const cu = T[it.type].custom ? T[it.type].def.style : null, col = cu ? cu.color : '#222';
    if (cu && !isDiagClue(it.type)) {
      if (cu.frame === 'square') s += `<rect x="${x - .26 * S}" y="${y - .26 * S}" width="${.52 * S}" height="${.52 * S}" rx="4" fill="none" stroke="${col}" stroke-width="1.5"/>`;
      if (cu.frame === 'circle') s += `<circle cx="${x}" cy="${y}" r="${.28 * S}" fill="none" stroke="${col}" stroke-width="1.5"/>`;
      return s + `<text x="${x}" y="${y + .13 * S}" font-size="${(v.length > 2 ? .28 : .36) * S}" text-anchor="middle" class="clue" style="fill:${col}">${esc(v || '?')}</text>`;
    }
    if (isDiagClue(it.type)) {
      const [dr, dc] = it.d;
      const ax = x + dc * .12 * S, ay = y + dr * .12 * S, bx = x + dc * .42 * S, by = y + dr * .42 * S;
      const a = Math.atan2(by - ay, bx - ax), h = .12 * S;
      s += `<path d="M${f(ax)} ${f(ay)}L${f(bx)} ${f(by)}M${f(bx - h * Math.cos(a - .6))} ${f(by - h * Math.sin(a - .6))}L${f(bx)} ${f(by)}L${f(bx - h * Math.cos(a + .6))} ${f(by - h * Math.sin(a + .6))}" stroke="${col}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
      s += `<text x="${x - dc * .14 * S}" y="${y - dr * .14 * S + .12 * S}" font-size="${.32 * S}" text-anchor="middle" class="clue"${cu ? ` style="fill:${col}"` : ''}>${esc(v || '?')}</text>`;
      return s;
    }
    if (it.type === 'skyscraper') s += `<rect x="${x - .26 * S}" y="${y - .26 * S}" width="${.52 * S}" height="${.52 * S}" rx="4" fill="none" stroke="#222" stroke-width="1.5"/>`;
    if (it.type === 'xsum') s += `<circle cx="${x}" cy="${y}" r="${.28 * S}" fill="none" stroke="#222" stroke-width="1.5"/>`;
    s += `<text x="${x}" y="${y + .13 * S}" font-size="${(v.length > 2 ? .28 : .36) * S}" text-anchor="middle" class="clue">${esc(v || '?')}</text>`;
    return s;
  }
  function cellMarkSvg(it) {
    const i = it.cells[0], [x, y] = tl(i), [cx, cy] = ctr(i);
    if (T[it.type].custom) return customCellSvg(x, y, T[it.type].def.style);
    if (T[it.type].cosmetic) return cosCellSvg(it, x, y);
    if (it.type === 'foglight') return fogLightSvg(x, y);
    if (it.type === 'circle') return `<circle cx="${cx}" cy="${cy}" r="${.4 * S}" fill="none" stroke="#4a4a4a" stroke-width="2.2"/>`;
    if (it.type === 'rowindex' || it.type === 'colindex') {
      // a tint and a double-headed arrow along the line the digit indexes
      const col = it.type === 'rowindex' ? '#5a8fd6' : '#d65a5a', v = it.type === 'rowindex', k = .36 * S, h = .07 * S;
      const a = v ? `M${cx} ${f(cy - k)}V${f(cy + k)}M${f(cx - h)} ${f(cy - k + h)}L${cx} ${f(cy - k)}L${f(cx + h)} ${f(cy - k + h)}M${f(cx - h)} ${f(cy + k - h)}L${cx} ${f(cy + k)}L${f(cx + h)} ${f(cy + k - h)}`
        : `M${f(cx - k)} ${cy}H${f(cx + k)}M${f(cx - k + h)} ${f(cy - h)}L${f(cx - k)} ${cy}L${f(cx - k + h)} ${f(cy + h)}M${f(cx + k - h)} ${f(cy - h)}L${f(cx + k)} ${cy}L${f(cx + k - h)} ${f(cy + h)}`;
      return `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="${col}" fill-opacity=".2"/><path d="${a}" fill="none" stroke="${col}" stroke-opacity=".55" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    if (it.type === 'odd') return `<circle cx="${cx}" cy="${cy}" r="${.36 * S}" fill="#d2d2d2"/>`;
    if (it.type === 'even') return `<rect x="${x + .14 * S}" y="${y + .14 * S}" width="${.72 * S}" height="${.72 * S}" fill="#d2d2d2"/>`;
    const col = it.type === 'min' ? '#7fb0ff' : '#ff8a8a', k = .1 * S, o = it.type === 'min' ? 1 : -1;
    let s = `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="${col}" fill-opacity=".25"/>`;
    // small chevrons on each side: pointing in for min, out for max
    const tri = (px, py, dx, dy) => { const ex = px + dx * k * o, ey = py + dy * k * o; return `M${f(px - dy * k)} ${f(py - dx * k)}L${f(ex)} ${f(ey)}L${f(px + dy * k)} ${f(py + dx * k)}`; };
    s += `<path d="${tri(cx, y + .12 * S, 0, 1)}${tri(cx, y + S - .12 * S, 0, -1)}${tri(x + .12 * S, cy, 1, 0)}${tri(x + S - .12 * S, cy, -1, 0)}" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
    return s;
  }
  // ---------- drawing custom constraints (from their stored style) ----------
  const CW = { thin: .1, medium: .22, thick: .3 };
  function clueLabel(cell, text, col) {
    const [x, y] = tl(cell);
    return `<rect x="${x + 2}" y="${y + 2}" width="${8 + text.length * .13 * S}" height="${.27 * S}" fill="#fffdf8"/>` +
      `<text x="${x + 5}" y="${y + .24 * S}" font-size="${.21 * S}" class="clue"${col ? ` style="fill:${col}"` : ''}>${esc(text)}</text>`;
  }
  // a clone: the original and each copy tinted, each part outlined
  function cloneSvg(it) {
    const col = T.clone.color, parts = [it.cells].concat(SV.cloneCopies(it, n()).map(cp => cp.filter(c => c !== null)));
    let s = '';
    parts.forEach((cells, k) => {
      for (const c of cells) { const [x, y] = tl(c); s += `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="${col}" fill-opacity="${k ? .22 : .32}"/>`; }
      s += `<path d="${cagePath(cells, .05 * S)}" fill="none" stroke="${col}" stroke-width="2"${k ? ' stroke-dasharray="6 3"' : ''}/>`;
    });
    return s;
  }
  // fog objects are only drawn while setting
  const FOG_COL = '#5b7fa6';
  function fogTriggerSvg(it) {
    const [x, y] = tl(it.cells[0]), area = it.cells.slice(1);
    let s = area.length ? `<path d="${cagePath(area, .12 * S)}" fill="none" stroke="${FOG_COL}" stroke-width="1.6" stroke-dasharray="3 3"/>` : '';
    // a key in the trigger cell's corner
    const kx = x + S - .22 * S, ky = y + .2 * S, r = .07 * S;
    s += `<g stroke="${FOG_COL}" stroke-width="2" fill="none" stroke-linecap="round"><circle cx="${f(kx)}" cy="${f(ky)}" r="${f(r)}"/>` +
      `<path d="M${f(kx)} ${f(ky + r)}V${f(ky + .2 * S)}M${f(kx)} ${f(ky + .14 * S)}h${f(.05 * S)}"/></g>`;
    return s;
  }
  function fogLightSvg(x, y) {   // in the bottom-left corner, clear of cage clues and trigger keys
    const cx = x + .2 * S, cy = y + S - .28 * S, r = .08 * S;
    return `<g stroke="${FOG_COL}" stroke-width="1.6" fill="#fff6c8" stroke-linecap="round"><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}"/>` +
      `<path d="M${f(cx - .04 * S)} ${f(cy + r + 2)}h${f(.08 * S)}" fill="none"/></g>`;
  }
  function customLineSvg(it, st) {
    const col = st.color, w = CW[st.width] * S, pts = it.cells.map(ctr);
    const d = 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
    let s = '';
    if (st.ends === 'bulb') s += `<circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="${.36 * S}" fill="${col}"/>`;
    s += `<path d="${d}" fill="none" stroke="${col}" stroke-opacity=".9" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (st.pattern === 'dashed') s += `<path d="${d}" fill="none" stroke="#fff" stroke-width="${f(Math.min(.045 * S, w * .3))}" stroke-dasharray="${.1 * S} ${.075 * S}" stroke-linejoin="round"/>`;
    if (st.pattern === 'dotted') s += `<path d="${d}" fill="none" stroke="#fff" stroke-width="${f(Math.min(.07 * S, w * .45))}" stroke-dasharray="0 ${.16 * S}" stroke-linecap="round"/>`;
    if (st.ends === 'circles') for (const p of [pts[0], pts[pts.length - 1]]) s += `<circle cx="${p[0]}" cy="${p[1]}" r="${.38 * S}" fill="#fff" stroke="${col}" stroke-width="3"/>`;
    if (st.ends === 'arrow' && pts.length > 1) {
      const [ex, ey] = pts[pts.length - 1], [px, py] = pts[pts.length - 2], a = Math.atan2(ey - py, ex - px), h = Math.max(.24 * S, w * 1.6);
      s += `<path d="M${f(ex - h * Math.cos(a - .55))} ${f(ey - h * Math.sin(a - .55))}L${f(ex)} ${f(ey)}L${f(ex - h * Math.cos(a + .55))} ${f(ey - h * Math.sin(a + .55))}" fill="none" stroke="${col}" stroke-width="${f(Math.max(3, w * .6))}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    if (it.value != null && it.value !== '') s += clueLabel(Math.min(...it.cells), String(it.value));
    return s;
  }
  function customCageSvg(it, st) {
    let s = '';
    if (st.fill !== 'none') for (const c of it.cells) { const [x, y] = tl(c); s += `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="${st.color}" fill-opacity="${st.fill === 'strong' ? .35 : .17}"/>`; }
    if (st.border !== 'none') s += `<path d="${cagePath(it.cells, .07 * S)}" fill="none" stroke="${st.color}" stroke-width="1.4"${st.border === 'dashed' ? ' stroke-dasharray="5 3.5"' : ''}/>`;
    if (it.value != null && it.value !== '') s += clueLabel(Math.min(...it.cells), st.prefix + it.value);
    return s;
  }
  function customEdgeSvg(x, y, st) {
    const col = st.color, r = .12 * S;
    if (st.shape === 'dot') return `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}"/>`;
    if (st.shape === 'ring') return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${col}" stroke-width="1.8"/>`;
    if (st.shape === 'square') return `<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" fill="#fff" stroke="${col}" stroke-width="1.8"/>`;
    return `<text x="${x}" y="${y + .12 * S}" font-size="${.34 * S}" text-anchor="middle" class="clue halo" style="fill:${col}">${esc(st.letter || '?')}</text>`;
  }
  function customCellSvg(x, y, st) {
    const col = st.color, cx = x + S / 2, cy = y + S / 2;
    if (st.shape === 'circle') return `<circle cx="${cx}" cy="${cy}" r="${.36 * S}" fill="${col}" fill-opacity=".45"/>`;
    if (st.shape === 'square') return `<rect x="${x + .14 * S}" y="${y + .14 * S}" width="${.72 * S}" height="${.72 * S}" fill="${col}" fill-opacity=".45"/>`;
    if (st.shape === 'diamond') return `<path d="M${cx} ${y + .1 * S}L${x + .9 * S} ${cy}L${cx} ${y + .9 * S}L${x + .1 * S} ${cy}Z" fill="${col}" fill-opacity=".45"/>`;
    return `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="${col}" fill-opacity=".28"/>`;
  }
  // cosmetic symbols, text and shading, in their own style
  const SYM_R = { small: .2, medium: .3, large: .4 }, TEXT_FS = { small: .24, medium: .36, large: .52 };
  function cosCellSvg(it, x, y) {
    const cs = it.style || st.cosStyle[it.type], col = cs.color, cx = x + S / 2, cy = y + S / 2;
    if (it.type === 'cosbg') return `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="${col}" fill-opacity=".55"/>`;
    if (it.type === 'costext') {
      const t = it.text || '', fs = TEXT_FS[cs.size] * S * (t.length > 3 ? 3 / t.length : 1);
      return t ? `<text x="${cx}" y="${f(cy + fs * .36)}" font-size="${f(fs)}" text-anchor="middle" class="clue halo" style="fill:${col}">${esc(t)}</text>` : '';
    }
    const r = SYM_R[cs.size] * S, solid = cs.fill === 'solid';
    const paint = solid ? `fill="${col}" fill-opacity=".75"` : `fill="none" stroke="${col}" stroke-width="2.5"`;
    switch (cs.shape) {
      case 'circle': return `<circle cx="${cx}" cy="${cy}" r="${f(r)}" ${paint}/>`;
      case 'dot': return `<circle cx="${cx}" cy="${cy}" r="${f(r * .35)}" ${paint}/>`;
      case 'square': return `<rect x="${f(cx - r * .88)}" y="${f(cy - r * .88)}" width="${f(r * 1.76)}" height="${f(r * 1.76)}" ${paint}/>`;
      case 'diamond': return `<path d="M${cx} ${f(cy - r)}L${f(cx + r)} ${cy}L${cx} ${f(cy + r)}L${f(cx - r)} ${cy}Z" ${paint}/>`;
      case 'triangle': return `<path d="M${cx} ${f(cy - r)}L${f(cx + r * .9)} ${f(cy + r * .65)}L${f(cx - r * .9)} ${f(cy + r * .65)}Z" ${paint} stroke-linejoin="round"/>`;
      case 'star': {
        let d = '';
        for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? r * .45 : r; d += (k ? 'L' : 'M') + f(cx + q * Math.cos(a)) + ' ' + f(cy + q * Math.sin(a)); }
        return `<path d="${d}Z" ${paint} stroke-linejoin="round"/>`;
      }
      default: return `<path d="M${f(cx - r * .7)} ${f(cy - r * .7)}L${f(cx + r * .7)} ${f(cy + r * .7)}M${f(cx + r * .7)} ${f(cy - r * .7)}L${f(cx - r * .7)} ${f(cy + r * .7)}" stroke="${col}" stroke-width="${solid ? 5 : 3}" stroke-linecap="round"/>`;
    }
  }
  function itemSvg(it) {
    const k = T[it.type].kind;
    return k === 'line' ? lineSvg(it) : k === 'cage' ? cageSvg(it) : k === 'edge' ? edgeSvg(it) : k === 'vertex' ? vertexSvg(it) : k === 'outside' ? outsideSvg(it) : cellMarkSvg(it);
  }
  function highlightSvg(it) {
    const k = T[it.type].kind, O = '#ff7a00';
    if (k === 'line') { const pts = it.cells.map(ctr); return `<path d="M${pts.map(p => p.join(' ')).join('L')}" fill="none" stroke="${O}" stroke-width="3" stroke-dasharray="6 4" stroke-linecap="round"/>`; }
    if (k === 'cage' || k === 'cell') return `<path d="${cagePath(cellsAt(it), .03 * S)}" fill="none" stroke="${O}" stroke-width="3"/>`;
    if (k === 'edge') { const [a, b] = it.cells.map(ctr); return `<circle cx="${(a[0] + b[0]) / 2}" cy="${(a[1] + b[1]) / 2}" r="${.22 * S}" fill="none" stroke="${O}" stroke-width="3"/>`; }
    if (k === 'vertex') return `<circle cx="${MG + it.v[1] * S}" cy="${MG + it.v[0] * S}" r="${.3 * S}" fill="none" stroke="${O}" stroke-width="3"/>`;
    const [x, y] = outCtr(it.o[0], it.o[1]);
    return `<rect x="${x - S / 2 + 3}" y="${y - S / 2 + 3}" width="${S - 6}" height="${S - 6}" rx="6" fill="none" stroke="${O}" stroke-width="3"/>` +
      `<path d="${cagePath(SV.cellsOf(it, n()), .03 * S)}" fill="none" stroke="${O}" stroke-width="2" stroke-dasharray="4 4"/>`;
  }

  // a cell's colours: one fills the cell, several split it into equal wedges, the first cut along the anti-diagonal
  function colorSvg(i, mask) {
    const cols = SV.DIG[mask], [x, y] = tl(i);
    if (cols.length === 1) return `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="${COLORS[cols[0]]}" fill-opacity=".85"/>`;
    const cx = x + S / 2, cy = y + S / 2, R = S, step = 2 * Math.PI / cols.length;
    let s = `<clipPath id="cc${i}"><rect x="${x}" y="${y}" width="${S}" height="${S}"/></clipPath><g clip-path="url(#cc${i})" fill-opacity=".85">`;
    cols.forEach((k, j) => {
      const a0 = -Math.PI / 4 + j * step, a1 = a0 + step;
      s += `<path d="M${cx} ${cy}L${f(cx + R * Math.cos(a0))} ${f(cy + R * Math.sin(a0))}A${R} ${R} 0 0 1 ${f(cx + R * Math.cos(a1))} ${f(cy + R * Math.sin(a1))}Z" fill="${COLORS[k]}"/>`;
    });
    return s + '</g>';
  }
  const vxy = v => [MG + (v % (n() + 1)) * S, MG + Math.floor(v / (n() + 1)) * S];
  function penSvg() {
    const pen = st.sol.pen, w = f(.07 * S);
    let s = '';
    for (const [k, col] of Object.entries(pen.c)) { const [a, b] = k.split(',').map(Number), [x1, y1] = ctr(a), [x2, y2] = ctr(b); s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${PEN[col]}"/>`; }
    for (const [k, col] of Object.entries(pen.e)) { const [a, b] = k.split(',').map(Number), [x1, y1] = vxy(a), [x2, y2] = vxy(b); s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${PEN[col]}"/>`; }
    return s ? `<g stroke-width="${w}" stroke-linecap="round" opacity=".9">${s}</g>` : '';
  }

  // ---------- the puzzle's own drawing (shared by the grid and the exported image) ----------
  // Squishdoku: shade the cells where boxes overlap
  function squishSvg() {
    if (!P.squish) return '';
    let s = '';
    for (let i = 0; i < NC(); i++) { const [r, c] = rc(i); const k = (r === 2 || r === 4 ? 1 : 0) + (c === 2 || c === 4 ? 1 : 0); if (k) { const [x, y] = tl(i); s += `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="#efe9dc" fill-opacity="${k === 2 ? 1 : .6}"/>`; } }
    return s;
  }
  // shading and cell marks, the grid, region borders, diagonals, then lines, cages, dots and outside clues
  // (fog objects only while setting: the solver sees the fog itself, and an image shows the puzzle)
  function puzzleSvg(image) {
    const N = n(), NN = NC(), G = N * S, o = [];
    const items = P.items.filter(it => !T[it.type].fog || (!image && st.mode === 'set'));
    const top = it => it.type === 'costext' || it.type === 'cossymbol' || it.type === 'foglight';
    for (const it of items) if (it.type === 'extraregion' || (T[it.type].kind === 'cell' && !top(it))) o.push(itemSvg(it));
    // thin grid
    let d = '';
    for (let k = 1; k < N; k++) d += `M${MG + k * S} ${MG}V${MG + G}M${MG} ${MG + k * S}H${MG + G}`;
    o.push(`<path d="${d}" stroke="#a8a8a8" stroke-width="1"/>`);
    // region borders
    d = '';
    if (P.squish) {
      for (const k of [2, 3, 4, 5]) d += `M${MG + k * S} ${MG}V${MG + G}M${MG} ${MG + k * S}H${MG + G}`;
      o.push(`<path d="${d}" stroke="#222" stroke-width="2.2"/>`);
    } else {
      for (let i = 0; i < NN; i++) {
        const [r, c] = rc(i), [x, y] = tl(i);
        if (c < N - 1 && P.regions[i] !== P.regions[i + 1]) d += `M${x + S} ${y}V${y + S}`;
        if (r < N - 1 && P.regions[i] !== P.regions[i + N]) d += `M${x} ${y + S}H${x + S}`;
      }
      o.push(`<path d="${d}" stroke="#222" stroke-width="3" stroke-linecap="square"/>`);
    }
    o.push(`<rect x="${MG}" y="${MG}" width="${G}" height="${G}" fill="none" stroke="#222" stroke-width="3.5"/>`);
    // globals: diagonals
    if (P.global.diag1) o.push(`<path d="M${MG} ${MG}L${MG + G} ${MG + G}" stroke="#5a8fd6" stroke-width="2" stroke-opacity=".55"/>`);
    if (P.global.diag2) o.push(`<path d="M${MG} ${MG + G}L${MG + G} ${MG}" stroke="#5a8fd6" stroke-width="2" stroke-opacity=".55"/>`);
    // lines, cages, dots, outside
    for (const it of items) if (T[it.type].kind === 'line') o.push(itemSvg(it));
    for (const it of items) if (T[it.type].kind === 'cage' && it.type !== 'extraregion') o.push(itemSvg(it));
    for (const it of items) { const k = T[it.type].kind; if (k === 'edge' || k === 'vertex' || k === 'outside') o.push(itemSvg(it)); }
    for (const it of items) if (top(it)) o.push(itemSvg(it));
    return o.join('');
  }

  // The puzzle as a standalone picture (for Logic Masters): givens and clues only, cropped to the grid plus a
  // margin on each side that has outside clues. The page's CSS doesn't reach an image, so its styles are inlined.
  function puzzleImageSvg() {
    const N = n(), G = N * S, pad = 6, outs = P.items.filter(it => T[it.type].kind === 'outside');
    const side = test => outs.some(test) ? S : pad;
    const x0 = MG - side(it => it.o[1] < 0), y0 = MG - side(it => it.o[0] < 0);
    const w = MG + G + side(it => it.o[1] >= N) - x0, h = MG + G + side(it => it.o[0] >= N) - y0;
    let givens = '';
    for (let i = 0; i < NC(); i++) if (P.givens[i]) { const [cx, cy] = ctr(i); givens += `<text x="${cx}" y="${cy + .21 * S}" font-size="${.58 * S}" text-anchor="middle" class="gv">${P.givens[i]}</text>`; }
    const css = 'text{font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}.gv,.clue{font-weight:600;fill:#1a1a1a}' +
      '.halo{paint-order:stroke;stroke:#fff;stroke-width:5px;stroke-linejoin:round}';
    return { w, h, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${w} ${h}" width="${w}" height="${h}"><style>${css}</style>` +
      `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#fff"/>${squishSvg()}${puzzleSvg(true)}${givens}</svg>` };
  }
  // ... rasterised to a PNG whose longer side is `size` pixels
  async function puzzlePng(size) {
    const { w, h, svg: src } = puzzleImageSvg(), k = size / Math.max(w, h);
    const img = new Image(), url = URL.createObjectURL(new Blob([src], { type: 'image/svg+xml' }));
    img.src = url;
    try {
      await img.decode();
      const cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
      const g = cv.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
      return await new Promise(res => cv.toBlob(res, 'image/png'));
    } finally { URL.revokeObjectURL(url); }
  }

  // ---------- fog of war ----------
  // Fog covers the grid while solving. A correct digit (givens count) clears its cell and the cells set in the
  // fog settings around it; a trigger cell clears its own area instead. Fog lights start clear.
  const fogOn = () => P.items.some(it => T[it.type] && T[it.type].fog);
  function litCells(withPlayer) {
    const N = n(), lit = new Uint8Array(NC()), sol = st.fog.sol, reveal = new Map();
    for (const it of P.items) {
      if (it.type === 'foglight') lit[it.cells[0]] = 1;
      if (it.type === 'fogtrigger') reveal.set(it.cells[0], (reveal.get(it.cells[0]) || []).concat(it.cells));
    }
    const moves = [[0, 0]];
    if (SV.param(P, 'fog', 'orth')) moves.push([0, 1], [1, 0], [0, -1], [-1, 0]);
    if (SV.param(P, 'fog', 'diag')) moves.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
    if (SV.param(P, 'fog', 'knight')) moves.push([1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]);
    for (let i = 0; i < NC(); i++) {
      const g = P.givens[i], v = g || (withPlayer ? st.sol.values[i] : 0);
      if (!v || (!g && !(sol && sol[i] === v))) continue;
      if (reveal.has(i)) { for (const c of reveal.get(i)) lit[c] = 1; continue; }
      const [r, c] = rc(i);
      for (const [dr, dc] of moves) { const r2 = r + dr, c2 = c + dc; if (r2 >= 0 && c2 >= 0 && r2 < N && c2 < N) lit[r2 * N + c2] = 1; }
    }
    return lit;
  }
  // Whether an entered digit is correct needs the solution, worked out once per puzzle.
  function needFogSolution() {
    const key = JSON.stringify([P.size, P.givens, P.regions, P.items, P.global, P.params, P.custom]);
    if (st.fog.key === key) return;
    st.fog = { key, sol: null, busy: true, failed: false };
    fogCh.run('solve', { timeLimit: 20000 }, null).then(r => {
      if (r.cancelled || st.fog.key !== key) return;
      const ok = !r.error && r.count === 1 && !r.timedOut;
      st.fog = { key, sol: ok ? r.solution : null, busy: false, failed: !ok };
      render();
    });
  }
  function fogSvg(lit, preview) {
    let s = '';
    for (let i = 0; i < NC(); i++) if (!lit[i]) {
      const [x, y] = tl(i);
      s += preview ? `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="#8f9aa8" fill-opacity=".28"/>`
        : `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="#c5ccd5" stroke="#aab2bd" stroke-width="1"/>`;
    }
    return s;
  }

  // ---------- render ----------
  let raf = 0;
  const render = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };

  function draw() {
    const N = n(), NN = NC(), W = (N + 2) * S, G = N * S;
    svg.setAttribute('viewBox', `0 0 ${W} ${W}`);
    const o = [];
    const solving = st.mode === 'solve';
    o.push(`<rect x="${MG}" y="${MG}" width="${G}" height="${G}" fill="#fff"/>`);
    o.push(squishSvg());
    // solver colours
    if (solving) for (let i = 0; i < NN; i++) if (st.sol.color[i]) o.push(colorSvg(i, st.sol.color[i]));
    // check marks
    for (const i of st.wrong) { const [x, y] = tl(i); o.push(`<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="#ff4d4d" fill-opacity=".22"/>`); }
    // true-candidate dead cells
    const tc = st.showTC && st.tc && !st.tc.error ? st.tc : null;
    if (tc && !tc.timedOut) for (let i = 0; i < NN; i++) if (!tc.found[i]) { const [x, y] = tl(i); o.push(`<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="#ff3b3b" fill-opacity=".16"/>`); }
    // hint / solve-path step: the cells it is about
    const hs = st.hint && st.hint.step, hl2 = hs && st.hint.level >= 2;
    if (hs) for (const i of hs.area) { const [x, y] = tl(i); o.push(`<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="#4f9cf0" fill-opacity=".18"/>`); }
    const hPlace = new Map(hl2 ? hs.place : []), hElim = new Map(hl2 ? hs.elim : []);
    // every cell holding the selected digit
    const same = sameDigit();
    if (same) for (let i = 0; i < NN; i++) if (digitAt(i) === same && !st.sel.has(i)) { const [x, y] = tl(i); o.push(`<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="#5aa0ff" fill-opacity=".28"/>`); }
    // selection
    for (const i of st.sel) { const [x, y] = tl(i); o.push(`<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="#ffc83d" fill-opacity=".45"/>`); }
    o.push(puzzleSvg());
    // fog: over the puzzle while solving; a light preview of where it starts while setting with a fog tool
    const fogLit = solving && fogOn() ? (needFogSolution(), litCells(true)) : null;
    if (fogLit) o.push(fogSvg(fogLit, false));
    else if (!solving && fogOn() && T[st.tool] && T[st.tool].fog) o.push(fogSvg(litCells(false), true));
    // drag previews
    if (st.drag && st.drag.type === 'line' && st.drag.path.length > 1) o.push(`<g opacity=".7">${lineSvg({ type: st.tool, cells: st.drag.path })}</g>`);
    if (st.drag && st.drag.type === 'cage') o.push(`<path d="${cagePath(st.drag.cells.filter(i => !st.drag.taken.has(i)), .07 * S)}" fill="none" stroke="#ff7a00" stroke-width="2" stroke-dasharray="5 3"/>`);
    // region numbers while painting regions
    if (st.mode === 'set' && st.tool === 'region' && !P.squish) for (let i = 0; i < NN; i++) if (P.regions[i] >= 0) { const [x, y] = tl(i); o.push(`<text x="${x + S - 5}" y="${y + 13}" font-size="11" text-anchor="end" fill="#b0a58f">${P.regions[i] + 1}</text>`); }
    // digits
    const vals = new Array(NN);
    for (let i = 0; i < NN; i++) vals[i] = digitAt(i);
    const bad = st.showConf ? SV.findConflicts(getModel(), vals) : new Set();
    const lg = st.logic;
    for (let i = 0; i < NN; i++) {
      const [x, y] = tl(i), [cx, cy] = ctr(i), v = vals[i];
      if (v) {
        if (fogLit && !fogLit[i] && P.givens[i]) continue;   // a given under fog stays hidden
        const cls = (P.givens[i] ? 'gv' : 'uv') + (bad.has(i) ? ' bad' : '');
        o.push(`<text x="${cx}" y="${cy + .21 * S}" font-size="${.58 * S}" text-anchor="middle" class="${cls}">${v}</text>`);
        continue;
      }
      // a shown step: the digit it places (green) or the candidates it removes (red)
      if (hPlace.has(i)) {
        o.push(`<circle cx="${cx}" cy="${cy}" r="${.4 * S}" fill="#1f8a4c" fill-opacity=".1" stroke="#1f8a4c" stroke-width="2"/>`);
        o.push(`<text x="${cx}" y="${cy + .19 * S}" font-size="${.5 * S}" text-anchor="middle" class="hp">${hPlace.get(i)}</text>`);
        continue;
      }
      if (hElim.has(i)) {
        const gone = hElim.get(i);
        for (const dg of SV.DIG[st.hint.cand[i]]) {
          const k = dg - 1, px = x + S * (.2 + .3 * (k % 3)), py = y + S * (.27 + .3 * Math.floor(k / 3)), x1 = gone & (1 << dg);
          if (x1) o.push(`<circle cx="${px}" cy="${py - .07 * S}" r="${.12 * S}" fill="#d62828" fill-opacity=".15"/>`);
          o.push(`<text x="${px}" y="${py}" font-size="${.2 * S}" text-anchor="middle" class="${x1 ? 'hx' : 'hk'}">${dg}</text>`);
        }
        continue;
      }
      if (st.overlay && st.overlay[i]) { o.push(`<text x="${cx}" y="${cy + .19 * S}" font-size="${.5 * S}" text-anchor="middle" class="ov">${st.overlay[i]}</text>`); continue; }
      const mask = lg ? lg[i] : tc ? tc.found[i] : 0;
      if (lg || tc) {
        const cls = lg ? 'lg' : 'tc';
        if (SV.POP[mask] === 1 && !(tc && tc.timedOut && !lg)) o.push(`<text x="${cx}" y="${cy + .15 * S}" font-size="${.4 * S}" text-anchor="middle" class="${cls}${SV.DIG[mask][0] === same ? ' hl' : ''}">${SV.DIG[mask][0]}</text>`);
        else for (const dg of SV.DIG[mask]) {
          const k = dg - 1, px = x + S * (.2 + .3 * (k % 3)), py = y + S * (.27 + .3 * Math.floor(k / 3));
          o.push(`<text x="${px}" y="${py}" font-size="${.2 * S}" text-anchor="middle" class="${cls}${dg === same ? ' hl' : ''}">${dg}</text>`);
        }
        if (lg || !solving) continue;
      }
      if (!solving) continue;
      if (tc) continue;
      const cn = SV.DIG[st.sol.corner[i]];
      const CP = [[.18, .25], [.82, .25], [.18, .88], [.82, .88], [.5, .25], [.5, .88], [.18, .57], [.82, .57], [.5, .57]];
      cn.forEach((dg, k) => { const [px, py] = CP[k]; o.push(`<text x="${x + px * S}" y="${y + py * S}" font-size="${.21 * S}" text-anchor="middle" class="pm${dg === same ? ' hl' : ''}">${dg}</text>`); });
      const ce = SV.DIG[st.sol.center[i]];
      if (ce.length) {
        const fs = ce.length <= 4 ? .26 : ce.length <= 6 ? .2 : .16;
        const txt = ce.map(dg => dg === same ? `<tspan class="hl">${dg}</tspan>` : dg).join('');
        o.push(`<text x="${cx}" y="${cy + fs * S * .36}" font-size="${fs * S}" text-anchor="middle" class="pm">${txt}</text>`);
      }
    }
    if (solving) o.push(penSvg());
    if (st.selItem && st.mode === 'set') o.push(highlightSvg(st.selItem));
    $('btnHint').textContent = st.hint && solving && !st.hint.broken ? (st.hint.level === 1 ? 'Show step' : 'Apply step') : 'Hint';
    svg.innerHTML = o.join('');
    renderStatus(bad);
    $('pTitle').textContent = P.title || 'Untitled puzzle';
    $('pAuthor').textContent = P.author ? 'by ' + P.author : '';
  }

  // the digit in the selected cells, if they hold just one kind (0 otherwise)
  function sameDigit() {
    let d = 0;
    for (const i of st.sel) { const v = digitAt(i); if (!v) continue; if (d && v !== d) return 0; d = v; }
    return d;
  }

  function renderStatus(bad) {
    const el = $('status'), parts = [];
    if (st.solved && st.mode === 'solve') parts.push(`<b class="ok">Solved! ${fmtTime(elapsed())}</b>`);
    if (st.showTC) {
      if (st.tcBusy) parts.push('Checking solutions…');
      else if (st.tc) {
        const t = st.tc, who = st.mode === 'solve' ? 'from here' : '';
        if (t.timedOut) parts.push('<b class="warn">Solver timed out</b> (true candidates incomplete)');
        else if (t.count === 0) parts.push(`<b class="bad">No solution ${who}</b>`);
        else if (t.count === 1) parts.push(`<b class="ok">Unique solution ${who}</b>`);
        else parts.push(`<b class="warn">Multiple solutions ${who}</b>`);
        if (t.ms != null && !t.timedOut) parts.push(`<span>${t.ms} ms</span>`);
      }
    }
    if (st.mode === 'solve' && fogOn()) {
      if (st.fog.busy) parts.push('Fog: checking the solution…');
      else if (st.fog.failed) parts.push('<b class="warn">Fog needs a unique solution</b>: only givens and fog lights clear it');
    }
    if (bad && bad.size) parts.push(`<b class="bad">${bad.size} cell${bad.size > 1 ? 's' : ''} break a rule</b>`);
    if (st.logic) parts.push('<span>Showing solve-path candidates (purple)</span>');
    if (st.overlay) parts.push('<span>Showing a solution (grey)</span>');
    el.innerHTML = parts.join(' · ');
  }

  // ---------- pointer input ----------
  function pos(e) {
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const q = pt.matrixTransform(svg.getScreenCTM().inverse());
    const gx = (q.x - MG) / S, gy = (q.y - MG) / S, r = Math.floor(gy), c = Math.floor(gx), N = n();
    return { gx, gy, r, c, fx: gx - c, fy: gy - r, inside: r >= 0 && c >= 0 && r < N && c < N, i: r * N + c };
  }
  const itemsOfAt = (type, i) => P.items.filter(it => it.type === type && cellsAt(it).includes(i));

  // same-type items may not overlap: lines can't share a segment, cages can't share a cell
  const segKey = (a, b) => a < b ? a + ',' + b : b + ',' + a;
  function takenSegments(type) {
    const s = new Set();
    if (!overlapOk(type)) for (const it of P.items) if (it.type === type) for (let k = 1; k < it.cells.length; k++) s.add(segKey(it.cells[k - 1], it.cells[k]));
    return s;
  }
  function takenCells(type) {
    const s = new Set();
    if (!overlapOk(type)) for (const it of P.items) if (it.type === type) for (const c of cellsAt(it)) s.add(c);
    return s;
  }

  // hit-testing for the Select object tool, topmost first: dots/quads/outside clues, lines, cages, shading/marks
  function distToPath(p, cells) {
    const pts = cells.map(i => { const [r, c] = rc(i); return [c + .5, r + .5]; });
    if (pts.length === 1) return Math.hypot(p.gx - pts[0][0], p.gy - pts[0][1]);
    let best = Infinity;
    for (let k = 1; k < pts.length; k++) {
      const [ax, ay] = pts[k - 1], [bx, by] = pts[k], dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((p.gx - ax) * dx + (p.gy - ay) * dy) / (dx * dx + dy * dy)));
      best = Math.min(best, Math.hypot(p.gx - ax - t * dx, p.gy - ay - t * dy));
    }
    return best;
  }
  function itemsAtPoint(p) {
    const small = [], lines = [], cages = [], marks = [];
    for (let j = P.items.length - 1; j >= 0; j--) {
      const it = P.items[j], k = T[it.type].kind;
      if (k === 'vertex') { if (Math.abs(p.gy - it.v[0]) < .3 && Math.abs(p.gx - it.v[1]) < .3) small.push(it); }
      else if (k === 'edge') {
        const [[r1, c1], [r2, c2]] = it.cells.map(rc);
        if (Math.hypot(p.gy - (r1 + r2 + 1) / 2, p.gx - (c1 + c2 + 1) / 2) < .22) small.push(it);
      } else if (k === 'outside') { if (it.o[0] === p.r && it.o[1] === p.c) small.push(it); }
      else if (!p.inside) continue;
      else if (k === 'line') { if (distToPath(p, it.cells) < .32) lines.push(it); }
      else if (T[it.type].fog && st.mode !== 'set') continue;
      else if (k === 'cage' && it.type !== 'extraregion') { if (cellsAt(it).includes(p.i)) cages.push(it); }
      else if (it.cells.includes(p.i)) marks.push(it);
    }
    return small.concat(lines, cages, marks);
  }
  function pickAt(p) {
    const hits = itemsAtPoint(p), k = hits.indexOf(st.selItem);
    st.selItem = hits.length ? hits[(k + 1) % hits.length] : null;
    st.pickHits = hits.length;
  }

  svg.addEventListener('pointerdown', e => {
    const penning = st.mode === 'solve' && entryFor(e.shiftKey, e.ctrlKey || e.metaKey || e.altKey) === 'pen';
    if (e.button === 2 && !penning) return;
    if (e.button === 1) return;
    e.preventDefault(); svg.focus({ preventScroll: true });
    const p = pos(e);
    if (penning) { startPen(p, e.button === 2); return; }
    if (st.mode === 'solve' || toolKind() === 'select') { startSelect(p, e); render(); return; }
    st.sel.clear();
    switch (toolKind()) {
      case 'pick': pickAt(p); break;
      case 'line': if (p.inside) st.drag = { type: 'line', path: [p.i], taken: takenSegments(st.tool) }; break;
      case 'cage': if (p.inside) st.drag = { type: 'cage', cells: [p.i], moved: false, taken: takenCells(st.tool) }; break;
      case 'cell':
        if (!p.inside) break;
        if (st.tool === 'costext' || st.tool === 'cossymbol') { clickCosCell(p.i); break; }
        commit(); st.drag = { type: 'paint', add: !itemsOfAt(st.tool, p.i).some(it => st.tool !== 'cosbg' || it.style.color === st.cosStyle.cosbg.color) };
        paintCell(p.i, st.drag.add); break;
      case 'edge': clickEdge(p, false); break;
      case 'vertex': clickVertex(p, false); break;
      case 'outside': clickOutside(p, false); break;
    }
    render(); updatePanels();
  });
  window.addEventListener('pointermove', e => {
    const dr = st.drag; if (!dr) return;
    if (dr.type === 'pen') { movePen(pos(e)); return; }
    const p = pos(e); if (!p.inside) return;
    const dx = p.fx - .5, dy = p.fy - .5, near = dx * dx + dy * dy < .16;
    if (dr.type === 'select') {
      if (!near && dr.last != null) return;
      if (dr.removing) st.sel.delete(p.i); else st.sel.add(p.i);
      dr.last = p.i;
    } else if (dr.type === 'line') {
      if (!near) return;
      const path = dr.path, last = path[path.length - 1];
      if (p.i === last) return;
      if (path.length > 1 && p.i === path[path.length - 2]) { path.pop(); }
      else {
        const [r1, c1] = rc(last), [r2, c2] = rc(p.i);
        if (Math.max(Math.abs(r1 - r2), Math.abs(c1 - c2)) === 1 && !path.includes(p.i)) {
          if (dr.taken.has(segKey(last, p.i))) {
            if (!dr.blocked) { dr.blocked = true; out(`Can't draw over another ${esc(T[st.tool].label)}: lines of the same type may cross or branch, but not overlap.`); }
          } else path.push(p.i);
        }
      }
    } else if (dr.type === 'cage') {
      if (!dr.cells.includes(p.i)) {
        dr.moved = true;
        if (dr.taken.has(p.i)) {
          if (!dr.blocked) { dr.blocked = true; out(`Skipped cells already in a ${esc(T[st.tool].label)}: cages of the same type can't overlap.`); }
        } else dr.cells.push(p.i);
      }
    } else if (dr.type === 'paint') paintCell(p.i, dr.add);
    render();
  });
  window.addEventListener('pointerup', () => {
    const dr = st.drag; if (!dr) return;
    st.drag = null;
    if (dr.type === 'pen') { if (dr.changed) { save(); updateUndo(); } return; }
    if (dr.type === 'line') {
      if (dr.path.length >= 2) { commit(); const it = newItem(st.tool, { cells: dr.path }); P.items.push(it); st.selItem = it; puzzleChanged(); }
      else {
        const hits = itemsOfAt(st.tool, dr.path[0]);
        const k = hits.indexOf(st.selItem);
        st.selItem = hits.length ? hits[(k + 1) % hits.length] : null;
      }
    } else if (dr.type === 'cage') {
      const hits = itemsOfAt(st.tool, dr.cells[0]);
      const sel = st.selItem && st.selItem.type === 'clone' && st.tool === 'clone' ? st.selItem : null;
      if (!dr.moved && hits.length) { const k = hits.indexOf(st.selItem); st.selItem = hits[(k + 1) % hits.length]; }
      else if (!dr.moved && sel) addCloneCopy(sel, dr.cells[0]);
      else {
        // a fog trigger keeps its order: the first cell is the trigger
        const cells = dr.cells.filter(i => !dr.taken.has(i));
        if (st.tool !== 'fogtrigger') cells.sort((a, b) => a - b);
        if (!cells.length) st.selItem = hits[0] || null;
        else { commit(); const it = newItem(st.tool, { cells }); P.items.push(it); st.selItem = it; puzzleChanged(); }
      }
    } else if (dr.type === 'paint') puzzleChanged();
    render(); updatePanels();
  });
  // double-click: select every cell with the same digit, or (in an empty cell) every cell carrying all of its colours
  svg.addEventListener('dblclick', e => {
    if (st.mode !== 'solve' || st.entry === 'pen') return;
    const p = pos(e); if (!p.inside) return;
    const v = digitAt(p.i), m = st.sol.color[p.i];
    if (!v && !m) return;
    st.sel.clear();
    for (let i = 0; i < NC(); i++) if (v ? digitAt(i) === v : (st.sol.color[i] & m) === m) st.sel.add(i);
    render();
  });

  // ---------- pen ----------
  // Drag from near a cell centre to draw between centres (diagonals too), from near a grid corner to draw along grid lines.
  // Drawing over a line erases it (the first segment decides for the whole drag); right-drag always erases.
  function penNode(p, kind) {
    const N = n();
    if (kind === 'c') return p.inside ? { r: p.r, c: p.c, near: Math.hypot(p.fx - .5, p.fy - .5) < .4 } : null;
    const r = Math.round(p.gy), c = Math.round(p.gx);
    return r < 0 || c < 0 || r > N || c > N ? null : { r, c, near: Math.hypot(p.gy - r, p.gx - c) < .3 };
  }
  const penId = (kind, r, c) => kind === 'c' ? r * n() + c : r * (n() + 1) + c;
  function startPen(p, erase) {
    const dc = p.inside ? Math.hypot(p.fx - .5, p.fy - .5) : Infinity, dv = Math.hypot(p.gy - Math.round(p.gy), p.gx - Math.round(p.gx));
    const kind = dc <= dv ? 'c' : 'e', node = penNode(p, kind);
    st.drag = node ? { type: 'pen', kind, last: node, erase: erase || null, changed: false } : null;
  }
  function movePen(p) {
    const dr = st.drag, node = penNode(p, dr.kind);
    if (!node || !node.near) return;
    let { r, c } = dr.last;
    while (r !== node.r || c !== node.c) {   // walk one step at a time, so fast drags don't skip segments
      let nr = r, nc = c;
      if (dr.kind === 'c') { nr += Math.sign(node.r - r); nc += Math.sign(node.c - c); }
      else if (Math.abs(node.r - r) >= Math.abs(node.c - c)) nr += Math.sign(node.r - r); else nc += Math.sign(node.c - c);
      toggleSeg(dr, penId(dr.kind, r, c), penId(dr.kind, nr, nc));
      r = nr; c = nc;
    }
    dr.last = node; render();
  }
  function toggleSeg(dr, a, b) {
    const map = st.sol.pen[dr.kind], key = a < b ? a + ',' + b : b + ',' + a;
    if (dr.erase === null) dr.erase = key in map;
    if (dr.erase ? !(key in map) : map[key] === st.penColor) return;
    if (!dr.changed) { commit(); dr.changed = true; }
    if (dr.erase) delete map[key]; else map[key] = st.penColor;
  }
  svg.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (st.mode !== 'set') return;
    const p = pos(e), k = toolKind();
    if (k === 'pick') {
      const hits = itemsAtPoint(p); if (!hits.length) return;
      const victim = hits.includes(st.selItem) ? st.selItem : hits[0];
      commit(); P.items = P.items.filter(it => it !== victim); puzzleChanged();
    } else if (k === 'line' || k === 'cage' || k === 'cell') {
      if (!p.inside) return;
      const hits = itemsOfAt(st.tool, p.i); if (!hits.length) return;
      const victim = hits[hits.length - 1];
      commit();
      // right-clicking a clone's copy removes just that copy
      const copy = victim.type === 'clone' ? SV.cloneCopies(victim, n()).findIndex(cp => cp.includes(p.i)) : -1;
      if (copy >= 0 && !victim.cells.includes(p.i)) { victim.copies.splice(copy, 1); st.selItem = victim; }
      else P.items = P.items.filter(it => it !== victim);
      puzzleChanged();
    } else if (k === 'edge') clickEdge(p, true);
    else if (k === 'vertex') clickVertex(p, true);
    else if (k === 'outside') clickOutside(p, true);
    else if (st.tool === 'given' && p.inside && P.givens[p.i]) { commit(); P.givens[p.i] = 0; puzzleChanged(); }
  });

  function startSelect(p, e) {
    st.selItem = null;
    const add = e.ctrlKey || e.metaKey || e.shiftKey;
    if (!p.inside) { if (!add) st.sel.clear(); return; }
    const removing = add && st.sel.has(p.i);
    if (!add) st.sel.clear();
    if (removing) st.sel.delete(p.i); else st.sel.add(p.i);
    st.drag = { type: 'select', removing, last: p.i };
  }
  function paintCell(i, add) {
    const hits = itemsOfAt(st.tool, i);
    // shading in another colour recolours the cell
    if (add && st.tool === 'cosbg' && hits.length) { hits.forEach(it => { it.style = Object.assign({}, st.cosStyle.cosbg); }); return; }
    if (add && !hits.length) {
      if (st.tool === 'odd' || st.tool === 'even') P.items = P.items.filter(it => !((it.type === 'odd' || it.type === 'even') && it.cells[0] === i));
      if (st.tool === 'min' || st.tool === 'max') P.items = P.items.filter(it => !((it.type === 'min' || it.type === 'max') && it.cells[0] === i));
      P.items.push(newItem(st.tool, { cells: [i] }));
    }
    if (!add && hits.length) P.items = P.items.filter(it => !hits.includes(it));
    model = null;
  }
  // symbols and text: a click on an empty cell adds one and selects it, a click on one selects it
  function clickCosCell(i) {
    const hits = itemsOfAt(st.tool, i);
    if (hits.length) { st.selItem = hits[0]; return; }
    commit(); const it = newItem(st.tool, { cells: [i] }); P.items.push(it); st.selItem = it; puzzleChanged();
  }
  // a copy of the clone whose top-left cell (the original's first cell) lands on `cell`
  function addCloneCopy(it, cell) {
    const [r0, c0] = rc(it.cells[0]), [r1, c1] = rc(cell), o = [r1 - r0, c1 - c0];
    if (!o[0] && !o[1]) return;
    if (it.copies.some(x => x[0] === o[0] && x[1] === o[1])) return;
    if (SV.cloneCopies({ cells: it.cells, copies: [o] }, n())[0].some(c => c === null)) { out('That copy wouldn\'t fit inside the grid: the clicked cell is where the copy of the original\'s top-left cell goes.'); return; }
    commit(); it.copies.push(o); st.selItem = it; puzzleChanged();
  }
  function clickEdge(p, remove) {
    if (!p.inside) return;
    const N = n(), opts = [[p.fy, -1, 0], [1 - p.fy, 1, 0], [p.fx, 0, -1], [1 - p.fx, 0, 1]].sort((a, b) => a[0] - b[0]);
    const [dist, dr, dc] = opts[0];
    if (dist > .3) return;
    const r2 = p.r + dr, c2 = p.c + dc;
    if (r2 < 0 || c2 < 0 || r2 >= N || c2 >= N) return;
    const a = Math.min(p.i, r2 * N + c2), b = Math.max(p.i, r2 * N + c2), grp = T[st.tool].edgeGroup;
    const ex = P.items.find(it => T[it.type].kind === 'edge' && T[it.type].edgeGroup === grp && it.cells[0] === a && it.cells[1] === b);
    if (remove) { if (ex) { commit(); P.items = P.items.filter(it => it !== ex); puzzleChanged(); } return; }
    commit();
    if (ex && ex.type === st.tool) P.items = P.items.filter(it => it !== ex);
    else if (ex) ex.type = st.tool;
    else P.items.push({ type: st.tool, cells: [a, b] });
    puzzleChanged();
  }
  function clickVertex(p, remove) {
    const vr = Math.round(p.gy), vc = Math.round(p.gx), N = n();
    if (Math.abs(p.gy - vr) > .35 || Math.abs(p.gx - vc) > .35 || vr < 1 || vc < 1 || vr > N - 1 || vc > N - 1) { st.selItem = null; return; }
    const ex = P.items.find(it => it.type === 'quad' && it.v[0] === vr && it.v[1] === vc);
    if (remove) { if (ex) { commit(); P.items = P.items.filter(it => it !== ex); puzzleChanged(); } return; }
    if (ex) { st.selItem = ex; return; }
    commit(); const it = { type: 'quad', v: [vr, vc], values: [] }; P.items.push(it); st.selItem = it; puzzleChanged();
  }
  function clickOutside(p, remove) {
    const N = n(), r = p.r, c = p.c;
    const inRange = r >= -1 && c >= -1 && r <= N && c <= N;
    if (!inRange || p.inside) { st.selItem = null; return; }
    const corner = (r < 0 || r >= N) && (c < 0 || c >= N);
    const ex = P.items.find(it => it.type === st.tool && it.o[0] === r && it.o[1] === c);
    if (remove) { if (ex) { commit(); P.items = P.items.filter(it => it !== ex); puzzleChanged(); } return; }
    if (isDiagClue(st.tool)) {
      const dirs = [[1, 1], [1, -1], [-1, -1], [-1, 1]].filter(([dr, dc]) => { const a = r + dr, b = c + dc; return a >= 0 && b >= 0 && a < N && b < N; });
      if (!dirs.length) return;
      commit();
      if (ex) { const k = dirs.findIndex(d => d[0] === ex.d[0] && d[1] === ex.d[1]); ex.d = dirs[(k + 1) % dirs.length]; st.selItem = ex; }
      else { const it = { type: st.tool, o: [r, c], d: dirs[0], value: null }; P.items.push(it); st.selItem = it; }
      puzzleChanged(); return;
    }
    if (corner) return;
    if (ex) { st.selItem = ex; return; }
    commit(); const it = { type: st.tool, o: [r, c], value: null }; P.items.push(it); st.selItem = it; puzzleChanged();
  }

  // ---------- keyboard ----------
  function setHeld(s, c) {
    if (s === held.shift && c === held.ctrl) return;
    held.shift = s; held.ctrl = c; paintEntry();
  }
  // With NumLock on, Windows wraps Shift+numpad in a fake Shift release (before the key) and press (after it),
  // and the numpad key arrives as End, ArrowDown, …. So a Shift release is only believed after a short wait,
  // and Shift counts as held while such a numpad key is down.
  const isPadNav = e => /^Numpad\d$/.test(e.code || '') && !/^\d$/.test(e.key || '');
  let shiftDoubt = 0;   // 0: trust events; -1: numpad key down under Shift; else: timer for a pending Shift release
  const endDoubt = () => { if (shiftDoubt > 0) clearTimeout(shiftDoubt); shiftDoubt = 0; };
  function trackMods(e) {
    const c = !!(e.ctrlKey || e.metaKey || e.altKey);
    if (e.type === 'keyup' && (e.key === 'Shift' || (isPadNav(e) && shiftDoubt))) {
      endDoubt();
      shiftDoubt = setTimeout(() => { shiftDoubt = 0; setHeld(false, held.ctrl); }, 80);
      return setHeld(held.shift, c);
    }
    let s = !!e.shiftKey;
    if (e.type === 'keydown' && isPadNav(e)) { endDoubt(); shiftDoubt = -1; s = true; }
    else if (e.type === 'keydown') endDoubt();          // any other key (the real or fake Shift press included) tells the truth
    else if (shiftDoubt) s = held.shift;                // pointer events in between may report the faked state
    setHeld(s, c);
  }
  document.addEventListener('keydown', trackMods, true);
  document.addEventListener('keyup', trackMods, true);
  window.addEventListener('pointermove', trackMods, true);
  window.addEventListener('pointerdown', trackMods, true);
  window.addEventListener('blur', () => { endDoubt(); setHeld(false, false); });
  document.addEventListener('keydown', e => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (frozen()) return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key;
    if (ctrl && (k === 'z' || k === 'Z')) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (ctrl && (k === 'y' || k === 'Y')) { e.preventDefault(); redo(); return; }
    // Shift+numpad with NumLock on arrives as End, ArrowDown, … with Shift reported as released: treat it as Shift+digit
    let digit = null, padShift = false;
    const m = /^(Digit|Numpad)(\d)$/.exec(e.code);
    if (m) { digit = +m[2]; padShift = m[1] === 'Numpad' && !/^\d$/.test(k); }
    else if (/^\d$/.test(k)) digit = +k;
    if (ctrl && k === 'a' && st.sel) { e.preventDefault(); for (let i = 0; i < NC(); i++) st.sel.add(i); render(); return; }
    if (k.startsWith('Arrow') && !padShift) { e.preventDefault(); moveSel(k, e.shiftKey || ctrl); return; }
    if (st.mode === 'set') setKey(e, digit); else solveKey(e, digit, e.shiftKey || padShift);
  });
  function moveSel(k, extend) {
    const N = n(); let cur = [...st.sel].pop();
    if (cur == null) cur = 0;
    let [r, c] = rc(cur);
    if (k === 'ArrowUp') r = (r + N - 1) % N; if (k === 'ArrowDown') r = (r + 1) % N;
    if (k === 'ArrowLeft') c = (c + N - 1) % N; if (k === 'ArrowRight') c = (c + 1) % N;
    if (!extend) st.sel.clear();
    st.sel.delete(r * N + c); st.sel.add(r * N + c); st.selItem = null;
    render(); updatePanels();
  }
  function setKey(e, digit) {
    const it = st.selItem, k = e.key;
    if (k === 'Escape') { st.selItem = null; st.sel.clear(); render(); updatePanels(); return; }
    if (it) {
      const t = T[it.type];
      // text objects take any character; Backspace deletes one, and the object itself once it's empty
      if ((it.type === 'costext' || it.type === 'coscage') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (k.length === 1 && it.text.length < 12) { e.preventDefault(); commit(); it.text += k; puzzleChanged(); return; }
        if (k === 'Backspace' && it.text) { e.preventDefault(); commit(); it.text = it.text.slice(0, -1); puzzleChanged(); return; }
      }
      if (k === 'Delete' || (k === 'Backspace' && !t.valued)) { e.preventDefault(); deleteSelItem(); return; }
      if (!t.valued) return;
      if (t.digitClue) {
        if (digit != null && digit >= 1 && (it.values || []).length < t.digitClue) { commit(); it.values.push(digit); puzzleChanged(); }
        else if (k === 'Backspace') {
          e.preventDefault(); commit();
          // a quadruple goes with its last digit; a look-and-say cage only when Backspace is pressed on an empty clue
          if (it.type === 'quad' || !it.values.length) { it.values.pop(); if (!it.values.length) P.items = P.items.filter(x => x !== it); }
          else it.values.pop();
          puzzleChanged();
        }
        return;
      }
      if (digit != null) {
        commit();
        const nv = (it.value || 0) * 10 + digit;
        it.value = nv > 999 ? digit : nv;
        if (it.value === 0 && it.type !== 'sandwich' && it.type !== 'littlekiller' && !t.custom) it.value = null;
        puzzleChanged();
      } else if (k === 'Backspace') {
        e.preventDefault(); commit();
        if (it.value == null) P.items = P.items.filter(x => x !== it);
        else it.value = it.value >= 10 ? Math.floor(it.value / 10) : null;
        puzzleChanged();
      }
      return;
    }
    if (!st.sel.size) return;
    const cells = [...st.sel];
    if (st.tool === 'region') {
      if (digit != null || k === 'Delete' || k === 'Backspace') {
        e.preventDefault(); commit();
        const g = digit ? digit - 1 : -1;
        cells.forEach(i => P.regions[i] = g); puzzleChanged();
      }
      return;
    }
    if (digit != null && digit >= 1 && digit <= P.digits) {
      commit();
      const all = cells.every(i => P.givens[i] === digit);
      cells.forEach(i => P.givens[i] = all ? 0 : digit);
      puzzleChanged();
    } else if (k === 'Delete' || k === 'Backspace' || digit === 0) {
      e.preventDefault(); commit(); cells.forEach(i => P.givens[i] = 0); puzzleChanged();
    }
  }
  function deleteSelItem() {
    if (!st.selItem) return;
    commit(); P.items = P.items.filter(x => x !== st.selItem); st.selItem = null; puzzleChanged();
  }
  function solveKey(e, digit, shift) {
    const k = e.key.toLowerCase();
    if (k === 'escape') { st.sel.clear(); render(); return; }
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      const map = { z: 'normal', x: 'corner', c: 'center', v: 'color', b: 'pen' };
      if (map[k]) { setEntry(map[k]); return; }
      if (k === ' ') { e.preventDefault(); setEntry(ENTRY_ORDER[(ENTRY_ORDER.indexOf(st.entry) + 1) % ENTRY_ORDER.length]); return; }
    }
    if (digit != null) {
      e.preventDefault();
      applyDigit(entryFor(shift, e.ctrlKey || e.metaKey || e.altKey), digit);
    } else if (k === 'delete' || k === 'backspace') { e.preventDefault(); clearCells(); }
  }
  // the entry mode a digit goes in with these modifiers held: Ctrl+Shift colour, Ctrl/Cmd/Alt centre, Shift corner
  const entryFor = (shift, ctrl) => ctrl && shift ? 'color' : ctrl ? 'center' : shift ? 'corner' : st.entry;
  const liveEntry = () => entryFor(held.shift, held.ctrl);
  function applyDigit(mode, d) {
    const sol = st.sol, sel = [...st.sel];
    if (frozen()) return;
    if (mode === 'pen') { if (d >= 1 && d <= 9) { st.penColor = d; paintEntry(); } return; }
    if (!sel.length) return;
    if (mode === 'color') {   // toggle colour d: added to every selected cell, or removed if they all have it
      const bit = 1 << d, all = sel.every(i => sol.color[i] & bit);
      commit(); sel.forEach(i => sol.color[i] = d === 0 ? 0 : all ? sol.color[i] & ~bit : sol.color[i] | bit); solveChanged(); return;
    }
    if (d < 1 || d > P.digits) return;
    const cells = sel.filter(i => !P.givens[i]);
    if (!cells.length) return;
    commit();
    if (mode === 'normal') {
      const all = cells.every(i => sol.values[i] === d);
      cells.forEach(i => sol.values[i] = all ? 0 : d);
      if (!all && st.autoRemove) cells.forEach(i => clearSeen(i, d));
    } else {
      const arr = sol[mode], bit = 1 << d, open = cells.filter(i => !sol.values[i]);
      if (!open.length) { st.undo.solve.pop(); return; }
      const all = open.every(i => arr[i] & bit);
      open.forEach(i => arr[i] = all ? arr[i] & ~bit : arr[i] | bit);
    }
    solveChanged();
  }
  // auto-remove: a placed digit takes itself out of the pencil marks of every cell it sees
  function clearSeen(cell, d) {
    const sol = st.sol;
    for (const [c, m] of SV.seenElims(getModel(), cell, d)) if (!digitAt(c)) { sol.center[c] &= ~m; sol.corner[c] &= ~m; }
  }
  // Delete / Backspace peels one layer off the selection: digits (the marks under them show again),
  // then corner marks, then centre marks, then colours. In colour mode it clears colours only, in pen mode all pen lines.
  function clearCells() {
    const sol = st.sol, sel = [...st.sel];
    if (frozen()) return;
    if (st.entry === 'pen') {
      if (!Object.keys(sol.pen.c).length && !Object.keys(sol.pen.e).length) return;
      commit(); sol.pen = { c: {}, e: {} }; save(); updateUndo(); render(); return;
    }
    if (!sel.length) return;
    const free = sel.filter(i => !P.givens[i]);
    const layers = st.entry === 'color' ? [[sol.color, sel]] : [[sol.values, free], [sol.corner, free], [sol.center, free], [sol.color, sel]];
    const hit = layers.find(([arr, cells]) => cells.some(i => arr[i]));
    if (!hit) return;
    commit(); hit[1].forEach(i => hit[0][i] = 0);
    solveChanged();
  }
  function setEntry(m) { st.entry = m; paintEntry(); }

  // ---------- timer & completion ----------
  const elapsed = () => st.timer.acc + (st.timer.running ? Date.now() - st.timer.since : 0);
  const fmtTime = ms => { const s = Math.floor(ms / 1000); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  function timerRun(on) {
    if (on && !st.timer.running) { st.timer.since = Date.now(); st.timer.running = true; }
    if (!on && st.timer.running) { st.timer.acc += Date.now() - st.timer.since; st.timer.running = false; }
  }
  // pausing hides the grid until the solver resumes
  function setPaused(p) {
    if (p && (st.solved || st.mode !== 'solve')) return;
    st.paused = p;
    if (st.mode === 'solve' && !st.solved) timerRun(!p);
    $('btnPause').textContent = p ? 'Resume' : 'Pause';
    document.querySelector('.board').classList.toggle('paused', p);
    $('pauseCover').hidden = !p;
    if (p) st.drag = null;
  }
  setInterval(() => { $('timer').textContent = fmtTime(elapsed()); }, 500);
  function checkSolved() {
    const vals = []; for (let i = 0; i < NC(); i++) vals.push(digitAt(i));
    const was = st.solved;
    st.solved = vals.every(v => v) && SV.findConflicts(getModel(), vals).size === 0;
    if (st.solved && !was) { timerRun(false); out('🎉 Solved in ' + fmtTime(elapsed()) + '.'); }
  }

  function ask(text) {
    const d = $('dlgConfirm'); $('confirmText').textContent = text; d.returnValue = '';
    return new Promise(res => { d.addEventListener('close', () => res(d.returnValue === 'yes'), { once: true }); d.showModal(); });
  }

  // ---------- computer help ----------
  const out = html => { $('solverOut').innerHTML = html; };
  const cellName = i => SV.cellName(i, n());
  $('btnCount').onclick = async () => {
    out('Counting…');
    const r = await jobCh.run('count', { limit: 1000, timeLimit: 20000 }, solverValues());
    if (r.cancelled) return;
    if (r.error) return out('Error: ' + r.error);
    const lim = r.count >= r.limit;
    out(`${r.timedOut ? 'Timed out after finding' : lim ? 'At least' : 'Exactly'} <b>${r.count}</b> solution${r.count === 1 ? '' : 's'}${st.mode === 'solve' ? ' from the current position' : ''}. <span class="muted">(${r.ms} ms)</span>`);
  };
  $('btnSolve').onclick = async () => {
    out('Solving…');
    const r = await jobCh.run('solve', { timeLimit: 20000 }, null);
    if (r.cancelled) return;
    if (r.error) return out('Error: ' + r.error);
    if (!r.solution) return out(r.timedOut ? 'Timed out without finding a solution.' : '<b>No solution.</b>');
    const uniq = r.count === 1 ? 'It is <b>unique</b>.' : r.timedOut ? 'Uniqueness unknown (timed out).' : '<b>Not unique</b> (another solution exists).';
    if (st.mode === 'solve') {
      if (!(await ask('Fill the grid with the solution?'))) return out('');
      commit(); r.solution.forEach((v, i) => { if (!P.givens[i]) st.sol.values[i] = v; }); solveChanged(); out('Filled in a solution. ' + uniq);
    } else { st.overlay = r.solution; st.logic = null; render(); out('Showing a solution in grey (any edit hides it). ' + uniq); }
  };
  // A step from the solver: tech (technique name), hint (where to look), text (what and why),
  // area (cells it's about), place [[cell, digit]], elim [[cell, mask]], chain (what-if steps).
  const chainHtml = s => s.chain ? `<ol class="chain">${s.chain.map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : '';
  const stepHtml = s => `<b>${esc(s.tech)}</b>: ${esc(s.text)}${chainHtml(s)}`;
  $('btnPath').onclick = async () => {
    out('Working out a solve path…');
    const r = await jobCh.run('path', { timeLimit: 30000 }, null);
    if (r.cancelled) return;
    if (r.error) return out('Error: ' + esc(r.error));
    const steps = r.steps, last = steps[steps.length - 1], counts = {};
    steps.forEach(s => { counts[s.tech] = (counts[s.tech] || 0) + 1; });
    st.path = r; st.hint = null; st.overlay = null; st.logic = r.solved ? null : r.end; render();
    const head = last && last.broken ? `<b>Contradiction</b> at step ${steps.length}: the puzzle is broken.`
      : r.solved ? `<b>Solves</b> in ${steps.length} steps, no guessing.`
      : r.timedOut ? `Timed out after ${steps.length} step${steps.length === 1 ? '' : 's'}.`
      : `<b>Stuck</b> after ${steps.length} step${steps.length === 1 ? '' : 's'}: none of the techniques applies. Purple marks show what's left.`;
    const used = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(k)} ×${v}`).join(', ');
    out(head + (used ? `<div class="muted">${used}</div>` : '') +
      (steps.length ? `<ol class="path">${steps.map((s, k) => `<li data-k="${k}">${stepHtml(s)}</li>`).join('')}</ol><div class="muted">Click a step to see the grid just before it.</div>` : ''));
    $('solverOut').querySelectorAll('ol.path > li').forEach(li => { li.onclick = () => showPathStep(+li.dataset.k, li); });
  };
  function showPathStep(k, li) {
    if (!st.path) return;
    const s = st.path.steps[k];
    st.logic = s.before; st.overlay = null; st.hint = { step: s, cand: s.before, level: 2 };
    $('solverOut').querySelectorAll('ol.path > li.on').forEach(e => e.classList.remove('on'));
    li.classList.add('on'); render();
  }
  // Hint, in three presses: where to look, the step itself, then apply it.
  // It works from the player's own centre marks (basic candidates where a cell has none).
  $('btnHint').onclick = async () => {
    const h = st.hint;
    if (h && !h.broken && h.level === 1) {
      h.level = 2; render();
      return out(stepHtml(h.step) + ` <span class="muted">Press <i>Apply step</i> to ${h.step.place.length ? 'place the green digit' : 'remove the red candidates'}.</span>`);
    }
    if (h && !h.broken && h.level === 2) return applyHint(h);
    out('Looking for the next step…');
    const r = await jobCh.run('step', { marks: st.sol.center.slice(), check: true, timeLimit: 15000 }, solverValues());
    if (r.cancelled) return;
    if (r.error) return out('Error: ' + esc(r.error));
    st.wrong.clear(); st.hint = null;
    if (r.mistakes) {
      const { digits, marks } = r.mistakes, parts = [];
      [...digits, ...marks].forEach(i => st.wrong.add(i)); render();
      if (digits.length) parts.push(`${digits.length} of your digits ${digits.length === 1 ? 'is' : 'are'} wrong`);
      if (marks.length) parts.push(`the centre marks in ${marks.map(cellName).join(', ')} leave out the correct digit`);
      return out(`<b>Fix this first</b>: ${parts.join(', and ')} (shaded red). Hints follow your own pencil marks, so from here they would go wrong.` +
        (digits.length && marks.length ? ' If a wrong digit auto-removed those marks, Undo brings them back.' : ''));
    }
    if (!r.step) { render(); return out('No step found. Hints know singles, each rule\'s own logic, pointing, pairs, triples and quads, and short what-ifs; this position needs something deeper.'); }
    st.hint = { step: r.step, cand: r.cand, level: r.step.broken ? 2 : 1, broken: !!r.step.broken }; render();
    if (r.step.broken) return out(`<b>Something is wrong</b>: ${esc(r.step.text)} Check your digits and pencil marks.`);
    out(`<b>${esc(r.step.tech)}</b>: ${esc(r.step.hint)} <span class="muted">Press <i>Show step</i> for the details.</span>`);
  };
  function applyHint(h) {
    const s = h.step, sol = st.sol;
    commit();
    for (const [c, m] of s.elim) if (!digitAt(c)) sol.center[c] = h.cand[c] & ~m;
    for (const [c, v] of s.place) { sol.values[c] = v; if (st.autoRemove) clearSeen(c, v); }
    solveChanged();
    out(`Done. ${esc(s.text)} <span class="muted">Press <i>Hint</i> for the next step.</span>`);
  }
  // Basic candidates only: what the placed digits rule out. The rest is left to the solver (or a hint).
  $('btnFill').onclick = () => {
    const vals = []; for (let i = 0; i < NC(); i++) vals.push(digitAt(i));
    const bc = SV.basicCand(getModel(), vals);
    commit();
    for (let i = 0; i < NC(); i++) if (!vals[i]) { st.sol.center[i] = bc[i]; st.sol.corner[i] = 0; }
    solveChanged();
    out('Filled centre marks with every digit that isn\'t already placed in a cell it sees (same row, column, box or no-repeat cage, or a global rule such as anti-knight). Press <i>Hint</i> for the next step.');
  };
  $('btnCheck').onclick = async () => {
    out('Checking…');
    const r = await jobCh.run('solve', { timeLimit: 15000 }, null);
    if (r.cancelled) return;
    st.wrong.clear();
    if (!r.solution) return out(r.timedOut ? 'The solver timed out.' : 'The puzzle has no solution.');
    let wrong = 0, filled = 0;
    for (let i = 0; i < NC(); i++) { const v = st.sol.values[i]; if (v && !P.givens[i]) { filled++; if (v !== r.solution[i]) { wrong++; st.wrong.add(i); } } }
    render();
    if (r.count > 1) return out(`The puzzle isn't unique, so this compares against one possible solution: ${wrong} of ${filled} digits differ.`);
    out(wrong ? `<b>${wrong}</b> digit${wrong > 1 ? 's are' : ' is'} wrong (shaded red).` : filled ? 'Everything so far is correct ✓' : 'Nothing entered yet.');
  };
  $('chkTC').onchange = e => { st.showTC = st.tcPref[st.mode] = e.target.checked; scheduleTC(); render(); };
  $('chkConf').onchange = e => { st.showConf = e.target.checked; render(); };
  $('chkAuto').onchange = e => { st.autoRemove = e.target.checked; };

  // ---------- panels ----------
  function customIcon(d) {
    const st = d.style, col = st.color;
    let b = '';
    if (d.kind === 'line') {
      const w = { thin: 2, medium: 3.2, thick: 4.6 }[st.width], P0 = 'M5 18L11 9L19 13';
      if (st.ends === 'bulb') b += `<circle cx="5" cy="18" r="4" fill="${col}"/>`;
      b += `<path d="${P0}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
      if (st.pattern === 'dashed') b += `<path d="${P0}" fill="none" stroke="#fff" stroke-width="1" stroke-dasharray="2 1.5"/>`;
      if (st.pattern === 'dotted') b += `<path d="${P0}" fill="none" stroke="#fff" stroke-width="1.3" stroke-dasharray="0 3" stroke-linecap="round"/>`;
      if (st.ends === 'circles') b += `<circle cx="5" cy="18" r="3.5" fill="#fff" stroke="${col}" stroke-width="1.6"/><circle cx="19" cy="13" r="3.5" fill="#fff" stroke="${col}" stroke-width="1.6"/>`;
    } else if (d.kind === 'cage') {
      if (st.fill !== 'none') b += `<rect x="3" y="3" width="18" height="18" fill="${col}" fill-opacity="${st.fill === 'strong' ? .45 : .25}"/>`;
      if (st.border !== 'none') b += `<rect x="4" y="4" width="16" height="16" fill="none" stroke="${col}" stroke-width="1.3"${st.border === 'dashed' ? ' stroke-dasharray="3 2"' : ''}/>`;
      if (d.valued) b += `<text x="6" y="11" font-size="7" font-weight="700" fill="#222">${esc(st.prefix)}N</text>`;
    } else if (d.kind === 'edge') {
      b = '<path d="M12 2v20" stroke="#bbb"/>';
      if (st.shape === 'dot') b += `<circle cx="12" cy="12" r="5" fill="${col}"/>`;
      else if (st.shape === 'ring') b += `<circle cx="12" cy="12" r="5" fill="#fff" stroke="${col}" stroke-width="1.6"/>`;
      else if (st.shape === 'square') b += `<rect x="7" y="7" width="10" height="10" fill="#fff" stroke="${col}" stroke-width="1.6"/>`;
      else b += `<text x="12" y="17" font-size="14" text-anchor="middle" font-weight="700" fill="${col}">${esc(st.letter || '?')}</text>`;
    } else if (d.kind === 'outside') {
      b = '<rect x="9" y="9" width="12" height="12" fill="none" stroke="#bbb"/>';
      if (d.scope === 'diagonal') b += `<text x="6" y="10" font-size="8" font-weight="700" text-anchor="middle" fill="${col}">N</text><path d="M7 7l5 5M12 12h-3.5M12 12V8.5" stroke="${col}" stroke-width="1.4" fill="none"/>`;
      else {
        if (st.frame === 'circle') b += `<circle cx="5" cy="15" r="4.2" fill="none" stroke="${col}"/>`;
        if (st.frame === 'square') b += `<rect x="1" y="11" width="8" height="8" rx="1.5" fill="none" stroke="${col}"/>`;
        b += `<text x="5" y="17.5" font-size="7" font-weight="700" text-anchor="middle" fill="${col}">N</text>`;
      }
    } else if (d.kind === 'global') {
      b = '<path d="M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18" fill="none" stroke="#999" stroke-width="1.2"/><path d="M5 5l14 14" stroke="#555" stroke-width="1.6"/>';
    } else {
      b = '<rect x="2.5" y="2.5" width="19" height="19" fill="none" stroke="#bbb"/>';
      if (st.shape === 'circle') b += `<circle cx="12" cy="12" r="7.5" fill="${col}" fill-opacity=".55"/>`;
      else if (st.shape === 'square') b += `<rect x="5" y="5" width="14" height="14" fill="${col}" fill-opacity=".55"/>`;
      else if (st.shape === 'diamond') b += `<path d="M12 3.5L20.5 12L12 20.5L3.5 12Z" fill="${col}" fill-opacity=".55"/>`;
      else b += `<rect x="3" y="3" width="18" height="18" fill="${col}" fill-opacity=".4"/>`;
    }
    return `<svg viewBox="0 0 24 24">${b}</svg>`;
  }
  // icons for the newer tools, drawn on a 24×24 box
  const ICONS = {
    doublearrow: '<path d="M8.5 15.5L15.5 8.5" stroke="#9a9a9a" stroke-width="2"/><circle cx="6" cy="18" r="3.5" fill="#fff" stroke="#9a9a9a" stroke-width="2"/><circle cx="18" cy="6" r="3.5" fill="#fff" stroke="#9a9a9a" stroke-width="2"/>',
    lockout: '<path d="M5 18L11 9L19 13" fill="none" stroke="#5f8f86" stroke-width="2.2"/><path d="M5 13.5L9.5 18L5 22.5L.5 18Z" fill="#fff" stroke="#5f8f86" stroke-width="1.6"/><path d="M19 8.5L23.5 13L19 17.5L14.5 13Z" fill="#fff" stroke="#5f8f86" stroke-width="1.6"/>',
    lookandsay: '<rect x="4" y="4" width="16" height="16" fill="none" stroke="#8a4fbf" stroke-width="1.5" stroke-dasharray="1 2.4" stroke-linecap="round"/><text x="6" y="11" font-size="6.5" font-weight="700" fill="#8a4fbf">1522</text>',
    clone: '<rect x="2.5" y="2.5" width="9" height="9" fill="#d9a441" fill-opacity=".45" stroke="#d9a441" stroke-width="1.4"/><rect x="12.5" y="12.5" width="9" height="9" fill="#d9a441" fill-opacity=".3" stroke="#d9a441" stroke-width="1.4" stroke-dasharray="2.5 1.5"/>',
    cosline: '<path d="M4 18L10 8L20 14" fill="none" stroke="#e0802a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 10.5l4 3.5-5 1" fill="none" stroke="#e0802a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    coscage: '<rect x="4" y="4" width="16" height="16" fill="#333" fill-opacity=".12" stroke="#333" stroke-width="1.4"/><text x="6.5" y="11" font-size="7" font-weight="700" fill="#333">A</text>',
    cossymbol: '<path d="M12 3.5L14.3 9.3L20.5 9.6L15.7 13.5L17.3 19.6L12 16.2L6.7 19.6L8.3 13.5L3.5 9.6L9.7 9.3Z" fill="#9b59b6" fill-opacity=".75" stroke-linejoin="round"/>',
    costext: '<text x="12" y="17" font-size="13" text-anchor="middle" font-weight="700" fill="#1a1a1a">Aa</text>',
    cosbg: '<rect x="3" y="3" width="18" height="18" fill="#ffe08a" stroke="#d8b64a"/>',
    foglight: '<rect x="2" y="2" width="20" height="20" fill="#c5ccd5"/><circle cx="12" cy="10" r="5" fill="#fff6c8" stroke="#5b7fa6" stroke-width="1.6"/><path d="M9.5 17h5M10 19.5h4" stroke="#5b7fa6" stroke-width="1.6" stroke-linecap="round"/>',
    fogtrigger: '<rect x="2" y="2" width="20" height="20" fill="#c5ccd5"/><circle cx="9" cy="9" r="4" fill="none" stroke="#5b7fa6" stroke-width="2"/><path d="M12 12l7 7M16 16l2-2M18.5 18.5l1.5-1.5" stroke="#5b7fa6" stroke-width="2" stroke-linecap="round"/>'
  };
  function icon(id) {
    if (T[id] && T[id].custom) return customIcon(T[id].def);
    if (ICONS[id]) return `<svg viewBox="0 0 24 24">${ICONS[id]}</svg>`;
    const t = tdef(id), k = t.kind, col = t.color || '#444';
    const w = id === 'arrow' ? 2 : Math.max(2, (LINE_W[id] || .2) * 14);
    let b = '';
    if (id === 'pick') b = '<path d="M6 3l12 9.5-5.6.9 3.4 6.4-2.4 1.3-3.4-6.5L6 18.5z" fill="#fff" stroke="#222" stroke-width="1.6" stroke-linejoin="round"/>';
    else if (id === 'given') b = '<text x="12" y="17" font-size="15" text-anchor="middle" font-weight="700" fill="#222">5</text>';
    else if (id === 'region') b = '<path d="M3 3h18v18H3zM3 12h9V3M12 21v-6h9" fill="none" stroke="#222" stroke-width="2"/>';
    else if (k === 'line') {
      b = `<path d="M5 18L11 9L19 13" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
      if (id === 'thermo' || id === 'slowthermo') b = `<circle cx="5" cy="18" r="4" fill="${col}"/>` + b;
      if (id === 'arrow') b = `<circle cx="5" cy="18" r="3.5" fill="none" stroke="${col}" stroke-width="2"/><path d="M8 14L11 9L19 13M15 10l4 3-4.5 1" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round"/>`;
      if (id === 'between') b += `<circle cx="5" cy="18" r="3.5" fill="#fff" stroke="${col}" stroke-width="1.6"/><circle cx="19" cy="13" r="3.5" fill="#fff" stroke="${col}" stroke-width="1.6"/>`;
    } else if (k === 'cage') {
      if (id === 'extraregion') b = '<rect x="3" y="3" width="18" height="18" fill="#8fb4ff" fill-opacity=".45"/>';
      else b = '<rect x="4" y="4" width="16" height="16" fill="none" stroke="#222" stroke-width="1.3" stroke-dasharray="3 2"/><text x="6" y="11" font-size="7" font-weight="700" fill="#222">15</text>';
    } else if (id === 'kropkiW') b = '<circle cx="12" cy="12" r="5" fill="#fff" stroke="#222" stroke-width="1.6"/>';
    else if (id === 'kropkiB') b = '<circle cx="12" cy="12" r="5" fill="#222"/>';
    else if (id === 'xvX' || id === 'xvV') b = `<text x="12" y="17" font-size="15" text-anchor="middle" font-weight="700" fill="#222">${id === 'xvX' ? 'X' : 'V'}</text>`;
    else if (id === 'quad') b = '<path d="M12 2v20M2 12h20" stroke="#aaa"/><circle cx="12" cy="12" r="6" fill="#fff" stroke="#222" stroke-width="1.4"/><text x="12" y="15" font-size="8" text-anchor="middle" fill="#222">12</text>';
    else if (id === 'odd') b = '<circle cx="12" cy="12" r="8" fill="#cfcfcf"/>';
    else if (id === 'even') b = '<rect x="4" y="4" width="16" height="16" fill="#cfcfcf"/>';
    else if (id === 'min' || id === 'max') b = `<rect x="3" y="3" width="18" height="18" fill="${id === 'min' ? '#7fb0ff' : '#ff8a8a'}" fill-opacity=".4"/><path d="${id === 'min' ? 'M8 8l4 4 4-4' : 'M8 14l4-4 4 4'}" fill="none" stroke="#333" stroke-width="1.6"/>`;
    else if (id === 'circle') b = '<circle cx="12" cy="12" r="8" fill="none" stroke="#4a4a4a" stroke-width="2"/>';
    else if (id === 'rowindex' || id === 'colindex') {
      const c = id === 'rowindex' ? '#5a8fd6' : '#d65a5a';
      b = `<rect x="3" y="3" width="18" height="18" fill="${c}" fill-opacity=".3"/><path d="${id === 'rowindex' ? 'M12 5v14M9 8l3-3 3 3M9 16l3 3 3-3' : 'M5 12h14M8 9l-3 3 3 3M16 9l3 3-3 3'}" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    else if (k === 'outside') {
      b = '<rect x="9" y="9" width="12" height="12" fill="none" stroke="#bbb"/>';
      if (id === 'numroom') b += '<rect x="1" y="11" width="8" height="8" rx="1.5" fill="none" stroke="#222" stroke-dasharray="2 1.4"/><text x="5" y="17.5" font-size="7" font-weight="700" text-anchor="middle">6</text>';
      if (id === 'littlekiller') b += '<text x="6" y="10" font-size="8" font-weight="700" text-anchor="middle">9</text><path d="M7 7l5 5M12 12h-3.5M12 12V8.5" stroke="#222" stroke-width="1.4" fill="none"/>';
      if (id === 'sandwich') b += '<text x="5" y="18" font-size="9" font-weight="700" text-anchor="middle">7</text>';
      if (id === 'skyscraper') b += '<rect x="1" y="11" width="8" height="8" rx="1.5" fill="none" stroke="#222"/><text x="5" y="17.5" font-size="7" font-weight="700" text-anchor="middle">3</text>';
      if (id === 'xsum') b += '<circle cx="5" cy="15" r="4.2" fill="none" stroke="#222"/><text x="5" y="17.5" font-size="7" font-weight="700" text-anchor="middle">8</text>';
    }
    return `<svg viewBox="0 0 24 24">${b}</svg>`;
  }
  function selectTool(id) {
    st.tool = id; st.selItem = null;
    if (tdef(id).kind !== 'select') st.sel.clear();
    document.querySelectorAll('.tool').forEach(x => x.classList.toggle('on', x.dataset.tool === id));
    save(); updatePanels(); render();
  }
  function buildTools() {
    const box = $('tools'); box.innerHTML = '';
    const groups = TOOL_GROUPS.slice(0, 1).concat([['Custom', (P.custom || []).filter(d => d.kind !== 'global').map(d => d.id), true]], TOOL_GROUPS.slice(1));
    for (const [name, ids, custom] of groups) {
      const g = document.createElement('div'); g.className = 'tgroup';
      g.innerHTML = `<h4>${name}</h4><div class="tgrid"></div>`;
      const grid = g.querySelector('.tgrid');
      for (const id of ids) {
        if (!tdef(id)) continue;
        const b = document.createElement('button');
        b.className = 'tool' + (id === st.tool ? ' on' : '') + (T[id] && T[id].error ? ' broken' : ''); b.dataset.tool = id;
        b.innerHTML = icon(id) + `<span>${esc(tdef(id).label)}</span>`;
        b.title = T[id] ? (T[id].error ? 'Formula error: ' + T[id].error : SV.ruleOf(id, P) || T[id].label) : tdef(id).label;
        b.onclick = () => selectTool(id);
        grid.appendChild(b);
      }
      if (custom) {
        const mk = (label, title, fn) => { const b = document.createElement('button'); b.className = 'tool ctool'; b.textContent = label; b.title = title; b.onclick = fn; grid.appendChild(b); };
        mk('+ New…', 'Create your own line, cage, dot, cell mark or outside clue with a formula, or let an AI write it (global rules are under Global rules)', () => openBuilder());
        mk('Library…', 'Add a constraint from your library or the examples; import or export your library', openLibrary);
      }
      box.appendChild(g);
    }
  }
  function buildGlobals() {
    const box = $('globals'); box.innerHTML = '';
    const toggle = (l, key) => {
      const inp = l.querySelector('input');
      inp.onchange = () => { commit(); if (inp.checked) P.global[key] = true; else delete P.global[key]; puzzleChanged(); };
    };
    for (const g of SV.GLOBALS) {
      const [key, label] = g;
      const l = document.createElement('label'); l.className = 'chk'; l.title = SV.globalRule(g, P);
      l.innerHTML = `<input type="checkbox" data-g="${key}"> ${label}`;
      toggle(l, key); box.appendChild(l);
    }
    // the puzzle's custom global rules, each with edit and delete
    for (const d of (P.custom || []).filter(x => x.kind === 'global')) {
      const row = document.createElement('div'); row.className = 'cglobal';
      const t = T[d.id], tip = t && t.error ? 'Formula error: ' + t.error : t ? t.rule : '';
      row.innerHTML = `<label class="chk${t && t.error ? ' broken' : ''}" title="${esc(tip)}"><input type="checkbox" data-g="${esc(d.id)}"> <span>${esc(d.label)}</span></label>` +
        '<button type="button" class="mini" title="Edit this rule">✎</button><button type="button" class="mini" title="Delete this rule">✕</button>';
      toggle(row.querySelector('label'), d.id);
      const [be, bd] = row.querySelectorAll('button');
      be.onclick = () => openBuilder(d, true);
      bd.onclick = () => deleteCustomType(d.id);
      box.appendChild(row);
    }
    const add = document.createElement('button'); add.type = 'button'; add.className = 'mini addrule'; add.textContent = '+ Custom rule…';
    add.title = 'Make your own global rule with a formula, or let an AI write it (lines, cages and other drawn constraints are under Custom)';
    add.onclick = () => openBuilder(blankDraft('global'));
    box.appendChild(add);
    // settings of the global rules that are on (filled in by updatePanels)
    const gp = document.createElement('div'); gp.id = 'globalParams'; gp.className = 'gparams'; box.appendChild(gp);
  }
  // ---------- settings editors ----------
  const paramText = (spec, v) => spec.type === 'groups' ? v.map(g => g.join('')).join('/') : spec.type === 'ints' ? v.join(', ') : v;
  function parseParam(spec, text) {
    text = String(text);
    if (spec.type === 'int') return /^\s*\d+\s*$/.test(text) ? parseInt(text, 10) : NaN;
    if (spec.type === 'ints') return (text.match(/\d+/g) || []).map(Number);
    // groups: 123/456/789, or separated by spaces
    const parts = /[/|;]/.test(text) ? text.split(/[/|;]/) : text.trim().split(/\s+/);
    return parts.map(g => (g.match(/\d/g) || []).map(Number)).filter(g => g.length);
  }
  function paramsHtml(id) {
    return (SV.PARAMS[id] || []).map(spec => {
      const v = SV.param(P, id, spec.key), attrs = `data-pid="${id}" data-pkey="${spec.key}"`;
      if (spec.type === 'bool') return `<label class="chk"><input type="checkbox" ${attrs}${v ? ' checked' : ''}> ${esc(spec.label)}</label>`;
      const inp = spec.type === 'int' ? `<input type="number" min="${spec.min}" max="${spec.max}" value="${v}" ${attrs}>`
        : `<input value="${esc(paramText(spec, v))}" ${attrs} spellcheck="false" autocomplete="off"${spec.hint ? ` placeholder="${esc(spec.hint)}"` : ''}>`;
      return `<label class="prm"><span>${esc(spec.label)}</span>${inp}</label>` + (spec.hint ? `<p class="muted phint">${esc(spec.hint)}</p>` : '');
    }).join('');
  }
  function bindParams(box) {
    box.querySelectorAll('[data-pid]').forEach(el => {
      el.onchange = () => {
        const id = el.dataset.pid, spec = SV.PARAMS[id].find(x => x.key === el.dataset.pkey);
        const v = SV.cleanParam(spec, spec.type === 'bool' ? el.checked : parseParam(spec, el.value));
        if (v === undefined) {
          el.classList.add('err');
          out(spec.type === 'groups' ? `Digit groups: ${spec.min} to ${spec.max} groups of digits 1–9, each digit in one group at most, e.g. 123/456/789.`
            : `${esc(spec.label)}: ${spec.type === 'ints' ? 'numbers' : 'a number'} from ${spec.min} to ${spec.max}.`);
          return;
        }
        commit(); P.params[id] = Object.assign({}, P.params[id], { [spec.key]: v }); puzzleChanged();
      };
    });
  }
  // the look of a cosmetic object (or of the next one drawn)
  function cosStyleHtml(type, cs) {
    return `<label class="prm"><span>Colour</span><input type="color" data-cs="color" value="${cs.color}"></label>` +
      Object.entries(SV.COS_STYLE[type]).map(([key, opts]) => `<label class="prm"><span>${COS_LABELS[key]}</span><select data-cs="${key}">` +
        opts.map(o => `<option value="${o}"${o === cs[key] ? ' selected' : ''}>${COS_OPTIONS[o]}</option>`).join('') + '</select></label>').join('');
  }
  const bindCosStyle = (box, apply) => box.querySelectorAll('[data-cs]').forEach(el => { el.onchange = () => apply(el.dataset.cs, el.value); });
  // the entry HUD (mode buttons + numpad) follows the held modifiers: Shift shows corner, Ctrl centre
  function buildNumpad() {
    const box = $('numpad'); box.innerHTML = '';
    for (let d = 1; d <= 9; d++) {
      const b = document.createElement('button');
      b.dataset.d = d;
      b.onmousedown = e => e.preventDefault();   // keep keyboard focus on the grid
      b.onclick = e => applyDigit(entryFor(e.shiftKey, e.ctrlKey || e.metaKey || e.altKey), d);
      box.appendChild(b);
    }
    paintEntry();
  }
  function paintEntry() {
    const m = liveEntry(), color = m === 'color', pen = m === 'pen';
    document.querySelectorAll('#entryModes button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
    const box = $('numpad'); box.className = 'numpad m-' + m;
    box.querySelectorAll('button').forEach(b => {
      const d = +b.dataset.d;
      b.classList.toggle('cur', pen && d === st.penColor);
      if (color) { b.style.background = COLORS[d]; b.innerHTML = '&nbsp;'; b.disabled = false; }
      else if (pen) { b.style.background = ''; b.innerHTML = `<span class="pensw" style="background:${PEN[d]}"></span>`; b.disabled = false; }
      else { b.style.background = ''; b.textContent = d; b.disabled = d > P.digits; }
    });
    $('btnDel').textContent = st.entry === 'pen' ? 'Clear pen' : 'Delete';
  }
  function updatePanels() {
    const set = st.mode === 'set';
    document.body.className = set ? 'mode-set' : 'mode-solve';
    $('modeSet').classList.toggle('on', set); $('modeSolve').classList.toggle('on', !set);
    $('setPanel').hidden = !set; $('solvePanel').hidden = set;
    $('metaSet').hidden = !set; $('rulesView').hidden = set;
    document.querySelectorAll('#globals input[data-g]').forEach(inp => {
      inp.checked = !!P.global[inp.dataset.g];
      inp.disabled = inp.dataset.g === 'disjoint' && (P.squish || !SV.BOX[P.size]);
      const g = SV.GLOBALS.find(x => x[0] === inp.dataset.g);
      if (g) inp.parentElement.title = SV.globalRule(g, P);
    });
    const gp = $('globalParams'), withParams = SV.GLOBALS.filter(g => P.global[g[0]] && SV.PARAMS[g[0]]);
    if (gp) {
      gp.innerHTML = withParams.map(g => `<div class="pbox"><b>${esc(g[1])}</b>${paramsHtml(g[0])}</div>`).join('');
      gp.hidden = !withParams.length; bindParams(gp);
    }
    document.querySelectorAll('#tools .tool[data-tool]').forEach(b => { const t = T[b.dataset.tool]; if (t && !t.custom) b.title = SV.ruleOf(t.id, P) || t.label; });
    $('inTitle').value = P.title; $('inAuthor').value = P.author; $('inRules').value = P.rules;
    const rules = (P.rules && P.rules.trim()) || SV.autoRules(P);
    $('rulesText').innerHTML = rules.split(/\n+/).map(l => `<p>${esc(l)}</p>`).join('');
    // tool help + selected item
    const th = $('toolHelp'), ip = $('itemPanel');
    if (set) {
      const kind = toolKind(), t = tdef(st.tool);
      let h = st.tool === 'region' ? HELP.region : TOOL_HELP[st.tool] || HELP[kind];
      if (isDiagClue(st.tool)) h += ' Click it again to rotate the arrow.';
      const rule = T[st.tool] ? SV.ruleOf(st.tool, P) || (T[st.tool].fog ? SV.FOG_RULE : '') : '';
      th.innerHTML = `<h3>${esc(t.label)}</h3><p>${h}</p>` + (rule ? `<p class="muted" style="margin-top:6px">${esc(rule)}</p>` : '');
      // settings: the tool's own, the fog's, or the look of the next cosmetic object
      const pid = T[st.tool] && T[st.tool].fog ? 'fog' : st.tool;
      if (SV.PARAMS[pid]) {
        th.insertAdjacentHTML('beforeend', `<div class="pbox">${pid === 'fog' ? '<b>A correct digit clears its cell and</b>' : '<b>Settings for the whole puzzle</b>'}${paramsHtml(pid)}</div>`);
        bindParams(th);
      }
      if (T[st.tool] && T[st.tool].cosmetic) {
        th.insertAdjacentHTML('beforeend', `<div class="pbox"><b>Look of new ${esc(t.label.toLowerCase())}s</b>${cosStyleHtml(st.tool, st.cosStyle[st.tool])}</div>`);
        bindCosStyle(th, (key, v) => { st.cosStyle[st.tool][key] = v; });
      }
      if (T[st.tool] && T[st.tool].custom) {
        const def = T[st.tool].def, inLib = libLoad().find(x => x.id === def.id);
        const libLabel = !inLib ? 'Save to library' : JSON.stringify(inLib) !== JSON.stringify(def) ? 'Update library' : '';
        th.insertAdjacentHTML('beforeend', (t.error ? `<p class="bad" style="margin-top:6px">Formula error: ${esc(t.error)}</p>` : '') +
          `<div class="row" style="margin-top:8px"><button type="button" id="thEdit">Edit…</button><button type="button" id="thDel">Delete</button>` +
          (libLabel ? `<button type="button" id="thLib">${libLabel}</button>` : '') + '</div>');
        $('thEdit').onclick = () => openBuilder(def, true);
        $('thDel').onclick = () => deleteCustomType(def.id);
        if (libLabel) $('thLib').onclick = () => { libSave(def); updatePanels(); out(`Saved “${esc(def.label)}” to your library.`); };
      }
      th.hidden = false;
    } else th.hidden = true;
    const it = set ? st.selItem : null;
    if (it) {
      const t = T[it.type], hasText = it.type === 'costext' || it.type === 'coscage';
      let val = '', more = '';
      if (t.valued) val = t.digitClue
        ? `<input id="ipVal" value="${(it.values || []).join('')}" placeholder="digits" maxlength="${t.digitClue}">`
        : `<input id="ipVal" type="number" min="0" max="999" value="${it.value == null ? '' : it.value}" placeholder="${t.custom && t.def.dflt != null ? t.def.dflt : 'clue'}">`;
      if (hasText) val = `<input id="ipText" value="${esc(it.text)}" maxlength="12" placeholder="${it.type === 'coscage' ? 'label' : 'text'}">`;
      if (it.type === 'lookandsay' && (it.values || []).length % 2) more += '<p class="bad" style="margin-top:6px">The clue needs an even number of digits: a count, then a digit.</p>';
      if (it.type === 'clone') more += `<p class="muted" style="margin-top:6px">${it.copies.length ? `${it.copies.length} cop${it.copies.length > 1 ? 'ies' : 'y'}. ` : 'No copies yet. '}` +
        'With the Clone tool, click an empty cell to add a copy there (it becomes the copy of the top-left cell); right-click a copy to remove it.</p>';
      if (it.type === 'fogtrigger') more += `<p class="muted" style="margin-top:6px">When ${cellName(it.cells[0])} gets its correct digit, ${it.cells.length > 1 ? `it and ${it.cells.length - 1} more cell${it.cells.length > 2 ? 's' : ''} clear` : 'only that cell clears'}.</p>`;
      if (t.cosmetic) more += `<div class="pbox">${cosStyleHtml(it.type, it.style)}</div>`;
      const cycle = st.tool === 'pick' && st.pickHits > 1 ? `<p class="muted" style="margin-top:6px">${st.pickHits} objects here: click again for the next one.</p>` : '';
      ip.innerHTML = `<h3>Selected: ${esc(t.label)}</h3><div class="row">${val}<button id="ipDel">Delete</button></div>${more}${cycle}`;
      ip.hidden = false;
      $('ipDel').onclick = deleteSelItem;
      const iv = $('ipVal');
      if (iv) iv.onchange = () => {
        commit();
        if (t.digitClue) it.values = iv.value.replace(/[^1-9]/g, '').slice(0, t.digitClue).split('').map(Number);
        else it.value = iv.value === '' ? null : Math.max(0, Math.min(999, parseInt(iv.value, 10) || 0));
        puzzleChanged();
      };
      if (hasText) $('ipText').onchange = e => { commit(); it.text = e.target.value.slice(0, 12); puzzleChanged(); };
      if (t.cosmetic) bindCosStyle(ip, (key, v) => { commit(); it.style = Object.assign({}, it.style, { [key]: v }); st.cosStyle[it.type] = Object.assign({}, it.style); puzzleChanged(); });
    } else ip.hidden = true;
    updateUndo();
  }

  // ---------- custom constraints: builder & library ----------
  const KIND_LABELS = { line: 'Line', cage: 'Cage', edge: 'Dot between two cells', cell: 'Cell mark', outside: 'Outside clue', global: 'Global rule' };
  const STYLE_LABELS = { width: 'Thickness', pattern: 'Pattern', ends: 'Ends', border: 'Border', fill: 'Fill', shape: 'Shape', frame: 'Frame' };
  const OPTION_LABELS = { medium: 'Medium', thin: 'Thin', thick: 'Thick', solid: 'Solid', dashed: 'Dashed centre', dotted: 'Dotted centre',
    none: 'None', bulb: 'Bulb at the start', circles: 'Circles at both ends', light: 'Light tint', strong: 'Strong tint',
    dot: 'Filled dot', ring: 'Hollow dot', square: 'Square', letter: 'Letter', circle: 'Circle', diamond: 'Diamond', tint: 'Shade the cell' };
  const DEFAULT_COLORS = { line: '#e0802a', cage: '#333333', edge: '#2a6fdb', cell: '#9b59b6', outside: '#222222', global: '#888888' };
  const PLACEHOLDER = { adjacent: 'abs(a - b) >= 3', allpairs: 'a + b != 10', pair: 'a + b == 7', neighbours: 'a > b', cell: 'd % 3 == 0', group: 'sum % 5 == 0',
    row: 'sumrange(1, first) == N', diagonal: 'sum == N', orthogonal: 'abs(a - b) != 1', 'diagonal-pairs': 'a != b', king: 'a != b', knight: 'a != b',
    'every-cell': 'not (r == c and d == 5)', 'rows-columns': 'first + last != 10' };
  const FUNC_HELP = 'abs(x), min(x, …), max(x, …), popcount(x), prime(x), if(cond, x, y)';
  const GROUP_FUNC_HELP = 'count(v), at(k), pos(v), sumrange(i, j)';
  const FORMULA_HELP = `<div class="fhelp">
    <p>Write a condition that is true when the digits are allowed.</p>
    <p><b>Maths</b> <code>+ - * /</code>, <code>//</code> whole division, <code>%</code> remainder, <code>**</code> power, brackets.<br>
    <b>Compare</b> <code>== != &lt; &lt;= &gt; &gt;=</code>, also chained: <code>1 &lt;= d &lt;= 3</code>.<br>
    <b>Logic</b> <code>and or not</code> (or <code>&amp;&amp; || !</code>).<br>
    <b>Binary</b> <code>^</code> XOR, <code>&amp;</code> AND, <code>|</code> OR, on digits written in binary (1 = 0001 … 9 = 1001).<br>
    <b>Functions</b> <code>abs(x)</code>, <code>min(x, y, …)</code>, <code>max(…)</code>, <code>popcount(x)</code> (how many binary 1s), <code>prime(x)</code>, <code>if(cond, x, y)</code>.
    When the rule looks at all the digits together, also <code>count(v)</code> (how many cells hold v), <code>at(k)</code> (the k-th digit), <code>pos(v)</code> (where v is, 1 = first, 0 = not there) and <code>sumrange(i, j)</code> (sum of the digits from position i to j).</p>
    <p><b>Examples</b><br>
    <code>abs(a - b) &gt;= 5</code> neighbours on a line differ by at least 5<br>
    <code>a + b == 10</code> a dot whose two digits sum to 10<br>
    <code>popcount(a ^ b) == 1</code> Hamming line<br>
    <code>max - min == len - 1</code> renban (tick “Digits can't repeat”)<br>
    <code>sum == N</code> a cage that sums to its clue<br>
    <code>d % 2 == 0</code> an even cell<br>
    <code>a &lt; b</code> a minimum cell (marked cell and each neighbour)<br>
    <code>sumrange(pos(1), pos(len)) - 1 - len == N</code> a sandwich clue (outside clue, row read from the clue)<br>
    <code>seen == N</code> a skyscraper clue<br>
    <code>a != b</code> anti-knight (global rule, knight's move pairs)</p></div>`;
  const nameKind = scope => SV.SCOPE_NAMES[scope] || 'group';
  const newId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const blankDraft = kind => Object.assign(SV.cleanCustom({ id: newId(), kind, style: { color: DEFAULT_COLORS[kind] } }), { label: '' });
  let draft = null, editing = null;   // editing: id of the puzzle's type being edited, null for a new one
  // The builder makes either drawn constraints (line, cage, …) or global rules, never switching between the two:
  // they live in different places (the Custom tools, the Global rules list).
  let shapes = 'drawn', note = '';
  const SHAPES = { drawn: k => k !== 'global', global: k => k === 'global' };
  const sideOf = kind => kind === 'global' ? 'global' : 'drawn';
  const kindsFor = side => Object.keys(SV.CUSTOM_SCOPES).filter(SHAPES[side]);
  const usesOf = id => P.items.filter(it => it.type === id).length;

  // openBuilder() starts a blank drawn constraint, openBuilder(blankDraft('global')) a blank global rule;
  // openBuilder(def) starts a new one from def; openBuilder(def, true) edits the puzzle's existing type def.
  function openBuilder(def, edit) {
    $('dlgLib').close();
    editing = edit ? def.id : null;
    draft = def ? JSON.parse(JSON.stringify(def)) : blankDraft('line');
    shapes = sideOf(draft.kind); note = '';
    if (def && !edit) draft.id = newId();
    resetAI(); renderBuilder(); $('dlgCustom').showModal(); $('cfLabel').focus(); $('dlgCustom').scrollTop = 0;
  }
  function renderBuilder() {
    const d = draft, canClue = d.kind === 'line' || d.kind === 'cage';
    const used = editing ? usesOf(editing) : 0, inLib = libLoad().some(x => x.id === d.id);
    const dfltField = `<label>With no clue, N =<input data-f="dflt" type="number" value="${d.dflt == null ? '' : d.dflt}" placeholder="empty: skip the formula"></label>`;
    const opts = (arr, cur, lab) => arr.map(v => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(lab[v])}</option>`).join('');
    const styleRows = Object.entries(SV.CUSTOM_STYLE_OPTIONS[d.kind]).map(([key, arr]) =>
      `<label>${STYLE_LABELS[key]}<select data-s="${key}">${opts(arr, d.style[key], OPTION_LABELS)}</select></label>`).join('') +
      (d.kind === 'cage' ? `<label>Clue prefix<input data-s="prefix" maxlength="3" value="${esc(d.style.prefix)}" placeholder="optional, e.g. ⊕"></label>` : '') +
      (d.kind === 'edge' && d.style.shape === 'letter' ? `<label>Letter<input data-s="letter" maxlength="2" value="${esc(d.style.letter)}"></label>` : '');
    const kinds = kindsFor(shapes), isGlobal = d.kind === 'global';
    const shapeField = kinds.length < 2 ? '' :
      `<label>Shape<select data-f="kind"${used ? ` disabled title="${used} object${used > 1 ? 's use' : ' uses'} this constraint, so its shape can't change"` : ''}>${opts(kinds, d.kind, KIND_LABELS)}</select></label>`;
    $('cfHead').innerHTML = `
      <h3>${editing ? 'Edit' : 'New'} ${isGlobal ? 'global rule' : 'custom constraint'}</h3>
      ${isGlobal ? '<p class="muted cintro">A rule that applies across the whole grid, such as anti-knight or non-consecutive. Once added, it appears under <b>Global rules</b>, where you can switch it on and off. To make a line, cage or other drawn constraint, use <b>+ New…</b> under <b>Custom</b>.</p>'
        : '<p class="muted cintro">A constraint you draw on the grid. To make a global rule, use <b>+ Custom rule…</b> under <b>Global rules</b>.</p>'}
      ${note ? `<p class="cnote">${esc(note)}</p>` : ''}`;
    $('customForm').innerHTML = `
      <div class="cform">
        <label${shapeField ? '' : ' class="span"'}>Name<input id="cfLabel" data-f="label" maxlength="40" value="${esc(d.label)}" placeholder="${isGlobal ? 'e.g. Anti-consecutive' : 'e.g. Fives line'}" autocomplete="off"></label>
        ${shapeField}
        <label class="span">The rule looks at<select data-f="scope">${opts(SV.CUSTOM_SCOPES[d.kind], d.scope, SV.SCOPE_LABELS)}</select></label>
        <label class="span">Formula: true when the digits are allowed<input id="cfFormula" data-f="formula" class="mono" maxlength="300" value="${esc(d.formula)}" placeholder="${PLACEHOLDER[d.scope]}" autocomplete="off" spellcheck="false"></label>
        <div class="span muted" id="cfNames"></div>
        <div class="span" id="cfCheck"></div>
        ${canClue ? `<label class="chk span"><input type="checkbox" data-f="unique"${d.unique ? ' checked' : ''}> Digits can't repeat</label>
        <label class="chk"><input type="checkbox" data-f="valued"${d.valued ? ' checked' : ''}> Takes a clue <b>N</b></label>
        ${d.valued ? dfltField : '<span></span>'}` : ''}
        ${d.kind === 'outside' ? `<p class="span muted">Every outside clue has a number <b>N</b>; the digits are read starting from the clue.</p>${dfltField}<span></span>` : ''}
        ${isGlobal ? '' : `
        <h4 class="span">Look</h4>
        <label>Colour<input type="color" data-s="color" value="${d.style.color}"></label>
        ${styleRows}
        <div class="span cpreview"><span id="cfIcon"></span><span class="muted">Tool icon preview</span></div>`}
        <label class="span">Rule text for solvers<textarea data-f="rule" rows="3" maxlength="600" placeholder="Leave empty to use “Name: formula”.">${esc(d.rule)}</textarea></label>
        <details class="span"><summary>Formula help</summary>${FORMULA_HELP}</details>
      </div>
      <label class="chk"><input type="checkbox" id="cfLib"${!editing || inLib ? ' checked' : ''}> ${inLib ? 'Also update it in my library' : 'Also save to my library'}</label>
      <div class="row end"><button value="cancel">Cancel</button><button type="button" id="cfOk" class="accent">${editing ? 'Save changes' : 'Add to puzzle'}</button></div>`;
    $('customForm').querySelectorAll('[data-f],[data-s]').forEach(el =>
      el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input', builderInput));
    $('cfOk').onclick = builderSave;
    refreshBuilder();
  }
  function builderInput(e) {
    const el = e.target, f = el.dataset.f, k = el.dataset.s;
    if (k) draft.style[k] = el.value;
    else draft[f] = el.type === 'checkbox' ? el.checked : el.value;
    if (f === 'kind') {
      const { id, label, formula, rule } = draft;
      draft = Object.assign(blankDraft(el.value), { id, label, formula, rule });
    }
    // these change which fields the form shows
    if (f === 'kind' || f === 'scope' || f === 'valued' || k === 'shape') { renderBuilder(); return; }
    refreshBuilder();
  }
  // Live feedback: names you can use, whether the formula parses, and what it allows.
  function builderCheck() {
    const d = draft, nk = nameKind(d.scope), D = P.digits;
    const names = Object.entries(SV.FORMULA_NAMES[nk]).filter(([n]) => n !== 'N' || d.valued);
    $('cfNames').innerHTML = 'You can use ' + names.map(([n, what]) => `<code>${n}</code> ${esc(what)}`).join(', ') +
      `; functions ${esc(FUNC_HELP)}${nk === 'group' ? ', ' + GROUP_FUNC_HELP : ''}.`;
    if (!d.formula.trim()) {
      if (d.unique) return { ok: true, html: '<span class="muted">No formula: only “digits can\'t repeat” applies.</span>' };
      return { ok: false, html: `<span class="muted">Write a formula${d.kind === 'line' || d.kind === 'cage' ? ' (or tick “Digits can\'t repeat”)' : ''}.</span>` };
    }
    let c;
    try { c = SV.compileFormula(d.formula, d.scope); } catch (e) { return { ok: false, html: `<span class="bad">✗ ${esc(e.message)}</span>` }; }
    const N = d.dflt === '' || d.dflt == null || !Number.isFinite(+d.dflt) ? 0 : Math.round(+d.dflt);
    const withN = c.uses.has('N') ? ` with N = ${N}` : '';
    const list = (arr, max) => `<span class="mono">${arr.slice(0, max).join('  ')}${arr.length > max ? '  …' : ''}</span>`;
    if (nk === 'pair') {
      const okp = [];
      for (let a = 1; a <= D; a++) for (let b = 1; b <= D; b++) if (c.fn({ a, b, N })) okp.push(a + '-' + b);
      if (!okp.length) return { ok: true, html: `<span class="bad">No pair of digits satisfies this${withN}.</span>` };
      return { ok: true, html: `<span class="ok">✓</span> ${okp.length} of ${D * D} (a, b) pairs allowed${withN}: ${list(okp, 36)}` };
    }
    if (nk === 'cell') {
      const okd = [];
      for (let v = 1; v <= D; v++) if (c.fn({ d: v, i: 1, len: 1, N })) okd.push(v);
      if (!okd.length) return { ok: true, html: `<span class="bad">No digit satisfies this${withN}.</span>` };
      return { ok: true, html: `<span class="ok">✓</span> Allowed digits${withN}${c.uses.has('i') || c.uses.has('len') ? ' (for the first cell)' : ''}: ${list(okd, 9)}` };
    }
    if (nk === 'gcell') {
      const n0 = P.size, regions = P.squish ? null : P.regions, parts = []; let empty = 0;
      for (let i = 0; i < n0 * n0; i++) {
        const ctx = { r: Math.floor(i / n0) + 1, c: i % n0 + 1, box: regions ? regions[i] + 1 : 0 }, okd = [];
        for (let v = 1; v <= D; v++) { ctx.d = v; if (c.fn(ctx)) okd.push(v); }
        if (!okd.length) empty++;
        if ([0, n0 - 1, Math.floor(n0 * n0 / 2), n0 * n0 - 1].includes(i)) parts.push(`r${ctx.r}c${ctx.c}: ${list(okd, 9)}`);
      }
      return { ok: true, html: (empty ? `<span class="bad">${empty} cell${empty > 1 ? 's allow' : ' allows'} no digit at all.</span> ` : '<span class="ok">✓</span> ') + 'Allowed digits, e.g. ' + parts.join('; ') };
    }
    if (d.scope === 'row' || d.scope === 'diagonal' || d.scope === 'rows-columns') return { ok: true, html: sampleRows(c, d.scope) };
    // group: show sample 3-cell combinations
    const okg = []; let total = 0;
    for (let a = 1; a <= D; a++) for (let b = 1; b <= D; b++) for (let e = 1; e <= D; e++) {
      const v = [a, b, e];
      if (d.unique && (a === b || a === e || b === e)) continue;
      if (d.unique && !(a < b && b < e)) continue;   // with no repeats, list each set once
      total++;
      if (c.fn(SV.groupContext(v, N))) okg.push(v.join(''));
    }
    return { ok: true, html: `<span class="ok">✓</span> For example, with 3 cells ${okg.length} of ${total} ${d.unique ? 'digit sets' : 'combinations'} are allowed${withN}` + (okg.length ? `: ${list(okg, 20)}` : '.') };
  }
  // For rules that read a whole row/column (outside clues, global rules): try a few sample rows
  // and say which clues N they give, so a setter can check e.g. a sandwich formula at a glance.
  function sampleRows(c, scope) {
    const D = P.digits, len = P.size, rows = [];
    let seed = 7; const rnd = k => (seed = (seed * 1103515245 + 12345) % 2147483648) % k;
    const perm = () => { const a = []; for (let v = 1; v <= D; v++) a.push(v); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, len); };
    if (scope === 'diagonal') for (const k of [len, 5, 3]) { const a = []; for (let i = 0; i < k; i++) a.push(1 + rnd(D)); rows.push(a); }
    else { rows.push(perm(), perm(), perm(), perm()); }
    const ranges = ns => { const out = []; for (let i = 0; i < ns.length; i++) { let j = i; while (j + 1 < ns.length && ns[j + 1] === ns[j] + 1) j++; out.push(j > i ? ns[i] + '–' + ns[j] : String(ns[i])); i = j; } return out.join(', '); };
    const lines = rows.map(v => {
      if (!c.uses.has('N')) return `<span class="mono">${v.join(' ')}</span> → ${c.fn(SV.groupContext(v, 0)) ? '<span class="ok">allowed</span>' : '<span class="bad">not allowed</span>'}`;
      const ns = []; for (let N = 0; N <= 99; N++) if (c.fn(SV.groupContext(v, N))) ns.push(N);
      return `<span class="mono">${v.join(' ')}</span> → ${ns.length ? 'N = ' + ranges(ns) : '<span class="bad">no clue fits</span>'}`;
    });
    return `<span class="ok">✓</span> ${scope === 'rows-columns' ? 'Sample rows:' : 'Sample digits, read from the clue:'}<br>${lines.join('<br>')}`;
  }
  function refreshBuilder() {
    const r = builderCheck();
    $('cfCheck').innerHTML = r.html;
    $('cfOk').disabled = !r.ok;
    if ($('cfIcon')) $('cfIcon').innerHTML = customIcon(SV.cleanCustom(Object.assign({}, draft, { label: 'x' })));
    $('cfLabel').classList.remove('err');
  }
  function builderSave() {
    if (!draft.label.trim()) { $('cfLabel').classList.add('err'); $('cfLabel').focus(); return; }
    if (!builderCheck().ok) return;
    const def = SV.cleanCustom(draft);
    if (!def) return;
    if ($('cfLib').checked) libSave(def);
    $('dlgCustom').close();
    const k = editing ? P.custom.findIndex(x => x.id === editing) : -1;
    if (k < 0) { addCustomToPuzzle(def); return; }
    if (JSON.stringify(P.custom[k]) !== JSON.stringify(def)) { commit(); P.custom[k] = def; puzzleChanged(); }
    if (def.kind !== 'global') selectTool(def.id);
  }
  // Removes a custom type and every object drawn with it (one undo step brings both back).
  async function deleteCustomType(id) {
    const def = P.custom.find(x => x.id === id), used = usesOf(id);
    if (!def) return;
    const what = used ? ` and the ${used} object${used > 1 ? 's' : ''} drawn with it` : '';
    if (!(await ask(`Delete the ${def.kind === 'global' ? 'global rule' : 'custom constraint'} “${def.label}”${what} from this puzzle?${libLoad().some(x => x.id === id) ? ' Your library keeps its copy.' : ''} You can undo this.`))) return;
    commit();
    P.items = P.items.filter(it => it.type !== id);
    P.custom = P.custom.filter(x => x.id !== id);
    delete P.global[id];
    st.selItem = null;
    puzzleChanged();
  }

  function libLoad() {
    try { const a = JSON.parse(localStorage.getItem(LIB_STORE) || '[]'); return Array.isArray(a) ? a.map(SV.cleanCustom).filter(Boolean) : []; }
    catch (e) { return []; }
  }
  function libStore(list) {
    try { localStorage.setItem(LIB_STORE, JSON.stringify(list)); }
    catch (e) { out('Couldn\'t save to your library: browser storage is unavailable.'); }
  }
  function libSave(def) { libStore(libLoad().filter(x => x.id !== def.id).concat([def])); }
  function addCustomToPuzzle(def) {
    if (st.mode !== 'set') setMode('set');
    const fresh = !P.custom.some(x => x.id === def.id);
    if (fresh) {
      commit(); P.custom.push(JSON.parse(JSON.stringify(def)));
      if (def.kind === 'global') P.global[def.id] = true;   // a rule you add is meant to apply
      puzzleChanged();
    }
    if (def.kind === 'global') out(`Global rule “${esc(def.label)}” is ${fresh ? 'on' : 'already in the puzzle'}: see Global rules.`);
    else selectTool(def.id);
  }
  function openLibrary() { $('libMsg').innerHTML = ''; renderLibrary(); $('dlgLib').showModal(); }
  function renderLibrary() {
    const mine = libLoad(), examples = SV.CUSTOM_EXAMPLES.map(SV.cleanCustom);
    const row = (d, removable) => {
      const inPuzzle = P.custom.some(x => x.id === d.id);
      return `<div class="librow"><span class="libicon">${customIcon(d)}</span>
        <div class="libtxt"><b>${esc(d.label)}</b><span class="muted">${esc(KIND_LABELS[d.kind])} · <span class="mono">${esc(d.formula || 'digits don\'t repeat')}</span></span></div>
        <button type="button" data-add="${esc(d.id)}"${inPuzzle ? ' disabled' : ''}>${inPuzzle ? 'In puzzle' : 'Add'}</button>
        ${removable ? `<button type="button" data-del="${esc(d.id)}" title="Remove from my library">✕</button>` : ''}</div>`;
    };
    const box = $('libList');
    box.innerHTML = `<h4>My constraints</h4>` +
      (mine.length ? mine.map(d => row(d, true)).join('') : '<p class="muted">Nothing yet. Constraints you create are saved here.</p>') +
      `<h4>Examples</h4>` + examples.map(d => row(d, false)).join('');
    box.querySelectorAll('[data-add]').forEach(b => b.onclick = () => {
      const def = mine.concat(examples).find(x => x.id === b.dataset.add);
      if (def) { addCustomToPuzzle(def); renderLibrary(); }
    });
    box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { libStore(mine.filter(x => x.id !== b.dataset.del)); renderLibrary(); });
    $('libExport').disabled = !mine.length;
  }
  $('libNew').onclick = () => openBuilder();
  $('libNewRule').onclick = () => openBuilder(blankDraft('global'));

  // ---------- custom constraints: import / export ----------
  const LIB_FORMAT = 'ace-sudoku-constraints';
  const validId = id => typeof id === 'string' && /^[A-Za-z][\w-]{0,39}$/.test(id) && !(T[id] && !T[id].custom);
  // Reads constraint definitions from text: a library export, a puzzle export (its constraints), one
  // definition, a list, or an AI's reply (JSON inside prose or a ```json block). Returns
  // [{def, error}] where def has been through cleanCustom and error says what's wrong with its formula.
  function parseConstraints(text) {
    const src = String(text || '').trim();
    if (!src) throw new Error('There is nothing to read.');
    const tries = [src], fence = /```[a-z]*\s*([\s\S]*?)```/i.exec(src);
    if (fence) tries.push(fence[1]);
    const a = src.search(/[{[]/), b = Math.max(src.lastIndexOf('}'), src.lastIndexOf(']'));
    if (a >= 0 && b > a) tries.push(src.slice(a, b + 1));
    let data;
    for (const t of tries) { try { data = JSON.parse(t); break; } catch (e) { /* try the next way */ } }
    if (data === undefined || data === null || typeof data !== 'object') throw new Error('That isn\'t a constraint in JSON format.');
    if (!Array.isArray(data) && typeof data.error === 'string' && !data.kind) throw new Error('The AI says it can\'t do this: ' + data.error.slice(0, 400));
    const list = Array.isArray(data) ? data : Array.isArray(data.constraints) ? data.constraints : Array.isArray(data.custom) ? data.custom : [data];
    if (!list.length) throw new Error('The file has no constraints in it.');
    return list.slice(0, 200).map((raw, k) => {
      const name = raw && typeof raw.label === 'string' && raw.label.trim() ? `“${raw.label.trim().slice(0, 40)}”` : `Constraint ${k + 1}`;
      if (!raw || typeof raw !== 'object' || !SV.CUSTOM_SCOPES[raw.kind]) return { name, error: 'its kind must be line, cage, edge or cell' };
      if (raw.scope != null && !SV.CUSTOM_SCOPES[raw.kind].includes(raw.scope))
        return { name, error: `scope "${String(raw.scope).slice(0, 20)}" doesn't exist for ${raw.kind === 'edge' ? 'an' : 'a'} ${raw.kind} (use ${SV.CUSTOM_SCOPES[raw.kind].join(', ')})` };
      const def = SV.cleanCustom({ ...raw, id: validId(raw.id) ? raw.id : newId() });
      let error = null;
      if (!def.formula.trim()) { if (!def.unique) error = 'it has no formula'; }
      else { try { SV.compileFormula(def.formula, def.scope); } catch (e) { error = 'formula error: ' + e.message; } }
      return { name, def, error };
    });
  }
  const problemList = bad => bad.map(x => `${esc(x.name)}: ${esc(x.error)}`).join('<br>');
  function importToLibrary(text, source) {
    let res;
    try { res = parseConstraints(text); } catch (e) { $('libMsg').innerHTML = `<span class="bad">${esc(source)}: ${esc(e.message)}</span>`; return; }
    const good = res.filter(x => !x.error), bad = res.filter(x => x.error), lib = libLoad();
    let added = 0, updated = 0;
    for (const { def } of good) {
      const k = lib.findIndex(x => x.id === def.id);
      if (k >= 0) { lib[k] = def; updated++; } else { lib.push(def); added++; }
    }
    if (good.length) libStore(lib);
    renderLibrary();
    const parts = [added && `${added} added`, updated && `${updated} updated`].filter(Boolean).join(', ');
    $('libMsg').innerHTML = (good.length ? `<span class="ok">✓</span> ${esc(source)}: ${parts}.` : `<span class="bad">${esc(source)}: nothing imported.</span>`) +
      (bad.length ? `<br><span class="bad">Skipped ${bad.length}:</span><br>${problemList(bad)}` : '');
  }
  function downloadJSON(obj, name) {
    const blob = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  $('libExport').onclick = () => {
    const mine = libLoad();
    downloadJSON({ format: LIB_FORMAT, version: 1, constraints: mine }, 'my-constraints.acesudoku-constraints.json');
    $('libMsg').textContent = `Exported ${mine.length} constraint${mine.length > 1 ? 's' : ''}.`;
  };
  $('libFile').onchange = async e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    if (file.size > 2e6) { $('libMsg').innerHTML = '<span class="bad">That file is too big to be a constraint library.</span>'; return; }
    importToLibrary(await file.text(), file.name);
  };

  // ---------- custom constraints: create with an AI (a section of the builder) ----------
  // Nothing is sent anywhere: the setter copies a prompt into any AI chat and pastes the answer back.
  // The prompt, examples and reference cover only the builder's side: drawn constraints or global rules.
  const KIND_DESC = { line: 'a line drawn through a path of cells, which has a start and an end', cage: 'a set of cells inside an outline',
    edge: 'a symbol on the border between two orthogonally neighbouring cells', cell: 'a mark inside one cell',
    outside: 'a number clue N written outside the grid, next to a row or column (or at a corner, with an arrow along a diagonal); the digits are read starting from the clue',
    global: 'a rule for the whole grid, with nothing drawn; the setter switches it on for the puzzle' };
  const AI_EXAMPLES = {
    drawn: [
      'A line where digits alternate between odd and even, and neighbouring digits differ by at least 3.',
      'A letter R on the border between two cells: one of the two digits is exactly three times the other.',
      'A cage whose digits don\'t repeat and add up to a prime number.',
      'A line with a clue N: the digits on it add up to N times the number of cells on the line.',
      'A cell marked with a diamond contains a digit that is larger than all of its orthogonal neighbours.'
    ],
    global: [
      'Cells a king\'s move apart can\'t contain digits that add up to 10.',
      'Diagonally neighbouring cells can\'t contain consecutive digits.',
      'No 1 may be placed on either of the grid\'s two main diagonals.',
      'In every row and column, the first and last digits differ by at least 2.'
    ]
  };
  const AI_PLACEHOLDER = {
    drawn: 'e.g. A line where digits alternate between odd and even, and neighbouring digits differ by at least 3.',
    global: 'e.g. Cells a king\'s move apart can\'t contain digits that add up to 10.'
  };
  // Well-known constraints written as custom definitions: they show the setter (and the AI) how each
  // shape and scope is used. The first one is the worked example in the dialog.
  const AI_REFERENCE = [
    { desc: 'A line where the digits are a set of consecutive digits, in any order, with no repeats.',
      why: '<b>Shape</b> line, because it\'s drawn through cells. <b>Looks at</b> all the digits together, because “consecutive” is about the whole set, not neighbouring pairs. <b>Digits can\'t repeat</b> is ticked. <b>Formula</b> <code>max - min == len - 1</code>: with no repeats, the digits are consecutive exactly when largest − smallest = number of cells − 1 (e.g. 4 cells holding 3 5 6 4: 6 − 3 = 4 − 1).',
      def: { label: 'Renban line', kind: 'line', scope: 'group', formula: 'max - min == len - 1', unique: true,
        rule: 'Purple renban lines: digits on a line don\'t repeat and form a set of consecutive digits, in any order.', style: { color: '#c77dff', width: 'thick' } } },
    { desc: 'Digits increase along the line, starting from the bulb.',
      def: { label: 'Thermometer', kind: 'line', scope: 'adjacent', formula: 'a < b',
        rule: 'Grey thermometers: digits increase from the bulb end.', style: { color: '#9a9a9a', width: 'thick', ends: 'bulb' } } },
    { desc: 'Neighbouring digits on the line differ by at least 5.',
      def: { label: 'German whispers', kind: 'line', scope: 'adjacent', formula: 'abs(a - b) >= 5',
        rule: 'Green lines: neighbouring digits differ by at least 5.', style: { color: '#3dbb4a' } } },
    { desc: 'The digit in the bulb (the first cell) equals the sum of the other digits on the line.',
      def: { label: 'Arrow', kind: 'line', scope: 'group', formula: 'first == sum - first',
        rule: 'Arrows: the digit in the circle (first cell) equals the sum of the digits along the arrow.', style: { color: '#777777', width: 'thin', ends: 'circles' } } },
    { desc: 'Digits in the cage don\'t repeat and add up to the clue.',
      def: { label: 'Killer cage', kind: 'cage', scope: 'group', formula: 'sum == N', unique: true, valued: true,
        rule: 'Killer cages: digits don\'t repeat and sum to the clue.', style: { color: '#333333' } } },
    { desc: 'A white dot between two cells: their digits are consecutive.',
      def: { label: 'White kropki', kind: 'edge', scope: 'pair', formula: 'abs(a - b) == 1',
        rule: 'White dot: the two digits are consecutive.', style: { color: '#222222', shape: 'ring' } } },
    { desc: 'A black dot between two cells: one digit is double the other.',
      def: { label: 'Black kropki', kind: 'edge', scope: 'pair', formula: 'a == 2 * b or b == 2 * a',
        rule: 'Black dot: one digit is double the other.', style: { color: '#222222', shape: 'dot' } } },
    { desc: 'An X between two cells: their digits add up to 10.',
      def: { label: 'X sum', kind: 'edge', scope: 'pair', formula: 'a + b == 10',
        rule: 'X: the two digits sum to 10.', style: { color: '#222222', shape: 'letter', letter: 'X' } } },
    { desc: 'A grey circle in a cell: the digit is odd.',
      def: { label: 'Odd cell', kind: 'cell', scope: 'cell', formula: 'd % 2 == 1',
        rule: 'A digit in a grey circle is odd.', style: { color: '#9a9a9a', shape: 'circle' } } },
    { desc: 'A blue cell: its digit is smaller than each orthogonal neighbour.',
      def: { label: 'Minimum cell', kind: 'cell', scope: 'neighbours', formula: 'a < b',
        rule: 'A digit in a blue cell is smaller than all its orthogonal neighbours.', style: { color: '#7fb0ff', shape: 'tint' } } },
    { desc: 'A clue outside the grid gives the sum of the digits between the 1 and the 9 in that row or column.',
      def: { label: 'Sandwich', kind: 'outside', scope: 'row', formula: 'sumrange(pos(1), pos(len)) - 1 - len == N',
        rule: 'A clue outside the grid gives the sum of the digits sandwiched between the 1 and the 9 in that row or column.', style: { color: '#222222', frame: 'none' } } },
    { desc: 'A boxed clue gives how many digits are seen from that side, where bigger digits hide smaller ones.',
      def: { label: 'Skyscraper', kind: 'outside', scope: 'row', formula: 'seen == N',
        rule: 'A boxed clue gives how many digits can be seen from that side; larger digits hide smaller ones behind them.', style: { color: '#222222', frame: 'square' } } },
    { desc: 'A circled clue gives the sum of the first X digits from that side, where X is the first digit.',
      def: { label: 'X-sum', kind: 'outside', scope: 'row', formula: 'sumrange(1, first) == N',
        rule: 'A circled clue gives the sum of the first X digits from that side, where X is the first of them.', style: { color: '#222222', frame: 'circle' } } },
    { desc: 'A clue with an arrow gives the sum of the digits along that diagonal.',
      def: { label: 'Little killer', kind: 'outside', scope: 'diagonal', formula: 'sum == N',
        rule: 'A clue with an arrow gives the sum of the digits along the diagonal it points along. Digits may repeat.', style: { color: '#222222' } } },
    { desc: 'Cells a knight\'s move apart can\'t hold the same digit.',
      def: { label: 'Anti-knight', kind: 'global', scope: 'knight', formula: 'a != b',
        rule: 'Cells a knight\'s move apart cannot contain the same digit.' } },
    { desc: 'Orthogonally neighbouring cells can\'t hold consecutive digits.',
      why: '<b>Shape</b> global rule, because it applies everywhere and nothing is drawn. <b>Looks at</b> every pair of orthogonally neighbouring cells, so the formula sees two digits <code>a</code> and <code>b</code>. <b>Formula</b> <code>abs(a - b) != 1</code>: the two digits must not differ by exactly 1.',
      def: { label: 'Non-consecutive', kind: 'global', scope: 'orthogonal', formula: 'abs(a - b) != 1',
        rule: 'Orthogonally adjacent cells cannot contain consecutive digits.' } }
  ].map(r => Object.assign(r, { def: SV.cleanCustom(Object.assign({ id: 'ref' }, r.def)) }));
  const stripId = d => { const { id, ...rest } = d; return rest; };
  const NAME_LIST = { pair: 'a, b', cell: 'd, i, len', gcell: 'd, r, c, box', group: 'sum, product, min, max, len, xor, first, last, distinct, odd, even, seen, ' + GROUP_FUNC_HELP };
  // The reference shown in the dialog: every shape, what its rule can look at, the names, and examples.
  const refsFor = side => AI_REFERENCE.filter(r => SHAPES[side](r.def.kind));
  function renderAIRef() {
    const refs = refsFor(shapes), ex = refs.find(r => r.why);
    const rows = Object.entries(SV.CUSTOM_SCOPES).filter(([k]) => SHAPES[shapes](k)).map(([k, scopes]) => `<tr><th>${esc(KIND_LABELS[k])}</th><td>` +
      scopes.map(s => `${esc(SV.SCOPE_LABELS[s].replace(/ \(.*\)$/, ''))}: <code>${NAME_LIST[nameKind(s)]}</code>`).join('<br>') + '</td></tr>').join('');
    const more = refs.filter(r => r !== ex).map(r => `<tr><td><span class="libicon">${customIcon(r.def)}</span></td><td><b>${esc(r.def.label)}</b><br><span class="muted">${esc(r.desc)}</span></td>` +
      `<td>${esc(KIND_LABELS[r.def.kind])} · ${esc(SV.SCOPE_LABELS[r.def.scope].replace(/ \(.*\)$/, '').toLowerCase())}${r.def.unique ? ' · no repeats' : ''}${r.def.valued ? ' · clue N' : ''}<br><code>${esc(r.def.formula)}</code></td></tr>`).join('');
    $('aiRef').innerHTML = `
      <p>${shapes === 'global' ? 'A global rule is the cells it <b>looks at</b> and a <b>formula</b> that\'s true when the digits are allowed. It can look at:'
        : 'A constraint is a <b>shape</b>, the cells its rule <b>looks at</b>, and a <b>formula</b> that\'s true when the digits are allowed. These are all the possibilities:'}</p>
      <table class="reftab"><tr><th>Shape</th><th>The rule looks at: names the formula can use</th></tr>${rows}</table>
      <p>${shapes === 'global' ? '' : 'Lines and cages can also forbid repeats and take a clue <code>N</code>. '}Formulas use maths <code>+ - * / // % **</code>, comparisons <code>== != &lt; &lt;= &gt; &gt;=</code>,
      <code>and or not</code>, binary <code>^ &amp; |</code> and the functions <code>${esc(FUNC_HELP)}</code>.</p>
      <h4>Example: ${esc(ex.def.label.toLowerCase())}</h4>
      <div class="refex"><span class="libicon">${customIcon(ex.def)}</span><div>
        <p><b>Description:</b> ${esc(ex.desc)}</p><p>${ex.why}</p>
        <pre class="mono">${esc(JSON.stringify(stripId(ex.def), null, 1))}</pre>
        <button type="button" id="aiTryRef">Try this example</button> <span class="muted">fills both steps above, then click “Fill in the form”</span></div></div>
      <h4>Other familiar ${shapes === 'global' ? 'global rules' : 'constraints'} as formulas</h4>
      <table class="reftab more">${more}</table>`;
    $('aiTryRef').onclick = () => {
      $('aiDesc').value = ex.def.label + ': ' + ex.desc; refreshAIPrompt();
      $('aiAnswer').value = '```json\n' + JSON.stringify(stripId(ex.def), null, 2) + '\n```';
      $('aiAnswer').scrollIntoView({ block: 'center' });
    };
  }
  function aiPrompt(desc) {
    const side = shapes, ok = SHAPES[side], isGlobal = side === 'global', allowed = kindsFor(side);
    const kinds = Object.entries(SV.CUSTOM_SCOPES).filter(([k]) => ok(k)).map(([k, scopes]) => `- "${k}": ${KIND_DESC[k]}. Scopes:\n` +
      scopes.map(s => `    - "${s}": ${SV.SCOPE_LABELS[s]}`).join('\n')).join('\n');
    const byNames = {};
    const scopes = new Set(allowed.flatMap(k => SV.CUSTOM_SCOPES[k]));
    for (const [sc, nk] of Object.entries(SV.SCOPE_NAMES)) if (scopes.has(sc)) (byNames[nk] = byNames[nk] || []).push(sc);
    const names = Object.entries(byNames).map(([nk, scs]) =>
      `- scope ${scs.join(', ')}: ` + Object.entries(SV.FORMULA_NAMES[nk]).map(([v, what]) => `${v} (${what})`).join(', ') +
      (nk === 'group' ? ', plus the functions count(v) = how many cells hold v, at(k) = the k-th digit (1 = first), pos(v) = position of digit v (1 = first, 0 if absent), sumrange(i, j) = sum of the digits from position i to position j' : '')).join('\n');
    const styles = Object.entries(SV.CUSTOM_STYLE_OPTIONS).filter(([k]) => ok(k) && k !== 'global').map(([k, o]) => `- ${k}: color "#rrggbb", ` +
      Object.entries(o).map(([key, vals]) => `${key} ${vals.map(v => `"${v}"`).join('|')}`).join(', ') +
      (k === 'cage' ? ', prefix (up to 3 characters shown before the clue, e.g. "⊕")' : k === 'edge' ? ', letter (up to 2 characters, used when shape is "letter")' : '')).join('\n');
    const examples = refsFor(side).map(r => `${r.def.label}: ${r.desc}\n${JSON.stringify(stripId(r.def))}`)
      .concat(SV.CUSTOM_EXAMPLES.map(SV.cleanCustom).filter(d => ok(d.kind)).map(d => `${d.label}:\n${JSON.stringify(stripId(d))}`));
    const what = isGlobal ? 'global rule (a rule that applies to the whole grid, with nothing drawn)' : 'constraint';
    return `I'm setting a sudoku in Ace Sudoku Setter, a web app where a setter can define their own constraint as JSON with a small formula language. Turn the ${what} I describe into that JSON.

My ${isGlobal ? 'global rule' : 'constraint'}: ${desc.trim() || `[DESCRIBE YOUR ${isGlobal ? 'GLOBAL RULE' : 'CONSTRAINT'} HERE]`}

Reply with a single JSON object in a \`\`\`json code block and nothing else. If it can't be written in this format (for example it ${isGlobal ? 'needs cells that none of the scopes below cover' : 'links cells that no single shape covers'}, or needs information other than the digits), reply with {"error": "short reason"} instead.

The object has these fields:
- "label": short name, at most 40 characters.
- "kind": ${isGlobal ? '"global"' : allowed.map(k => `"${k}"`).join(', ').replace(/, ([^,]*)$/, ' or $1') + ' (see below)'}.
- "scope": which digits the formula looks at; it must be one of the scopes listed for the kind.
- "formula": a condition, at most 300 characters, that is TRUE when the digits are allowed. It may be "" if "unique" is true and nothing else is needed.
${isGlobal ? '' : `- "unique": true if digits can't repeat on the object (line and cage only).
- "valued": true if each object carries a number clue N (line and cage; outside clues always have N). The formula can then use N.
- "dflt": the value N takes when the setter leaves the clue empty, or null to not apply the formula to objects with no clue.
`}- "rule": the rule as the solver will read it, one to three sentences${isGlobal ? '' : ', naming the colour or look'}.
${isGlobal ? '' : `- "style": how it is drawn (see below).
`}

Kinds and their scopes:
${kinds}

Names a formula may use, by scope:
${names}

Formula language:
- Integers only, no strings or lists. Digits are 1 to 9 (smaller grids use 1 to the grid size).
- Maths: + - * / (exact division), // (whole division), % (remainder), ** (power), brackets.
- Compare: == != < <= > >=, also chained as in 1 <= d <= 3.
- Logic: and, or, not (or && || !), true, false.
- Binary: ^ (XOR), & (AND), | (OR) on digits written in binary.
- Functions: abs(x), min(x, y, ...), max(x, y, ...), popcount(x) (number of 1 bits), prime(x) (true if x is prime), if(condition, x, y).
- For pair scopes the formula is checked for every pair of cells the scope gives, in that order (for "adjacent", a is the cell nearer the start of the line). For "cell" and "every-cell" it is checked on each cell separately. For "group", "row", "diagonal" and "rows-columns" it is checked once all the cells are filled; for "row" and "diagonal" the digits are in order starting from the clue, and len is the number of cells read.
- Prefer the simplest scope that works: "adjacent"/"pair"/"cell" rules help the solver far more than "group" rules.

${isGlobal ? '' : `Style options, by kind:
${styles}

`}Examples: well-known ${isGlobal ? 'global rules' : 'constraints'} written in this format (each is a description, then its JSON):

${examples.join('\n\n')}`;
  }
  let aiExample = 0;
  // A fresh, closed AI section for the side the builder opened on.
  function resetAI() {
    $('cfAI').open = false; $('cfAI').querySelectorAll('details').forEach(x => x.open = false);
    $('aiDesc').value = ''; $('aiAnswer').value = ''; $('aiMsg').innerHTML = '';
    $('aiDesc').placeholder = AI_PLACEHOLDER[shapes];
    renderAIRef(); refreshAIPrompt();
  }
  const refreshAIPrompt = () => { $('aiPrompt').value = aiPrompt($('aiDesc').value); };
  $('aiDesc').oninput = refreshAIPrompt;
  $('cfAI').ontoggle = () => { if ($('cfAI').open) $('aiDesc').focus({ preventScroll: true }); };
  $('aiExample').onclick = () => { const l = AI_EXAMPLES[shapes]; $('aiDesc').value = l[aiExample++ % l.length]; refreshAIPrompt(); };
  $('aiCopy').onclick = async () => {
    refreshAIPrompt();
    const t = $('aiPrompt');
    try { await navigator.clipboard.writeText(t.value); } catch (e) { t.closest('details').open = true; t.select(); document.execCommand && document.execCommand('copy'); }
    $('aiCopy').textContent = 'Copied ✓'; setTimeout(() => $('aiCopy').textContent = 'Copy prompt', 1500);
  };
  $('aiReview').onclick = () => {
    let res;
    try { res = parseConstraints($('aiAnswer').value); } catch (e) { $('aiMsg').innerHTML = `<span class="bad">${esc(e.message)}</span>`; return; }
    const usable = res.filter(x => x.def);
    if (!usable.length) { $('aiMsg').innerHTML = `<span class="bad">${problemList(res)}</span>`; return; }
    if (res.length > 1) { $('dlgCustom').close(); openLibrary(); importToLibrary($('aiAnswer').value, 'Pasted text'); return; }
    const def = usable[0].def;
    if (!SHAPES[shapes](def.kind)) {
      $('aiMsg').innerHTML = `<span class="bad">The answer is ${shapes === 'global' ? `a ${esc(KIND_LABELS[def.kind].toLowerCase())}, not a global rule: make it with <b>+ New…</b> under <b>Custom</b>`
        : `a global rule: make it with <b>+ Custom rule…</b> under <b>Global rules</b>`}, or ask the AI again.</span>`;
      return;
    }
    if (editing && usesOf(editing) && def.kind !== draft.kind) {
      $('aiMsg').innerHTML = `<span class="bad">The answer is a ${esc(KIND_LABELS[def.kind].toLowerCase())}, but objects on the grid already use this ${esc(KIND_LABELS[draft.kind].toLowerCase())}, so its shape can't change.</span>`;
      return;
    }
    // fill the form; the live check shows any formula error and lets you fix it
    draft = Object.assign(JSON.parse(JSON.stringify(def)), { id: draft.id });
    note = 'Filled in from the AI\'s answer. Check it, then click “' + (editing ? 'Save changes' : 'Add to puzzle') + '”.';
    $('cfAI').open = false; renderBuilder(); $('dlgCustom').scrollTop = 0;
  };

  // ---------- header actions ----------
  function setMode(m) {
    if (st.mode === m) return;
    st.mode = m; st.sel.clear(); st.selItem = null; st.overlay = null; st.logic = null; st.hint = null; st.path = null; st.wrong.clear();
    setPaused(false);
    if (m === 'solve') { timerRun(true); checkSolved(); } else timerRun(false);
    st.showTC = st.tcPref[m]; $('chkTC').checked = st.showTC;
    save(); updatePanels(); buildNumpad(); scheduleTC(); render(); out('');
  }
  $('modeSet').onclick = () => setMode('set');
  $('modeSolve').onclick = () => setMode('solve');
  $('btnUndo').onclick = undo; $('btnRedo').onclick = redo;
  document.querySelectorAll('#entryModes button').forEach(b => { b.onmousedown = e => e.preventDefault(); b.onclick = () => setEntry(b.dataset.m); });
  $('btnDel').onclick = clearCells;
  $('btnPause').onclick = () => setPaused(!st.paused);
  $('btnResume').onclick = () => { setPaused(false); svg.focus({ preventScroll: true }); };
  $('btnRestart').onclick = async () => {
    if (!(await ask('Clear all your digits, marks and colours and restart the timer?'))) return;
    setPaused(false); commit(); st.sol = blankSol(); st.timer = { acc: 0, since: 0, running: false }; st.solved = false; timerRun(true); solveChanged();
  };
  $('inTitle').oninput = e => { P.title = e.target.value; save(); render(); };
  $('inAuthor').oninput = e => { P.author = e.target.value; save(); render(); };
  $('inRules').oninput = e => { P.rules = e.target.value; save(); };
  $('btnAutoRules').onclick = () => { P.rules = SV.autoRules(P); $('inRules').value = P.rules; save(); };

  function loadPuzzle(p, mode) {
    if (st.mode === 'set') commit();
    setPaused(false);
    P = normalize(p); st.sol = blankSol(); st.selItem = null; st.sel.clear();
    st.timer = { acc: 0, since: 0, running: false }; st.solved = false; st.undo.solve = []; st.redo.solve = [];
    puzzleChanged();
    if (mode) { st.mode = mode === 'solve' ? 'set' : 'solve'; setMode(mode); }
    buildNumpad();
  }
  const dlgNew = $('dlgNew');
  $('btnNew').onclick = () => dlgNew.showModal();
  dlgNew.addEventListener('close', () => {
    if (dlgNew.returnValue !== 'ok') return;
    const v = $('newSize').value;
    if (st.mode !== 'set') setMode('set');
    loadPuzzle(v === 'sq' ? SV.newPuzzle(7, true) : SV.newPuzzle(+v), 'set');
  });
  $('examples').onchange = e => {
    const v = e.target.value; e.target.value = '';
    if (!v) return;
    if (st.mode !== 'set') setMode('set');
    loadPuzzle(EXAMPLES[v](), 'set');
  };

  // share links: the puzzle JSON, deflated, base64url, in the URL hash
  const b64u = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  async function encodePuzzle(p) {
    const json = JSON.stringify(p);
    if (window.CompressionStream) {
      try {
        const cs = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'));
        return 'z' + b64u(new Uint8Array(await new Response(cs).arrayBuffer()));
      } catch (e) { /* fall through */ }
    }
    return 'j' + b64u(new TextEncoder().encode(json));
  }
  async function decodePuzzle(s) {
    const bytes = unb64u(s.slice(1));
    if (s[0] === 'z') {
      const ds = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return JSON.parse(await new Response(ds).text());
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  $('btnShare').onclick = async () => {
    const code = await encodePuzzle(P);
    const url = location.href.split('#')[0] + '#p=' + code;
    $('shareUrl').value = url; $('dlgShare').showModal(); $('shareUrl').select();
  };
  $('btnCopy').onclick = async () => {
    const u = $('shareUrl');
    try { await navigator.clipboard.writeText(u.value); $('btnCopy').textContent = 'Copied ✓'; }
    catch (e) { u.select(); document.execCommand && document.execCommand('copy'); $('btnCopy').textContent = 'Copied ✓'; }
    setTimeout(() => $('btnCopy').textContent = 'Copy', 1500);
  };
  // ---------- export: .json file, SudokuPad link, Logic Masters entry ----------
  const exCh = new Channel();
  const ex = { tab: 'json', solKey: '', sol: null, png: null, pngUrl: '', pngSize: 0 };
  const fileBase = () => (P.title || 'puzzle').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'puzzle';
  async function copyFrom(btn, text, field) {
    try { await navigator.clipboard.writeText(text); }
    catch (e) { if (field) { field.select(); document.execCommand && document.execCommand('copy'); } }
    const label = btn.dataset.label || (btn.dataset.label = btn.textContent);
    btn.textContent = 'Copied ✓'; setTimeout(() => { btn.textContent = label; }, 1500);
  }
  $('btnExport').onclick = () => {
    $('exportText').value = JSON.stringify(P);
    ex.png = null;
    const N = n(), opts = ['<option value="">nothing more</option>'];
    const lines = [];
    for (let k = 1; k <= N; k++) lines.push(`<option value="r${k}">row ${k}</option>`);
    for (let k = 1; k <= N; k++) lines.push(`<option value="c${k}">column ${k}</option>`);
    $('lmCodeA').innerHTML = lines.join(''); $('lmCodeB').innerHTML = opts.concat(lines).join('');
    $('lmCodeA').value = 'r' + Math.ceil(N / 2); $('lmCodeB').value = '';
    $('dlgExport').showModal();
    exportTab(ex.tab);
  };
  document.querySelectorAll('#expTabs button').forEach(b => { b.onclick = () => exportTab(b.dataset.t); });
  function exportTab(t) {
    ex.tab = t;
    document.querySelectorAll('#expTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    document.querySelectorAll('#dlgExport [data-pane]').forEach(el => { el.hidden = el.dataset.pane !== t; });
    if (t === 'spad') refreshSpad();
    if (t === 'lmd') { refreshLmdImage(); refreshLmd(); }
    if (t !== 'json') showShort();
  }
  // The solution is worked out once per version of the puzzle: SudokuPad checks it, Logic Masters needs a code from it.
  async function exportSolution() {
    const key = JSON.stringify(P);
    if (ex.solKey === key && ex.sol) return ex.sol;
    ex.solKey = key; ex.sol = null;
    const r = await exCh.run('solve', { timeLimit: 20000 }, null);
    if (r.cancelled) return null;
    const sol = r.error ? { error: r.error } : { solution: r.solution, unique: r.count === 1 && !r.timedOut, count: r.count, timedOut: r.timedOut };
    if (ex.solKey === key) ex.sol = sol;
    return sol;
  }
  const solNote = (s, ok) => !s ? 'Checking the solution…'
    : s.error ? `<span class="bad">Solver error: ${esc(s.error)}</span>`
    : s.unique ? `<span class="ok">✓</span> ${ok}`
    : s.timedOut ? '<span class="bad">The solver timed out, so uniqueness is unknown.</span>'
    : s.count === 0 ? '<span class="bad">The puzzle has no solution.</span>'
    : '<span class="bad">The puzzle has more than one solution.</span>';
  const spadOpts = s => ({ lineW: LINE_W, customWidth: CW, solution: s && s.unique ? s.solution : null });
  const spadUrl = s => EXPORT.sudokuPadUrl(P, spadOpts(s));

  // SudokuPad clears fog in the 3×3 area around a correct digit, and only knows which digits are correct from the solution
  function spadFogNote(s) {
    if (!fogOn()) return '';
    const std = SV.param(P, 'fog', 'orth') && SV.param(P, 'fog', 'diag') && !SV.param(P, 'fog', 'knight');
    return (s && !s.unique ? ' <span class="bad">Fog needs a unique solution, so SudokuPad won\'t clear it.</span>' : '') +
      (std ? '' : ' <span class="bad">SudokuPad always clears the 3×3 area around a correct digit, so its fog clears differently from your setting.</span>');
  }
  async function refreshSpad() {
    $('spUrl').value = spadUrl(null); $('spMsg').innerHTML = solNote(null);
    const s = await exportSolution();
    if (!s || ex.tab !== 'spad') return;
    $('spUrl').value = spadUrl(s);
    $('spMsg').innerHTML = solNote(s, 'Unique solution: SudokuPad will tell solvers when they have solved it.') +
      (s.unique ? '' : ' The link works, but SudokuPad won\'t check the answer.') + spadFogNote(s);
  }
  // A short link is kept with the puzzle along with the fingerprint of the puzzle it was made for:
  // after an edit it would open the old version, so it is flagged and the Logic Masters text uses the long link.
  const shortState = () => !P.spLink ? 'none' : P.spLink.sig === EXPORT.puzzleSig(P) ? 'ok' : 'stale';
  function showShort(msg) {
    const stt = shortState();
    if (document.activeElement !== $('spShort')) $('spShort').value = P.spLink ? P.spLink.url : '';
    $('spShortMsg').innerHTML = msg || (stt === 'ok' ? '<span class="ok">✓</span> Short link for the puzzle as it is now.'
      : stt === 'stale' ? '<span class="bad">You have changed the puzzle since this short link was made, so it opens the old version. Make a new one in SudokuPad and paste it here.</span>' : '');
    $('lmLinkNote').innerHTML = msg || (stt === 'ok' ? '<span class="ok">✓</span> The text links to the short link.'
      : stt === 'stale' ? '<span class="bad">The short link is out of date (the puzzle has changed), so the text uses the long link.</span>'
      : 'The text uses the long link. To use a short one, paste it in the SudokuPad tab.');
  }
  $('spShort').addEventListener('input', () => {
    const v = $('spShort').value.trim();
    if (v && !EXPORT.isSudokuPadUrl(v)) return showShort('<span class="bad">That isn\'t a SudokuPad link: it should start with https://sudokupad.app/</span>');
    if (v) P.spLink = { url: v, sig: EXPORT.puzzleSig(P) }; else delete P.spLink;
    save(); showShort();
  });
  $('spCopy').onclick = () => copyFrom($('spCopy'), $('spUrl').value, $('spUrl'));
  $('spOpen').onclick = () => window.open($('spUrl').value, '_blank', 'noopener');

  async function refreshLmdImage() {
    const size = +$('lmSize').value;
    if (ex.png && ex.pngSize === size) return;
    ex.pngSize = size;
    const blob = await puzzlePng(size);
    if (ex.pngSize !== size) return;
    if (ex.pngUrl) URL.revokeObjectURL(ex.pngUrl);
    ex.png = blob; ex.pngUrl = URL.createObjectURL(blob);
    $('lmImg').src = ex.pngUrl;
    const im = new Image(); im.onload = () => { $('lmImgInfo').textContent = `${im.width} × ${im.height} px, PNG`; }; im.src = ex.pngUrl;
  }
  $('lmSize').onchange = refreshLmdImage;
  $('lmPng').onclick = async () => {
    await refreshLmdImage();
    const a = document.createElement('a');
    a.href = ex.pngUrl; a.download = fileBase() + '.png';
    document.body.appendChild(a); a.click(); a.remove();
  };
  async function refreshLmd() {
    const s = ex.solKey === JSON.stringify(P) ? ex.sol : null;
    $('lmTitle').value = P.title || '';
    const link = shortState() === 'ok' ? P.spLink.url : spadUrl(s);
    $('lmHtml').value = EXPORT.lmdHtml(P, { imageId: $('lmImgId').value, link: $('lmLink').checked ? link : '' });
    $('lmMsg').innerHTML = solNote(s, 'Unique solution.') + (s && !s.unique ? ' Logic Masters expects exactly one solution.' : '') +
      (s && s.timedOut && s.solution ? ' The code below is from the solution it found.' : '');
    const parts = [$('lmCodeA').value, $('lmCodeB').value].filter(Boolean);
    // no code for a puzzle with several solutions: it would only match one of them
    const code = s && s.solution && (s.unique || s.timedOut) ? EXPORT.solutionCode(s.solution, n(), parts) : null;
    $('lmCode').value = code ? code.code : ''; $('lmCodeEn').value = code ? code.en : ''; $('lmCodeDe').value = code ? code.de : '';
    if (!s) { const r = await exportSolution(); if (r && ex.tab === 'lmd') refreshLmd(); }
  }
  for (const id of ['lmImgId', 'lmLink', 'lmCodeA', 'lmCodeB']) $(id).addEventListener(id === 'lmImgId' ? 'input' : 'change', refreshLmd);
  document.querySelectorAll('#dlgExport [data-copy]').forEach(b => { b.onclick = () => copyFrom(b, $(b.dataset.copy).value, $(b.dataset.copy)); });
  $('btnExpCopy').onclick = () => copyFrom($('btnExpCopy'), $('exportText').value, $('exportText'));
  $('btnExpDl').onclick = () => downloadJSON(P, fileBase() + '.acesudoku.json');
  $('fileImport').onchange = async e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try { loadPuzzle(JSON.parse(await file.text()), 'set'); out('Imported ' + esc(file.name) + '.'); }
    catch (err) { out('Could not read that file: ' + esc(err.message)); }
  };
  async function loadFromHash() {
    const m = /#p=([\w-]+)/.exec(location.hash);
    if (!m) return false;
    try { loadPuzzle(await decodePuzzle(m[1]), 'solve'); return true; }
    catch (e) { out('That share link looks damaged.'); return false; }
  }
  window.addEventListener('hashchange', loadFromHash);

  // ---------- examples ----------
  const cellsOf = (s, N) => s.trim().split(/\s+/).map(t => { const m = /r(\d+)c(\d+)/.exec(t); return (m[1] - 1) * N + (m[2] - 1); });
  const EXAMPLES = {
    hh() {
      const p = SV.newPuzzle(9);
      p.title = 'Xor hammer'; p.author = 'merk';
      ['r4c4 r4c5 r4c6 r5c6 r5c5 r5c4 r6c4 r6c5 r6c6', 'r7c3 r6c3 r7c4 r7c5 r8c4 r8c5 r8c6', 'r4c3 r3c4 r2c5 r2c4 r1c5',
        'r2c8 r3c8 r2c9 r3c9 r4c8 r5c7', 'r1c8 r1c7 r2c7 r3c6 r4c7', 'r8c3 r8c2 r9c2 r8c1 r7c2 r6c2 r5c2', 'r5c1 r4c2 r3c2 r2c3 r3c3', 'r9c7 r9c8 r8c8 r7c9 r6c9']
        .forEach(s => p.items.push({ type: 'hamming', cells: cellsOf(s, 9) }));
      ['r5c5 r6c3 r6c4 r6c5', 'r4c6 r5c6 r5c7 r6c6', 'r7c4 r8c4 r8c5 r9c4', 'r7c7 r8c7 r8c8 r9c7']
        .forEach(s => p.items.push({ type: 'xor', cells: cellsOf(s, 9).sort((a, b) => a - b), value: null }));
      p.givens[0] = 4;
      return p;
    },
    killer() {
      const p = SV.newPuzzle(9);
      p.title = 'Killer + thermo demo (not unique: try setting it!)';
      p.items.push({ type: 'killer', cells: cellsOf('r1c1 r1c2 r2c1', 9), value: 7 });
      p.items.push({ type: 'killer', cells: cellsOf('r5c5 r5c6 r6c5 r6c6', 9), value: 30 });
      p.items.push({ type: 'thermo', cells: cellsOf('r9c1 r8c2 r7c3 r6c4 r5c4', 9) });
      p.items.push({ type: 'gwhisper', cells: cellsOf('r1c9 r2c8 r3c9 r4c8 r5c9', 9) });
      p.items.push({ type: 'renban', cells: cellsOf('r9c6 r9c7 r9c8 r9c9', 9) });
      p.items.push({ type: 'kropkiB', cells: cellsOf('r3c3 r3c4', 9) });
      p.items.push({ type: 'xvX', cells: cellsOf('r7c7 r8c7', 9) });
      p.items.push({ type: 'arrow', cells: cellsOf('r2c5 r3c6 r4c6', 9) });
      return p;
    },
    squish() {
      const p = SV.newPuzzle(7, true);
      p.title = 'Squishdoku sandbox';
      p.items.push({ type: 'hamming', cells: cellsOf('r1c1 r2c2 r3c3 r4c4', 7) });
      p.items.push({ type: 'xor', cells: cellsOf('r6c6 r6c7 r7c6 r7c7', 7), value: null });
      return p;
    }
  };

  // ---------- boot ----------
  buildTools(); buildGlobals(); buildNumpad();
  (async () => {
    if (!(await loadFromHash())) {
      try {
        const saved = JSON.parse(localStorage.getItem(STORE) || localStorage.getItem(OLD_STORE) || 'null');
        if (saved && saved.P) {
          P = normalize(saved.P);
          if (saved.sol && saved.sol.values && saved.sol.values.length === NC()) st.sol = fixSol(saved.sol); else st.sol = blankSol();
          if (saved.tool && tdef(saved.tool)) st.tool = saved.tool;
          buildTools();
          if (saved.mode === 'solve') { st.mode = 'set'; setMode('solve'); }
        }
      } catch (e) { /* ignore */ }
    }
    puzzleChanged(); updatePanels(); buildNumpad();
  })();
})();
