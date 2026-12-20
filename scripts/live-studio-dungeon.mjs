// The Shed Dungeon (store, 2026-11-04): "with the Whatnot live, I need the
// marquee sign with the bubbling mana to be the hype bar ... we will travel
// through dungeons and unlock more levels of the dungeon." The mana flask
// (the sign) fills with dollars spent plus the follows, shares and bookmarks
// the host taps in. A full flask brings out the floor's boss; sales and taps
// drain its HP; beating it earns stars, unlocks the floor's reward and opens
// the next floor -- deeper, bigger goal. Progress carries over all week and
// starts fresh every Wednesday (new comic book day). The finale show (the
// last before Wednesday) has bigger goals the more stars the week earned.
// Separately, per-show unlocks fire as a show's own sales pass set amounts.
// No chance anywhere: every unlock is a goal reached, never a draw.
import { BOSS_ORDER, bossById } from './live-studio-bosses.mjs';

export const SHEDS = ['GARDEN SHED', 'RUSTY TOOL SHED', 'FLOODED SHED', 'HAUNTED POTTING SHED', 'RACCOON-INFESTED SHED', 'BURNT-OUT SHED', 'THE SHED BENEATH THE SHED'];
// NEXT WEEK'S DUNGEON (store, 2026-12-06: "We need new dungeons to crawl on wensday. Like all new floors. Plus the new
// bosses an cameos ... they are all supposed to be sheds ... a flooded, snowed in, one with a garage door open behind us";
// "We should be able to work in the next week's dungeon without interfering with this week's dungeon crawl"). A set is
// seven new sheds, each with its own boss, and wider halls. It starts on its own on its week (the Wednesday reset); the
// remote's CRAWL SET can force one ('classic' = the original sheds). Floors past the seventh go on in BOSS_ORDER.
export const DUNGEON_SETS = Object.freeze({
  wk1210: Object.freeze({ week: '2026-12-09', name: 'STORM SEASON', wide: true,
    sheds: Object.freeze(['THE 8-BIT SHED', 'THE SNOWED-IN SHED', 'THE GARAGE', 'THE STORM SHED', 'THE OVERGROWN SHED', 'THE NIGHT SHIFT SHED', 'THE BIG SHED']),
    bosses: Object.freeze(['fister', 'iceberg', 'fisterclaws', 'smashley', 'prettyhippie', 'fisterink', 'squirrel']) }),
  // HOLIDAY HAVOC (store, 2026-12-10: "Do the sheds for the 16th. We will do them both weeks before Christmas"; picked:
  // Christmas gone wrong, the regulars in holiday outfits, a sale doing something different in each shed). It runs the
  // 16th and the 23rd; the 23rd's show gets the Christmas Eve upgrade (heavier snow, more presents) on its own.
  wk1217: Object.freeze({ week: '2026-12-16', name: 'HOLIDAY HAVOC', wide: true, holiday: true,
    sheds: Object.freeze(['THE GINGERBREAD SHED', 'THE ICE RINK SHED', 'THE TOY WORKSHOP', 'THE TANGLED LIGHTS SHED', 'THE BURNT COOKIE SHED', 'THE CHIMNEY SHED', 'THE SNOW GLOBE SHED']),
    bosses: Object.freeze(['fister', 'iceberg', 'fisterclaws', 'smashley', 'prettyhippie', 'fisterink', 'squirrel']) }),
});
// The holiday set's sheds (the crawl dresses them up; the bosses wear their holiday outfits there).
export const HOLIDAY_SHEDS = Object.freeze([...DUNGEON_SETS.wk1217.sheds]);
// Every shed we've built, from every set, kept (store, 2026-12-20: "I don't want to lose them ... eventually the chat
// picks what shed we go to"): the list a pick will come from.
export const ALL_SHEDS = Object.freeze([...new Set([...SHEDS, ...Object.values(DUNGEON_SETS).flatMap(s => s.sheds || [])])]);
export const isHolidaySet = set => !!setOf(set)?.holiday;
// CHRISTMAS EVE (the 23rd's show and the days round it): the same sheds, more of everything.
export const isChristmasEve = (now = Date.now()) => { const d = new Date(now); return d.getMonth() === 11 && d.getDate() >= 21 && d.getDate() <= 27; };
// The set in play: the remote's pick ('classic' = none), else the newest set whose week has begun.
export function crawlSetFor(s, week = '') {
  const pick = typeof s === 'string' ? s : s?.crawlSet || '';
  if (pick === 'classic') return '';
  if (DUNGEON_SETS[pick]) return pick;
  let best = '';
  for (const [k, v] of Object.entries(DUNGEON_SETS)) if (week && v.week <= week && (!best || v.week > DUNGEON_SETS[best].week)) best = k;
  return best;
}
const setOf = set => DUNGEON_SETS[set] || null;
export const shedFor = (floor, set = '') => { const list = setOf(set)?.sheds || SHEDS; return list[Math.min(Math.max(1, floor), list.length) - 1]; };
export const isWideSet = set => !!setOf(set)?.wide;
// Each shed has its own boss (the Long Box Mimic in the garden shed ... the
// Grail Dragon in the shed beneath the shed), then all of them in turn.
export const bossForFloor = (floor, set = '') => { const f = Math.max(1, floor), b = setOf(set)?.bosses; return b && f <= b.length ? b[f - 1] : BOSS_ORDER[(f - 1) % BOSS_ORDER.length]; };
// THE HOST PICKS THE BOSS (store, 2026-11-17: "1st boss today won't be Fister ... I want to select him for a boss if
// needed"). A floor's boss is the one picked for it in the remote, else the set order above.
export const bossOf = (d, floor, set = '') => (d?.bosses?.[floor] && BOSS_ORDER.includes(d.bosses[floor]) ? d.bosses[floor] : bossForFloor(floor, set));
export const BOSS_PICKS = BOSS_ORDER.map(id => ({ id, name: bossById(id).name }));
export const DUNGEON_RESET_DAY = 3; // Wednesday
export const TAP_KINDS = ['follow', 'share', 'bookmark'];
// Chat picks the path (store, 2026-11-05: "more adventure and exploration"):
// after each boss two doors open; chat votes in Whatnot's chat and the host
// taps the winner. The room sets that floor's theme and reward. The two
// doors offered are fixed by the floor number -- a set order, never a draw.
export const ROOMS = [
  // does: what the host ACTUALLY does on that floor when chat picks it (store, 2026-12-08: "Need things we actually will
  // do on these chat picks"). The remote's Door actions box changes any of them.
  // (2026-12-09: "we have foils that we can run, we have ratios ... dollar starts on the forgotten long box ... cheap starts
  // on last month's books") -- the same four picks every floor; the ids stay so saved shows and the room art keep working.
  { id: 'vault', name: 'FOIL VAULT', icon: '✨', blurb: 'the foils glitter in the dark', does: 'FOIL RUN' },
  { id: 'library', name: 'LAST MONTH\'S BOOKS', icon: '📚', blurb: 'last month\'s books, stacked to the ceiling', does: 'CHEAP STARTS: LAST MONTH\'S BOOKS' },
  { id: 'lab', name: 'RATIO LAB', icon: '🧪', blurb: 'the ratio variants, under glass', does: 'RATIO VARIANTS UP NEXT' },
  // (2026-12-07: "We don't call it the $bin crypt. We call it the Forgotten Long Box. That's $ starts") -- same id, so saved shows keep it.
  { id: 'crypt', name: 'FORGOTTEN LONG BOX', icon: '🕯️', blurb: 'low starts dug out of the long box', does: 'LOW STARTS FROM THE LONG BOX' },
];
// Rooms no longer offered at the doors, still readable on a show saved with them.
const OLD_ROOMS = [
  { id: 'armory', name: 'KEY ISSUE ARMORY', icon: '🔑', blurb: 'first appearances on every wall', does: 'KEY ISSUES UP NEXT' },
  { id: 'forge', name: 'NEW RELEASE FORGE', icon: '🔥', blurb: 'this week\'s books, still warm off the truck', does: 'THIS WEEK\'S NEW BOOKS' },
];
export const roomById = id => ROOMS.find(r => r.id === id) || OLD_ROOMS.find(r => r.id === id) || null;
export const doorsFor = floor => [ROOMS[(2 * (floor - 2)) % ROOMS.length], ROOMS[(2 * (floor - 2) + 1) % ROOMS.length]].map(r => r.id);
// Every boss drops a relic: it sits on the overlay's shelf all week.
// Original items, one per floor in order.
export const RELICS = [
  { name: 'RUSTY TROWEL', icon: '🪏' }, { name: 'BENT PRICE GUN', icon: '🔫' }, { name: 'SOGGY LONG BOX', icon: '📦' },
  { name: 'HAUNTED SEED PACKET', icon: '👻' }, { name: 'RACCOON CROWN', icon: '👑' }, { name: 'SCORCHED SLAB', icon: '🔥' },
  { name: 'KEY TO THE SHED BELOW', icon: '🗝️' }, { name: 'GOLDEN BAG & BOARD', icon: '🏆' }, { name: 'MANA POCKET WATCH', icon: '⌚' },
  { name: 'CRYSTAL TOPLOADER', icon: '💎' },
];
export const relicFor = floor => RELICS[(Math.max(1, floor) - 1) % RELICS.length];
// Chat picks the hero's weapon for the floor's boss (store, 2026-11-11: "let
// the chat pick things"). Looks and sound only -- every weapon hits for the
// sale's dollars; nothing is random.
export const WEAPONS = [
  { id: 'pricegun', name: 'PRICE GUN', icon: '🔫', hit: 'PEW!' },
  { id: 'fireball', name: 'FIREBALL', icon: '🔥', hit: 'FWOOSH!' },
  { id: 'chicken', name: 'RUBBER CHICKEN', icon: '🐔', hit: 'SQUAWK!' },
  { id: 'longbox', name: 'LONG BOX SLAM', icon: '📦', hit: 'THWACK!' },
];
export const weaponById = id => WEAPONS.find(w => w.id === id) || null;

