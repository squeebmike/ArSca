import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MASCOT_STATES, createMascotMachine, BYTERIDER_SVG, BYTERIDER_BADGE_SVG, FACE_FOR, MAGENTA, EASTER_EGGS, BOOT_LINES } from '../scripts/byterider.mjs';
import { DEFAULT_STUDIO, validateSettings, makeEffect, EFFECTS } from '../scripts/live-studio-model.mjs';

// ByteRider_97 (store, 2026-11-02, character spec): a living 1997 CRT
// monitor, the overlay's mascot, with a state machine that plays a reaction
// once, queues the rest, returns to idle and naps when the show is quiet.
assert.deepEqual(MASCOT_STATES, ['idle', 'happy', 'talking', 'surprised', 'jackpot', 'glitch', 'sleeping', 'alert', 'countdown', 'celebrating', 'disappearing',
  'smug', 'wink', 'love', 'dizzy', 'angry', 'sad', 'laughing', 'thinking',
  'excited', 'cool', 'shocked', 'suspicious', 'error', 'loading', 'processing', 'remind'], 'more reactions, then the store\'s Overlay Face Pack');
// Every reaction wears a face made of parts that exist.
for (const st of MASCOT_STATES) { const [eyes, mouth] = FACE_FOR[st]; assert.ok(BYTERIDER_SVG.includes(`data-eyes="${eyes}"`), st + ' eyes'); assert.ok(BYTERIDER_SVG.includes(`data-mouth="${mouth}"`), st + ' mouth'); }
// His faces follow the store's ByteRider_97 Overlay Face Pack: block eyes under
// short brows and a wide smile at rest; ^ ^ happy; > < laughing; pixel shades;
// a spinner; a progress bar; RE:MIND in brackets; neon cyan or magenta border.
const PACK = { idle: ['neutral', 'smile'], happy: ['happy', 'grin'], excited: ['excited', 'grin'], laughing: ['laugh', 'laughOpen'], wink: ['wink', 'small'], cool: ['cool', 'small'],
  talking: ['neutral', 'talk'], surprised: ['surprised', 'o'], shocked: ['shocked', 'shock'], thinking: ['thinking', 'think'], suspicious: ['suspicious', 'slant'], smug: ['smirk', 'smirk'],
  alert: ['alert', 'none'], angry: ['angry', 'zigzag'], glitch: ['glitch', 'flat'], error: ['x', 'zigzag'], loading: ['loading', 'none'], processing: ['processing', 'none'],
  jackpot: ['dollar', 'grin'], countdown: ['countdown', 'none'], celebrating: ['star', 'grin'], love: ['hearts', 'small'], sleeping: ['closed', 'sleep'], remind: ['remind', 'small'] };
for (const [st, face] of Object.entries(PACK)) assert.deepEqual(FACE_FOR[st], face, st);
assert.ok(BYTERIDER_SVG.includes('>RE:MIND</text>') && BYTERIDER_SVG.includes('>3...2...1...</text>') && BYTERIDER_SVG.includes('class="br-spinner"'));
assert.ok(MAGENTA.has('happy') && MAGENTA.has('laughing') && !MAGENTA.has('idle'), 'the purple screens');
assert.match(BYTERIDER_SVG, /class="br-bezel"[^>]*stroke="#5cff1f"/, 'logo-green border round the phone screen');assert.match(BYTERIDER_SVG, /class="br-bezel-inner"[^>]*stroke="#b026ff"/, 'with logo purple');
// Anywhere smaller: one of the pack's screens, same faces.
assert.match(BYTERIDER_BADGE_SVG, /viewBox="-470 -360 940 720"/);assert.match(BYTERIDER_BADGE_SVG, /class="br-bezel"/);assert.ok(BYTERIDER_BADGE_SVG.includes('>RE:MIND</text>'));assert.doesNotMatch(BYTERIDER_BADGE_SVG, /antenna/i);

