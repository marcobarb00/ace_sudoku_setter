// A Discord post of the puzzle: the title, the author, a link to solve it, the difficulty in a spoiler and the rules,
// in Discord's markdown.
// Bold and italic Unicode letters (core/richtext.js) become **bold** and *italic*; characters Discord would read
// as formatting are escaped, except inside links.
import { rulesOf } from '../core/rules.js';
import { ruleLines, styledRuns } from '../core/richtext.js';

export const DISCORD_LIMIT = 2000;   // characters in one message (4000 with Nitro)
const MARK = { bold: '**', italic: '*', bolditalic: '***' };
const LINK = /(\[[^\]\n]{1,500}\]\(https?:\/\/[^)\s]{1,2000}\)|https?:\/\/[^\s<>]+)/;
// backslashes before Discord's formatting characters
const escMd = s => s.replace(/[\\*_~`|]/g, '\\$&');

// inline text: styled runs as markdown, the rest escaped. Runs of different styles that touch get a zero-width
// space between them, so that **a***b* doesn't run together.
function inline(s) {
  const runs = styledRuns(s);
  return runs.map((r, k) => {
    const m = MARK[r.style];
    const sep = m && k > 0 && MARK[runs[k - 1].style] && !/\s$/.test(runs[k - 1].text) ? '\u200b' : '';
    return sep + (m ? m + escMd(r.text) + m : escMd(r.text));
  }).join('');
}
// one line: links kept as they are (a [label](link) gets its label formatted), the rest formatted
function line(s) {
  const out = s.split(LINK).map((part, k) => {
    if (k % 2 === 0) return inline(part);
    const m = /^\[([^\]]*)\]\((.*)\)$/.exec(part);
    return m ? `[${inline(m[1])}](${m[2]})` : part;
  }).join('');
  // a # or > at the start of a line would make a heading or a quote
  return out.replace(/^(\s*)([#>])/, '$1\\$2');
}

// opts.link: the SudokuPad link (or none); opts.heading: the title as a heading rather than bold
export function discordText(P, reg, { link, heading = true } = {}) {
  const out = [];
  const title = (P.title || '').trim();
  if (title) out.push(heading ? '# ' + line(title) : '**' + line(title) + '**');
  if ((P.author || '').trim()) out.push('by ' + line(P.author.trim()));
  // the link at the top, above the rules and the picture (Discord shows a pasted picture under the text)
  if (link) out.push(`[Solve it on SudokuPad](${link})`);
  const diff = (P.difficulty || '').trim();
  if (diff) out.push('Difficulty: ||' + line(diff) + '||');
  if (out.length) out.push('');
  for (const l of ruleLines(rulesOf(P, reg))) out.push(line(l.replace(/^\u200b/, '')));
  return out.join('\n');
}
