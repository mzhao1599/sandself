// Every preset at 160 and HD 256, plus random drawn shapes (brush strokes and filled loops, as the pad makes them):
// the identity checks of check.mjs, and the time per preset (fast solver vs plain toppling).
// usage: node test/identity.mjs [out.json]   (exit 1 on any failure)
import { writeFileSync } from 'fs';
import { PRESETS, presetMask, stroke, fillPath } from '../shapes.js';
import { bbox, crop } from '../sandpile.js';
import { checkMask, rng } from './check.mjs';

const rnd = rng(20261215), rows = [];
let fails = 0;
function run(name, mask, N) {
  const b = bbox(mask, N, N), m = b ? crop(mask, N, b) : mask, W = b ? b.w : N, H = b ? b.h : N;
  const r = checkMask(m, W, H, rnd);
  rows.push({ name, N, W, H, cells: m.reduce((a, v) => a + v, 0), ...r, fastMs: Math.round(r.fastMs), plainMs: Math.round(r.plainMs) });
  console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${name.padEnd(14)} box ${N} (${W}x${H}) fast ${Math.round(r.fastMs)} ms, plain ${Math.round(r.plainMs)} ms` +
    (r.ok ? '' : ` plainEq ${r.plainEq} inRange ${r.inRange} e+e=e ${r.idem} e+c=c ${r.absorbs}`));
  if (!r.ok) fails++;
}
for (const N of [160, 256]) {
  for (const name of Object.keys(PRESETS)) run(name, presetMask(name, N), N);
  run('full box', new Uint8Array(N * N).fill(1), N); // the worst case for time
}
// random drawings: 1-4 brush strokes and 0-2 filled loops, brush sizes as on the pad (2-24 at 160)
for (let k = 0; k < 12; k++) {
  const N = k < 9 ? 160 : 256, m = new Uint8Array(N * N), sc = N / 160;
  for (let s = 0, S = 1 + Math.floor(rnd() * 4); s < S; s++) {
    let x = rnd() * N, y = rnd() * N; const r = (2 + rnd() * 22) * sc / 2;
    for (let t = 0; t < 20; t++) { const nx = Math.min(N, Math.max(0, x + (rnd() - 0.5) * N / 4)), ny = Math.min(N, Math.max(0, y + (rnd() - 0.5) * N / 4)); stroke(m, N, x, y, nx, ny, r); x = nx; y = ny; }
  }
  for (let f = 0, F = Math.floor(rnd() * 3); f < F; f++) {
    const cx = rnd() * N, cy = rnd() * N, R = (0.1 + rnd() * 0.3) * N;
    fillPath(m, N, Array.from({ length: 40 }, (_, i) => { const a = 2 * Math.PI * i / 40, rr = R * (0.6 + 0.4 * rnd()); return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; }));
  }
  run(`drawn-${k}`, m, N);
}
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(rows, null, 1));
console.log(fails ? `${fails} FAILED` : `ALL PASS (${rows.length} shapes)`);
process.exit(fails ? 1 : 0);
