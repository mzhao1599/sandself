// Abelian sandpile identity of a shape. The shape is a mask (1 = cell of the pile); every cell outside it is a sink.
// identity = stab(6 - stab(6)) on the mask (the classic stab(2m - stab(2m)) with m = 3 everywhere).
//
// stab() is plain toppling. identity() speeds it up by toppling most grains in bulk first: it solves L u = a - 3
// with conjugate gradients and rounds u down past a proven error bound, so U never exceeds the true toppling count
// (see bulk()). Toppling any such U first and then stabilizing gives exactly stab(a) (least action principle). So the
// shortcut never changes the answer; test/identity.mjs also checks it against plain toppling.

const SINK = -1e9;

// Pad a W x H mask by one sink cell on each side; a: values on the mask (or a constant).
function pad(mask, W, H, a) {
  const PW = W + 2, P = new Int32Array(PW * (H + 2)).fill(SINK);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (mask[i]) P[(y + 1) * PW + x + 1] = typeof a === 'number' ? a : a[i];
  }
  return P;
}
function unpad(P, mask, W, H) {
  const PW = W + 2, a = new Int32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) a[y * W + x] = P[(y + 1) * PW + x + 1];
  return a;
}

// Stabilize a padded grid in place (sinks hold SINK, so they never topple). Returns the number of topplings.
// tick(topples) is called about every 2^20 topplings.
export function stabPadded(a, PW, tick) {
  const N = a.length, stack = new Int32Array(N + 8);
  let sp = 0, cnt = 0, next = 1 << 20;
  for (let i = 0; i < N; i++) if (a[i] >= 4) stack[sp++] = i;
  while (sp > 0) {
    const i = stack[--sp], v = a[i], t = v >> 2;
    if (t === 0) continue;
    a[i] = v & 3; cnt += t;
    let j = i - 1, o = a[j]; a[j] = o + t; if (o < 4 && o + t >= 4) stack[sp++] = j;
    j = i + 1; o = a[j]; a[j] = o + t; if (o < 4 && o + t >= 4) stack[sp++] = j;
    j = i - PW; o = a[j]; a[j] = o + t; if (o < 4 && o + t >= 4) stack[sp++] = j;
    j = i + PW; o = a[j]; a[j] = o + t; if (o < 4 && o + t >= 4) stack[sp++] = j;
    if (tick && cnt >= next) { tick(cnt); next = cnt + (1 << 20); }
  }
  return cnt;
}

// Plain stabilization of a W x H config on the mask (a is overwritten). The reference the fast path is checked against.
export function stab(a, mask, W, H) {
  const P = pad(mask, W, H, a); stabPadded(P, W + 2);
  a.set(unpad(P, mask, W, H)); return a;
}

export function identityPlain(mask, W, H) {
  const P = pad(mask, W, H, 6); stabPadded(P, W + 2); const s = unpad(P, mask, W, H);
  const b = new Int32Array(W * H); for (let i = 0; i < W * H; i++) if (mask[i]) b[i] = 6 - s[i];
  return Uint8Array.from(stab(b, mask, W, H));
}

// Conjugate gradients for L u = rhs on the mask (L = 4 - neighbours inside the mask; Dirichlet outside).
function cg(mask, W, H, rhs, tick) {
  const N = W * H, u = new Float64Array(N), r = new Float64Array(N), p = new Float64Array(N), Ap = new Float64Array(N);
  let rs = 0;
  for (let i = 0; i < N; i++) { r[i] = mask[i] ? rhs[i] : 0; p[i] = r[i]; rs += r[i] * r[i]; }
  const rs0 = rs, tol = 1e-18 * rs0; // relative residual 1e-9
  for (let k = 0; k < 4000 && rs > tol; k++) {
    let pAp = 0;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      if (!mask[i]) { Ap[i] = 0; continue; }
      let s = 4 * p[i];
      if (x > 0) s -= p[i - 1]; if (x < W - 1) s -= p[i + 1]; if (y > 0) s -= p[i - W]; if (y < H - 1) s -= p[i + W];
      Ap[i] = s; pAp += p[i] * s; // p is 0 outside the mask, so no mask test is needed on neighbours
    }
    const al = rs / pAp; let rn = 0;
    for (let i = 0; i < N; i++) { u[i] += al * p[i]; r[i] -= al * Ap[i]; rn += r[i] * r[i]; }
    const be = rn / rs; rs = rn;
    for (let i = 0; i < N; i++) p[i] = r[i] + be * p[i];
    if (tick && (k & 15) === 0) tick(Math.min(1, Math.log(rs0 / Math.max(rs, 1e-300)) / Math.log(rs0 / tol)));
  }
  return u;
}

