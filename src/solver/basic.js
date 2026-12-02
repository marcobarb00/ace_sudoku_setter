// What placed digits rule out on their own, with no constraint logic: for auto-removing pencil marks,
// "Fill candidates", and the steps of the logic solver.

// What placing v in a cell rules out right away: v in every no-repeat group it is in, and
// whatever a global pair rule (anti-knight, non-consecutive, …) forbids next to it.
export function seenElims(M, cell, v) {
  const out = new Map(), b = 1 << v;
  for (const ci of M.cellCons[cell]) {
    const con = M.cons[ci];
    if (con.k === 0) { for (const c of con.cells) if (c !== cell) out.set(c, (out.get(c) || 0) | b); }
    else if (con.k === 1 && con.src && con.src.kind === 'global') {
      const first = con.cells[0] === cell, other = first ? con.cells[1] : con.cells[0];
      const rm = M.FULL & ~(first ? con.fwd[v] : con.rev[v]);
      if (rm) out.set(other, (out.get(other) || 0) | rm);
    }
  }
  return out;
}
// "Fill candidates": every digit a placed digit doesn't rule out.
export function basicCand(M, digits) {
  const cand = new Uint16Array(M.N).fill(M.FULL);
  for (let i = 0; i < M.N; i++) if (digits[i]) cand[i] = 1 << digits[i];
  for (let i = 0; i < M.N; i++) if (digits[i]) for (const [c, m] of seenElims(M, i, digits[i])) if (!digits[c]) cand[c] &= ~m;
  return cand;
}

// The cells whose digits break a rule (for highlighting). vals: a digit or 0 per cell.
export function findConflicts(M, vals) {
  const bad = new Set();
  for (let i = 0; i < M.N; i++) if (vals[i] && !(M.unary[i] & (1 << vals[i]))) bad.add(i);
  for (const con of M.cons) {
    const cells = con.cells;
    if (con.k === 0) {
      const seen = {};
      for (const c of cells) { const v = vals[c]; if (!v) continue; if (seen[v] != null) { bad.add(c); bad.add(seen[v]); } else seen[v] = c; }
    } else if (con.k === 1) {
      const a = vals[cells[0]], b = vals[cells[1]];
      if (a && b && !(con.fwd[a] & (1 << b))) { bad.add(cells[0]); bad.add(cells[1]); }
    } else {
      const v = cells.map(c => vals[c]);
      if (v.some(x => x) && !con.test(v)) cells.forEach(c => { if (vals[c]) bad.add(c); });
    }
  }
  return bad;
}
