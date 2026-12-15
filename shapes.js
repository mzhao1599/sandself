// Preset shapes (unit square, y down) and the pure-JS brush and fill used by the drawing pad and the tests.

function inPoly(P) {
  return (x, y) => {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [xi, yi] = P[i], [xj, yj] = P[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
}
const starPts = Array.from({ length: 10 }, (_, k) => { const r = k % 2 ? 0.2 : 0.48, a = -Math.PI / 2 + k * Math.PI / 5; return [0.5 + r * Math.cos(a), 0.53 + r * Math.sin(a)]; });
const earL = inPoly([[0.16, 0.44], [0.19, 0.06], [0.43, 0.28]]), earR = inPoly([[0.84, 0.44], [0.81, 0.06], [0.57, 0.28]]);

export const PRESETS = {
  heart: (x, y) => { const X = (x - 0.5) * 2.7, Y = (0.56 - y) * 2.7; return (X * X + Y * Y - 1) ** 3 - X * X * Y ** 3 <= 0; },
  star: inPoly(starPts),
  cat: (x, y) => (x - 0.5) ** 2 + (y - 0.6) ** 2 <= 0.34 ** 2 || earL(x, y) || earR(x, y),
  circle: (x, y) => (x - 0.5) ** 2 + (y - 0.5) ** 2 <= 0.46 ** 2,
  flower: (x, y) => { const t = Math.atan2(y - 0.5, x - 0.5); return Math.hypot(x - 0.5, y - 0.5) <= 0.3 + 0.15 * Math.cos(5 * t) ** 2; },
  moon: (x, y) => (x - 0.5) ** 2 + (y - 0.5) ** 2 <= 0.44 ** 2 && (x - 0.68) ** 2 + (y - 0.4) ** 2 > 0.36 ** 2,
};

export function presetMask(name, N) {
  const f = PRESETS[name], m = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) m[y * N + x] = f((x + 0.5) / N, (y + 0.5) / N) ? 1 : 0;
  return m;
}

// Brush: a round stamp of radius r (cells) along the segment (ax, ay) -> (bx, by). value 1 paints, 0 erases.
export function stroke(m, N, ax, ay, bx, by, r, value = 1) {
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - r)), x1 = Math.min(N - 1, Math.ceil(Math.max(ax, bx) + r));
  const y0 = Math.max(0, Math.floor(Math.min(ay, by) - r)), y1 = Math.min(N - 1, Math.ceil(Math.max(ay, by) + r));
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, r2 = r * r;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + 0.5, py = y + 0.5;
    const t = L2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2)) : 0;
    const ex = px - ax - t * dx, ey = py - ay - t * dy;
    if (ex * ex + ey * ey <= r2) m[y * N + x] = value;
  }
}

// Fill: every cell whose centre is inside the closed path pts ([[x, y], ...] in cells, even-odd).
export function fillPath(m, N, pts, value = 1) {
  if (pts.length < 3) return;
  const inside = inPoly(pts);
  let y0 = N, y1 = 0, x0 = N, x1 = 0;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(N - 1, Math.ceil(y1)); y++)
    for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(N - 1, Math.ceil(x1)); x++)
      if (inside(x + 0.5, y + 0.5)) m[y * N + x] = value;
}

// Rescale an N x N mask to M x M (nearest cell), for switching between the 160 and HD 256 boxes.
export function rescale(m, N, M) {
  const out = new Uint8Array(M * M);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) out[y * M + x] = m[Math.floor((y + 0.5) * N / M) * N + Math.floor((x + 0.5) * N / M)];
  return out;
}