// Bulk-topple a (W x H, a >= 3 on the mask) by a certified lower bound U of its toppling count u*; returns a - L U.
// The real solution v of L v = a - 3 is <= u* (L u* = a - s >= a - 3, and L^-1 is entrywise >= 0). The CG answer
// differs from v by at most G * max|residual|, where G = R^2 / 4 bounds L^-1's row sums (phi = (R^2 - |x - c|^2) / 4
// has L phi = 1 and phi >= 0 on the box and its border). So U = floor(u - err) <= v <= u*. Cells of a - L U may be
// negative; least action still gives stab(a - L U) = stab(a) for any U <= u*.
function bulk(a, mask, W, H, tick) {
  const N = W * H, rhs = new Float64Array(N);
  for (let i = 0; i < N; i++) if (mask[i]) rhs[i] = a[i] - 3;
  const u = cg(mask, W, H, rhs, tick);
  let res = 0;
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    if (!mask[i]) continue;
    let s = 4 * u[i];
    if (x > 0) s -= u[i - 1]; if (x < W - 1) s -= u[i + 1]; if (y > 0) s -= u[i - W]; if (y < H - 1) s -= u[i + W];
    res = Math.max(res, Math.abs(rhs[i] - s));
  }
  const R2 = ((W + 3) / 2) ** 2 + ((H + 3) / 2) ** 2, err = (R2 / 4) * res * (1 + 1e-6) + 1e-6;
  const U = new Int32Array(N);
  for (let i = 0; i < N; i++) if (mask[i]) U[i] = Math.max(0, Math.floor(u[i] - err));
  const out = new Int32Array(N);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    if (!mask[i]) continue;
    let s = a[i] - 4 * U[i];
    if (x > 0) s += U[i - 1]; if (x < W - 1) s += U[i + 1]; if (y > 0) s += U[i - W]; if (y < H - 1) s += U[i + W];
    out[i] = s;
  }
  return out;
}

// The identity of the mask, fast. progress(f), f in [0, 1], is called along the way.
export function identity(mask, W, H, progress = () => {}) {
  const N = W * H;
  let area = 0; for (let i = 0; i < N; i++) area += mask[i] ? 1 : 0;
  if (!area) return new Uint8Array(N);
  const stabPhase = (lo, hi) => t => progress(lo + (hi - lo) * (1 - Math.exp(-t / (area * 8))));
  const six = new Int32Array(N); for (let i = 0; i < N; i++) if (mask[i]) six[i] = 6;
  const a1 = bulk(six, mask, W, H, f => progress(0.4 * f));
  const P = pad(mask, W, H, a1); stabPadded(P, W + 2, stabPhase(0.4, 0.5)); const s1 = unpad(P, mask, W, H);
  const b = new Int32Array(N); for (let i = 0; i < N; i++) if (mask[i]) b[i] = 6 - s1[i];
  const b1 = bulk(b, mask, W, H, f => progress(0.5 + 0.4 * f));
  const Q = pad(mask, W, H, b1); stabPadded(Q, W + 2, stabPhase(0.9, 1)); const e = unpad(Q, mask, W, H);
  progress(1);
  return Uint8Array.from(e);
}

// Shape helpers shared by the worker, the page and the tests.
export function bbox(mask, W, H) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return x1 < 0 ? null : { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
export function crop(mask, W, b) {
  const m = new Uint8Array(b.w * b.h);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) m[y * b.w + x] = mask[(y + b.y0) * W + x + b.x0];
  return m;
}
// Nearest-neighbour downscale so the longer side is at most S (for the quick preview).
export function shrink(mask, W, H, S) {
  const f = Math.max(1, Math.max(W, H) / S), w = Math.max(1, Math.round(W / f)), h = Math.max(1, Math.round(H / f));
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = mask[Math.min(H - 1, Math.floor((y + 0.5) * f)) * W + Math.min(W - 1, Math.floor((x + 0.5) * f))];
  return { mask: m, W: w, H: h };
}

// "Draw it thicker": true when the poster would be nearly one colour AND the shape is thin. A thick disc is also
// mostly one colour (a big flat square in the middle) but is rich at the edge, so colour share alone is not enough.
// thin: the deepest a cell may sit from the edge (the page passes box / 40, i.e. the default brush, 4 cells at 160).
export function looksDull(mask, e, W, H, thin = 4) {
  const c = [0, 0, 0, 0]; let area = 0, maxDepth = 0;
  const dist = new Int32Array(W * H); // chessboard distance to the outside, two passes
  for (let pass = 0; pass < 2; pass++) for (let k = 0; k < W * H; k++) {
    const i = pass ? W * H - 1 - k : k, x = i % W, y = (i - x) / W;
    if (!mask[i]) { dist[i] = 0; continue; }
    const nb = pass ? [x < W - 1 ? dist[i + 1] : 0, y < H - 1 ? dist[i + W] : 0, x < W - 1 && y < H - 1 ? dist[i + W + 1] : 0, x > 0 && y < H - 1 ? dist[i + W - 1] : 0]
                    : [x > 0 ? dist[i - 1] : 0, y > 0 ? dist[i - W] : 0, x > 0 && y > 0 ? dist[i - W - 1] : 0, x < W - 1 && y > 0 ? dist[i - W + 1] : 0];
    dist[i] = pass ? Math.min(dist[i], 1 + Math.min(...nb)) : 1 + Math.min(...nb);
  }
  for (let i = 0; i < W * H; i++) if (mask[i]) { area++; c[e[i]]++; if (dist[i] > maxDepth) maxDepth = dist[i]; }
  if (!area) return false;
  return Math.max(...c) / area >= 0.75 && maxDepth <= thin;
}
