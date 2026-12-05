// Editors for a constraint type's settings (core/params.js) and for the look of cosmetic objects.
import { app } from '../state.js';
import { esc, out } from '../dom.js';
import { PARAMS, param, cleanParam } from '../../core/params.js';
import { commit } from '../history.js';
import { puzzleChanged } from '../actions.js';

const paramText = (spec, v) => spec.type === 'groups' ? v.map(g => g.join('')).join('/') : spec.type === 'ints' ? v.join(', ') : v;
function parseParam(spec, text) {
  text = String(text);
  if (spec.type === 'int') return /^\s*\d+\s*$/.test(text) ? parseInt(text, 10) : NaN;
  if (spec.type === 'ints') return (text.match(/\d+/g) || []).map(Number);
  // groups: 123/456/789, or separated by spaces
  const parts = /[/|;]/.test(text) ? text.split(/[/|;]/) : text.trim().split(/\s+/);
  return parts.map(g => (g.match(/\d/g) || []).map(Number)).filter(g => g.length);
}
export const hasParams = id => !!PARAMS[id];
export function paramsHtml(id) {
  return (PARAMS[id] || []).map(spec => {
    const v = param(app.P, id, spec.key), attrs = `data-pid="${id}" data-pkey="${spec.key}"`;
    if (spec.type === 'bool') return `<label class="chk"><input type="checkbox" ${attrs}${v ? ' checked' : ''}> ${esc(spec.label)}</label>`;
    const inp = spec.type === 'int' ? `<input type="number" min="${spec.min}" max="${spec.max}" value="${v}" ${attrs}>`
      : `<input value="${esc(paramText(spec, v))}" ${attrs} spellcheck="false" autocomplete="off"${spec.hint ? ` placeholder="${esc(spec.hint)}"` : ''}>`;
    return `<label class="prm"><span>${esc(spec.label)}</span>${inp}</label>` + (spec.hint ? `<p class="muted phint">${esc(spec.hint)}</p>` : '');
  }).join('');
}
export function bindParams(box) {
  box.querySelectorAll('[data-pid]').forEach(el => {
    el.onchange = () => {
      const id = el.dataset.pid, spec = PARAMS[id].find(x => x.key === el.dataset.pkey);
      const v = cleanParam(spec, spec.type === 'bool' ? el.checked : parseParam(spec, el.value));
      if (v === undefined) {
        el.classList.add('err');
        out(spec.type === 'groups' ? `Digit groups: ${spec.min} to ${spec.max} groups of digits 1–9, each digit in one group at most, e.g. 123/456/789.`
          : `${esc(spec.label)}: ${spec.type === 'ints' ? 'numbers' : 'a number'} from ${spec.min} to ${spec.max}.`);
        return;
      }
      commit(); app.P.params[id] = Object.assign({}, app.P.params[id], { [spec.key]: v }); puzzleChanged();
    };
  });
}

// the look of a cosmetic object (or of the next one drawn)
const STYLE_LABELS = { width: 'Thickness', pattern: 'Pattern', ends: 'Ends', border: 'Border', fill: 'Fill', shape: 'Shape', size: 'Size' };
const STYLE_OPTIONS = { medium: 'Medium', thin: 'Thin', thick: 'Thick', small: 'Small', large: 'Large', solid: 'Solid', dashed: 'Dashed', dotted: 'Dotted',
  none: 'None', bulb: 'Bulb at the start', circles: 'Circles at both ends', arrow: 'Arrowhead at the end', light: 'Light tint', strong: 'Strong tint',
  outline: 'Outline', circle: 'Circle', square: 'Square', diamond: 'Diamond', triangle: 'Triangle', star: 'Star', cross: 'Cross', dot: 'Small dot' };
export function styleHtml(t, cs) {
  return `<label class="prm"><span>Colour</span><input type="color" data-cs="color" value="${cs.color}"></label>` +
    Object.entries(t.styles).map(([key, opts]) => `<label class="prm"><span>${STYLE_LABELS[key]}</span><select data-cs="${key}">` +
      opts.map(o => `<option value="${o}"${o === cs[key] ? ' selected' : ''}>${STYLE_OPTIONS[o]}</option>`).join('') + '</select></label>').join('');
}
export const bindStyle = (box, apply) => box.querySelectorAll('[data-cs]').forEach(el => { el.onchange = () => apply(el.dataset.cs, el.value); });
