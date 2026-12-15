// Regression for break-it 39120fd: R3 damaged link, R4 titles cut by code point, R5 hash after Clear (pure parts).
// usage: node test/links.mjs   (exit 1 on any failure)
import { encodeMask, cleanTitle, parseHash } from '../share.js';
import { presetMask } from '../shapes.js';

let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fails++; };
const heart = encodeMask(presetMask('heart', 160), 160);

// R3: a damaged s= is reported as damaged with no shape, so the page loads its heart fallback; good links load.
const bad = parseHash('#s=!!!notbase64&p=1', 5);
ok(bad.damaged && bad.shape === null && bad.pal === 1, 'damaged link: damaged, no shape (app then loads the heart), palette kept');
ok(!parseHash('#s=' + heart.slice(0, 7), 5).shape, 'truncated link gives no shape');
const good = parseHash(`#s=${heart}&p=2&t=heart`, 5);
ok(!good.damaged && good.shape.N === 160 && good.shape.title === 'heart' && good.pal === 2, 'good link loads shape, title, palette');
ok(!parseHash('', 5).damaged && parseHash('', 5).shape === null, 'empty hash: nothing to load, not damaged');
ok(parseHash(`#s=${heart}&p=9`, 5).pal === null && parseHash(`#s=${heart}&p=1e999`, 5).pal === null, 'out-of-range palette ignored');

// R4: 24 code points, never half an emoji; encodeURIComponent must not throw; control and bidi characters removed.
const t = 'a'.repeat(23) + '\u{1F600}\u{1F600}';
const c = cleanTitle(t);
ok(Array.from(c).length === 24 && c.endsWith('\u{1F600}'), 'emoji at char 24 kept whole');
let threw = false; try { encodeURIComponent(c); encodeURIComponent(cleanTitle('x\ud83d')); } catch { threw = true; }
ok(!threw, 'cleaned title encodes without URIError (also a lone surrogate)');
ok(cleanTitle('ab‮cd\u0000e') === 'abcde', 'bidi override and control characters stripped');
ok(parseHash(`#s=${heart}&t=${encodeURIComponent(t + 'zzz')}`, 5).shape.title === c, 'title from a link is cut the same way');

// R5: the title survives the link round trip, so Undo (which restores the title) writes the right one; an
// empty pile has no link at all (app.js clearHash). Here: a restored title re-encodes to the same link.
const re = parseHash('#s=' + encodeMask(good.shape.mask, 160) + '&t=' + encodeURIComponent(cleanTitle('heart')), 5);
ok(re.shape.title === 'heart', 'restored title survives the link round trip');
ok(parseHash('#s=' + encodeMask(new Uint8Array(160 * 160), 160), 5).shape.mask.every(v => !v), 'empty pile link decodes to an empty mask');

console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
