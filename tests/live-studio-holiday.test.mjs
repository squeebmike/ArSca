// HOLIDAY HAVOC (store, 2026-12-10: "Do the sheds for the 16th. We will do them both weeks before Christmas ...
// Christmas gone wrong ... Same sheds, Christmas Eve upgrade ... Regulars in holiday outfits ... something different
// for each shed that makes sense"). All on the clock: nothing by chance.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const D = await import('../scripts/live-studio-dungeon.mjs');
const F = await import('../scripts/shed-crawl-fp.mjs');
const B = await import('../scripts/live-studio-bosses.mjs');

// The set: seven holiday sheds, the regulars as bosses, both weeks before Christmas.
const set = D.DUNGEON_SETS.wk1217;
assert.equal(set.week, '2026-12-16'); assert.equal(set.holiday, true); assert.equal(set.sheds.length, 7);
assert.deepEqual([...D.HOLIDAY_SHEDS], set.sheds);
assert.equal(D.crawlSetFor({ crawlSet: '' }, '2026-12-16'), 'wk1217');
assert.equal(D.crawlSetFor({ crawlSet: '' }, '2026-12-23'), 'wk1217', 'the same sheds the second week');
assert.equal(D.crawlSetFor({ crawlSet: '' }, '2026-12-09'), 'wk1210');
assert.ok(D.isHolidaySet('wk1217') && !D.isHolidaySet('wk1210') && !D.isHolidaySet(''));
assert.ok(D.isChristmasEve(new Date(2026, 11, 23, 12).getTime()) && !D.isChristmasEve(new Date(2026, 11, 16, 12).getTime()));
assert.ok(F.isEveAt(new Date(2026, 11, 23, 12).getTime()) && !F.isEveAt(new Date(2026, 11, 16, 12).getTime()));
for (const id of set.bosses) assert.ok(B.BOSSES[id], 'a regular: ' + id);

// Each shed: its own big moment comes round on the clock, and its own sale reaction.
const own = { 'THE GINGERBREAD SHED': 'crumble', 'THE ICE RINK SHED': 'resurfacer', 'THE TOY WORKSHOP': 'jam', 'THE TANGLED LIGHTS SHED': 'fuse', 'THE BURNT COOKIE SHED': 'smoke', 'THE CHIMNEY SHED': 'soot', 'THE SNOW GLOBE SHED': 'shake' };
const reactions = new Set();
for (const shed of set.sheds) {
  let hit = false; for (let t = 0; t < 400; t += 0.5) if (F.momentAt(shed, t)?.kind === own[shed]) hit = true;
  assert.ok(hit, shed + ' gets its ' + own[shed]);
  assert.deepEqual(F.momentAt(shed, 1234.5), F.momentAt(shed, 1234.5));
  assert.ok(F.HOLIDAY_SALE[shed] && F.HOLIDAY_SALE_LEN[F.HOLIDAY_SALE[shed]] > 0, shed + ' reacts to a sale');
  reactions.add(F.HOLIDAY_SALE[shed]);
  // Its other thirds stay in the season too.
  for (const s of F.sectionSurfaces(shed, F.crawlKey(2, true))) assert.ok(set.sheds.some(h => JSON.stringify(F.sectionSurfaces(h, 1)[0]) === JSON.stringify(s)), shed + ': ' + JSON.stringify(s));
}
assert.equal(reactions.size, 7, 'something different for each shed');
assert.deepEqual([...F.HOLIDAY_MOMENTS].sort(), Object.values(own).sort());

// Christmas Eve week: the tables and bins turn into presents.
const L = F.layoutFor(F.crawlKey(3, true)), kinds = eve => F.propsFor(L, F.crawlKey(3, true), 'THE TOY WORKSHOP', eve).map(p => p.kind);
assert.ok(kinds(false).includes('table') && !kinds(true).includes('table') && kinds(true).filter(k => k.startsWith('present')).length > kinds(false).filter(k => k.startsWith('present')).length);

