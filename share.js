// Share links: the shape travels in the #fragment, so it never reaches a server.
// Format (then base64url): byte 1 (format), varint N (box), varint x0, y0, w, h (bounding box), then varint run
// lengths over the box row by row, alternating empty / filled, starting with empty. The poster is computed again from
// the mask, so the link is exact on every device (typed text is not sent: fonts differ between devices).

import { bbox } from './sandpile.js';

const FORMAT = 1, MAXN = 256;

function putVar(out, v) { while (v >= 128) { out.push((v & 127) | 128); v >>>= 7; } out.push(v); }

export function encodeMask(mask, N) {
  const b = bbox(mask, N, N), out = [FORMAT]; putVar(out, N);
  if (!b) for (let k = 0; k < 4; k++) putVar(out, 0);
  else {
    for (const v of [b.x0, b.y0, b.w, b.h]) putVar(out, v);
    let cur = 0, run = 0;
    for (let y = b.y0; y < b.y0 + b.h; y++) for (let x = b.x0; x < b.x0 + b.w; x++) {
      const v = mask[y * N + x] ? 1 : 0;
      if (v === cur) run++; else { putVar(out, run); cur = v; run = 1; }
    }
    putVar(out, run);
  }
  let s = ''; for (const byte of out) s += String.fromCharCode(byte);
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

// Titles: at most 24 code points (never half an emoji), no control, bidi or lone-surrogate characters.
export function cleanTitle(t) {
  const clean = String(t ?? '').replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, '').replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');
  return Array.from(clean).slice(0, 24).join('').trim();
}

// A page address fragment -> what the page should load. Never throws.
// { damaged, shape: { N, mask, title } | null, pal: number | null }
export function parseHash(hash, nPalettes) {
  const q = new URLSearchParams(String(hash).replace(/^#/, ''));
  const enc = q.get('s'), s = enc && decodeMask(enc), p = q.get('p');
  const pal = p !== null && /^\d+$/.test(p) && +p < nPalettes ? +p : null;
  if (!s) return { damaged: !!enc, shape: null, pal };
  return { damaged: false, shape: { N: s.N === 256 ? 256 : 160, from: s.N, mask: s.mask, title: cleanTitle(q.get('t')) || 'my shape' }, pal };
}
