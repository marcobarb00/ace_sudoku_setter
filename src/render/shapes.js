// Small drawing pieces shared by several constraints.
import { S, f } from './geometry.js';
import { esc } from '../core/text.js';

export const diamondSvg = (x, y, r, col) => `<path d="M${f(x)} ${f(y - r)}L${f(x + r)} ${f(y)}L${f(x)} ${f(y + r)}L${f(x - r)} ${f(y)}Z" fill="#fff" stroke="${col}" stroke-width="3" stroke-linejoin="round"/>`;
// a clue in a cell's top-left corner, as on killer cages
export function clueLabel(g, cell, text, col) {
  const [x, y] = g.tl(cell);
  return `<rect x="${x + 2}" y="${y + 2}" width="${8 + text.length * .13 * S}" height="${.27 * S}" fill="#fffdf8"/>` +
    `<text x="${x + 5}" y="${y + .24 * S}" font-size="${.21 * S}" class="clue"${col ? ` style="fill:${col}"` : ''}>${esc(text)}</text>`;
}
export const pathD = pts => 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L');
// the point R from `from` toward `toward`
export function toward(from, to, R) {
  const L = Math.hypot(to[0] - from[0], to[1] - from[1]);
  return [from[0] + (to[0] - from[0]) / L * R, from[1] + (to[1] - from[1]) / L * R];
}
