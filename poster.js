// Poster drawing (page view, PNG export and the social card all use this). Cells are drawn as crisp squares.

// c: colours for 0, 1, 2, 3 grains. Value 2 usually covers the most area (flat middles), so it gets the calm colour.
export const PALETTES = [
  { name: 'Riso', bg: '#f8f3e9', ink: '#1f2a44', soft: '#6b6f7b', c: ['#1f2a44', '#2e86ab', '#f2c14e', '#e4572e'] },
  { name: 'Night', bg: '#0f1626', ink: '#f3efe6', soft: '#9aa3b5', c: ['#f3efe6', '#e0a458', '#24395c', '#6fb1d6'] },
  { name: 'Blossom', bg: '#fff8f5', ink: '#3d1f3d', soft: '#8a6a7f', c: ['#3d1f3d', '#c25b8b', '#f6d0d6', '#8e3b63'] },
  { name: 'Forest', bg: '#f4f2ea', ink: '#1b3022', soft: '#66705f', c: ['#1b3022', '#c9a227', '#9cbf6b', '#3f6b3a'] },
  { name: 'Ink', bg: '#fbfaf7', ink: '#111114', soft: '#6e6e74', c: ['#111114', '#7a7a84', '#e4e0d6', '#3a3a42'] },
];

const hex = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16));

// The pile as a W x H image (outside the shape is transparent).
export function pileCanvas(e, mask, W, H, pal) {
  const cv = new OffscreenCanvasOr(W, H), ctx = cv.getContext('2d'), img = ctx.createImageData(W, H);
  const cols = pal.c.map(hex);
  for (let i = 0; i < W * H; i++) if (mask[i]) { const c = cols[e[i]]; img.data.set([c[0], c[1], c[2], 255], i * 4); }
  ctx.putImageData(img, 0, 0);
  return cv;
}
function OffscreenCanvasOr(w, h) {
  if (typeof document !== 'undefined') return Object.assign(document.createElement('canvas'), { width: w, height: h });
  return new OffscreenCanvas(w, h);
}

// Draw a pile scaled by an integer factor, centred in the box (bx, by, bw, bh). Returns the scale used.
export function drawPile(ctx, pile, bx, by, bw, bh) {
  const s = Math.max(1, Math.floor(Math.min(bw / pile.width, bh / pile.height)));
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(pile, Math.round(bx + (bw - pile.width * s) / 2), Math.round(by + (bh - pile.height * s) / 2), pile.width * s, pile.height * s);
  return s;
}

// Portrait poster, width x height (3:4). info: { title, cells, box }.
export function drawPoster(cv, pile, pal, info) {
  const ctx = cv.getContext('2d'), w = cv.width, h = cv.height, m = Math.round(w * 0.08);
  ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, w, h);
  drawPile(ctx, pile, m, m, w - 2 * m, h * 0.68 - m);
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = pal.ink;
  ctx.font = `600 ${Math.round(w * 0.06)}px Georgia, "Times New Roman", serif`;
  ctx.fillText(info.title || 'my shape', w / 2, h * 0.79, w - 2 * m);
  ctx.fillStyle = pal.soft;
  ctx.font = `${Math.round(w * 0.024)}px Georgia, "Times New Roman", serif`;
  ctx.fillText(`the sandpile identity of this shape: ${info.cells.toLocaleString('en-US')} cells`, w / 2, h * 0.845, w - 2 * m);
  ctx.fillText('add it to any stable pile on the shape and that pile comes back unchanged', w / 2, h * 0.88, w - 2 * m);
  ctx.font = `${Math.round(w * 0.02)}px ui-monospace, Menlo, monospace`;
  ctx.fillText('maxzhao.us/sandself', w / 2, h - m * 0.6, w - 2 * m);
}
