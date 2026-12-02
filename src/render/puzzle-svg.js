// The puzzle's own drawing, shared by the board and the exported image: shading and cell marks, the grid,
// region borders, global rules drawn on the grid, then lines, cages, marks on edges / corners / outside, and
// symbols on top. Every object is drawn by its type (descriptor.draw); the grid type draws the regions.
import { S, MG, geometry } from './geometry.js';
import { gridTypeOf } from '../core/grid-types.js';
import { layerOf } from '../constraints/kinds.js';

const LAYERS = ['line', 'cage', 'mark', 'top'];

// opts.showFog: draw fog objects (only while setting; an image never has them)
export function puzzleSvg(p, reg, g, { showFog = false } = {}) {
  const N = p.size, G = N * S, o = [], grid = gridTypeOf(p), G0 = p.global || {};
  const items = p.items.filter(it => { const t = reg.get(it.type); return t && (!t.fog || showFog); });
  const layer = it => layerOf(reg.get(it.type));
  const draw = it => reg.get(it.type).draw(it, g);
  for (const it of items) if (layer(it) === 'under') o.push(draw(it));
  // thin grid
  let d = '';
  for (let k = 1; k < N; k++) d += `M${MG + k * S} ${MG}V${MG + G}M${MG} ${MG + k * S}H${MG + G}`;
  o.push(`<path d="${d}" stroke="#a8a8a8" stroke-width="1"/>`);
  o.push(grid.bordersSvg(p, g));
  o.push(`<rect x="${MG}" y="${MG}" width="${G}" height="${G}" fill="none" stroke="#222" stroke-width="3.5"/>`);
  for (const t of reg.types()) if (t.kind === 'global' && t.drawGrid && G0[t.id]) o.push(t.drawGrid(p, g));
  for (const L of LAYERS) for (const it of items) if (layer(it) === L) o.push(draw(it));
  return o.join('');
}

// The puzzle as a standalone picture (for Logic Masters): givens and clues only, cropped to the grid plus a
// margin on each side that has outside clues. The page's CSS doesn't reach an image, so its styles are inlined.
export function puzzleImageSvg(p, reg) {
  const N = p.size, G = N * S, pad = 6, g = geometry(N), outs = p.items.filter(it => { const t = reg.get(it.type); return t && t.kind === 'outside'; });
  const side = test => outs.some(test) ? S : pad;
  const x0 = MG - side(it => it.o[1] < 0), y0 = MG - side(it => it.o[0] < 0);
  const w = MG + G + side(it => it.o[1] >= N) - x0, h = MG + G + side(it => it.o[0] >= N) - y0;
  let givens = '';
  for (let i = 0; i < N * N; i++) if (p.givens[i]) { const [cx, cy] = g.ctr(i); givens += `<text x="${cx}" y="${cy + .21 * S}" font-size="${.58 * S}" text-anchor="middle" class="gv">${p.givens[i]}</text>`; }
  const css = 'text{font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}.gv,.clue{font-weight:600;fill:#1a1a1a}' +
    '.halo{paint-order:stroke;stroke:#fff;stroke-width:5px;stroke-linejoin:round}';
  return { w, h, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${w} ${h}" width="${w}" height="${h}"><style>${css}</style>` +
    `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#fff"/>${gridTypeOf(p).shadeSvg(p, g)}${puzzleSvg(p, reg, g)}${givens}</svg>` };
}
