// Drawing from a stored style: custom constraints (their definition's style) and cosmetic objects (each its own).
import { S, f } from '../../render/geometry.js';
import { clueLabel, pathD } from '../../render/shapes.js';
import { esc } from '../../core/text.js';

// line thickness, in cells
export const LINE_WIDTHS = { thin: .1, medium: .22, thick: .3 };

export function styledLineSvg(it, g, st) {
  const col = st.color, w = LINE_WIDTHS[st.width] * S, pts = it.cells.map(g.ctr), d = pathD(pts);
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
  if (it.value != null && it.value !== '') s += clueLabel(g, Math.min(...it.cells), String(it.value));
  return s;
}
export function styledLineSCL(it, b, st) {
  const w = LINE_WIDTHS[st.width] * b.CELL, pts = it.cells.map(b.ctr);
  if (st.ends === 'bulb') b.disc(b.out.underlays, pts[0], .72, b.hexA(st.color));
  b.line(pts, b.hexA(st.color, .9), w);
  if (st.pattern === 'dashed') b.line(pts, '#ffffffff', Math.min(.045 * b.CELL, w * .3), { 'stroke-dasharray': `${b.r3(.1 * b.CELL)} ${b.r3(.075 * b.CELL)}`, 'stroke-linecap': 'butt' });
  if (st.pattern === 'dotted') b.line(pts, '#ffffffff', Math.min(.07 * b.CELL, w * .45), { 'stroke-dasharray': `0 ${b.r3(.16 * b.CELL)}` });
  if (st.ends === 'circles') for (const p of [pts[0], pts[pts.length - 1]]) b.disc(b.out.overlays, p, .76, '#ffffffff', st.color, 3);
  if (st.ends === 'arrow' && pts.length > 1) b.out.arrows.push({ wayPoints: pts.slice(-2), color: st.color, thickness: Math.max(3, w * .6), headLength: Math.max(.24, w / b.CELL * 1.6) });
  if (b.has(it.value)) b.label(Math.min(...it.cells), it.value);
}

// value: the clue (or a cosmetic cage's label)
export function styledCageSvg(it, g, st, value) {
  let s = '';
  if (st.fill !== 'none') for (const c of it.cells) { const [x, y] = g.tl(c); s += `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="${st.color}" fill-opacity="${st.fill === 'strong' ? .35 : .17}"/>`; }
  if (st.border !== 'none') s += `<path d="${g.cagePath(it.cells, .07 * S)}" fill="none" stroke="${st.color}" stroke-width="1.4"${st.border === 'dashed' ? ' stroke-dasharray="5 3.5"' : ''}/>`;
  if (value != null && value !== '') s += clueLabel(g, Math.min(...it.cells), (st.prefix || '') + value);
  return s;
}
// unique: tell SudokuPad digits don't repeat; labelColor: the colour of the label (default: as a clue)
export function styledCageSCL(it, b, st, { value, unique, labelColor }) {
  if (st.fill !== 'none') b.fillCells(it.cells, st.color, st.fill === 'strong' ? .35 : .17);
  const c = { cells: it.cells.map(b.rc), style: st.border === 'dashed' ? 'killer' : 'hidden', outlineC: st.color };
  if (unique) c.unique = true;
  if (b.has(value)) { c.value = (st.prefix || '') + value; c.fontC = labelColor || '#1a1a1a'; }
  if (st.border === 'solid') for (const s of b.outline(it.cells, .07)) b.line(s, st.color, 1.4, { 'stroke-linecap': 'square' });
  b.out.cages.push(c);
}

