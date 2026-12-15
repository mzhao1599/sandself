import { PRESETS, presetMask, stroke, fillPath, rescale } from './shapes.js';
import { encodeMask, cleanTitle, parseHash } from './share.js';
import { PALETTES, pileCanvas, drawPoster, drawPile } from './poster.js';
import { looksDull } from './sandpile.js';

const $ = id => document.getElementById(id);
const pad = $('pad'), poster = $('poster');
const EXPORT_W = 3000, EXPORT_H = 4000; // 10 x 13.3 in at 300 dpi; under the iOS canvas limit (16.7 Mpx)

const state = { N: 160, mask: presetMask('heart', 160), tool: 'fill', pal: 0, title: 'heart', undo: [], result: null, job: 0, notice: '' };
let worker = null, timer = 0, path = null, last = null, padImg = null;
const padOff = document.createElement('canvas');

// ---------- drawing pad ----------
function drawPad() {
  const r = pad.getBoundingClientRect(), dpr = devicePixelRatio || 1, px = Math.round(r.width * dpr);
  if (pad.width !== px) { pad.width = px; pad.height = px; }
  const ctx = pad.getContext('2d'), N = state.N;
  if (padImg?.width !== N) { padImg = new ImageData(N, N); padOff.width = padOff.height = N; }
  const px32 = new Uint32Array(padImg.data.buffer), ink = new Uint32Array(Uint8Array.of(31, 42, 68, 255).buffer)[0];
  for (let i = 0; i < N * N; i++) px32[i] = state.mask[i] ? ink : 0;
  padOff.getContext('2d').putImageData(padImg, 0, 0);
  ctx.clearRect(0, 0, px, px); ctx.imageSmoothingEnabled = false; ctx.drawImage(padOff, 0, 0, px, px);
  if (path && path.length > 1) {
    ctx.strokeStyle = '#c8452b'; ctx.lineWidth = 2 * dpr; ctx.beginPath();
    path.forEach(([x, y], k) => ctx[k ? 'lineTo' : 'moveTo'](x * px / N, y * px / N)); ctx.stroke();
  }
}
const cell = ev => { const r = pad.getBoundingClientRect(); return [(ev.clientX - r.left) * state.N / r.width, (ev.clientY - r.top) * state.N / r.height]; };
const brushR = () => +$('size').value * state.N / 160 / 2;
const paint = () => (state.tool === 'erase' ? 0 : 1);
function pushUndo() { state.undo.push({ mask: state.mask.slice(), title: state.title }); if (state.undo.length > 40) state.undo.shift(); }

pad.addEventListener('pointerdown', ev => {
  if (ev.button > 0) return;
  pad.setPointerCapture(ev.pointerId); pushUndo(); state.title = 'my shape'; invalidate();
  last = cell(ev);
  if (state.tool === 'fill') path = [last];
  else stroke(state.mask, state.N, ...last, ...last, brushR(), paint());
  drawPad();
});
pad.addEventListener('pointermove', ev => {
  if (!last) return;
  const p = cell(ev);
  if (state.tool === 'fill') path.push(p);
  else stroke(state.mask, state.N, ...last, ...p, brushR(), paint());
  last = p; drawPad();
});
const up = () => {
  if (!last) return;
  if (path) { fillPath(state.mask, state.N, path); if (path.length < 3) stroke(state.mask, state.N, ...last, ...last, brushR()); }
  path = null; last = null; drawPad(); solveSoon();
};
pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);

document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => {
  state.tool = b.dataset.tool;
  document.querySelectorAll('[data-tool]').forEach(o => o.setAttribute('aria-pressed', o === b));
});
$('undo').onclick = () => {
  if (!state.undo.length) return;
  const u = state.undo.pop(); state.mask = u.mask; state.title = u.title;
  if (state.mask.length !== state.N ** 2) state.mask = rescale(state.mask, Math.sqrt(state.mask.length), state.N);
  drawPad(); solveSoon();
};
$('clear').onclick = () => { pushUndo(); state.mask = new Uint8Array(state.N ** 2); state.title = 'my shape'; drawPad(); solveSoon(); };

for (const name of Object.keys(PRESETS)) {
  const b = Object.assign(document.createElement('button'), { textContent: name[0].toUpperCase() + name.slice(1) });
  b.onclick = () => { pushUndo(); state.mask = presetMask(name, state.N); state.title = name; drawPad(); solveSoon(0); };
  $('presets').append(b);
}

