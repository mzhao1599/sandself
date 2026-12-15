// Share links: the shape travels in the #fragment, so it never reaches a server.
// Format (then base64url): byte 1 (format), varint N (box), varint x0, y0, w, h (bounding box), then varint run
// lengths over the box row by row, alternating empty / filled, starting with empty. The poster is computed again from
// the mask, so the link is exact on every device (typed text is not sent: fonts differ between devices).

const FORMAT = 1, MAXN = 256;

function putVar(out, v) { while (v >= 128) { out.push((v & 127) | 128); v >>>= 7; } out.push(v); }

export function encodeMask(mask, N) {
  let x0 = N, y0 = N, x1 = -1, y1 = -1;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (mask[y * N + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const out = [FORMAT]; putVar(out, N);
  if (x1 < 0) { putVar(out, 0); putVar(out, 0); putVar(out, 0); putVar(out, 0); }
  else {
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    for (const v of [x0, y0, w, h]) putVar(out, v);
    let cur = 0, run = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const v = mask[y * N + x] ? 1 : 0;
      if (v === cur) run++; else { putVar(out, run); cur = v; run = 1; }
    }
    putVar(out, run);
  }
  let s = ''; for (const b of out) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Returns { mask, N } or null for anything malformed (the fragment is untrusted input; this never throws).
export function decodeMask(str) {
  try {
    if (typeof str !== 'string' || str.length > 200000 || !/^[\w-]*$/.test(str)) return null;
    const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
    let p = 0;
    const getVar = () => {
      let v = 0, sh = 0;
      for (;;) { if (p >= bin.length || sh > 28) throw 0; const b = bin.charCodeAt(p++); v += (b & 127) * 2 ** sh; if (b < 128) return v; sh += 7; }
    };
    if (getVar() !== FORMAT) return null;
    const N = getVar(); if (N < 8 || N > MAXN) return null;
    const [x0, y0, w, h] = [getVar(), getVar(), getVar(), getVar()];
    const mask = new Uint8Array(N * N);
    if (w === 0 && h === 0) return p === bin.length ? { mask, N } : null;
    if (w < 1 || h < 1 || x0 + w > N || y0 + h > N) return null;
    let k = 0, cur = 0;
    const total = w * h;
    while (k < total) {
      const run = getVar();
      if (run > total - k) return null;
      if (cur) for (let j = k; j < k + run; j++) mask[(y0 + Math.floor(j / w)) * N + x0 + (j % w)] = 1;
      k += run; cur ^= 1;
    }
    return p === bin.length ? { mask, N } : null;
  } catch { return null; }
}
