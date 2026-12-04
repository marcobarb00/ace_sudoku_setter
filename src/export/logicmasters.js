// The text parts of an entry for the Logic Masters puzzle portal (the image is drawn by render/puzzle-svg.js).
import { esc } from '../core/text.js';
import { rulesOf } from '../core/rules.js';
import { ruleLines, lineHtml } from '../core/richtext.js';

// The puzzle text, in the HTML the portal expects: a paragraph per line (a blank line as a line break), the uploaded
// image as <img:ID>, and a link to solve online.
export function lmdHtml(P, reg, { imageId, link }) {
  const lines = ruleLines(rulesOf(P, reg)).map(s => s.replace(/^\u200b/, '')).map(s => s ? '<p>' + lineHtml(s).replace(/ target="_blank" rel="noopener"/g, '') : '<br>');
  lines.push('<div style="clear:both;text-align:center">', `<img:${(imageId || '').trim() || 'xxxxxx'}>`, '</div>');
  if (link) lines.push(`<p>Solve online: <a href="${esc(link)}">SudokuPad</a>`);
  return lines.join('\n');
}
// A solution code made of rows and columns of the solution, read left to right / top to bottom.
// parts: e.g. ['r5', 'c3'].
export function solutionCode(solution, N, parts) {
  const code = [], en = [], de = [];
  for (const p of parts) {
    const k = +p.slice(1) - 1;
    if (p[0] === 'r') { for (let c = 0; c < N; c++) code.push(solution[k * N + c]); en.push(`row ${k + 1} (left to right)`); de.push(`Zeile ${k + 1} (von links nach rechts)`); }
    else { for (let r = 0; r < N; r++) code.push(solution[r * N + k]); en.push(`column ${k + 1} (top to bottom)`); de.push(`Spalte ${k + 1} (von oben nach unten)`); }
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  return { code: code.join(''), en: cap(en.join(', then ')) + '.', de: cap(de.join(', dann ')) + '.' };
}
