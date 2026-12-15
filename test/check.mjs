// Shared checks: e is the sandpile identity of the mask. Values 0..3, stab(e + e) = e, stab(e + c) = c for random
// recurrent c (c = stab(3 + random 0..3), recurrent because it is at least the maximal stable pile before settling),
// and the fast solver equals plain toppling.
import { identity, identityPlain, stab } from '../sandpile.js';

export function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

export function checkMask(mask, W, H, rnd, recurrentTries = 2) {
  const t0 = performance.now(); const e = identity(mask, W, H); const fastMs = performance.now() - t0;
  const t1 = performance.now(); const p = identityPlain(mask, W, H); const plainMs = performance.now() - t1;
  const N = W * H, r = { fastMs, plainMs };
  r.plainEq = e.length === p.length && e.every((v, i) => v === p[i]);
  r.inRange = e.every((v, i) => (mask[i] ? v <= 3 : v === 0));
  const ee = new Int32Array(N); for (let i = 0; i < N; i++) ee[i] = 2 * e[i];
  stab(ee, mask, W, H); r.idem = ee.every((v, i) => v === e[i]);
  r.absorbs = true;
  for (let k = 0; k < recurrentTries; k++) {
    const c = new Int32Array(N); for (let i = 0; i < N; i++) if (mask[i]) c[i] = 3 + Math.floor(rnd() * 4);
    stab(c, mask, W, H);
    const ce = Int32Array.from(c); for (let i = 0; i < N; i++) ce[i] += e[i];
    stab(ce, mask, W, H); if (!ce.every((v, i) => v === c[i])) r.absorbs = false;
  }
  r.ok = r.plainEq && r.inRange && r.idem && r.absorbs;
  return r;
}