// The look (store: "The border of the phone is his border. No square around
// him. No antenna."): the whole 1080 x 1920 frame is his monitor -- teal
// bezel at the screen's edge, charcoal trim, purple accent, neon-green
// buttons, scanlines and corner fuzz -- and his big lime face in it.
assert.match(BYTERIDER_SVG, /viewBox="0 0 1080 1920"/);
assert.match(BYTERIDER_SVG, /class="br-bezel" x="14" y="14" width="1052" height="1892"/, 'the border runs round the screen edge');
assert.match(BYTERIDER_SVG, /#b6ff3a/);assert.match(BYTERIDER_SVG, /#ff3fd2/);
assert.match(BYTERIDER_SVG, /id="br-scan"/);assert.match(BYTERIDER_SVG, /id="br-fuzz"/);
assert.doesNotMatch(BYTERIDER_SVG, /antenna/i, 'no antenna');
for (const part of ['br-static', 'br-place', 'br-talk-a', 'br-talk-b', 'br-talk-c']) assert.ok(BYTERIDER_SVG.includes(part), part);
// Talking (store, 2026-11-02: "Keep one mouth and have it squiggly"): each
// frame is a single voice-wave line, and only one frame shows at a time.
for (const f of ['a', 'b', 'c']) {
  const g = BYTERIDER_SVG.match(new RegExp('<g class="br-talk-' + f + '">(.*?)</g>'))[1];
  assert.equal((g.match(/<path/g) || []).length, 1, 'one mouth line in frame ' + f);
}
assert.match(fs.readFileSync('assets/byterider.css', 'utf8'), /@keyframes br-talk \{0% \{opacity:1\} 33\.3% \{opacity:0\} 100% \{opacity:0\}\}/);
assert.doesNotMatch(BYTERIDER_SVG, /\b(arm|hand|leg|foot|feet)\b/i, 'no limbs');
assert.deepEqual(EASTER_EGGS, ['RE:MIND', 'PRIMARY USER', 'SYSTEM REWIND', '1997']);
assert.ok(BOOT_LINES.some(l => /PRIMARY USER/.test(l)));

// The machine.
let t = 0;
const m = createMascotMachine({ now: () => t, sleepAfterMs: 300000 });
assert.equal(m.current.state, 'idle');
m.play('happy', { text: 'SOLD! $45' });
assert.equal(m.current.state, 'happy');assert.equal(m.current.text, 'SOLD! $45');
// Things that happen at once wait their turn, most important first.
m.play('talking', { text: 'hi' });m.play('jackpot', { text: 'BIG HIT!' });m.play('surprised');
assert.equal(m.current.state, 'happy', 'nothing cuts a reaction off');
assert.deepEqual(m.queue.map(q => q.state), ['jackpot', 'surprised', 'talking']);
t += 5000;m.tick();assert.equal(m.current.state, 'jackpot');
t += 4000;m.tick();assert.equal(m.current.state, 'surprised');
t += 2000;m.tick();assert.equal(m.current.state, 'talking');
t += 3000;m.tick();assert.equal(m.current.state, 'idle', 'back to idle on its own');
// A long line talks longer.
m.play('talking', { text: 'X'.repeat(80) });assert.ok(m.current.until - t > 4000);
t += 10000;m.tick();
// No more than 4 wait; the least important are dropped.
m.play('happy');for (let i = 0; i < 6; i++) m.play('talking');m.play('celebrating');
assert.equal(m.queue.length, 4);assert.equal(m.queue[0].state, 'celebrating');
t += 60000;for (let i = 0; i < 6; i++) { t += 5000; m.tick(); }
assert.equal(m.current.state, 'idle');
// Quiet for 5 minutes: asleep. Anything wakes him.
t += 300001;m.tick();assert.equal(m.current.state, 'sleeping');
m.play('happy');assert.equal(m.current.state, 'happy');
m.play('sleeping');assert.equal(m.current.state, 'sleeping');assert.equal(m.queue.length, 0);
m.wake();assert.equal(m.current.state, 'idle');
m.play('nonsense');assert.equal(m.current.state, 'happy', 'an unknown reaction is just happy');

// Settings and live triggers.
assert.equal(DEFAULT_STUDIO.mascotOn, true);
assert.ok(EFFECTS.includes('mascot'));
assert.equal(DEFAULT_STUDIO.mascotBorder, true);assert.equal(DEFAULT_STUDIO.mascotIdleFace, false, 'between reactions the cameras are clear');
assert.equal(validateSettings({ mascotScale: 120, mascotFaceY: 700, mascotBorder: false }).mascotScale, 120);
assert.throws(() => validateSettings({ mascotScale: 999 }), /mascotScale/);
assert.throws(() => validateSettings({ mascotX: 10 }), /Unknown setting/, 'no box to place any more');
const e = makeEffect('mascot', DEFAULT_STUDIO, 1, { mascotState: 'jackpot', say: 'NEW FOLLOWER! WELCOME!' });
assert.equal(e.mascotState, 'jackpot');assert.equal(e.say, 'NEW FOLLOWER! WELCOME!');
assert.throws(() => makeEffect('mascot', DEFAULT_STUDIO, 1, { mascotState: 'dance' }), /Unknown ByteRider/);
assert.throws(() => makeEffect('mascot', DEFAULT_STUDIO, 1, { mascotState: 'talking', say: 'RAFFLE TONIGHT' }), /game of chance/);

// Wiring: the overlay hosts him and maps real show events to reactions;
// the dashboard has his controls; the Worker deploys his file.
const overlay = fs.readFileSync('scripts/live-studio-overlay.mjs', 'utf8'), html = fs.readFileSync('arcade-overlay.html', 'utf8');
assert.ok(html.includes('<div id="byterider"'));
for (const k of ['sold', 'jackpot', 'boss', 'countdown', 'ready', 'gameover', 'giveaway', 'winner']) assert.ok(overlay.includes(`case '${k}':`), k);
assert.match(overlay, /if\(e\.kind==='mascot'\)\{mascot\?\.play\(e\.mascotState/);
assert.match(overlay, /UP NEXT: /, 'a new item up');
const controls = fs.readFileSync('scripts/live-studio-controls.js', 'utf8');
assert.ok(controls.includes("api('effect',{kind:'mascot',state,text})"));assert.ok(controls.includes('NEW FOLLOWER'));
// Control (store: "how to control him?"): a button per reaction with a keyboard shortcut.
for (const st of MASCOT_STATES) assert.ok(controls.includes(`['${st}',`), st + ' button');
assert.match(controls, /document\.addEventListener\('keydown'/);assert.match(controls, /\/\^\(INPUT\|TEXTAREA\|SELECT\)\$\//, 'not while typing');
// New reactions in the show: taunting the boss, combos, the show ending, a winner.
assert.match(overlay, /mascot\.play\('smug',\{text:'TAKE THAT, '/);assert.match(overlay, /mascot\.play\('dizzy'/);assert.match(overlay, /mascot\.play\('sad'/);assert.match(overlay, /mascot\.play\('love'/);
// Beyond the stream: the dashboard corner and the website drop-in.
const app = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
assert.match(app, /try \{ window\.byteRiderDash\?\.sale\(bundle\.sale\.total\); \} catch\(_\) \{\}/, 'he cheers each register sale');
assert.match(app, /createByteRider\(host, \{ mode:'badge' \}\)/);
const site = fs.readFileSync('scripts/byterider-site.mjs', 'utf8');
assert.match(site, /createByteRider\(host, \{ mode: 'badge'/);assert.match(site, /window\.addEventListener\('byterider'/);assert.match(site, /add to \(cart\|bag\)/);
assert.ok(fs.readFileSync('dashboard.html', 'utf8').includes('assets/byterider.css'));assert.ok(html.includes('assets/byterider.css'));
assert.match(fs.readFileSync('.github/workflows/deploy-worker.yml', 'utf8'), /scripts\/byterider\.mjs/);
assert.match(fs.readFileSync('scripts/live-studio-api.mjs', 'utf8'), /room\.trigger\(body\.kind, body\.kind==='mascot'/);
console.log('ByteRider_97: look, state machine, queue, sleep, live triggers and wiring checks passed');

// The marquee (store: "I need ByteRider to say all the stuff from the marquee.
// Toggle to turn off the marquee"): a switch for the scrolling text, and
// ByteRider saying its lines one at a time.
{
  const { marqueeLines } = await import('../scripts/live-studio-model.mjs');
  assert.deepEqual(marqueeLines('THE MANA POCKET • INSERT COIN | NEW KEYS EVERY SHOW'), ['THE MANA POCKET', 'INSERT COIN', 'NEW KEYS EVERY SHOW']);
  assert.deepEqual(marqueeLines('  •  '), []);
  assert.equal(DEFAULT_STUDIO.marqueeOn, true);assert.equal(DEFAULT_STUDIO.mascotSaysMarquee, false);assert.equal(DEFAULT_STUDIO.mascotSayEvery, 45);
  assert.equal(validateSettings({ marqueeOn: false, mascotSaysMarquee: true, mascotSayEvery: 20 }).mascotSayEvery, 20);
  assert.throws(() => validateSettings({ mascotSayEvery: 5 }), /mascotSayEvery/);
  const ov = fs.readFileSync('scripts/live-studio-overlay.mjs', 'utf8');
  assert.match(ov, /sign\.querySelector\('\.mana-track'\)\.classList\.toggle\('mana-hidden',settings\.marqueeOn===false(\)|\|\|)/, 'the scrolling text can be switched off');
  assert.match(ov, /if\(mascot\.machine\.current\.state!=='idle'\)return;/, 'he never talks over a reaction');
  assert.match(ov, /mascot\.say\(lines\[marqueeLine\+\+%lines\.length\]\)/, 'lines in turn');
  const ctl = fs.readFileSync('scripts/live-studio-controls.js', 'utf8');
  assert.ok(ctl.includes("box('marqueeOn',") && ctl.includes("box('mascotSaysMarquee',") && ctl.includes("num('mascotSayEvery',"));
  assert.ok(ctl.includes('data-toggle="visible" data-key="H"') && ctl.includes('data-toggle="marqueeOn" data-key="Q"'), 'one-tap sign and marquee switches, with keys');
  assert.match(ctl, /#mana-quick \[data-key=/);
  console.log('ByteRider says the marquee; the marquee switches off');
}

// Sounds and the hype meter (store: "do sounds and hype meter. And only on
// Whatnot tab").
{
  const { hypeNow, hypeAfterSale, HYPE_MOOD, HYPE_MAX, HYPE_DECAY_MS } = await import('../scripts/live-studio-model.mjs');
  let h = null, t = 1000;
  for (let i = 0; i < 3; i++) h = hypeAfterSale(h, {}, t += 1000);
  assert.equal(h.level, 3);assert.equal(HYPE_MOOD[h.level], 'excited');
  h = hypeAfterSale(h, { big: true }, t += 1000);assert.equal(h.level, HYPE_MAX, 'a big hit fills two');
  assert.equal(HYPE_MOOD[HYPE_MAX], 'glitch', 'OVERDRIVE');
  h = hypeAfterSale(h, {}, t += 1000);assert.equal(h.level, HYPE_MAX, 'never past the top');
  assert.equal(hypeNow(h, t + HYPE_DECAY_MS - 1).level, 5);
  assert.equal(hypeNow(h, t + 2 * HYPE_DECAY_MS + 5).level, 3, 'a notch every 20 quiet seconds');
  assert.equal(hypeNow(h, t + 10 * HYPE_DECAY_MS).level, 0);
  assert.deepEqual(HYPE_MOOD.slice(1, 5), ['happy', 'happy', 'excited', 'dizzy']);
  assert.equal(DEFAULT_STUDIO.mascotSounds, true);assert.equal(DEFAULT_STUDIO.showHype, true);
  const ov = fs.readFileSync('scripts/live-studio-overlay.mjs', 'utf8');
  assert.match(ov, /createByteRider\(mascotHost,\{onChange:e=>mascotSound\(e\)\}\)/, 'his moods and lines make sounds');
  assert.match(ov, /if\(settings\.mascotSounds===false\)return;/);
  assert.match(ov, /if\(settings\.muted\|\|preview\)return;/, 'mute still rules');
  assert.match(ov, /hype=hypeAfterSale\(hype,\{\},Date\.now\(\)\)/);assert.match(ov, /mascot\.play\('glitch',\{text:'OVERDRIVE!!'/);
  assert.ok(fs.readFileSync('arcade-overlay.html', 'utf8').includes('<div id="mana-hype"'));
  const ctl = fs.readFileSync('scripts/live-studio-controls.js', 'utf8');
  assert.ok(ctl.includes("box('mascotSounds',") && ctl.includes("box('showHype',"));
  assert.match(ctl, /if\(typeof activeTab!=='undefined'&&activeTab!=='whatnot'\)return;/, 'shortcuts only on the Whatnot tab');
  console.log('ByteRider sounds, hype meter and Whatnot-tab-only shortcuts checks passed');
}
