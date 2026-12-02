// The puzzle as a PNG (browser only): the image SVG (render/puzzle-svg.js) rasterised so its longer side is `size` px.
import { puzzleImageSvg } from '../render/puzzle-svg.js';

export async function puzzlePng(p, reg, size) {
  const { w, h, svg } = puzzleImageSvg(p, reg), k = size / Math.max(w, h);
  const img = new Image(), url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  img.src = url;
  try {
    await img.decode();
    const cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
    return await new Promise(res => cv.toBlob(res, 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}
