// Pointer input on the grid: selecting cells, the setting tools (by kind of constraint), the pen, and
// right-click deletion. Behaviour that differs between types comes from their descriptors:
//   overlap (may overlap others of its type), clickAdds (a click adds one and selects it), recolor (shading
//   again in another colour recolours), exclusive (marks of a group replace each other), copies (clones),
//   ordered (cells keep the order they were drawn in), edgeGroup (dots that share a border), diagonal (clues
//   with an arrow, rotated by clicking again).
import { app, n, NC, digitAt, toolKind, itemCtx } from './state.js';
import { $, esc, out } from './dom.js';
import { S, MG } from '../render/geometry.js';
import { cellsOf, hitLayer } from '../constraints/kinds.js';
import { cloneCopies } from '../constraints/cages.js';
import { newItem } from '../core/puzzle.js';
import { commit } from './history.js';
import { puzzleChanged, updateUndo } from './actions.js';
import { save } from './persist.js';
import { render } from './board.js';
import { updatePanels } from './panels/update.js';
import { entryFor } from './entry.js';

const reg = () => app.reg;
const svg = () => $('grid');
// the pointer in grid units: gx, gy from the grid's top-left corner; the cell r, c (may be outside), fx, fy within it
function pos(e) {
  const el = svg(), pt = el.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  const q = pt.matrixTransform(el.getScreenCTM().inverse());
  const gx = (q.x - MG) / S, gy = (q.y - MG) / S, r = Math.floor(gy), c = Math.floor(gx), N = n();
  return { gx, gy, r, c, fx: gx - c, fy: gy - r, inside: r >= 0 && c >= 0 && r < N && c < N, i: r * N + c };
}
const rc = i => [Math.floor(i / n()), i % n()];
const typeOf = it => reg().get(it.type);
// the cells an object covers on the grid (a clone's copies included)
const cellsAt = it => cellsOf(typeOf(it), it, n());
const itemsOfAt = (type, i) => app.P.items.filter(it => it.type === type && cellsAt(it).includes(i));
const removeItem = it => { app.P.items = app.P.items.filter(x => x !== it); };
const addItem = (type, fields) => { const it = newItem(reg(), type, fields, itemCtx); app.P.items.push(it); return it; };

// same-type items may not overlap: lines can't share a segment, cages can't share a cell
const segKey = (a, b) => a < b ? a + ',' + b : b + ',' + a;
function takenSegments(type) {
  const s = new Set();
  if (!reg().get(type).overlap) for (const it of app.P.items) if (it.type === type) for (let k = 1; k < it.cells.length; k++) s.add(segKey(it.cells[k - 1], it.cells[k]));
  return s;
}
function takenCells(type) {
  const s = new Set();
  if (!reg().get(type).overlap) for (const it of app.P.items) if (it.type === type) for (const c of cellsAt(it)) s.add(c);
  return s;
}

// hit-testing for the Select object tool, topmost first: dots/quads/outside clues, lines, cages, shading/marks
function itemsAtPoint(p) {
  const layers = [[], [], [], []], items = app.P.items, setting = app.st.mode === 'set';
  for (let j = items.length - 1; j >= 0; j--) {
    const it = items[j], L = hitLayer(typeOf(it), it, p, n(), setting);
    if (L >= 0) layers[L].push(it);
  }
  return [].concat(...layers);
}
function pickAt(p) {
  const st = app.st, hits = itemsAtPoint(p), k = hits.indexOf(st.selItem);
  st.selItem = hits.length ? hits[(k + 1) % hits.length] : null;
  st.pickHits = hits.length;
}

// ---------- selecting cells ----------
function startSelect(p, e) {
  const st = app.st;
  st.selItem = null;
  const add = e.ctrlKey || e.metaKey || e.shiftKey;
  if (!p.inside) { if (!add) st.sel.clear(); return; }
  const removing = add && st.sel.has(p.i);
  if (!add) st.sel.clear();
  if (removing) st.sel.delete(p.i); else st.sel.add(p.i);
  st.drag = { type: 'select', removing, last: p.i };
}

