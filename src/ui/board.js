// The board: the puzzle's drawing (render/puzzle-svg.js) plus what the page shows over it: selection,
// digits, pencil marks, colours, the pen, true candidates, hints, fog and drag previews. And the status line.
import { app, n, NC, geo, digitAt, getModel } from './state.js';
import { $ } from './dom.js';
import { S, MG, f } from '../render/geometry.js';
import { puzzleSvg } from '../render/puzzle-svg.js';
import { highlightSvg } from '../constraints/kinds.js';
import { litCells } from '../constraints/cosmetics.js';
import { gridTypeOf, newItem, isFogged } from '../core/puzzle.js';
import { findConflicts } from '../solver/basic.js';
import { DIG, POP } from '../core/bits.js';
import { fogCh } from './solver-client.js';
import { COLORS, PEN } from './entry.js';
import { elapsed, fmtTime } from './timer.js';

let raf = 0;
export function render() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); }

// ---------- fog of war ----------
export const fogOn = () => isFogged(app.P, app.reg);
// Whether an entered digit is correct needs the solution, worked out once per puzzle.
function needFogSolution() {
  const { P, st } = app, key = JSON.stringify([P.size, P.givens, P.regions, P.items, P.global, P.params, P.custom]);
  if (st.fog.key === key) return;
  st.fog = { key, sol: null, busy: true, failed: false };
  fogCh.run('solve', { timeLimit: 20000 }, null).then(r => {
    if (r.cancelled || app.st.fog.key !== key) return;
    const ok = !r.error && r.count === 1 && !r.timedOut;
    app.st.fog = { key, sol: ok ? r.solution : null, busy: false, failed: !ok };
    render();
  });
}
function fogSvg(g, lit, preview) {
  let s = '';
  for (let i = 0; i < NC(); i++) if (!lit[i]) {
    const [x, y] = g.tl(i);
    s += preview ? `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="#8f9aa8" fill-opacity=".28"/>`
      : `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="#c5ccd5" stroke="#aab2bd" stroke-width="1"/>`;
  }
  return s;
}

