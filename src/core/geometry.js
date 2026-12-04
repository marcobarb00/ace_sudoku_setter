// Cells are numbered row by row: cell i is in row floor(i / n), column i % n (both from 0).
export const rowOf = (i, n) => Math.floor(i / n);
export const colOf = (i, n) => i % n;
export const insideGrid = (r, c, n) => r >= 0 && c >= 0 && r < n && c < n;
export const cellName = (i, n) => 'r' + (Math.floor(i / n) + 1) + 'c' + (i % n + 1);
export const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];

export function orthNeighbours(cell, n) {
  const r = Math.floor(cell / n), c = cell % n, out = [];
  for (const [dr, dc] of ORTH) if (insideGrid(r + dr, c + dc, n)) out.push((r + dr) * n + c + dc);
  return out;
}

// Compact cell names: r2c45 = r2c4 and r2c5, r13c6 = r1c6 and r3c6.
export function cellsText(cells, n) {
  const rows = new Map(), byCols = new Map();
  for (const c of [...cells].sort((a, b) => a - b)) { const r = Math.floor(c / n) + 1; if (!rows.has(r)) rows.set(r, []); rows.get(r).push(c % n + 1); }
  for (const [r, cs] of rows) { const k = cs.join(''); if (!byCols.has(k)) byCols.set(k, []); byCols.get(k).push(r); }
  return [...byCols].map(([cs, rs]) => `r${rs.join('')}c${cs}`).join(', ');
}

// The cells of a row, column or diagonal read from a clue outside the grid at (r, c) (r or c is -1 or n).
// With a direction d = [dr, dc] the cells are those along the diagonal; without, the row or column it faces.
export function cellsFromOutside(o, d, n) {
  let [r, c] = o; const out = [];
  if (d) {
    if (!Array.isArray(d)) return out;
    const [dr, dc] = d;
    r += dr; c += dc;
    while (insideGrid(r, c, n)) { out.push(r * n + c); r += dr; c += dc; }
    return out;
  }
  if (r < 0) for (let k = 0; k < n; k++) out.push(k * n + c);
  else if (r >= n) for (let k = n - 1; k >= 0; k--) out.push(k * n + c);
  else if (c < 0) for (let k = 0; k < n; k++) out.push(r * n + k);
  else for (let k = n - 1; k >= 0; k--) out.push(r * n + k);
  return out;
}

// A set of cells shifted by each offset [dr, dc] (null where a shifted cell leaves the grid).
export function shiftedCopies(cells, offsets, n) {
  return (offsets || []).map(([dr, dc]) => cells.map(c => {
    const r = Math.floor(c / n) + dr, k = c % n + dc;
    return r >= 0 && k >= 0 && r < n && k < n ? r * n + k : null;
  }));
}