// Settings (merged into DEFAULT_STUDIO).
export const DUNGEON_DEFAULTS = Object.freeze({
  dungeonOn: true,
  floorBase: 100,      // floor 1's mana goal ($)
  floorGrowth: 25,     // each floor needs this % more
  bossShare: 50,       // a floor's boss has this % of the floor goal as HP
  manaFollow: 5, manaShare: 5, manaBookmark: 2,
  starsPerFloor: 1,
  finale: false,       // tonight is the week's finale
  finaleBoost: 10,     // finale goals: +this % for each star the week earned
  floorRewards: '',    // lines "3: Free giveaway in the Whatnot tool"
  roomRewards: '',
  roomActions: '',     // lines "armory: key issues up next" -- what chat's door pick means you'll do     // lines "vault: low start on a grail" (a room's reward when a floor has none)
  showMap: true,       // the dungeon map + relic shelf panel
  centerStage: true,   // the big mana bar across the middle, the boss standing on it (2026-11-11)
  gameMode: 'dungeon', // 'dungeon' (the first-person crawl), 'beasts' (the top-down monster-battler, scripts/beasts.mjs) or 'vending' (no game: the vending machine)
  beastsMoves: '',     // your beast's four attacks, one a line (chat can invent them)
  beastsFace: '',      // your face in four greens (144 digits, made from a photo in the remote)
  beastsBuddy: '',     // your buddy's (Champ's) face, the same way
  beastsGoal: 100,    // Beasts: route 1's goal ($) to reach the rival (its own track, apart from the dungeon's floors)
  beastsGrowth: 15,
  beastsEvolveReward: '', // Beasts: what everyone watching gets when your beast evolves ("Free giveaway in the Whatnot tool") -- for the whole room, never buyers only   // Beasts: each route needs this % more
  beastsGfx: 'gbc',    // Beasts' graphics: 'gbc' (four greens) or 'gba' (full colour) (store, 2026-11-14)
  beastsFollow: true,  // your beast follows you on the route
  beastsSeason: true,  // the season pass: your beast keeps its level and beastdex week to week (only the route resets)
  beastsTimeOfDay: '', // Beasts' overworld colors: '' (auto, by the show computer's clock), 'day', 'sunset' or 'night' (store, 2026-11-14)
  beastsBattle: 'overlay', // where the battle shows: 'overlay' (in front of the hosts) or 'green' (the green screen, behind them)
  dungeonComics: true, // the shed's and dungeon's walls and stands show comics only (store, 2026-11-12: "keep it comics")
  miniMap: true,       // the mini-map in the green screen's corner, filling in as the crawl walks
  crawlSharp: false,   // the green-screen crawl at 480 pixels across instead of 360 (sharper; harder on the streaming computer)
  crawlSet: '',        // NEXT WEEK'S DUNGEON: '' = the set for the week, 'classic' = the original sheds, or a set (DUNGEON_SETS)
  hostClear: false,    // KEEP THE MIDDLE CLEAR (2026-12-06): the boss and an opening chest stand to the side of the host, the boss's
                       // line shows at the top in front of the hosts, and no chest passes in front of them
  crawlWindow: false,  // the first-person crawl as a window over the top camera (off: it's the green-screen background)
  streamBoost: true,  // STREAM BOOST (2026-12-07): bigger, brighter sparks and glows, so they survive Whatnot's compression
  // AUTO CAMEOS (store, 2026-12-07: "Can we make the cameos automatic when they buy"): JSON { cameo: their Whatnot name }.
  cameoBuyers: '',
  shedSounds: true,  // SHED SOUNDS (2026-12-07): quiet rain, wind, the 8-bit tune, the garage's street (the overlay's volume and mute rule)
  deliveries: true,   // THE DELIVERY (2026-12-07): every sale, the courier brings the box into the shed and leaves it there
  garage3d: true,     // THE GARAGE in real 3D (next week's floor 3); off: the flat crawl
  itemCard: false,     // the card top right with the book you're walking past (2026-11-23: "I don't like that card")
  sidePictures: true,  // the books and shed junk you pass slide by at the sides (2026-11-23: "I liked the side pictures")
  triviaMana: 10,      // ByteRider's trivia: mana for everyone when chat gets it right
  secretTaps: 15,      // the cracked wall comes down at N follows / shares / bookmarks on a floor (0: off)
  lockboxTaps: 5,      // a locked long box opens every N follows / shares / bookmarks on a floor (0: off) -- chat's taps, never sales
  giveawayChests: 2,   // the first N chests on a floor are a FREE giveaway for everyone watching (store, 2026-11-12); the rest run an item
  mapX: 800, mapY: 330,
  showUnlocks: '',     // lines "100: Shoutout to everyone in chat"
  chestGoals: '',      // treasure chests: lines "10 follows: Free giveaway in the Whatnot tool"
  chestLoad: '',       // LOADED CHESTS (2026-11-17): JSON [{ id, t, f?: floor, i?: { title, image, price } }] -- chests open in this order, each with its own words and book
});
export const DUNGEON_LIMITS = { beastsGoal: [5, 1000000], beastsGrowth: [0, 100], secretTaps: [0, 500], lockboxTaps: [0, 100], triviaMana: [0, 1000], giveawayChests: [0, 3], mapX: [0, 900], mapY: [0, 1700], floorBase: [1, 1000000], floorGrowth: [0, 500], bossShare: [1, 500], manaFollow: [0, 1000], manaShare: [0, 1000], manaBookmark: [0, 1000], starsPerFloor: [0, 10], finaleBoost: [0, 500] };
export const DUNGEON_STRINGS = { gameMode: 12, beastsBattle: 8, beastsTimeOfDay: 8, beastsGfx: 8, beastsEvolveReward: 120, beastsMoves: 200, beastsFace: 144, beastsBuddy: 144, cameoBuyers: 1200, roomActions: 1200, floorRewards: 1200, showUnlocks: 1200, roomRewards: 1200, chestGoals: 1200, chestLoad: 16000 };
// Where the floor's three treasure chests sit along the walk (0..1). A chest
// opens when the crawl reaches it -- once chat has hit its goal, if it has one.
export const CHEST_AT = [0.16, 0.47, 0.8];
// The fork in the hall (chat picks): which side of the shed the rest of the floor is.
export const FORKS = [{ id: 'left', label: '⬅ LEFT: THE COLLECTOR SIDE' }, { id: 'right', label: '➡ RIGHT: THE BARGAIN SIDE' }];
// "Found it!": where chat says to dig; each spot holds the next lineup item in turn.
export const DIG_SPOTS = ['📦 THE LONG BOXES', '📒 THE BINDER', '🏆 THE SLAB WALL'];
// ByteRider's trivia (original wording; well-known facts). Asked in this order.
export const TRIVIA = [
  { q: 'WHAT YEAR DID AMAZING FANTASY #15, SPIDER-MAN\'S FIRST APPEARANCE, COME OUT?', a: '1962' },
  { q: 'BATMAN FIRST APPEARED IN WHICH COMIC?', a: 'DETECTIVE COMICS #27' },
  { q: 'SUPERMAN FIRST APPEARED IN WHICH COMIC?', a: 'ACTION COMICS #1' },
  { q: 'WHICH POKEMON IS #001 IN THE POKEDEX?', a: 'BULBASAUR' },
  { q: 'WHAT YEAR DID THE POKEMON TCG BASE SET COME OUT IN THE US?', a: '1999' },
  { q: 'IN CARD GRADING, WHAT DOES PSA STAND FOR?', a: 'PROFESSIONAL SPORTS AUTHENTICATOR' },
  { q: 'WHAT YEAR DID MAGIC: THE GATHERING FIRST COME OUT?', a: '1993' },
  { q: 'WOLVERINE\'S FIRST FULL APPEARANCE WAS IN WHICH COMIC?', a: 'INCREDIBLE HULK #181' },
  { q: 'IN COMIC GRADING, WHAT DOES CGC STAND FOR?', a: 'CERTIFIED GUARANTY COMPANY' },
  { q: 'WHO CREATED SPAWN?', a: 'TODD MCFARLANE' },
  { q: 'WHAT YEAR DID THE TEENAGE MUTANT NINJA TURTLES FIRST APPEAR IN COMICS?', a: '1984' },
  { q: 'ON A SPORTS CARD, WHAT DOES "RC" MEAN?', a: 'ROOKIE CARD' },
  { q: 'DEADPOOL FIRST APPEARED IN WHICH COMIC?', a: 'NEW MUTANTS #98' },
  { q: 'IN COMICS, WHAT DOES FOC STAND FOR?', a: 'FINAL ORDER CUTOFF' },
  { q: 'WHAT IS THE HIGHEST GRADE ON PSA\'S SCALE?', a: '10 (GEM MINT)' },
  { q: 'WHICH MAGIC CARD IS THE MOST FAMOUS OF THE "POWER NINE"?', a: 'BLACK LOTUS' },
];
// TREASURE CHESTS (store, 2026-11-11: "add treasure chests that open when chat
// hits a goal"). Goals are chat's follows, shares and bookmarks this week (or
// all three as "taps") -- never sales or what anyone spends -- and each
// chest's reward is the line the store wrote, for everyone watching. Fixed,
// listed rewards; nothing is drawn.
const CHEST_KINDS = { follow: 'follow', follows: 'follow', share: 'share', shares: 'share', bookmark: 'bookmark', bookmarks: 'bookmark', tap: 'tap', taps: 'tap' };
export function parseChestLines(text) {
  return String(text || '').split(/\r?\n/).map(l => l.match(/^\s*(\d{1,5})\s*([a-z]+)\s*[:=\-–]\s*(.+?)\s*$/i)).filter(m => m && CHEST_KINDS[m[2].toLowerCase()] && Number(m[1]) > 0)
    .slice(0, 6).map(m => ({ n: Number(m[1]), kind: CHEST_KINDS[m[2].toLowerCase()], text: m[3].slice(0, 120) }));
}
export function chestsOf(s, d = {}) {
  const t = d.taps || {}, total = (t.follow || 0) + (t.share || 0) + (t.bookmark || 0);
  return parseChestLines(s.chestGoals).map(c => { const have = c.kind === 'tap' ? total : (t[c.kind] || 0); return { ...c, have: Math.min(have, c.n), open: have >= c.n }; });
}
// LOADED CHESTS (store, 2026-11-17: "build the part where I load chests not from NEXT UP. I want to load each chest
// with what it says and what item shows"). The store lists what's in the chests, in order: each chest that opens
// takes the next one -- its own words on screen and its own book spinning -- instead of a NEXT UP book. Used ones are
// remembered for the week (by id), so a chest never repeats; new ones added mid-week are next. Nothing is drawn.
export const CHEST_LOAD_MAX = 21;
export function parseChestLoad(text) {
  if (!text) return [];
  let list; try { list = JSON.parse(text); } catch { return []; }
  return (Array.isArray(list) ? list : []).slice(0, CHEST_LOAD_MAX).filter(c => c && typeof c.id === 'string' && /^[a-z0-9]{1,12}$/i.test(c.id) && typeof c.t === 'string' && c.t.trim())
    .map(c => ({ id: c.id, t: c.t.trim().slice(0, 120), ...(c.i && typeof c.i === 'object' && c.i.title ? { i: { title: String(c.i.title).slice(0, 90), image: /^https:\/\/[^\s"'<>]{1,600}$/.test(String(c.i.image || '')) ? String(c.i.image) : '', price: Number.isFinite(Number(c.i.price)) ? Number(c.i.price) : 0, ...(/^[0-9a-f-]{36}$/i.test(String(c.i.id || '')) ? { id: String(c.i.id) } : {}) } } : {}), ...(Number.isInteger(c.f) && c.f >= 1 && c.f <= 99 ? { f: c.f } : {}) }));
}
// A chest can be set for one floor (f, from a saved DUNGEON SETUP, 2026-11-24): that floor takes its own first; any
// chest without a floor is next, in order.
export const nextChestLoad = (s, d = {}) => { const left = parseChestLoad(s.chestLoad).filter(c => !(d.chestLoadUsed || []).includes(c.id)); return left.find(c => c.f === d.floor) || left.find(c => !c.f) || null; };
// (store, 2026-11-30: "givys loaded in the dungeon show -- do they take out of stock?") A loaded chest whose words say
// it's a giveaway, with its book picked from inventory, is recorded as a $0 giveaway when it opens.
export const isGiveawayChest = t => /give\s*-?away|\bgivy|\bgivey|\bfree\b/i.test(String(t || ''));
export const useChestLoad = (d, id) => ({ ...d, chestLoadUsed: [...(d.chestLoadUsed || []), id].slice(-50) });
// The chests a tap just opened.
export const chestsOpened = (before, after, s) => { const a = chestsOf(s, before); return chestsOf(s, after).filter((c, i) => c.open && !a[i]?.open); };
// This floor's chests the crawl has reached whose goal (if any) is met and
// that haven't opened yet: [{ k, goal }]. In a boss fight every chest is reached.
export function chestsToOpen(d, s) {
  const done = d.opened?.[d.floor] || [], goals = chestsOf(s, d), pct = d.phase === 'boss' ? 1 : Math.min(1, (d.mana || 0) / floorGoal(s, d.floor, d));
  return CHEST_AT.map((at, k) => ({ k, at, goal: goals[k] || null })).filter(c => !done.includes(c.k) && pct >= c.at && (!c.goal || c.goal.open));
}
// LOCKED LONG BOXES (2026-11-12: "doors and keys"): two on each floor, down in
// the dungeon. Chat's follows / shares / bookmarks on this floor are the keys:
// box 1 opens at lockboxTaps, box 2 at twice that, once the crawl reaches it.
// What's inside is the next item in NEXT UP -- the same for everyone, nothing drawn.
export const LOCKBOX_AT = [0.62, 0.9];
export function boxesOf(d, s) {
  const need = Number(s.lockboxTaps ?? 5) || 0, have = d.floorTaps || 0, done = d.boxes?.[d.floor] || [];
  return need ? LOCKBOX_AT.map((at, k) => ({ k, at, need: need * (k + 1), have: Math.min(have, need * (k + 1)), unlocked: have >= need * (k + 1), open: done.includes(k) })) : [];
}
export function boxesToOpen(d, s) {
  const pct = d.phase === 'boss' ? 1 : Math.min(1, (d.mana || 0) / floorGoal(s, d.floor, d));
  return boxesOf(d, s).filter(b => !b.open && b.unlocked && pct >= b.at);
}
// THE CRACKED WALL (2026-11-12: "cracked wall would be cool, needs more to
// it"): on each floor, deep in the dungeon. Every follow / share / bookmark on
// the floor cracks it more (three stages you can see); at secretTaps it comes
// down in a cloud of dust and a SECRET VAULT is behind it. When the crawl gets
// there, the vault's treasure -- the best item in NEXT UP -- comes out and runs.
export const SECRET_AT = 0.76;
export function secretOf(d, s) {
  const need = Number(s.secretTaps ?? 15) || 0;
  if (!need) return null;
  const have = Math.min(need, d.floorTaps || 0);
  return { at: SECRET_AT, need, have, frac: have / need, broken: have >= need, open: !!d.vaults?.[d.floor] };
}
export function secretToOpen(d, s) {
  const sc = secretOf(d, s); if (!sc || !sc.broken || sc.open) return null;
  const pct = d.phase === 'boss' ? 1 : Math.min(1, (d.mana || 0) / floorGoal(s, d.floor, d));
  return pct >= sc.at ? sc : null;
}
export const openVault = (d, now = Date.now()) => ({ ...d, vaults: { ...(d.vaults || {}), [d.floor]: true }, lastAt: now });
// THE MERCHANT: the two items he offers chat -- the specials in NEXT UP first
// (ratio variants, glow in the dark, foils, virgins, signed, sketch...), each
// with what makes it special. Fixed order, nothing drawn.
export const MERCHANT_TAGS = [
  { re: /\b1\s*:\s*\d+|\bratio\b|incentive/i, tag: '🎯 RATIO VARIANT' },
  { re: /glow/i, tag: '🌙 GLOW IN THE DARK' },
  { re: /foil|holo|prism|refractor|chrome/i, tag: '✨ FOIL' },
  { re: /virgin/i, tag: '🤍 VIRGIN VARIANT' },
  { re: /signed|autograph|\bauto\b/i, tag: '✍️ SIGNED' },
  { re: /sketch|blank cover/i, tag: '✏️ SKETCH COVER' },
  { re: /1st app|first app|1st appearance|first appearance/i, tag: '⭐ 1ST APPEARANCE' },
  { re: /\b(cgc|cbcs|psa|bgs|sgc)\b/i, tag: '🏆 SLABBED' },
  { re: /variant|\bcover [b-z]\b|\bvar\b/i, tag: '🎨 VARIANT' },
];
export function merchantTag(item = {}) { const t = (item.title || '') + ' ' + (item.detail || ''); return MERCHANT_TAGS.find(m => m.re.test(t))?.tag || ''; }
export function merchantPicks(next = []) {
  const tagged = next.map((item, i) => ({ i, item, tag: merchantTag(item) }));
  const out = [], seen = new Set();
  for (const p of tagged) if (p.tag && !seen.has(p.tag) && out.length < 2) { out.push(p); seen.add(p.tag); }
  for (const p of tagged) if (p.tag && out.length < 2 && !out.includes(p)) out.push(p);
  for (const p of tagged) if (out.length < 2 && !out.includes(p)) out.push({ ...p, tag: '💎 FROM HIS PACK' });
  return out;
}
export const openBox = (d, k, now = Date.now()) => ({ ...d, boxes: { ...(d.boxes || {}), [d.floor]: [...(d.boxes?.[d.floor] || []), k] }, lastAt: now });
export const openChest = (d, k, now = Date.now()) => ({ ...d, opened: { ...(d.opened || {}), [d.floor]: [...(d.opened?.[d.floor] || []), k] }, lastAt: now });

const r2 = n => Math.round(n * 100) / 100;
function pacificParts(at) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' }).formatToParts(new Date(at)).map(x => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, dow: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
}
// The week's key: the Pacific date of its Wednesday ("2026-11-04").
export function weekKey(now = Date.now()) {
  const p = pacificParts(now);
  const back = (p.dow - DUNGEON_RESET_DAY + 7) % 7;
  const t = new Date(Date.UTC(p.y, p.m - 1, p.d - back));
  return t.toISOString().slice(0, 10);
}
export function nextResetKey(now = Date.now()) {
  const t = new Date(weekKey(now) + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + 7);
  return t.toISOString().slice(0, 10);
}
export function emptyDungeon(week = weekKey()) {
  return { week, floor: 1, phase: 'floor', mana: 0, bossHp: 0, stars: 0, cleared: [], taps: {}, rooms: {}, doors: null, lastAt: 0 };
}
// A new week (Wednesday) starts at floor 1; last week's result is kept.
export function ensureWeek(d, now = Date.now()) {
  const week = weekKey(now);
  if (d && d.week === week) return d;
  const fresh = emptyDungeon(week);
  if (d?.week) fresh.lastWeek = { week: d.week, floor: d.floor, stars: d.stars, relics: (d.cleared || []).length };
  return fresh;
}
// "3: Free giveaway" lines -> [{ n:3, text }], sorted.
export function parseLines(text) {
  return String(text || '').split(/\r?\n/).map(l => l.match(/^\s*\$?\s*(\d+(?:\.\d+)?)\s*[:=\-–]\s*(.+?)\s*$/)).filter(Boolean)
    .map(m => ({ n: Number(m[1]), text: m[2].slice(0, 120) })).filter(x => x.n > 0).sort((a, b) => a.n - b.n);
}
export function floorGoal(s, floor, d = {}) {
  const base = Number(s.floorBase) || 100, g = Number(s.floorGrowth) || 0;
  const finale = s.finale ? 1 + (Number(s.finaleBoost) || 0) / 100 * (Number(d.stars) || 0) : 1;
  return Math.max(1, Math.round(base * Math.pow(1 + g / 100, Math.max(0, floor - 1)) * finale));
}
export const bossMax = (s, floor, d) => Math.max(1, Math.round(floorGoal(s, floor, d) * (Number(s.bossShare) || 50) / 100));
// "vault: $1 start" lines -> { vault: '$1 start' }.
export function parseRoomLines(text) {
  const out = {};
  for (const l of String(text || '').split(/\r?\n/)) { const m = l.match(/^\s*([a-z]+)\s*[:=\-–]\s*(.+?)\s*$/i); if (m && roomById(m[1].toLowerCase())) out[m[1].toLowerCase()] = m[2].slice(0, 120); }
  return out;
}
// A floor's reward: its own line, else its room's.
export const floorReward = (s, floor, d = {}) => parseLines(s.floorRewards).find(x => x.n === floor)?.text || (d.rooms?.[floor] ? parseRoomLines(s.roomRewards)[d.rooms[floor]] || '' : '');
export const tapMana = (s, kind) => kind === 'follow' ? Number(s.manaFollow) || 0 : kind === 'share' ? Number(s.manaShare) || 0 : kind === 'bookmark' ? Number(s.manaBookmark) || 0 : 0;

// Mana in: fills the floor, then (a full flask) brings out the boss, then
// drains its HP; beating it opens the next floor. Leftover mana carries on.
// Returns { dungeon, events } -- events in order: { kind:'floor' } (the
// boss appears) and { kind:'boss' } (floor cleared, next one unlocked).
export function addMana(dIn, amount, s, now = Date.now()) {
  const w = ensureWeek(dIn, now);
  let d = { ...w, cleared: [...(w.cleared || [])], taps: { ...(w.taps || {}) }, rooms: { ...(w.rooms || {}) } };
  const events = [];
  if (!s.dungeonOn || !(amount > 0)) return { dungeon: d, events };
  let left = r2(amount);
  for (let guard = 0; left > 0 && guard < 60; guard++) {
    if (d.phase === 'floor') {
      const goal = floorGoal(s, d.floor, d), need = r2(goal - d.mana);
      if (left < need) { d.mana = r2(d.mana + left); left = 0; break; }
      left = r2(left - need); d.mana = goal; d.phase = 'boss'; d.bossHp = bossMax(s, d.floor, d);
      // Chat didn't pick in time: the first door it is (stated on the overlay).
      if (d.doors?.length) { d.rooms[d.floor] = d.doors[0]; d.doors = null; events.push({ kind: 'room', floor: d.floor, room: d.rooms[d.floor], auto: true }); }
      const set = crawlSetFor(s, d.week), id = bossOf(d, d.floor, set);
      events.push({ kind: 'floor', floor: d.floor, shed: shedFor(d.floor, set), bossCharacter: id, bossName: bossById(id).name });
    } else {
      if (left < d.bossHp) { d.bossHp = r2(d.bossHp - left); left = 0; break; }
      left = r2(left - d.bossHp); d.bossHp = 0;
      const set = crawlSetFor(s, d.week), cleared = d.floor, id = bossOf(d, cleared, set);
      d.stars += Number(s.starsPerFloor) || 0;
      const relic = relicFor(cleared);
      d.cleared.push({ floor: cleared, at: now, room: d.rooms[cleared] || '' });
      d.floor = cleared + 1; d.phase = 'floor'; d.mana = 0; d.floorTaps = 0; d.doors = d.rooms?.[d.floor] ? null : doorsFor(d.floor);
      events.push({ kind: 'boss', floor: cleared, nextFloor: d.floor, shed: shedFor(d.floor, set), bossCharacter: id, bossName: bossById(id).name, reward: floorReward(s, cleared, d), stars: d.stars, relic: relic.name, relicIcon: relic.icon, doors: d.doors });
    }
  }
  d.lastAt = now;
  return { dungeon: d, events };
}
// A follow / share / bookmark the host tapped in.
export function addTap(dIn, kind, s, now = Date.now()) {
  if (!TAP_KINDS.includes(kind)) throw new Error('Invalid tap');
  const w = ensureWeek(dIn, now), taps = { ...(w.taps || {}) };
  taps[kind] = (taps[kind] || 0) + 1;
  const amount = tapMana(s, kind), floorTaps = (w.floorTaps || 0) + 1;
  return { ...addMana({ ...w, taps, floorTaps }, amount, s, now), amount };
}
// The host's fixes: set the floor, or start the week over.
export function adjustDungeon(dIn, { floor, resetWeek, door, weapon, fork, name, boss, summon, settings, room, at } = {}, now = Date.now()) {
  const w = ensureWeek(dIn, now);
  // The boss for this floor ('' = back to the set order), and SUMMON NOW: the flask fills and the boss comes out.
  if (boss !== undefined) {
    if (boss !== '' && !BOSS_ORDER.includes(boss)) throw new Error('Invalid boss');
    // THE DUNGEON PLAN (2026-11-22): a later floor's boss can be picked ahead too.
    const f = Number.isInteger(at) && at >= 1 && at <= 99 ? at : w.floor;
    if (f === w.floor && w.phase === 'boss') throw new Error('The boss is already out -- pick before summoning');
    const bosses = { ...(w.bosses || {}) }; if (boss) bosses[f] = boss; else delete bosses[f];
    return { ...w, bosses, lastAt: now };
  }
  if (summon) {
    if (w.phase === 'boss') throw new Error('The boss is already out');
    const s = settings || {}, rooms = { ...(w.rooms || {}) };
    if (w.doors?.length) rooms[w.floor] = w.doors[0]; // chat didn't pick in time: the first door, as when the flask fills
    return { ...w, rooms, doors: null, mana: floorGoal(s, w.floor, w), phase: 'boss', bossHp: bossMax(s, w.floor, w), lastAt: now };
  }
  // Chat's pick at the fork, and the floor name chat came up with.
  if (fork !== undefined) {
    if (!FORKS.some(f => f.id === fork)) throw new Error('Invalid fork');
    return { ...w, forks: { ...(w.forks || {}), [w.floor]: fork }, lastAt: now };
  }
  if (name !== undefined) {
    const clean = String(name || '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30).toUpperCase();
    return { ...w, names: { ...(w.names || {}), [w.floor]: clean }, lastAt: now };
  }
  // The weapon chat picked for this floor.
  if (weapon !== undefined) {
    if (!weaponById(weapon)) throw new Error('Invalid weapon');
    return { ...w, weapons: { ...(w.weapons || {}), [w.floor]: weapon }, lastAt: now };
  }
  // THE DUNGEON PLAN (store, 2026-11-22: "see what is set up in each chest and floor ... and the thing that says pack
  // forge"): a floor's room set by hand, now or ahead ('' = chat picks at the doors again). Set ahead, that floor's
  // doors don't open -- the room is already chosen.
  if (room !== undefined) {
    if (room !== '' && !roomById(room)) throw new Error('Invalid room');
    const f = Number.isInteger(at) && at >= 1 && at <= 99 ? at : w.floor, rooms = { ...(w.rooms || {}) };
    if (room) rooms[f] = room; else delete rooms[f];
    return { ...w, rooms, doors: f === w.floor ? (room || w.floor < 2 ? null : (w.doors?.length ? w.doors : doorsFor(w.floor))) : w.doors, lastAt: now };
  }
  // The door chat voted for (0 or 1) sets this floor's room.
  if (door !== undefined) {
    if (!w.doors?.length) throw new Error('Invalid door: no doors are open right now');
    if (door !== 0 && door !== 1) throw new Error('Invalid door');
    return { ...w, rooms: { ...(w.rooms || {}), [w.floor]: w.doors[door] }, doors: null, lastAt: now };
  }
  if (resetWeek) { const fresh = emptyDungeon(w.week); if (w.lastWeek) fresh.lastWeek = w.lastWeek; return fresh; }
  if (floor !== undefined) {
    if (!Number.isInteger(floor) || floor < 1 || floor > 99) throw new Error('Invalid floor');
    return { ...w, floor, phase: 'floor', mana: 0, bossHp: 0, floorTaps: 0, doors: floor > 1 && !w.rooms?.[floor] ? doorsFor(floor) : null, lastAt: now };
  }
  return w;
}
// Per-show unlocks crossed when the show's own sales went from before to after.
export const showUnlocksCrossed = (before, after, s) => parseLines(s.showUnlocks).filter(u => u.n > before && u.n <= after);

// A room as the overlay and remote see it: what the host will do there (the remote's words, else the default) and the
// reward its floor pays when the boss falls.
export const roomDoes = (id, s = {}) => String(parseRoomLines(s.roomActions)[id] || roomById(id)?.does || '').toUpperCase().slice(0, 40);
const roomPublic = (id, s = {}, d = null, floor = 0) => { const r = roomById(id); if (!r) return null; const win = d ? floorReward(s, floor, { ...d, rooms: { ...(d.rooms || {}), [floor]: id } }) : ''; return { id: r.id, name: r.name, icon: r.icon, blurb: r.blurb, does: roomDoes(id, s), win: String(win || '').slice(0, 80) }; };
// The map: the floors around this one, the next still dark.
function mapOf(d, set = '') {
  const out = [];
  // The floor ahead, this one and up to three behind (the relic shelf keeps the rest).
  const last = Math.max(d.floor + 1, 4);
  for (let f = Math.max(1, last - 4); f <= last; f++) {
    const r = roomById(d.rooms?.[f]);
    out.push({ floor: f, shed: shedFor(f, set), room: r ? r.name : '', icon: r ? r.icon : '', cleared: f < d.floor, current: f === d.floor, dark: f > d.floor });
  }
  return out;
}
// What the overlay sees.
// THE NEXT CHEST (store, 2026-11-22: "Next chest should tell us what's in it and how much to get to it"): what it holds
// (the loaded chest's own words, a free giveaway, or the next item up) and the dollars of mana still to go to reach it.
export function nextChestInfo(s, d, goal) {
  const done = d.opened?.[d.floor] || [], k = [0, 1, 2].find(n => !done.includes(n));
  if (k == null) return null;
  const load = nextChestLoad(s, d);
  const what = load ? load.t : k < (Number(s.giveawayChests ?? 2) || 0) ? 'FREE GIVEAWAY' : 'THE NEXT BOOK UP';
  const need = d.phase === 'boss' ? 0 : Math.max(0, Math.ceil(CHEST_AT[k] * goal - (d.mana || 0)));
  return { k, what: String(what).slice(0, 80), need };
}
// This floor and the next ones (to the last shed): boss, room, reward, goal and where each chest sits -- for the remote.
export function planOf(s, d) {
  const out = [], set = crawlSetFor(s, d.week);
  for (let f = d.floor; f <= Math.max(d.floor, SHEDS.length) && out.length < 7; f++) {
    const goal = floorGoal(s, f, d), id = bossOf(d, f, set);
    out.push({ floor: f, shed: shedFor(f, set), goal, boss: { id, name: bossById(id).name, picked: d.bosses?.[f] || '' }, room: d.rooms?.[f] || '',
      doors: f === d.floor && d.doors?.length ? d.doors.slice() : f > d.floor ? doorsFor(f) : [], reward: floorReward(s, f, d),
      chestAt: CHEST_AT.map(a => Math.ceil(a * goal)), opened: (d.opened?.[f] || []).slice() });
  }
  return out;
}
export function publicDungeon(dIn, s, showGross = 0, now = Date.now()) {
  const d = ensureWeek(dIn, now);
  const set = crawlSetFor(s, d.week), goal = floorGoal(s, d.floor, d), max = bossMax(s, d.floor, d), id = bossOf(d, d.floor, set);
  const unlocks = parseLines(s.showUnlocks).map(u => ({ at: u.n, text: u.text, done: showGross >= u.n }));
  return {
    on: !!s.dungeonOn, week: d.week, resets: nextResetKey(now), floor: d.floor, shed: shedFor(d.floor, set), set, wide: isWideSet(set), holiday: isHolidaySet(set), phase: d.phase,
    mana: d.mana, goal, pct: d.phase === 'boss' ? Math.round(d.bossHp / max * 1000) / 10 : Math.round(Math.min(1, d.mana / goal) * 1000) / 10,
    boss: { character: id, name: bossById(id).name, hp: d.phase === 'boss' ? d.bossHp : max, max, active: d.phase === 'boss', picked: d.bosses?.[d.floor] || '' },
    weapon: weaponById(d.weapons?.[d.floor]) || null,
    room: roomPublic(d.rooms?.[d.floor], s), doors: d.doors?.length ? d.doors.map(id => roomPublic(id, s, d, d.floor)) : null,
    map: mapOf(d, set), relics: (d.cleared || []).map(c => ({ floor: c.floor, ...relicFor(c.floor) })),
    chests: chestsOf(s, d), nextChest: nextChestInfo(s, d, goal), plan: planOf(s, d), opened: (d.opened?.[d.floor] || []).slice(), chestLoadUsed: (d.chestLoadUsed || []).slice(), boxes: boxesOf(d, s), secret: secretOf(d, s), floorTaps: d.floorTaps || 0, fork: d.forks?.[d.floor] || '', name: d.names?.[d.floor] || '', lastAt: d.lastAt || 0,
    stars: d.stars, taps: { follow: d.taps?.follow || 0, share: d.taps?.share || 0, bookmark: d.taps?.bookmark || 0 }, finale: !!s.finale, reward: floorReward(s, d.floor, d), unlocks, nextUnlock: unlocks.find(u => !u.done) || null,
    lastWeek: d.lastWeek || null,
  };
}