// Down in the dungeons (store, 2026-12-10: "add more stuff to the dungeons for next week"): each holiday shed has its
// own -- stone, floor, ceiling, air and props -- with 3D models for the new props and the chests wrapped as presents.
{ const PM = await import('../scripts/prop-models.mjs'), names = new Set();
  for (const shed of set.sheds) { const d = F.HOLIDAY_DEEP[shed]; assert.ok(d && d.name && d.stone.length === 3 && d.props.includes('pic'), shed); names.add(d.name);
    for (const k of d.props) if (k !== 'pic') assert.ok(PM.MODEL_KINDS.includes(k) || ['candycane', 'snowman', 'toysoldier', 'oven', 'cookietray', 'xtree', 'longboxstack', 'crate', 'longbox', 'shortbox', 'longboxopen'].includes(k), shed + ': ' + k);
    const below = F.propsFor(F.layoutFor(F.crawlKey(2, true)), F.crawlKey(2, true), shed).map(p => p.kind);
    assert.ok(!below.includes('coffin') && !below.includes('skeleton') && !below.includes('brazier') && below.includes('coalbrazier') && below.some(k => d.props.includes(k) && k !== 'pic'), shed + ': no plain crypt down there'); }
  assert.equal(names.size, 7, 'seven different dungeons');
  for (const k of ['giftchest', 'giftchestopen', 'coalpile', 'minecart', 'icespike', 'frozenbox', 'gumdrop', 'peppermint', 'toypile', 'lightsball', 'coalbrazier', 'naughtylist', 'sled']) assert.ok(PM.MODEL_KINDS.includes(k), 'a 3D ' + k);
  const src0 = fs.readFileSync('scripts/shed-crawl-fp.mjs', 'utf8');
  assert.ok(src0.includes("HOLIDAY_DEEP[state.shed] ? (chestOpen(k) ? 'giftchestopen' : 'giftchest')") && src0.includes("df: surfaceTex(HOLIDAY_DEEP[state.shed]?.f || 'cobble')"));
  assert.ok(!/Math\.random/.test(fs.readFileSync('scripts/prop-models.mjs', 'utf8'))); }

// The regulars in holiday outfits: a layer over their own art, the same art otherwise.
for (const id of set.bosses) { const s = B.holidaySvg(id); assert.ok(s.startsWith(B.bossById(id).svg.replace(/<\/svg>$/, '')) && s.length > B.bossById(id).svg.length, id); }
assert.equal(B.holidaySvg('scalper'), B.bossById('scalper').svg);

// Wired in: the crawl window, the green screen and the overlay call the shed's reaction with the buyer; no chance anywhere.
const src = fs.readFileSync('scripts/shed-crawl-fp.mjs', 'utf8'), ov = fs.readFileSync('scripts/live-studio-overlay.mjs', 'utf8'), bg = fs.readFileSync('scripts/shed-background.mjs', 'utf8'), snd = fs.readFileSync('scripts/shed-sounds.mjs', 'utf8');
assert.ok(src.includes("holiday(buyer = '')") && ov.includes('stats?.dungeon?.holiday){const b=e.buyer||\'\';fp?.holiday?.(b);front?.holiday?.(b);}') && bg.includes("fp?.holiday?.(m.effect.buyer || '')"));
assert.ok(ov.includes('{holiday:hol}') && bg.includes('holiday: !!d.holiday'));
for (const s of [src, snd, fs.readFileSync('scripts/live-studio-bosses.mjs', 'utf8')]) assert.ok(!/Math\.random/.test(s), 'on the clock, never chance');
// The outfits in 3D too (store, 2026-12-10: "The holiday outfits should be 3d"): on each boss's own 3D head, with the
// overlay and the green screen turning them on for the holiday week before they build or bake a boss.
{ const G = await import('../scripts/live-studio-3d.mjs');
  assert.equal(typeof G.setHoliday, 'function');
  for (const id of set.bosses) assert.ok(G.HOLIDAY_LOOKS_3D[id] && G.BOSS_3D_IDS.includes(id), '3D outfit: ' + id);
  const g3 = fs.readFileSync('scripts/live-studio-3d.mjs', 'utf8'), cam = fs.readFileSync('scripts/cameos-3d.mjs', 'utf8');
  assert.equal((g3.match(/head\.name = 'bossHead'/g) || []).length + (cam.match(/head\.name = 'bossHead'/g) || []).length, 5, 'every holiday boss has its head named');
  assert.ok(g3.includes('const model = build(id, root);') && g3.includes('model = { root, ...build(id, root) }; builtHol = HOLIDAY;') && g3.includes('return build(id, root); }'));
  assert.ok(ov.includes('m.setHoliday?.(!!stats?.dungeon?.holiday)') && ov.includes('gl3d?.setHoliday?.(hol);') && ov.includes('gl3d?.setHoliday?.(!!d.holiday);try{anim=gl3d?.bakeBoss?.(fpBoss'));
  assert.ok(bg.includes('gl3d?.setHoliday?.(!!d.holiday); try { anim = gl3d?.bakeBoss?.(bossId'));
  assert.ok(!/Math\.random/.test(g3.slice(g3.indexOf('HOLIDAY HAVOC'), g3.indexOf('export function fisterCoverTextures'))), 'the outfits on the clock'); }
const ctl = fs.readFileSync('scripts/live-studio-controls.js', 'utf8'); assert.ok(ctl.includes('wk1217'));
console.log('holiday havoc checks passed');