// ---------- setting tools ----------
function paintCell(i, add) {
  const { P, st } = app, t = reg().get(st.tool), hits = itemsOfAt(st.tool, i);
  // shading in another colour recolours the cell
  if (add && t.recolor && hits.length) { hits.forEach(it => { it.style = Object.assign({}, st.cosStyle[st.tool]); }); return; }
  if (add && !hits.length) {
    if (t.exclusive) P.items = P.items.filter(it => !(typeOf(it).exclusive === t.exclusive && it.cells[0] === i));
    addItem(st.tool, { cells: [i] });
  }
  if (!add && hits.length) P.items = P.items.filter(it => !hits.includes(it));
  app.model = null;
}
// symbols and text: a click on an empty cell adds one and selects it, a click on one selects it
function clickAddCell(i) {
  const st = app.st, hits = itemsOfAt(st.tool, i);
  if (hits.length) { st.selItem = hits[0]; return; }
  commit(); st.selItem = addItem(st.tool, { cells: [i] }); puzzleChanged();
}
// a copy of the clone whose top-left cell (the original's first cell) lands on `cell`
function addCloneCopy(it, cell) {
  const [r0, c0] = rc(it.cells[0]), [r1, c1] = rc(cell), o = [r1 - r0, c1 - c0];
  if (!o[0] && !o[1]) return;
  if (it.copies.some(x => x[0] === o[0] && x[1] === o[1])) return;
  if (cloneCopies({ cells: it.cells, copies: [o] }, n())[0].some(c => c === null)) { out('That copy wouldn\'t fit inside the grid: the clicked cell is where the copy of the original\'s top-left cell goes.'); return; }
  commit(); it.copies.push(o); app.st.selItem = it; puzzleChanged();
}
function clickEdge(p, remove) {
  const { P, st } = app;
  if (!p.inside) return;
  const N = n(), opts = [[p.fy, -1, 0], [1 - p.fy, 1, 0], [p.fx, 0, -1], [1 - p.fx, 0, 1]].sort((a, b) => a[0] - b[0]);
  const [dist, dr, dc] = opts[0];
  if (dist > .3) return;
  const r2 = p.r + dr, c2 = p.c + dc;
  if (r2 < 0 || c2 < 0 || r2 >= N || c2 >= N) return;
  const a = Math.min(p.i, r2 * N + c2), b = Math.max(p.i, r2 * N + c2), grp = reg().get(st.tool).edgeGroup;
  const ex = P.items.find(it => typeOf(it).kind === 'edge' && typeOf(it).edgeGroup === grp && it.cells[0] === a && it.cells[1] === b);
  if (remove) { if (ex) { commit(); removeItem(ex); puzzleChanged(); } return; }
  commit();
  if (ex && ex.type === st.tool) removeItem(ex);
  else if (ex) ex.type = st.tool;
  else addItem(st.tool, { cells: [a, b] });
  puzzleChanged();
}
function clickVertex(p, remove) {
  const { P, st } = app, vr = Math.round(p.gy), vc = Math.round(p.gx), N = n();
  if (Math.abs(p.gy - vr) > .35 || Math.abs(p.gx - vc) > .35 || vr < 1 || vc < 1 || vr > N - 1 || vc > N - 1) { st.selItem = null; return; }
  const ex = P.items.find(it => it.type === st.tool && it.v[0] === vr && it.v[1] === vc);
  if (remove) { if (ex) { commit(); removeItem(ex); puzzleChanged(); } return; }
  if (ex) { st.selItem = ex; return; }
  commit(); st.selItem = addItem(st.tool, { v: [vr, vc] }); puzzleChanged();
}
function clickOutside(p, remove) {
  const { P, st } = app, N = n(), r = p.r, c = p.c;
  const inRange = r >= -1 && c >= -1 && r <= N && c <= N;
  if (!inRange || p.inside) { st.selItem = null; return; }
  const corner = (r < 0 || r >= N) && (c < 0 || c >= N);
  const ex = P.items.find(it => it.type === st.tool && it.o[0] === r && it.o[1] === c);
  if (remove) { if (ex) { commit(); removeItem(ex); puzzleChanged(); } return; }
  if (reg().get(st.tool).diagonal) {
    const dirs = [[1, 1], [1, -1], [-1, -1], [-1, 1]].filter(([dr, dc]) => { const a = r + dr, b = c + dc; return a >= 0 && b >= 0 && a < N && b < N; });
    if (!dirs.length) return;
    commit();
    if (ex) { const k = dirs.findIndex(d => d[0] === ex.d[0] && d[1] === ex.d[1]); ex.d = dirs[(k + 1) % dirs.length]; st.selItem = ex; }
    else st.selItem = addItem(st.tool, { o: [r, c], d: dirs[0] });
    puzzleChanged(); return;
  }
  if (corner) return;
  if (ex) { st.selItem = ex; return; }
  commit(); st.selItem = addItem(st.tool, { o: [r, c] }); puzzleChanged();
}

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
  app.st.drag = node ? { type: 'pen', kind, last: node, erase: erase || null, changed: false } : null;
}
function movePen(p) {
  const dr = app.st.drag, node = penNode(p, dr.kind);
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
  const st = app.st, map = st.sol.pen[dr.kind], key = a < b ? a + ',' + b : b + ',' + a;
  if (dr.erase === null) dr.erase = key in map;
  if (dr.erase ? !(key in map) : map[key] === st.penColor) return;
  if (!dr.changed) { commit(); dr.changed = true; }
  if (dr.erase) delete map[key]; else map[key] = st.penColor;
}

