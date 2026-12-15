// Fuzz: 200 random masks (empty, single cell, 1 x n strips, disconnected specks, full boxes, random blobs, noise,
// brush scribbles, preset pieces), sizes 1..160 and some HD 256. Each: the identity checks of check.mjs (fast ==
// plain, 0..3, e + e = e, e + c = c) and an exact share-link round trip. Then 2000 damaged links must decode to null
// or a valid mask, never throw.
// usage: node test/fuzz.mjs [out.json]   (exit 1 on any failure)
import { writeFileSync } from 'fs';
import { stroke, fillPath, presetMask, PRESETS } from '../shapes.js';
import { encodeMask, decodeMask } from '../share.js';
import { checkMask, rng } from './check.mjs';

const rnd = rng(1215), ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const kinds = {
  empty: N => new Uint8Array(N * N),
  single: N => { const m = new Uint8Array(N * N); m[ri(0, N * N - 1)] = 1; return m; },
  full: N => new Uint8Array(N * N).fill(1),
  strip: N => { const m = new Uint8Array(N * N), y = ri(0, N - 1); for (let x = ri(0, N >> 1); x < N; x++) m[y * N + x] = 1; return m; },
  specks: N => { const m = new Uint8Array(N * N); for (let k = ri(2, 40); k--;) m[ri(0, N * N - 1)] = 1; return m; },
  noise: N => { const p = rnd(); return Uint8Array.from({ length: N * N }, () => (rnd() < p ? 1 : 0)); },
  blobs: N => { const m = new Uint8Array(N * N); for (let k = ri(1, 4); k--;) { const cx = rnd() * N, cy = rnd() * N, r = (0.05 + rnd() * 0.3) * N; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if ((x + .5 - cx) ** 2 + (y + .5 - cy) ** 2 <= r * r) m[y * N + x] = 1; } return m; },
  scribble: N => { const m = new Uint8Array(N * N); let x = rnd() * N, y = rnd() * N; for (let t = ri(1, 30); t--;) { const nx = rnd() * N, ny = rnd() * N; stroke(m, N, x, y, nx, ny, 0.5 + rnd() * N / 12); x = nx; y = ny; } return m; },
  loop: N => { const m = new Uint8Array(N * N); fillPath(m, N, Array.from({ length: ri(3, 30) }, () => [rnd() * N, rnd() * N])); return m; },
  preset: N => { const names = Object.keys(PRESETS), m = presetMask(names[ri(0, names.length - 1)], N); for (let k = ri(0, 20); k--;) stroke(m, N, rnd() * N, rnd() * N, rnd() * N, rnd() * N, rnd() * 3, 0); return m; },
};
const names = Object.keys(kinds), rows = [];
let fails = 0;
for (let k = 0; k < 200; k++) {
  const kind = k < names.length * 2 ? names[k % names.length] : names[ri(0, names.length - 1)];
  const N = k % 25 === 7 ? 256 : [1, 2, 3, 8, 17, 40, 64, 100, 160][ri(0, 8)];
  const mask = kinds[kind](N);
  const r = checkMask(mask, N, N, rnd, 1);
  const N8 = Math.max(8, N), big = new Uint8Array(N8 * N8); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) big[y * N8 + x] = mask[y * N + x];
  const code = encodeMask(big, N8), back = decodeMask(code);
  r.share = !!back && back.N === N8 && back.mask.every((v, i) => v === big[i]);
  const ok = r.ok && r.share;
  rows.push({ k, kind, N, cells: mask.reduce((a, v) => a + v, 0), ok, fastMs: Math.round(r.fastMs), plainMs: Math.round(r.plainMs), linkChars: code.length });
  if (!ok) { fails++; console.log(`FAIL #${k} ${kind} N=${N}`, JSON.stringify(r)); }
}
// damaged links
let throws = 0, bad = 0;
const good = encodeMask(presetMask('heart', 160), 160), alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
for (let k = 0; k < 2000; k++) {
  let s = k % 4 === 0 ? good.slice(0, ri(0, good.length)) : k % 4 === 1 ? Array.from({ length: ri(0, 60) }, () => alpha[ri(0, 63)]).join('')
    : k % 4 === 2 ? good.split('').map(c => (rnd() < 0.02 ? alpha[ri(0, 63)] : c)).join('') : String.fromCharCode(...Array.from({ length: ri(0, 30) }, () => ri(0, 0xffff)));
  try { const d = decodeMask(s); if (d && !(d.mask.length === d.N * d.N && d.N >= 8 && d.N <= 256)) bad++; } catch { throws++; }
}
console.log(`damaged links: ${throws} threw, ${bad} decoded to a bad mask (of 2000)`);
if (throws || bad) fails++;
const by = {}; for (const r of rows) by[r.kind] = (by[r.kind] || 0) + 1;
const heart = good.length, slow = rows.reduce((a, r) => (r.fastMs > a.fastMs ? r : a));
console.log(`200 masks by kind: ${JSON.stringify(by)}; heart-160 link ${heart} chars; slowest: #${slow.k} ${slow.kind} N=${slow.N} ${slow.fastMs} ms`);
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ rows, throws, bad, heartLinkChars: heart }, null, 1));
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
