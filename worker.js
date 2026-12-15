// Solver worker: { id, mask, N } in; posts { id, kind: 'preview' | 'progress' | 'done', ... } back.
import { identity, bbox, crop, shrink } from './sandpile.js';

onmessage = ({ data: { id, mask, N } }) => {
  const b = bbox(mask, N, N);
  if (!b) { postMessage({ id, kind: 'done', empty: true }); return; }
  const m = crop(mask, N, b);
  // Quick look first: the identity of a coarse copy (a different, smaller pile), shown labelled as a preview.
  if (Math.max(b.w, b.h) > 64) {
    const s = shrink(m, b.w, b.h, 56);
    postMessage({ id, kind: 'preview', e: identity(s.mask, s.W, s.H), mask: s.mask, W: s.W, H: s.H });
  }
  const t0 = performance.now();
  let last = 0;
  const e = identity(m, b.w, b.h, f => { if (f - last >= 0.01) { last = f; postMessage({ id, kind: 'progress', f }); } });
  postMessage({ id, kind: 'done', e, mask: m, W: b.w, H: b.h, ms: Math.round(performance.now() - t0) });
};
