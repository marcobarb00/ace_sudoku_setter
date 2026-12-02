// Puzzle (grid) types: what the houses are, how the grid is drawn and exported, and how the rules start.
// A puzzle's type is worked out from the puzzle (gridTypeOf), so the stored format stays as it was.
// To add a type: describe it here and make newPuzzle / gridTypeOf able to produce and recognise it.

// box shapes [height, width] of the sizes that have standard boxes
export const BOX = { 4: [2, 2], 6: [2, 3], 8: [2, 4], 9: [3, 3] };

export function defaultRegions(n) {
  const b = BOX[n], out = new Array(n * n).fill(-1);
  if (!b) return out;
  const [bh, bw] = b, perRow = n / bw;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) out[r * n + c] = Math.floor(r / bh) * perRow + Math.floor(c / bw);
  return out;
}
const sameRegions = (p, n) => JSON.stringify(p.regions) === JSON.stringify(defaultRegions(n));

const SQUISH_OFFSETS = [0, 2, 4];
export function squishBoxes() {
  const boxes = [];
  for (const br of SQUISH_OFFSETS) for (const bc of SQUISH_OFFSETS) {
    const b = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) b.push((br + r) * 7 + bc + c);
    boxes.push(b);
  }
  return boxes;
}
// how many squish boxes overlap at a cell beyond the first (0, 1 or 2)
const squishOverlap = (r, c) => (r === 2 || r === 4 ? 1 : 0) + (c === 2 || c === 4 ? 1 : 0);

export const GRID_TYPES = {
  // n×n with digits 1..n, rows, columns and boxes or painted (jigsaw) regions
  classic: {
    id: 'classic',
    blank(n) { return { size: n, digits: n, squish: false, regions: defaultRegions(n) }; },
    regionOf: (p, cell) => p.regions[cell],
    // the region a line's "within one box" check uses (-1: none)
    runRegionOf: (p, cell) => p.regions[cell],
    // the no-repeat areas besides rows and columns, named for solve steps
    houses(p) {
      const n = p.size, groups = {}, boxes = !!BOX[n] && sameRegions(p, n);
      p.regions.forEach((g, i) => { if (g >= 0) (groups[g] = groups[g] || []).push(i); });
      return Object.keys(groups).map(g => ({ name: `${boxes ? 'box' : 'region'} ${+g + 1}`, cells: groups[g] }));
    },
    // the box shape when the puzzle has standard boxes (disjoint groups need them)
    boxShape: p => BOX[p.size] || null,
    canPaintRegions: true,
    rulesIntro(p) {
      const D = p.digits, n = p.size, hasRegions = p.regions.some(r => r >= 0);
      return `Normal sudoku rules apply: place the digits 1–${D} once each in every row, column${hasRegions ? ' and ' + (BOX[n] && sameRegions(p, n) ? 'box' : 'bold region') : ''}.`;
    },
    shadeSvg: () => '',
    bordersSvg(p, g) {
      const N = p.size, { S, tl, rc } = g;
      let d = '';
      for (let i = 0; i < N * N; i++) {
        const [r, c] = rc(i), [x, y] = tl(i);
        if (c < N - 1 && p.regions[i] !== p.regions[i + 1]) d += `M${x + S} ${y}V${y + S}`;
        if (r < N - 1 && p.regions[i] !== p.regions[i + N]) d += `M${x} ${y + S}H${x + S}`;
      }
      return `<path d="${d}" stroke="#222" stroke-width="3" stroke-linecap="square"/>`;
    },
    toSCL(p, b) {
      const groups = new Map();
      p.regions.forEach((g, i) => { if (g >= 0) { if (!groups.has(g)) groups.set(g, []); groups.get(g).push(b.rc(i)); } });
      b.out.regions = [...groups.values()];
      // no regions painted (5×5, 7×7): one region of the whole grid still gives it a bold outer border
      if (!b.out.regions.length) b.out.regions.push(Array.from({ length: p.size * p.size }, (_, i) => b.rc(i)));
    }
  },
  // Squishdoku: a 7×7 grid with digits 1–9 and nine overlapping 3×3 boxes
  squish: {
    id: 'squish',
    blank() { return { size: 7, digits: 9, squish: true, regions: new Array(49).fill(-1) }; },
    regionOf: (p, cell) => { const r = Math.floor(cell / 7), c = cell % 7; return Math.floor(r / 3) * 3 + Math.floor(c / 3); },
    runRegionOf: () => -1,   // boxes overlap
    houses: () => squishBoxes().map((cells, k) => ({ name: `box ${k + 1}`, cells })),
    boxShape: () => null,
    canPaintRegions: false,
    rulesIntro: () => 'Squishdoku: place the digits 1–9 once each in every 3×3 box (the nine boxes overlap). Digits may not repeat in any row or column.',
    // shade the cells where boxes overlap
    shadeSvg(p, g) {
      const { S, tl, rc } = g;
      let s = '';
      for (let i = 0; i < 49; i++) { const [r, c] = rc(i); const k = squishOverlap(r, c); if (k) { const [x, y] = tl(i); s += `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="#efe9dc" fill-opacity="${k === 2 ? 1 : .6}"/>`; } }
      return s;
    },
    bordersSvg(p, g) {
      const { S, MG } = g, G = 7 * S;
      let d = '';
      for (const k of [2, 3, 4, 5]) d += `M${MG + k * S} ${MG}V${MG + G}M${MG} ${MG + k * S}H${MG + G}`;
      return `<path d="${d}" stroke="#222" stroke-width="2.2"/>`;
    },
    toSCL(p, b) {
      for (const box of squishBoxes()) b.out.regions.push(box.map(b.rc));
      for (let i = 0; i < 49; i++) {
        const [r, c] = b.rc(i), k = squishOverlap(r, c);
        if (k) b.out.underlays.push({ center: b.ctr(i), width: 1, height: 1, backgroundColor: b.hexA('#efe9dc', k === 2 ? 1 : .6) });
      }
    }
  }
};
export const gridTypeOf = p => p.squish ? GRID_TYPES.squish : GRID_TYPES.classic;
export const regionOf = (p, cell) => gridTypeOf(p).regionOf(p, cell);