// ---------- events ----------
function onDown(e) {
  const { st } = app, el = svg();
  const penning = st.mode === 'solve' && entryFor(e.shiftKey, e.ctrlKey || e.metaKey || e.altKey) === 'pen';
  if (e.button === 2 && !penning) return;
  if (e.button === 1) return;
  e.preventDefault(); el.focus({ preventScroll: true });
  const p = pos(e);
  if (penning) { startPen(p, e.button === 2); return; }
  if (st.mode === 'solve' || toolKind() === 'select') { startSelect(p, e); render(); return; }
  st.sel.clear();
  const t = reg().get(st.tool);
  switch (toolKind()) {
    case 'pick': pickAt(p); break;
    case 'line': if (p.inside) st.drag = { type: 'line', path: [p.i], taken: takenSegments(st.tool) }; break;
    case 'cage': if (p.inside) st.drag = { type: 'cage', cells: [p.i], moved: false, taken: takenCells(st.tool) }; break;
    case 'cell':
      if (!p.inside) break;
      if (t.clickAdds) { clickAddCell(p.i); break; }
      commit(); st.drag = { type: 'paint', add: !itemsOfAt(st.tool, p.i).some(it => !t.recolor || it.style.color === st.cosStyle[st.tool].color) };
      paintCell(p.i, st.drag.add); break;
    case 'edge': clickEdge(p, false); break;
    case 'vertex': clickVertex(p, false); break;
    case 'outside': clickOutside(p, false); break;
  }
  render(); updatePanels();
}
function onMove(e) {
  const st = app.st, dr = st.drag; if (!dr) return;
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
          if (!dr.blocked) { dr.blocked = true; out(`Can't draw over another ${esc(reg().get(st.tool).label)}: lines of the same type may cross or branch, but not overlap.`); }
        } else path.push(p.i);
      }
    }
  } else if (dr.type === 'cage') {
    if (!dr.cells.includes(p.i)) {
      dr.moved = true;
      if (dr.taken.has(p.i)) {
        if (!dr.blocked) { dr.blocked = true; out(`Skipped cells already in a ${esc(reg().get(st.tool).label)}: cages of the same type can't overlap.`); }
      } else dr.cells.push(p.i);
    }
  } else if (dr.type === 'paint') paintCell(p.i, dr.add);
  render();
}
function onUp() {
  const st = app.st, dr = st.drag; if (!dr) return;
  st.drag = null;
  if (dr.type === 'pen') { if (dr.changed) { save(); updateUndo(); } return; }
  const t = reg().get(st.tool);
  if (dr.type === 'line') {
    if (dr.path.length >= 2) { commit(); st.selItem = addItem(st.tool, { cells: dr.path }); puzzleChanged(); }
    else {
      const hits = itemsOfAt(st.tool, dr.path[0]);
      const k = hits.indexOf(st.selItem);
      st.selItem = hits.length ? hits[(k + 1) % hits.length] : null;
    }
  } else if (dr.type === 'cage') {
    const hits = itemsOfAt(st.tool, dr.cells[0]);
    const sel = t.copies && st.selItem && st.selItem.type === st.tool ? st.selItem : null;
    if (!dr.moved && hits.length) { const k = hits.indexOf(st.selItem); st.selItem = hits[(k + 1) % hits.length]; }
    else if (!dr.moved && sel) addCloneCopy(sel, dr.cells[0]);
    else {
      const cells = dr.cells.filter(i => !dr.taken.has(i));
      if (!t.ordered) cells.sort((a, b) => a - b);
      if (!cells.length) st.selItem = hits[0] || null;
      else { commit(); st.selItem = addItem(st.tool, { cells }); puzzleChanged(); }
    }
  } else if (dr.type === 'paint') puzzleChanged();
  render(); updatePanels();
}
// double-click: select every cell with the same digit, or (in an empty cell) every cell carrying all of its colours
function onDouble(e) {
  const st = app.st;
  if (st.mode !== 'solve' || st.entry === 'pen') return;
  const p = pos(e); if (!p.inside) return;
  const v = digitAt(p.i), m = st.sol.color[p.i];
  if (!v && !m) return;
  st.sel.clear();
  for (let i = 0; i < NC(); i++) if (v ? digitAt(i) === v : (st.sol.color[i] & m) === m) st.sel.add(i);
  render();
}
// right-click deletes the current tool's object under the pointer
function onContext(e) {
  e.preventDefault();
  const { P, st } = app;
  if (st.mode !== 'set') return;
  const p = pos(e), k = toolKind();
  if (k === 'pick') {
    const hits = itemsAtPoint(p); if (!hits.length) return;
    const victim = hits.includes(st.selItem) ? st.selItem : hits[0];
    commit(); removeItem(victim); puzzleChanged();
  } else if (k === 'line' || k === 'cage' || k === 'cell') {
    if (!p.inside) return;
    const hits = itemsOfAt(st.tool, p.i); if (!hits.length) return;
    const victim = hits[hits.length - 1];
    commit();
    // right-clicking a clone's copy removes just that copy
    const copy = typeOf(victim).copies ? cloneCopies(victim, n()).findIndex(cp => cp.includes(p.i)) : -1;
    if (copy >= 0 && !victim.cells.includes(p.i)) { victim.copies.splice(copy, 1); st.selItem = victim; }
    else removeItem(victim);
    puzzleChanged();
  } else if (k === 'edge') clickEdge(p, true);
  else if (k === 'vertex') clickVertex(p, true);
  else if (k === 'outside') clickOutside(p, true);
  else if (st.tool === 'given' && p.inside && P.givens[p.i]) { commit(); P.givens[p.i] = 0; puzzleChanged(); }
}

export function initPointer() {
  const el = svg();
  el.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  el.addEventListener('dblclick', onDouble);
  el.addEventListener('contextmenu', onContext);
}