export function styledEdgeSvg(it, g, st) {
  const [a, b2] = it.cells.map(g.ctr), x = (a[0] + b2[0]) / 2, y = (a[1] + b2[1]) / 2, col = st.color, r = .12 * S;
  if (st.shape === 'dot') return `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}"/>`;
  if (st.shape === 'ring') return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${col}" stroke-width="1.8"/>`;
  if (st.shape === 'square') return `<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" fill="#fff" stroke="${col}" stroke-width="1.8"/>`;
  return `<text x="${x}" y="${y + .12 * S}" font-size="${.34 * S}" text-anchor="middle" class="clue halo" style="fill:${col}">${esc(st.letter || '?')}</text>`;
}
export function styledEdgeSCL(it, b, st) {
  const [p, q] = it.cells.map(b.ctr), m = b.pt((p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  if (st.shape === 'dot') b.disc(b.out.overlays, m, .24, b.hexA(st.color));
  else if (st.shape === 'ring') b.disc(b.out.overlays, m, .24, '#ffffffff', st.color, 1.8);
  else if (st.shape === 'square') b.square(b.out.overlays, m, .24, '#ffffffff', st.color, 1.8);
  else b.square(b.out.overlays, m, .3, '#ffffffff', null, 0, { text: st.letter || '?', fontSize: Math.round(.34 * b.CELL) - 4, color: st.color, 'font-weight': 600 });
}

export function styledCellSvg(it, g, st) {
  const [x, y] = g.tl(it.cells[0]), col = st.color, cx = x + S / 2, cy = y + S / 2;
  if (st.shape === 'circle') return `<circle cx="${cx}" cy="${cy}" r="${.36 * S}" fill="${col}" fill-opacity=".45"/>`;
  if (st.shape === 'square') return `<rect x="${x + .14 * S}" y="${y + .14 * S}" width="${.72 * S}" height="${.72 * S}" fill="${col}" fill-opacity=".45"/>`;
  if (st.shape === 'diamond') return `<path d="M${cx} ${y + .1 * S}L${x + .9 * S} ${cy}L${cx} ${y + .9 * S}L${x + .1 * S} ${cy}Z" fill="${col}" fill-opacity=".45"/>`;
  return `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="${col}" fill-opacity=".28"/>`;
}
export function styledCellSCL(it, b, st) {
  const center = b.ctr(it.cells[0]);
  if (st.shape === 'circle') b.disc(b.out.underlays, center, .72, b.hexA(st.color, .45));
  else if (st.shape === 'square') b.square(b.out.underlays, center, .72, b.hexA(st.color, .45));
  else if (st.shape === 'diamond') b.square(b.out.underlays, center, .566, b.hexA(st.color, .45), null, 0, { angle: 45 });
  else b.square(b.out.underlays, center, 1, b.hexA(st.color, .28));
}

// the tool icon of a custom constraint, from its definition
export function customIcon(d) {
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

// The clue, framed (frame: 'none' | 'square' | 'circle' | 'dashed'), or with an arrow along its diagonal.
// styled: the colour is set on the text too (custom constraints).
export function outsideClueSvg(it, g, { color = '#222', frame = 'none', diagonal = false, styled = false }) {
  const [r, c] = it.o, [x, y] = g.outCtr(r, c), v = it.value == null ? '' : String(it.value), col = color;
  const fill = styled ? ` style="fill:${col}"` : '';
  let s = '';
  if (diagonal) {
    const [dr, dc] = it.d;
    const ax = x + dc * .12 * S, ay = y + dr * .12 * S, bx = x + dc * .42 * S, by = y + dr * .42 * S;
    const a = Math.atan2(by - ay, bx - ax), h = .12 * S;
    s += `<path d="M${f(ax)} ${f(ay)}L${f(bx)} ${f(by)}M${f(bx - h * Math.cos(a - .6))} ${f(by - h * Math.sin(a - .6))}L${f(bx)} ${f(by)}L${f(bx - h * Math.cos(a + .6))} ${f(by - h * Math.sin(a + .6))}" stroke="${col}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    return s + `<text x="${x - dc * .14 * S}" y="${y - dr * .14 * S + .12 * S}" font-size="${.32 * S}" text-anchor="middle" class="clue"${fill}>${esc(v || '?')}</text>`;
  }
  if (frame === 'dashed') s += `<rect x="${x - .26 * S}" y="${y - .26 * S}" width="${.52 * S}" height="${.52 * S}" rx="4" fill="none" stroke="${col}" stroke-width="1.5" stroke-dasharray="4 3"/>`;
  if (frame === 'square') s += `<rect x="${x - .26 * S}" y="${y - .26 * S}" width="${.52 * S}" height="${.52 * S}" rx="4" fill="none" stroke="${col}" stroke-width="1.5"/>`;
  if (frame === 'circle') s += `<circle cx="${x}" cy="${y}" r="${.28 * S}" fill="none" stroke="${col}" stroke-width="1.5"/>`;
  return s + `<text x="${x}" y="${y + .13 * S}" font-size="${(v.length > 2 ? .28 : .36) * S}" text-anchor="middle" class="clue"${fill}>${esc(v || '?')}</text>`;
}
export function outsideClueSCL(it, b, { color = '#1a1a1a', frame = 'none', diagonal = false }) {
  const [r, c] = it.o, center = b.pt(r + .5, c + .5), v = b.has(it.value) ? String(it.value) : '?', col = color, fs = (v.length > 2 ? .28 : .36) * b.CELL;
  if (diagonal) {
    const [dr, dc] = it.d;
    b.out.arrows.push({ wayPoints: [b.pt(r + .5 + dr * .12, c + .5 + dc * .12), b.pt(r + .5 + dr * .42, c + .5 + dc * .42)], color: col, thickness: 2, headLength: .15 });
    b.text(b.pt(r + .5 - dr * .14, c + .5 - dc * .14), v, .32 * b.CELL, col);
    return;
  }
  if (frame === 'square' || frame === 'dashed') b.square(b.out.overlays, center, .52, 'none', col, 1.5);
  if (frame === 'circle') b.disc(b.out.overlays, center, .56, 'none', col, 1.5);
  b.text(center, v, fs, col);
}
