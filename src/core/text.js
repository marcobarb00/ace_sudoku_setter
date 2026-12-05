export const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
export const groupsText = gs => gs.map(g => '{' + g.join(',') + '}').join(', ');
export const listOr = xs => xs.length < 2 ? String(xs[0]) : xs.slice(0, -1).join(', ') + ' or ' + xs[xs.length - 1];
