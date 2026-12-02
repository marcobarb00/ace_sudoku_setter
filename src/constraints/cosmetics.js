// Cosmetic objects (drawn, no rule) and fog of war (what the solver sees, not a rule either).
// Cosmetic objects keep their own look in it.style; `styles` lists the options of each look setting.
import { KIND_HELP } from './kinds.js';
import { styledLineSvg, styledLineSCL, styledCageSvg, styledCageSCL } from './custom/look.js';
import { param } from '../core/params.js';
import { S, f } from '../render/geometry.js';
import { esc } from '../core/text.js';

// A cosmetic object's look, as given if valid, otherwise the default.
export function cleanStyle(t, s) {
  s = s && typeof s === 'object' ? s : {};
  const out = { color: /^#[0-9a-fA-F]{6}$/.test(s.color) ? s.color.toLowerCase() : t.defaultColor };
  for (const [key, opts] of Object.entries(t.styles)) out[key] = opts.includes(s[key]) ? s[key] : opts[0];
  return out;
}
const ALL = [];
export default ALL;
const cosmetic = d => ALL.push(Object.assign({ group: 'Cosmetics', cosmetic: true, overlap: true, rule: '',
  init(it, ctx) { it.style = Object.assign({}, ctx.cosStyle(this.id)); if (this.text) it.text = ''; },
  clean(it, out) { out.style = cleanStyle(this, it.style); if (this.text) out.text = String(it.text == null ? '' : it.text).slice(0, 12); }
}, d));
// the object's own style (or the default, for an object from before styles existed)
const styleOf = (t, it) => it.style || cleanStyle(t, {});

cosmetic({
  id: 'cosline', label: 'Line', kind: 'line', defaultColor: '#e0802a',
  styles: { width: ['medium', 'thin', 'thick'], pattern: ['solid', 'dashed', 'dotted'], ends: ['none', 'bulb', 'circles', 'arrow'] },
  help: KIND_HELP.line.replace('Right-click a cell deletes this tool\'s lines there.', 'Lines may overlap. Right-click a cell deletes a line there.'),
  draw(it, g) { return styledLineSvg(it, g, styleOf(this, it)); },
  icon: '<path d="M4 18L10 8L20 14" fill="none" stroke="#e0802a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 10.5l4 3.5-5 1" fill="none" stroke="#e0802a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  toSCL(it, b) { styledLineSCL(it, b, Object.assign({ prefix: '' }, it.style)); }
});
cosmetic({
  id: 'coscage', label: 'Cage', kind: 'cage', defaultColor: '#333333', text: true,
  styles: { border: ['dashed', 'solid', 'none'], fill: ['none', 'light', 'strong'] },
  help: 'Drag to outline cells. Click a cage to select it, then type a label (letters too). <kbd>Del</kbd> removes it.',
  draw(it, g) { return styledCageSvg(it, g, Object.assign({ prefix: '' }, styleOf(this, it)), it.text || null); },
  icon: '<rect x="4" y="4" width="16" height="16" fill="#333" fill-opacity=".12" stroke="#333" stroke-width="1.4"/><text x="6.5" y="11" font-size="7" font-weight="700" fill="#333">A</text>',
  toSCL(it, b) { const st = Object.assign({ prefix: '' }, it.style); styledCageSCL(it, b, st, { value: it.text, labelColor: st.color }); }
});
const SYM_R = { small: .2, medium: .3, large: .4 }, TEXT_FS = { small: .24, medium: .36, large: .52 };
cosmetic({
  id: 'cossymbol', label: 'Symbol', kind: 'cell', layer: 'top', defaultColor: '#9b59b6', clickAdds: true,
  styles: { shape: ['circle', 'square', 'diamond', 'triangle', 'star', 'cross', 'dot'], fill: ['solid', 'outline'], size: ['medium', 'small', 'large'] },
  help: 'Click a cell to put a symbol in it. Click it again to select it and change its look. Right-click removes it.',
  draw(it, g) {
    const cs = styleOf(this, it), col = cs.color, [x, y] = g.tl(it.cells[0]), cx = x + S / 2, cy = y + S / 2;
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
  },
  icon: '<path d="M12 3.5L14.3 9.3L20.5 9.6L15.7 13.5L17.3 19.6L12 16.2L6.7 19.6L8.3 13.5L3.5 9.6L9.7 9.3Z" fill="#9b59b6" fill-opacity=".75" stroke-linejoin="round"/>',
  toSCL(it, b) {
    const cs = it.style, center = b.ctr(it.cells[0]), R = SYM_R[cs.size], solid = cs.fill === 'solid', fill = solid ? b.hexA(cs.color, .75) : '#ffffff00', bd = solid ? null : cs.color;
    if (cs.shape === 'circle') b.disc(b.out.underlays, center, 2 * R, fill, bd, 2.5);
    else if (cs.shape === 'dot') b.disc(b.out.underlays, center, .7 * R, fill, bd, 2.5);
    else if (cs.shape === 'square') b.square(b.out.underlays, center, 1.76 * R, fill, bd, 2.5);
    else if (cs.shape === 'diamond') b.square(b.out.underlays, center, 1.414 * R, fill, bd, 2.5, { angle: 45 });
    else {   // no such shapes in SudokuPad: a character instead
      const ch = { triangle: solid ? '▲' : '△', star: solid ? '★' : '☆', cross: '✕' }[cs.shape];
      b.text(center, ch, 2.2 * R * b.CELL, cs.color);
    }
  }
});
cosmetic({
  id: 'costext', label: 'Text', kind: 'cell', layer: 'top', defaultColor: '#1a1a1a', text: true, clickAdds: true,
  styles: { size: ['medium', 'small', 'large'] },
  help: 'Click a cell, then type the text (letters, digits, symbols; up to 12 characters). <kbd>Backspace</kbd> deletes the last character. Right-click removes it.',
  draw(it, g) {
    const cs = styleOf(this, it), [x, y] = g.tl(it.cells[0]), cx = x + S / 2, cy = y + S / 2;
    const t = it.text || '', fs = TEXT_FS[cs.size] * S * (t.length > 3 ? 3 / t.length : 1);
    return t ? `<text x="${cx}" y="${f(cy + fs * .36)}" font-size="${f(fs)}" text-anchor="middle" class="clue halo" style="fill:${cs.color}">${esc(t)}</text>` : '';
  },
  icon: '<text x="12" y="17" font-size="13" text-anchor="middle" font-weight="700" fill="#1a1a1a">Aa</text>',
  toSCL(it, b) { if (it.text) b.text(b.ctr(it.cells[0]), it.text, TEXT_FS[it.style.size] * b.CELL * (it.text.length > 3 ? 3 / it.text.length : 1), it.style.color); }
});
cosmetic({
  id: 'cosbg', label: 'Background', kind: 'cell', defaultColor: '#ffe08a', recolor: true,
  styles: {},
  help: 'Click or drag over cells to shade them in the colour below. Shading a cell again in the same colour removes it.',
  draw(it, g) { const [x, y] = g.tl(it.cells[0]); return `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="${styleOf(this, it).color}" fill-opacity=".55"/>`; },
  icon: '<rect x="3" y="3" width="18" height="18" fill="#ffe08a" stroke="#d8b64a"/>',
  toSCL(it, b) { b.square(b.out.underlays, b.ctr(it.cells[0]), 1, b.hexA(it.style.color, .55)); }
});

// ---------- fog of war ----------
// Fog covers the grid while solving. A correct digit (givens count) clears its cell and the cells set in the fog
// settings around it; a trigger cell clears its own area instead. Fog lights start clear. Fog objects are only
// drawn while setting.
export const FOG_RULE = 'Fog: the grid is hidden under fog. Placing a correct digit clears the fog around it, and some cells may clear more.';
const FOG_COL = '#5b7fa6';
const FOG_PARAMS = [{ key: 'orth', label: 'its orthogonal neighbours', type: 'bool', dflt: () => true },
  { key: 'diag', label: 'its diagonal neighbours', type: 'bool', dflt: () => true },
  { key: 'knight', label: 'the cells a knight\'s move away', type: 'bool', dflt: () => false }];
// SudokuPad: fog lights, and triggers that clear their own area when the trigger cell gets its correct digit
function fogSCL(p, b) {
  if (b.out.foglight) return;
  b.out.foglight = p.items.filter(it => it.type === 'foglight').map(it => b.rc(it.cells[0]));
  const trig = p.items.filter(it => it.type === 'fogtrigger').map(it => ({ trigger: { type: 'cellvalue', cell: b.cname(it.cells[0]) }, effect: { type: 'foglight', cells: it.cells.map(b.cname).join('') } }));
  if (trig.length) b.out.triggereffect = trig;
}
const fog = d => ALL.push(Object.assign({ group: 'Fog of war', fog: true, overlap: true, rule: '', puzzleRule: FOG_RULE,
  paramsId: 'fog', params: FOG_PARAMS, paramsTitle: 'A correct digit clears its cell and', toSCL: null, toSCLPuzzle: fogSCL }, d));
fog({
  id: 'foglight', label: 'Fog light', kind: 'cell', layer: 'top',
  help: 'Click or drag over cells that start without fog. Givens also clear the fog around them, like correct digits.',
  // in the bottom-left corner, clear of cage clues and trigger keys
  draw(it, g) {
    const [x, y] = g.tl(it.cells[0]), cx = x + .2 * S, cy = y + S - .28 * S, r = .08 * S;
    return `<g stroke="${FOG_COL}" stroke-width="1.6" fill="#fff6c8" stroke-linecap="round"><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}"/>` +
      `<path d="M${f(cx - .04 * S)} ${f(cy + r + 2)}h${f(.08 * S)}" fill="none"/></g>`;
  },
  icon: '<rect x="2" y="2" width="20" height="20" fill="#c5ccd5"/><circle cx="12" cy="10" r="5" fill="#fff6c8" stroke="#5b7fa6" stroke-width="1.6"/><path d="M9.5 17h5M10 19.5h4" stroke="#5b7fa6" stroke-width="1.6" stroke-linecap="round"/>'
});
// the first cell is the trigger: its cells keep the order they were drawn in
fog({
  id: 'fogtrigger', label: 'Fog trigger', kind: 'cage', ordered: true,
  help: 'Drag from a trigger cell over the cells it reveals: when the trigger gets its correct digit, those cells clear (instead of its neighbours). Triggers may overlap.',
  draw(it, g) {
    const [x, y] = g.tl(it.cells[0]), area = it.cells.slice(1);
    let s = area.length ? `<path d="${g.cagePath(area, .12 * S)}" fill="none" stroke="${FOG_COL}" stroke-width="1.6" stroke-dasharray="3 3"/>` : '';
    // a key in the trigger cell's corner
    const kx = x + S - .22 * S, ky = y + .2 * S, r = .07 * S;
    s += `<g stroke="${FOG_COL}" stroke-width="2" fill="none" stroke-linecap="round"><circle cx="${f(kx)}" cy="${f(ky)}" r="${f(r)}"/>` +
      `<path d="M${f(kx)} ${f(ky + r)}V${f(ky + .2 * S)}M${f(kx)} ${f(ky + .14 * S)}h${f(.05 * S)}"/></g>`;
    return s;
  },
  icon: '<rect x="2" y="2" width="20" height="20" fill="#c5ccd5"/><circle cx="9" cy="9" r="4" fill="none" stroke="#5b7fa6" stroke-width="2"/><path d="M12 12l7 7M16 16l2-2M18.5 18.5l1.5-1.5" stroke="#5b7fa6" stroke-width="2" stroke-linecap="round"/>',
  panelNote: (it, n, name) => `<p class="muted" style="margin-top:6px">When ${name(it.cells[0])} gets its correct digit, ${it.cells.length > 1 ? `it and ${it.cells.length - 1} more cell${it.cells.length > 2 ? 's' : ''} clear` : 'only that cell clears'}.</p>`
});

// The cells clear of fog: fog lights, and around every correct digit (givens count; withPlayer: the player's digits too).
export function litCells(p, values, solution) {
  const N = p.size, lit = new Uint8Array(N * N), reveal = new Map();
  for (const it of p.items) {
    if (it.type === 'foglight') lit[it.cells[0]] = 1;
    if (it.type === 'fogtrigger') reveal.set(it.cells[0], (reveal.get(it.cells[0]) || []).concat(it.cells));
  }
  const moves = [[0, 0]];
  if (param(p, 'fog', 'orth')) moves.push([0, 1], [1, 0], [0, -1], [-1, 0]);
  if (param(p, 'fog', 'diag')) moves.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
  if (param(p, 'fog', 'knight')) moves.push([1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]);
  for (let i = 0; i < N * N; i++) {
    const g = p.givens[i], v = g || (values ? values[i] : 0);
    if (!v || (!g && !(solution && solution[i] === v))) continue;
    if (reveal.has(i)) { for (const c of reveal.get(i)) lit[c] = 1; continue; }
    const r = Math.floor(i / N), c = i % N;
    for (const [dr, dc] of moves) { const r2 = r + dr, c2 = c + dc; if (r2 >= 0 && c2 >= 0 && r2 < N && c2 < N) lit[r2 * N + c2] = 1; }
  }
  return lit;
}
// SudokuPad clears the 3×3 area around a correct digit, whatever the setting
export const fogIsStandard = p => param(p, 'fog', 'orth') && param(p, 'fog', 'diag') && !param(p, 'fog', 'knight');
