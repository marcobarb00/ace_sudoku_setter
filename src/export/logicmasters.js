// The text parts of an entry for the Logic Masters puzzle portal (the image is drawn by render/puzzle-svg.js).
import { esc } from '../core/text.js';
import { rulesOf } from '../core/rules.js';
import { ruleLines, lineHtml, styledToHtml, bmpText } from '../core/richtext.js';

// The portal stores text as 3-byte UTF-8, so characters beyond U+FFFF turn into "?": the bold and italic
// Unicode letters of the rules (core/richtext.js) become <b> and <i>, emoji become character references.
// The puzzle text, in the HTML the portal expects: a paragraph per line (a blank line as a line break), the uploaded
// image as <img:ID> (with a link, clicking it opens the puzzle there too), and a link to solve online.
export function lmdHtml(P, reg, { imageId, link }) {
  const lines = ruleLines(rulesOf(P, reg)).map(s => s.replace(/^\u200b/, ''))
    .map(s => s ? '<p>' + styledToHtml(lineHtml(s).replace(/ target="_blank" rel="noopener"/g, '')) : '<br>');
  const img = `<img:${(imageId || '').trim() || 'xxxxxx'}>`;
  lines.push('<div style="clear:both;text-align:center">', link ? `<a href="${esc(link)}">${img}</a>` : img, '</div>');
  if (link) lines.push(`<p>Solve online: <a href="${esc(link)}">SudokuPad</a>`);
  return lines.join('\n');
}
// the title for the portal's title field (plain text): styled letters plain, emoji left out
export const lmdTitle = P => bmpText(P.title || '');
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