// A letter or word, drawn in a heavy font into the box (only the mask is shared, so fonts never change a link).
function wordMask(text, N) {
  const cv = Object.assign(document.createElement('canvas'), { width: N, height: N }), ctx = cv.getContext('2d');
  ctx.font = '900 100px "Arial Black", "Helvetica Neue", Arial, sans-serif';
  const m = ctx.measureText(text), w = m.width, h = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) || 72;
  const s = Math.min(0.92 * N / w, 0.8 * N / h);
  ctx.font = `900 ${100 * s}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, N / 2, N / 2 + s * ((m.actualBoundingBoxAscent || 72) - (m.actualBoundingBoxDescent || 0)) / 2);
  const d = ctx.getImageData(0, 0, N, N).data, out = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) out[i] = d[i * 4 + 3] >= 128 ? 1 : 0;
  return out;
}
$('wordForm').onsubmit = ev => {
  ev.preventDefault();
  const t = $('word').value.trim(); if (!t) return;
  pushUndo(); state.mask = wordMask(t, state.N); state.title = t; drawPad(); solveSoon(0);
};

document.querySelectorAll('[data-box]').forEach(b => b.onclick = () => {
  const N = +b.dataset.box; if (N === state.N) return;
  state.mask = rescale(state.mask, state.N, N); state.N = N;
  boxUI(); drawPad(); solveSoon(0);
});
function boxUI() {
  document.querySelectorAll('[data-box]').forEach(o => o.setAttribute('aria-pressed', +o.dataset.box === state.N));
  $('boxNote').textContent = state.N === 256 ? 'Finer detail: a few seconds on a laptop, up to about 25 s on a slow phone.' : 'Fast everywhere.';
}

// ---------- solving ----------
// Any edit: the old poster no longer matches the pad, so it can't be downloaded and a still-running old job is ignored.
function invalidate() { state.result = null; state.job++; $('png').disabled = true; }
function solveSoon(ms = 250) { invalidate(); clearTimeout(timer); timer = setTimeout(solve, ms); }
function solve() {
  if (worker) worker.terminate(); // a new shape cancels the old job
  const url = new URL('./worker.js', import.meta.url);
  worker = new Worker(url, { type: 'module' });
  const id = ++state.job;
  setBar(0.02); $('status').textContent = 'Toppling sand…'; $('png').disabled = true;
  worker.onmessage = ({ data: d }) => {
    if (d.id !== id) return;
    if (d.kind === 'progress') setBar(d.f);
    else if (d.kind === 'preview') { show(d, true); }
    else if (d.kind === 'done') {
      setBar(1); worker.terminate(); worker = null;
      if (d.empty) { state.result = null; blank(); clearHash(); $('status').textContent = 'Draw a shape to begin.'; return; }
      state.result = d; show(d, false);
      $('png').disabled = false;
      $('status').textContent = state.notice + `Exact identity of ${count(d.mask).toLocaleString('en-US')} cells, ${d.W} x ${d.H}, in ${(d.ms / 1000).toFixed(1)} s.`;
      state.notice = '';
      $('hint').hidden = !looksDull(d.mask, d.e, d.W, d.H, state.N / 40);
      writeHash();
    }
  };
  worker.onerror = ev => { $('status').textContent = 'The solver stopped: ' + (ev.message || 'unknown error') + '. Reload the page.'; };
  worker.postMessage({ id, mask: state.mask, N: state.N });
}
const count = m => m.reduce((a, b) => a + b, 0);
function setBar(f) { $('bar').style.width = (100 * f).toFixed(1) + '%'; }
function blank() {
  const ctx = poster.getContext('2d'), p = PALETTES[state.pal];
  ctx.fillStyle = p.bg; ctx.fillRect(0, 0, poster.width, poster.height); $('tag').textContent = ''; $('hint').hidden = true;
}
function show(d, preview) {
  const p = PALETTES[state.pal];
  drawPoster(poster, pileCanvas(d.e, d.mask, d.W, d.H, p), p, { title: state.title, cells: count(d.mask), preview }); // a preview is a coarser copy: no cell count, no identity caption
  $('tag').textContent = preview ? 'Quick preview of a coarser copy. The exact poster is coming…' : '';
}

for (const [k, p] of PALETTES.entries()) {
  const b = document.createElement('button');
  b.setAttribute('aria-label', p.name + ' colours'); b.title = p.name; b.setAttribute('aria-pressed', k === state.pal);
  for (const c of [p.bg, ...p.c]) b.append(Object.assign(document.createElement('span'), { style: `background:${c}` }));
  b.onclick = () => {
    state.pal = k; document.querySelectorAll('#swatches button').forEach(o => o.setAttribute('aria-pressed', o === b));
    if (state.result) { show(state.result, false); writeHash(); }
  };
  $('swatches').append(b);
}

// ---------- export and share ----------
$('png').onclick = () => {
  const d = state.result; if (!d) return;
  const p = PALETTES[state.pal], cv = Object.assign(document.createElement('canvas'), { width: EXPORT_W, height: EXPORT_H });
  drawPoster(cv, pileCanvas(d.e, d.mask, d.W, d.H, p), p, { title: state.title, cells: count(d.mask) });
  cv.toBlob(blob => {
    if (!blob) { $('status').textContent = 'This browser could not make the PNG.'; return; }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `sandself-${(state.title || 'shape').replace(/[^\w-]+/g, '_')}.png` });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    $('status').textContent = `Poster saved: ${EXPORT_W} x ${EXPORT_H} px (prints sharp at 10 x 13 in).`;
  }, 'image/png');
};
function clearHash() { history.replaceState(null, '', location.pathname + location.search); }
function writeHash() {
  const title = cleanTitle(state.title), t = title && title !== 'my shape' ? '&t=' + encodeURIComponent(title) : '';
  history.replaceState(null, '', `#s=${encodeMask(state.mask, state.N)}&p=${state.pal}${t}`);
}
$('link').onclick = async () => {
  writeHash();
  try { await navigator.clipboard.writeText(location.href); $('status').textContent = 'Link copied. It rebuilds this exact poster.'; }
  catch { $('status').textContent = 'Copy this page address to share the poster.'; }
};
function readHash() {
  const h = parseHash(location.hash, PALETTES.length);
  if (h.shape) {
    state.N = h.shape.N; state.mask = h.shape.from === state.N ? h.shape.mask : rescale(h.shape.mask, h.shape.from, state.N);
    state.title = h.shape.title; boxUI();
  } else if (h.damaged) { // a damaged link still loads something real: the heart, in the current box
    state.mask = presetMask('heart', state.N); state.title = 'heart'; state.notice = 'That link was damaged, so here is a heart instead. ';
  }
  if (h.pal !== null) state.pal = h.pal;
  document.querySelectorAll('#swatches button').forEach((o, k) => o.setAttribute('aria-pressed', k === state.pal));
}

