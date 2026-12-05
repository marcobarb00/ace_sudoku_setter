// Drawing coordinates: cells are S units wide, with a margin of one cell around the grid for outside clues.
export const S = 64, MG = S;
export const f = v => Math.round(v * 10) / 10;

// Helpers for drawing on an n×n grid. Shared by the board, the exported image and the drawing code of every constraint.
export function geometry(n) {
  const rc = i => [Math.floor(i / n), i % n];
  const tl = i => { const [r, c] = rc(i); return [MG + c * S, MG + r * S]; };
  const ctr = i => { const [x, y] = tl(i); return [x + S / 2, y + S / 2]; };
  const outCtr = (r, c) => [MG + c * S + S / 2, MG + r * S + S / 2];
  // the outline of a set of cells, inset by m
  function cagePath(cells, m) {
    const set = new Set(cells);
    const has = (r, c) => r >= 0 && c >= 0 && r < n && c < n && set.has(r * n + c);
    let d = '';
    for (const i of cells) {
      const [r, c] = rc(i), [x0, y0] = tl(i), x1 = x0 + S, y1 = y0 + S;
      const hs = (dr, dc) => has(r + dr, c + dc);
      if (!hs(-1, 0)) { const xs = !hs(0, -1) ? x0 + m : hs(-1, -1) ? x0 - m : x0; const xe = !hs(0, 1) ? x1 - m : hs(-1, 1) ? x1 + m : x1; d += `M${f(xs)} ${f(y0 + m)}H${f(xe)}`; }
      if (!hs(1, 0)) { const xs = !hs(0, -1) ? x0 + m : hs(1, -1) ? x0 - m : x0; const xe = !hs(0, 1) ? x1 - m : hs(1, 1) ? x1 + m : x1; d += `M${f(xs)} ${f(y1 - m)}H${f(xe)}`; }
      if (!hs(0, -1)) { const ys = !hs(-1, 0) ? y0 + m : hs(-1, -1) ? y0 - m : y0; const ye = !hs(1, 0) ? y1 - m : hs(1, -1) ? y1 + m : y1; d += `M${f(x0 + m)} ${f(ys)}V${f(ye)}`; }
      if (!hs(0, 1)) { const ys = !hs(-1, 0) ? y0 + m : hs(-1, 1) ? y0 - m : y0; const ye = !hs(1, 0) ? y1 - m : hs(1, 1) ? y1 + m : y1; d += `M${f(x1 - m)} ${f(ys)}V${f(ye)}`; }
    }
    return d;
  }
  return { n, S, MG, f, rc, tl, ctr, outCtr, cagePath };
}
