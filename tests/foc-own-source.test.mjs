import fs from 'node:fs';
import assert from 'node:assert/strict';
// 2026-11-30: "Fix the joystick so it works in the show" -- the room is a Durable Object; its camera (and screen share)
// call was never awaited, so the show's screens never heard it. The preview got it straight from the remote.
const api = fs.readFileSync('scripts/live-studio-api.mjs', 'utf8');
assert.ok(api.includes("deps.json({ok:true,...await room.camera(body)})") && api.includes("deps.json({ok:true,...await room.screen(body)})"));
assert.ok(!/\.\.\.room\.[a-zA-Z]+\(/.test(api), 'every room call is awaited');
// "I want to put the FOC on its own browser source URL": foc-overlay.html, the same read-only link, only the books.
const html = fs.readFileSync('foc-overlay.html', 'utf8'), page = fs.readFileSync('scripts/foc-overlay.mjs', 'utf8');
assert.ok(html.includes('<script type="module" src="scripts/foc-overlay.mjs?v=3"></script>') && /background:transparent/.test(html));
assert.ok(page.includes("import { createFlipbook } from './flipbook.mjs?v=11';") && page.includes("if ('flip' in m) paint(m.flip);") && page.includes("url.pathname = '/live-studio/socket'"));
const room = fs.readFileSync('scripts/live-studio-room.mjs', 'utf8'), ov = fs.readFileSync('scripts/live-studio-overlay.mjs', 'utf8'), ctl = fs.readFileSync('scripts/live-studio-controls.js', 'utf8');
assert.ok(room.includes("if (typeof input.own === 'boolean') f.own = input.own;"));
assert.ok(ov.includes('function paintFlip(f){flipState=f&&(!f.own||preview)?f:null;'), 'the main overlay leaves them out (the preview still shows them)');
assert.ok(ctl.includes('id="fb-own"') && ctl.includes('id="mana-foc-url"') && ctl.includes("const fu=new URL('foc-overlay.html',location.href);fu.hash=u.hash;"));
console.log('Joystick reaches the show; FOC books on their own browser source: passed');
// The marquee on its own browser source; the flipbook's layouts, synopsis time and NAME THAT ARTIST (2026-11-30).
{ const F = await import('../scripts/flipbook.mjs'), M = await import('../scripts/live-studio-model.mjs');
  assert.equal(F.bookName('ABATTOIR SIX BRONX (ONE SHOT) CVR A IFESINACHI ORIJEKWE (MR)'), 'ABATTOIR SIX BRONX (ONE SHOT)', 'the artist game never names the artist');
  const words = Array.from({ length: 120 }, () => 'word').join(' ');
  assert.equal(F.bookMs({ secs: 14 }, { covers: [1], synopsis: words }), 36000, 'a long synopsis gets time to be read');
  assert.equal(F.bookMs({ secs: 14 }, { covers: [1], synopsis: 'short' }), 14000);
  const src = fs.readFileSync('scripts/flipbook.mjs', 'utf8');
  assert.ok(src.includes("else q('.fb-thumbs').querySelectorAll('img').forEach((t, k) => t.classList.toggle('on', k === at.c));"), 'a new cover keeps the synopsis where it is');
  assert.ok(src.includes('.fb.full{left:24px;top:24px;right:24px;bottom:24px;flex-direction:column;gap:20px}') && src.includes('.fb.lower .fb-stage{width:470px;'));
  assert.equal(M.DEFAULT_STUDIO.marqueeOwn, false);
  const mq = fs.readFileSync('marquee-overlay.html', 'utf8'), mqs = fs.readFileSync('scripts/marquee-overlay.mjs', 'utf8');
  assert.ok(mq.includes('scripts/marquee-overlay.mjs?v=1') && mqs.includes('if (m.settings) apply(m.settings);') && mqs.includes("bar.classList.toggle('off', s.marqueeOn === false);"));
  const ov = fs.readFileSync('scripts/live-studio-overlay.mjs', 'utf8'), ctl = fs.readFileSync('scripts/live-studio-controls.js', 'utf8'), css = fs.readFileSync('assets/live-studio.css', 'utf8');
  assert.ok(ov.includes("settings.marqueeOn===false||(settings.marqueeOwn===true&&!preview)") && ctl.includes('id="mana-marquee-url"') && ctl.includes("box('marqueeOwn',"));
  assert.ok(css.includes('#mana-fister.on{animation:mana-fister-in 7.5s cubic-bezier(.2,1.3,.4,1) forwards;z-index:70}'), 'cameos pop up over everything');
  console.log('Marquee on its own source, flipbook layouts + synopsis, artist game, cameos on top: passed'); }
// "Cover should flip the opposite way... like a page turning, revealing the next cover underneath. Make sure the FOC
// wall thing doesn't stutter" (2026-11-30).
{ const src = fs.readFileSync('scripts/flipbook.mjs', 'utf8');
  assert.ok(src.includes('<div class="fb-page"><img class="fb-under" alt=""><img class="fb-cover" alt=""><b class="fb-shade"></b></div>'));
  assert.ok(src.includes('@keyframes fb-peel{0%{transform:rotateY(0);filter:brightness(1)}50%{filter:brightness(.75)}100%{transform:rotateY(-178deg);filter:brightness(.4)}}') && src.includes('else { under.src = src; void page.offsetWidth; page.classList.add(\'peel\');'));
  assert.ok(!src.includes('getComputedStyle(tr)'), 'the wall never forces a re-layout while it slides');
  assert.ok(src.includes("raf = setTimeout(paint, seg.kind === 'wall' ? 500 : 120)") && src.includes("bar.style.transform = 'scaleX('") && src.includes('decoding="async"'));
  console.log('Page-turn covers; a smooth wall: passed'); }
// "Build the FOC show auto-pause" (2026-11-30): while START FOC SHOW is on, sales don't fill the dungeon or walk the
// route, and they're marked counted so a later SYNC TOTALS never adds them.
{ const room = fs.readFileSync('scripts/live-studio-room.mjs', 'utf8');
  assert.ok(room.includes('focPaused(s) { return !!(s.flip && s.flip.on && s.flip.only); }'));
  assert.equal((room.match(/fresh > 0 && this\.focPaused\(s\)/g) || []).length, 2, 'both the live sales and SYNC TOTALS');
  for (const at of ['      if (fresh > 0 && this.focPaused(s)) {', '    if (fresh > 0 && this.focPaused(s)) { /* the FOC show']) { const i = room.indexOf(at); assert.ok(i > 0 && room.lastIndexOf('const fresh = unfed(s);', i) > i - 120, 'the sales are marked counted first'); }
  console.log('FOC show pauses the dungeon: passed'); }