// ?og: the page becomes the 1200 x 630 social card (for og.png from a headless browser screenshot).
async function socialCard() {
  const { identity, bbox, crop } = await import('./sandpile.js');
  const N = 150, m0 = presetMask('heart', N), b = bbox(m0, N, N), m = crop(m0, N, b), e = identity(m, b.w, b.h), p = PALETTES[0];
  const cv = Object.assign(document.createElement('canvas'), { width: 1200, height: 630 }), ctx = cv.getContext('2d');
  ctx.fillStyle = p.bg; ctx.fillRect(0, 0, 1200, 630);
  drawPile(ctx, pileCanvas(e, m, b.w, b.h, p), 40, 30, 570, 570);
  ctx.fillStyle = p.ink; ctx.font = '600 92px Georgia, serif'; ctx.fillText('Sandself', 650, 250);
  ctx.fillStyle = p.soft; ctx.font = '34px Georgia, serif';
  ['Draw any shape. Get the one', 'pattern of sand that belongs', 'to it, exactly.'].forEach((l, k) => ctx.fillText(l, 652, 320 + 46 * k));
  ctx.font = '26px Menlo, monospace'; ctx.fillText('maxzhao.us/sandself', 652, 540);
  document.body.innerHTML = ''; document.body.style.margin = '0'; document.body.append(cv);
  window.sandselfOg = true;
}

if (new URLSearchParams(location.search).has('og')) socialCard();
else {
  readHash(); drawPad(); solveSoon(0);
  addEventListener('hashchange', () => { readHash(); drawPad(); solveSoon(0); }); // a link opened in this tab (replaceState never fires it)
  new ResizeObserver(() => drawPad()).observe(pad);
  window.sandself = state; // for tests and the curious
}
