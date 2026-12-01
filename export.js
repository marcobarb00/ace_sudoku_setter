/* Ace Sudoku Setter — exports: SudokuPad links (SCL format) and the text parts of a Logic Masters entry.
   The image for Logic Masters is drawn in app.js, from the same code that draws the grid. */
const EXPORT = (() => {
  'use strict';
  const T = SV.TYPES;
  const CELL = 64;   // SudokuPad sizes lines, borders and fonts in pixels of a 64-pixel cell, as this app does

  // ---------- compression ----------
  // LZ compression to base64, compatible with lz-string's compressToBase64 (what SudokuPad links use).
  const KEY = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function lzBase64(input) {
    const dict = new Map(), fresh = new Set(), out = [];
    let w = '', enlargeIn = 2, dictSize = 3, numBits = 2, val = 0, pos = 0;
    const write = (value, bits) => {
      for (let i = 0; i < bits; i++) {
        val = (val << 1) | (value & 1); value >>= 1;
        if (pos === 5) { out.push(KEY[val]); val = 0; pos = 0; } else pos++;
      }
    };
    const grow = () => { if (--enlargeIn === 0) { enlargeIn = 2 ** numBits; numBits++; } };
    const emit = () => {
      if (fresh.has(w)) {
        const code = w.charCodeAt(0);
        if (code < 256) { write(0, numBits); write(code, 8); } else { write(1, numBits); write(code, 16); }
        grow(); fresh.delete(w);
      } else write(dict.get(w), numBits);
      grow();
    };
    for (let i = 0; i < input.length; i++) {
      const c = input.charAt(i);
      if (!dict.has(c)) { dict.set(c, dictSize++); fresh.add(c); }
      const wc = w + c;
      if (dict.has(wc)) w = wc;
      else { emit(); dict.set(wc, dictSize++); w = c; }
    }
    if (w !== '') emit();
    write(2, numBits);
    for (;;) { val <<= 1; if (pos === 5) { out.push(KEY[val]); break; } pos++; }
    const s = out.join('');
    return s + '==='.slice(0, (4 - s.length % 4) % 4);
  }

  // ---------- SudokuPad (SCL) ----------
  // SCL places everything in cell units as [row, col]; the centre of r1c1 is [0.5, 0.5].
  // Under- and overlays with an opaque colour are drawn half transparent by SudokuPad, so colours carry an alpha byte.
  const hexA = (col, a = 1) => {
    let h = String(col).replace('#', '');
    if (h.length === 3) h = h.replace(/./g, ch => ch + ch);
    return '#' + h.slice(0, 6) + Math.round(a * 255).toString(16).padStart(2, '0');
  };
  const r3 = v => Math.round(v * 1000) / 1000;
  const pt = (r, c) => [r3(r), r3(c)];

  function toSCL(P, opts = {}) {
    const N = P.size, lineW = opts.lineW || {}, CW = opts.customWidth || { thin: .1, medium: .22, thick: .3 };
    const rc = i => [Math.floor(i / N), i % N];
    const ctr = i => { const [r, c] = rc(i); return pt(r + .5, c + .5); };
    const out = { cellSize: 50, cells: [], regions: [], cages: [], lines: [], arrows: [], underlays: [], overlays: [] };
    const meta = (k, v) => { if (v) out.cages.push({ value: k + ': ' + v }); };

    // givens
    for (let r = 0; r < N; r++) out.cells.push(Array.from({ length: N }, (_, c) => P.givens[r * N + c] ? { value: P.givens[r * N + c] } : {}));
    // regions (Squishdoku: its nine overlapping boxes, each outlined)
    if (P.squish) {
      for (const box of SV.squishBoxes()) out.regions.push(box.map(rc));
      for (let i = 0; i < N * N; i++) {
        const [r, c] = rc(i), k = (r === 2 || r === 4 ? 1 : 0) + (c === 2 || c === 4 ? 1 : 0);
        if (k) out.underlays.push({ center: ctr(i), width: 1, height: 1, backgroundColor: hexA('#efe9dc', k === 2 ? 1 : .6) });
      }
    } else {
      const groups = new Map();
      P.regions.forEach((g, i) => { if (g >= 0) { if (!groups.has(g)) groups.set(g, []); groups.get(g).push(rc(i)); } });
      out.regions = [...groups.values()];
      // no regions painted (5×5, 7×7): one region of the whole grid still gives it a bold outer border
      if (!out.regions.length) out.regions.push(Array.from({ length: N * N }, (_, i) => rc(i)));
    }

    // metadata: title, author, one entry per rules paragraph, and the solution (SudokuPad then checks it)
    meta('title', P.title);
    meta('author', P.author);
    const rules = (P.rules && P.rules.trim()) || SV.autoRules(P);
    for (const para of rules.split(/\n+/).map(s => s.trim()).filter(Boolean)) meta('rules', para);
    if (opts.solution) meta('solution', opts.solution.join(''));

    // global rules: diagonals are drawn; the others are in the rules text
    const G = N;
    if (P.global.diag1) out.lines.push({ wayPoints: [pt(0, 0), pt(G, G)], color: hexA('#5a8fd6', .55), thickness: 2 });
    if (P.global.diag2) out.lines.push({ wayPoints: [pt(G, 0), pt(0, G)], color: hexA('#5a8fd6', .55), thickness: 2 });
    const glob = [['antiknight', 'antiknight'], ['antiking', 'antiking'], ['nonconsec', 'nonconsecutive']].filter(([k]) => P.global[k]).map(g => g[1]);
    if (glob.length) out.global = glob;

    // ---- drawing helpers ----
    const line = (wayPoints, color, thickness, extra) => out.lines.push(Object.assign({ wayPoints, color, thickness: r3(thickness) }, extra));
    const disc = (where, center, d, fill, border, bw, extra) => where.push(Object.assign({ center, width: d, height: d, rounded: true, backgroundColor: fill },
      border ? { borderColor: border, borderSize: bw } : {}, extra));
    const square = (where, center, s, fill, border, bw, extra) => where.push(Object.assign({ center, width: s, height: s, rounded: false, backgroundColor: fill },
      border ? { borderColor: border, borderSize: bw } : {}, extra));
    // SudokuPad adds 4 to an overlay's font size
    const text = (center, s, px, color, extra) => out.overlays.push(Object.assign({ center, width: .3, height: .3, backgroundColor: 'none', text: String(s), fontSize: Math.round(px) - 4, color: color || '#1a1a1a' }, extra));
    // a clue in the top-left corner of a cell, as on killer cages
    const label = (cell, s, color) => out.cages.push(Object.assign({ cells: [rc(cell)], value: String(s), style: 'hidden' }, color ? { fontC: color } : {}));
    const fillCells = (cells, col, a) => { for (const c of cells) square(out.underlays, ctr(c), 1, hexA(col, a)); };
    const has = v => v != null && v !== '';

    // a cage outline as line segments, inset by m (cells), traced like the grid's own drawing
    function outline(cells, m) {
      const set = new Set(cells), segs = [];
      const in_ = (r, c) => r >= 0 && c >= 0 && r < N && c < N && set.has(r * N + c);
      for (const i of cells) {
        const [r, c] = rc(i), hs = (dr, dc) => in_(r + dr, c + dc), x0 = c, y0 = r, x1 = c + 1, y1 = r + 1;
        if (!hs(-1, 0)) segs.push([pt(y0 + m, !hs(0, -1) ? x0 + m : hs(-1, -1) ? x0 - m : x0), pt(y0 + m, !hs(0, 1) ? x1 - m : hs(-1, 1) ? x1 + m : x1)]);
        if (!hs(1, 0)) segs.push([pt(y1 - m, !hs(0, -1) ? x0 + m : hs(1, -1) ? x0 - m : x0), pt(y1 - m, !hs(0, 1) ? x1 - m : hs(1, 1) ? x1 + m : x1)]);
        if (!hs(0, -1)) segs.push([pt(!hs(-1, 0) ? y0 + m : hs(-1, -1) ? y0 - m : y0, x0 + m), pt(!hs(1, 0) ? y1 - m : hs(1, -1) ? y1 + m : y1, x0 + m)]);
        if (!hs(0, 1)) segs.push([pt(!hs(-1, 0) ? y0 + m : hs(-1, 1) ? y0 - m : y0, x1 - m), pt(!hs(1, 0) ? y1 - m : hs(1, 1) ? y1 + m : y1, x1 - m)]);
      }
      return segs;
    }
    const arrowFrom = (from, toward, R) => {
      const L = Math.hypot(toward[0] - from[0], toward[1] - from[1]);
      return pt(from[0] + (toward[0] - from[0]) / L * R, from[1] + (toward[1] - from[1]) / L * R);
    };

    // ---- items ----
    const cname = i => { const [r, c] = rc(i); return `r${r + 1}c${c + 1}`; };
    const SYM_R = { small: .2, medium: .3, large: .4 }, TEXT_FS = { small: .24, medium: .36, large: .52 };
    for (const it of P.items) {
      const t = T[it.type]; if (!t || t.fog) continue;
      const k = t.kind, cu = t.custom ? t.def.style : it.type === 'cosline' || it.type === 'coscage' ? Object.assign({ prefix: '' }, it.style) : null;
      if (k === 'line') {
        const pts = it.cells.map(ctr);
        if (it.type === 'doublearrow') {
          const R = .38;
          if (pts.length > 1) line([arrowFrom(pts[0], pts[1], R)].concat(pts.slice(1, -1), [arrowFrom(pts[pts.length - 1], pts[pts.length - 2], R)]), t.color, 3);
          for (const p of pts.length > 1 ? [pts[0], pts[pts.length - 1]] : [pts[0]]) disc(out.overlays, p, .76, hexA('#ffffff', .6), t.color, 3);
          continue;
        }
        if (cu) {
          const w = CW[cu.width] * CELL;
          if (cu.ends === 'bulb') disc(out.underlays, pts[0], .72, hexA(cu.color));
          line(pts, hexA(cu.color, .9), w);
          if (cu.pattern === 'dashed') line(pts, '#ffffffff', Math.min(.045 * CELL, w * .3), { 'stroke-dasharray': `${r3(.1 * CELL)} ${r3(.075 * CELL)}`, 'stroke-linecap': 'butt' });
          if (cu.pattern === 'dotted') line(pts, '#ffffffff', Math.min(.07 * CELL, w * .45), { 'stroke-dasharray': `0 ${r3(.16 * CELL)}` });
          if (cu.ends === 'circles') for (const p of [pts[0], pts[pts.length - 1]]) disc(out.overlays, p, .76, '#ffffffff', cu.color, 3);
          if (cu.ends === 'arrow' && pts.length > 1) out.arrows.push({ wayPoints: pts.slice(-2), color: cu.color, thickness: Math.max(3, w * .6), headLength: Math.max(.24, w / CELL * 1.6) });
          if (has(it.value)) label(Math.min(...it.cells), it.value);
          continue;
        }
        const col = t.color, w = (lineW[it.type] || .2) * CELL;
        if (it.type === 'arrow') {
          disc(out.overlays, pts[0], .76, hexA('#ffffff', .6), col, 3);
          if (pts.length > 1) out.arrows.push({ wayPoints: [arrowFrom(pts[0], pts[1], .38)].concat(pts.slice(1)), color: col, thickness: 3, headLength: .3 });
          continue;
        }
        if (it.type === 'thermo' || it.type === 'slowthermo') disc(out.underlays, pts[0], .72, hexA(col));
        line(pts, hexA(col, it.type === 'renban' ? .72 : .9), w);
        if (it.type === 'slowthermo') line(pts, '#ffffffff', .07 * CELL, { 'stroke-dasharray': `0 ${r3(.16 * CELL)}` });
        if (it.type === 'between') for (const p of [pts[0], pts[pts.length - 1]]) disc(out.overlays, p, .76, '#ffffffff', col, 3);
        if (it.type === 'lockout') for (const p of [pts[0], pts[pts.length - 1]]) square(out.overlays, p, .566, '#ffffffff', col, 3, { angle: 45 });
      } else if (k === 'cage') {
        if (it.type === 'clone') {
          const parts = [it.cells].concat(SV.cloneCopies(it, N).map(cp => cp.filter(c => c !== null)));
          parts.forEach((cells, j) => {
            fillCells(cells, t.color, j ? .22 : .32);
            for (const sg of outline(cells, .05)) line(sg, t.color, 2, Object.assign({ 'stroke-linecap': 'square' }, j ? { 'stroke-dasharray': '6 3' } : {}));
          });
        } else if (it.type === 'lookandsay') {
          out.cages.push(Object.assign({ cells: it.cells.map(rc), outlineC: t.color, fontC: t.color }, (it.values || []).length ? { value: it.values.join('') } : {}));
        } else if (cu) {
          if (cu.fill !== 'none') fillCells(it.cells, cu.color, cu.fill === 'strong' ? .35 : .17);
          const cage = { cells: it.cells.map(rc), style: cu.border === 'dashed' ? 'killer' : 'hidden', outlineC: cu.color };
          if (t.def && t.def.unique) cage.unique = true;
          const v = it.type === 'coscage' ? it.text : it.value;
          if (has(v)) { cage.value = cu.prefix + v; cage.fontC = it.type === 'coscage' ? cu.color : '#1a1a1a'; }
          if (cu.border === 'solid') for (const s of outline(it.cells, .07)) line(s, cu.color, 1.4, { 'stroke-linecap': 'square' });
          out.cages.push(cage);
        } else if (it.type === 'extraregion') {
          fillCells(it.cells, '#8fb4ff', .3);
          out.cages.push({ cells: it.cells.map(rc), unique: true, style: 'hidden' });
        } else {
          const cage = { cells: it.cells.map(rc), unique: true };
          if (has(it.value)) { cage.value = String(it.value); if (Number.isInteger(+it.value)) cage.sum = +it.value; }
          out.cages.push(cage);
        }
      } else if (k === 'edge') {
        const [a, b] = it.cells.map(ctr), m = pt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        if (cu) {
          if (cu.shape === 'dot') disc(out.overlays, m, .24, hexA(cu.color));
          else if (cu.shape === 'ring') disc(out.overlays, m, .24, '#ffffffff', cu.color, 1.8);
          else if (cu.shape === 'square') square(out.overlays, m, .24, '#ffffffff', cu.color, 1.8);
          else square(out.overlays, m, .3, '#ffffffff', null, 0, { text: cu.letter || '?', fontSize: Math.round(.34 * CELL) - 4, color: cu.color, 'font-weight': 600 });
        } else if (it.type === 'kropkiW') disc(out.overlays, m, .24, '#ffffffff', '#222222', 1.8);
        else if (it.type === 'kropkiB') disc(out.overlays, m, .24, '#222222ff');
        else square(out.overlays, m, .3, '#ffffffff', null, 0, { text: it.type === 'xvX' ? 'X' : 'V', fontSize: Math.round(.34 * CELL) - 4, color: '#1a1a1a', 'font-weight': 600 });
      } else if (k === 'vertex') {
        const vals = it.values || [];
        const txt = vals.length <= 2 ? vals.join(' ') : vals.slice(0, 2).join(' ') + '\n' + vals.slice(2).join(' ');
        disc(out.overlays, pt(it.v[0], it.v[1]), .5, '#ffffffff', '#222222', 1.5, { text: txt, fontSize: vals.length > 2 ? 9 : 10, color: '#1a1a1a' });
      } else if (k === 'outside') {
        const [r, c] = it.o, center = pt(r + .5, c + .5), v = has(it.value) ? String(it.value) : '?';
        const col = cu ? cu.color : '#1a1a1a', fs = (v.length > 2 ? .28 : .36) * CELL;
        if (it.type === 'littlekiller' || (cu && t.def.scope === 'diagonal')) {
          const [dr, dc] = it.d;
          out.arrows.push({ wayPoints: [pt(r + .5 + dr * .12, c + .5 + dc * .12), pt(r + .5 + dr * .42, c + .5 + dc * .42)], color: col, thickness: 2, headLength: .15 });
          text(pt(r + .5 - dr * .14, c + .5 - dc * .14), v, .32 * CELL, col);
          continue;
        }
        const frame = cu ? cu.frame : it.type === 'skyscraper' || it.type === 'numroom' ? 'square' : it.type === 'xsum' ? 'circle' : 'none';
        if (frame === 'square') square(out.overlays, center, .52, 'none', col, 1.5);
        if (frame === 'circle') disc(out.overlays, center, .56, 'none', col, 1.5);
        text(center, v, fs, col);
      } else {   // cell marks
        const c0 = it.cells[0], center = ctr(c0), [r, c] = rc(c0);
        if (cu) {
          if (cu.shape === 'circle') disc(out.underlays, center, .72, hexA(cu.color, .45));
          else if (cu.shape === 'square') square(out.underlays, center, .72, hexA(cu.color, .45));
          else if (cu.shape === 'diamond') square(out.underlays, center, .566, hexA(cu.color, .45), null, 0, { angle: 45 });
          else square(out.underlays, center, 1, hexA(cu.color, .28));
        } else if (it.type === 'odd') disc(out.underlays, center, .72, '#d2d2d2ff');
        else if (it.type === 'even') square(out.underlays, center, .72, '#d2d2d2ff');
        else if (it.type === 'circle') disc(out.underlays, center, .8, '#ffffff00', '#4a4a4a', 2.2);
        else if (it.type === 'rowindex' || it.type === 'colindex') {
          const col = it.type === 'rowindex' ? '#5a8fd6' : '#d65a5a', v = it.type === 'rowindex';
          square(out.underlays, center, 1, hexA(col, .2));
          line(v ? [pt(r + .14, c + .5), pt(r + .86, c + .5)] : [pt(r + .5, c + .14), pt(r + .5, c + .86)], hexA(col, .55), 2);
        } else if (it.type === 'cosbg') square(out.underlays, center, 1, hexA(it.style.color, .55));
        else if (it.type === 'costext') { if (it.text) text(center, it.text, TEXT_FS[it.style.size] * CELL * (it.text.length > 3 ? 3 / it.text.length : 1), it.style.color); }
        else if (it.type === 'cossymbol') {
          const cs = it.style, R = SYM_R[cs.size], solid = cs.fill === 'solid', fill = solid ? hexA(cs.color, .75) : '#ffffff00', bd = solid ? null : cs.color;
          if (cs.shape === 'circle') disc(out.underlays, center, 2 * R, fill, bd, 2.5);
          else if (cs.shape === 'dot') disc(out.underlays, center, .7 * R, fill, bd, 2.5);
          else if (cs.shape === 'square') square(out.underlays, center, 1.76 * R, fill, bd, 2.5);
          else if (cs.shape === 'diamond') square(out.underlays, center, 1.414 * R, fill, bd, 2.5, { angle: 45 });
          else {   // no such shapes in SudokuPad: a character instead
            const ch = { triangle: solid ? '▲' : '△', star: solid ? '★' : '☆', cross: '✕' }[cs.shape];
            text(center, ch, 2.2 * R * CELL, cs.color);
          }
        } else if (it.type === 'min' || it.type === 'max') {
          const col = it.type === 'min' ? '#7fb0ff' : '#ff8a8a', o = it.type === 'min' ? 1 : -1, kk = .1;
          square(out.underlays, center, 1, hexA(col, .25));
          // a small chevron on each side: pointing in for minimum, out for maximum
          const chev = (py, px, dy, dx) => line([pt(py - dx * kk, px - dy * kk), pt(py + dy * kk * o, px + dx * kk * o), pt(py + dx * kk, px + dy * kk)], col, 2);
          chev(r + .12, c + .5, 1, 0); chev(r + .88, c + .5, -1, 0); chev(r + .5, c + .12, 0, 1); chev(r + .5, c + .88, 0, -1);
        }
      }
    }
    // fog: lights, and triggers that clear their own area when the trigger cell gets its correct digit
    if (P.items.some(it => T[it.type] && T[it.type].fog)) {
      out.foglight = P.items.filter(it => it.type === 'foglight').map(it => rc(it.cells[0]));
      const trig = P.items.filter(it => it.type === 'fogtrigger').map(it => ({ trigger: { type: 'cellvalue', cell: cname(it.cells[0]) }, effect: { type: 'foglight', cells: it.cells.map(cname).join('') } }));
      if (trig.length) out.triggereffect = trig;
    }
    for (const key of ['lines', 'arrows', 'underlays', 'overlays']) if (!out[key].length) delete out[key];
    return out;
  }
  // the puzzle id SudokuPad uses ('scl' + compressed puzzle), and the link that opens it
  const sudokuPadId = (P, opts) => 'scl' + lzBase64(JSON.stringify(toSCL(P, opts)));
  const sudokuPadUrl = (P, opts) => 'https://sudokupad.app/?puzzleid=' + encodeURIComponent(sudokuPadId(P, opts));

  // A short link (sudokupad.app/abc123), made in SudokuPad and pasted into the export dialog
  const isSudokuPadUrl = s => /^https?:\/\/(www\.)?sudokupad\.app\/[^\s<>"']+$/.test(String(s || '').trim()) && String(s).length <= 300;
  // A fingerprint of the puzzle, to tell whether a short link was made for the puzzle as it is now.
  function puzzleSig(P) {
    const str = JSON.stringify(Object.assign({}, P, { spLink: undefined }));
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
  }

  // ---------- Logic Masters ----------
  const escHtml = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  // The puzzle text, in the HTML the portal expects: paragraphs, the uploaded image as <img:ID>, and a link to solve online.
  function lmdHtml(P, { imageId, link }) {
    const rules = (P.rules && P.rules.trim()) || SV.autoRules(P);
    const lines = rules.split(/\n+/).map(s => s.trim()).filter(Boolean).map(s => '<p>' + escHtml(s));
    lines.push('<div style="clear:both;text-align:center">', `<img:${(imageId || '').trim() || 'xxxxxx'}>`, '</div>');
    if (link) lines.push(`<p>Solve online: <a href="${escHtml(link)}">SudokuPad</a>`);
    return lines.join('\n');
  }
  // A solution code made of rows and columns of the solution, read left to right / top to bottom.
  // parts: e.g. ['r5', 'c3'].
  function solutionCode(solution, N, parts) {
    const code = [], en = [], de = [];
    for (const p of parts) {
      const k = +p.slice(1) - 1;
      if (p[0] === 'r') { for (let c = 0; c < N; c++) code.push(solution[k * N + c]); en.push(`row ${k + 1} (left to right)`); de.push(`Zeile ${k + 1} (von links nach rechts)`); }
      else { for (let r = 0; r < N; r++) code.push(solution[r * N + k]); en.push(`column ${k + 1} (top to bottom)`); de.push(`Spalte ${k + 1} (von oben nach unten)`); }
    }
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    return { code: code.join(''), en: cap(en.join(', then ')) + '.', de: cap(de.join(', dann ')) + '.' };
  }

  return { lzBase64, toSCL, sudokuPadId, sudokuPadUrl, isSudokuPadUrl, puzzleSig, lmdHtml, solutionCode };
})();