// a cell's colours: one fills the cell, several split it into equal wedges, the first cut along the anti-diagonal
function colorSvg(g, i, mask) {
  const cols = DIG[mask], [x, y] = g.tl(i);
  if (cols.length === 1) return `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="${COLORS[cols[0]]}" fill-opacity=".85"/>`;
  const cx = x + S / 2, cy = y + S / 2, R = S, step = 2 * Math.PI / cols.length;
  let s = `<clipPath id="cc${i}"><rect x="${x}" y="${y}" width="${S}" height="${S}"/></clipPath><g clip-path="url(#cc${i})" fill-opacity=".85">`;
  cols.forEach((k, j) => {
    const a0 = -Math.PI / 4 + j * step, a1 = a0 + step;
    s += `<path d="M${cx} ${cy}L${f(cx + R * Math.cos(a0))} ${f(cy + R * Math.sin(a0))}A${R} ${R} 0 0 1 ${f(cx + R * Math.cos(a1))} ${f(cy + R * Math.sin(a1))}Z" fill="${COLORS[k]}"/>`;
  });
  return s + '</g>';
}
function penSvg(g) {
  const pen = app.st.sol.pen, w = f(.07 * S), vxy = v => [MG + (v % (n() + 1)) * S, MG + Math.floor(v / (n() + 1)) * S];
  let s = '';
  for (const [k, col] of Object.entries(pen.c)) { const [a, b] = k.split(',').map(Number), [x1, y1] = g.ctr(a), [x2, y2] = g.ctr(b); s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${PEN[col]}"/>`; }
  for (const [k, col] of Object.entries(pen.e)) { const [a, b] = k.split(',').map(Number), [x1, y1] = vxy(a), [x2, y2] = vxy(b); s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${PEN[col]}"/>`; }
  return s ? `<g stroke-width="${w}" stroke-linecap="round" opacity=".9">${s}</g>` : '';
}

// the digit in the selected cells, if they hold just one kind (0 otherwise)
export function sameDigit() {
  let d = 0;
  for (const i of app.st.sel) { const v = digitAt(i); if (!v) continue; if (d && v !== d) return 0; d = v; }
  return d;
}

const cellRect = (g, i, fill, op) => { const [x, y] = g.tl(i); return `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="${fill}" fill-opacity="${op}"/>`; };

export function draw() {
  const { P, st, reg } = app, svg = $('grid'), g = geo(), N = n(), NN = NC(), W = (N + 2) * S;
  svg.setAttribute('viewBox', `0 0 ${W} ${W}`);
  const o = [];
  const solving = st.mode === 'solve', tool = reg.get(st.tool);
  o.push(`<rect x="${MG}" y="${MG}" width="${N * S}" height="${N * S}" fill="#fff"/>`);
  o.push(gridTypeOf(P).shadeSvg(P, g));
  // solver colours
  if (solving) for (let i = 0; i < NN; i++) if (st.sol.color[i]) o.push(colorSvg(g, i, st.sol.color[i]));
  // check marks
  for (const i of st.wrong) o.push(cellRect(g, i, '#ff4d4d', '.22'));
  // true-candidate dead cells
  const tc = st.showTC && st.tc && !st.tc.error ? st.tc : null;
  if (tc && !tc.timedOut) for (let i = 0; i < NN; i++) if (!tc.found[i]) o.push(cellRect(g, i, '#ff3b3b', '.16'));
  // hint / solve-path step: the cells it is about
  const hs = st.hint && st.hint.step, hl2 = hs && st.hint.level >= 2;
  if (hs) for (const i of hs.area) o.push(cellRect(g, i, '#4f9cf0', '.18'));
  const hPlace = new Map(hl2 ? hs.place : []), hElim = new Map(hl2 ? hs.elim : []);
  // every cell holding the selected digit
  const same = sameDigit();
  if (same) for (let i = 0; i < NN; i++) if (digitAt(i) === same && !st.sel.has(i)) o.push(cellRect(g, i, '#5aa0ff', '.28'));
  // selection
  for (const i of st.sel) o.push(cellRect(g, i, '#ffc83d', '.45'));
  o.push(puzzleSvg(P, reg, g, { showFog: !solving }));
  // fog: over the puzzle while solving; a light preview of where it starts while setting with a fog tool
  const fogLit = solving && fogOn() ? (needFogSolution(), litCells(P, st.sol.values, st.fog.sol)) : null;
  if (fogLit) o.push(fogSvg(g, fogLit, false));
  else if (!solving && fogOn() && tool && tool.fog) o.push(fogSvg(g, litCells(P, null, st.fog.sol), true));
  // drag previews
  if (st.drag && st.drag.type === 'line' && st.drag.path.length > 1) o.push(`<g opacity=".7">${tool.draw(newItem(reg, st.tool, { cells: st.drag.path }, { cosStyle: t => st.cosStyle[t] }), g)}</g>`);
  if (st.drag && st.drag.type === 'cage') o.push(`<path d="${g.cagePath(st.drag.cells.filter(i => !st.drag.taken.has(i)), .07 * S)}" fill="none" stroke="#ff7a00" stroke-width="2" stroke-dasharray="5 3"/>`);
  // region numbers while painting regions
  if (st.mode === 'set' && st.tool === 'region' && gridTypeOf(P).canPaintRegions) for (let i = 0; i < NN; i++) if (P.regions[i] >= 0) { const [x, y] = g.tl(i); o.push(`<text x="${x + S - 5}" y="${y + 13}" font-size="11" text-anchor="end" fill="#b0a58f">${P.regions[i] + 1}</text>`); }
  // digits
  const vals = new Array(NN);
  for (let i = 0; i < NN; i++) vals[i] = digitAt(i);
  const bad = st.showConf ? findConflicts(getModel(), vals) : new Set();
  const lg = st.logic;
  for (let i = 0; i < NN; i++) {
    const [x, y] = g.tl(i), [cx, cy] = g.ctr(i), v = vals[i];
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
      for (const dg of DIG[st.hint.cand[i]]) {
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
      if (POP[mask] === 1 && !(tc && tc.timedOut && !lg)) o.push(`<text x="${cx}" y="${cy + .15 * S}" font-size="${.4 * S}" text-anchor="middle" class="${cls}${DIG[mask][0] === same ? ' hl' : ''}">${DIG[mask][0]}</text>`);
      else for (const dg of DIG[mask]) {
        const k = dg - 1, px = x + S * (.2 + .3 * (k % 3)), py = y + S * (.27 + .3 * Math.floor(k / 3));
        o.push(`<text x="${px}" y="${py}" font-size="${.2 * S}" text-anchor="middle" class="${cls}${dg === same ? ' hl' : ''}">${dg}</text>`);
      }
      if (lg || !solving) continue;
    }
    if (!solving) continue;
    if (tc) continue;
    const cn = DIG[st.sol.corner[i]];
    const CP = [[.18, .25], [.82, .25], [.18, .88], [.82, .88], [.5, .25], [.5, .88], [.18, .57], [.82, .57], [.5, .57]];
    cn.forEach((dg, k) => { const [px, py] = CP[k]; o.push(`<text x="${x + px * S}" y="${y + py * S}" font-size="${.21 * S}" text-anchor="middle" class="pm${dg === same ? ' hl' : ''}">${dg}</text>`); });
    const ce = DIG[st.sol.center[i]];
    if (ce.length) {
      const fs = ce.length <= 4 ? .26 : ce.length <= 6 ? .2 : .16;
      const txt = ce.map(dg => dg === same ? `<tspan class="hl">${dg}</tspan>` : dg).join('');
      o.push(`<text x="${cx}" y="${cy + fs * S * .36}" font-size="${fs * S}" text-anchor="middle" class="pm">${txt}</text>`);
    }
  }
  if (solving) o.push(penSvg(g));
  if (st.selItem && st.mode === 'set') o.push(highlightSvg(reg.get(st.selItem.type), st.selItem, g));
  $('btnHint').textContent = st.hint && solving && !st.hint.broken ? (st.hint.level === 1 ? 'Show step' : 'Apply step') : 'Hint';
  svg.innerHTML = o.join('');
  renderStatus(bad);
  $('pTitle').textContent = P.title || 'Untitled puzzle';
  $('pAuthor').textContent = P.author ? 'by ' + P.author : '';
}

export function renderStatus(bad) {
  const st = app.st, el = $('status'), parts = [];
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
