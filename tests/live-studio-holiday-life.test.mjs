// Each holiday shed has its own life (store, 2026-12-20: "I don't understand why some of these sheds have bats and rats
// if it's not that type of a shed ... each shed should have its own shit ... I don't want to lose them").
import assert from 'node:assert/strict';
const D = await import('../scripts/live-studio-dungeon.mjs');
const F = await import('../scripts/shed-crawl-fp.mjs');

const kinds = new Set(F.SPRITE_KINDS), plain = new Set(['rat', 'rat2', 'bat', 'bat2', 'spider', 'raccoon', 'ghost', 'cat', 'parade', 'eyes', 'arcade', 'tv', 'lavalamp', 'skeleton', 'coffin', 'bones']);
const looks = new Set();
for (const shed of D.HOLIDAY_SHEDS) {
  const life = F.lifeFor(shed); assert.notEqual(life, F.CLASSIC_LIFE, shed + ' has its own critters');
  for (const k of [...life.wall, ...life.hang, ...life.deep, ...life.swoop]) { assert.ok(kinds.has(k), shed + ': ' + k); assert.ok(!plain.has(k), shed + ' has no ' + k); }
  looks.add(JSON.stringify([life.wall, life.hang]));
  for (let n = 0; n < 3; n++) for (let t = 0; t < 40; t += 1.3) { const h = F.hangAt(life, 4.5, 4.5, 3, n, t); assert.ok(kinds.has(h.kind) && Number.isFinite(h.lift) && h.lift >= 0 && h.lift < 1, shed + ' hang ' + h.kind); assert.deepEqual(h, F.hangAt(life, 4.5, 4.5, 3, n, t)); }
  // Its moments: its own, nothing from the plain sheds.
  const seen = new Set(); for (let t = 0; t < F.MOMENT_EVERY * 12; t += 0.5) { const m = F.momentAt(shed, t); if (m) seen.add(m.kind); }
  assert.ok(seen.has('elf'), shed + ' gets the elf'); for (const k of seen) assert.ok(!plain.has(k), shed + ' moment ' + k);
  if (F.MARCHERS[shed]) assert.ok(seen.has('march') && kinds.has(F.MARCHERS[shed]) && kinds.has(F.MARCHERS[shed] + '2'));
  // Its props, every third of the shed: its own things, no arcade cabinets, lava lamps or glowing eyes.
  for (const fl of [1, 2, 3]) { const key = F.crawlKey(fl, true), got = F.propsFor(F.layoutFor(key), key, shed).map(p => p.kind);
    for (const k of got) assert.ok(!plain.has(k), shed + ' floor ' + fl + ' has a ' + k);
    const own = F.HOLIDAY_PROPS[shed]; assert.ok([...own.theme, ...own.cool].some(k => got.includes(k)), shed + ' shows its own things'); }
}
assert.equal(looks.size, 7, 'no two holiday sheds look alike');
// The classic sheds keep their rats, spiders and bats.
assert.equal(F.lifeFor('RUSTY TOOL SHED'), F.CLASSIC_LIFE); assert.deepEqual(F.CLASSIC_LIFE.wall, ['rat', 'rat2']);
// Every shed kept, for chat to pick from later.
assert.equal(new Set(D.ALL_SHEDS).size, D.ALL_SHEDS.length);
for (const s of [...D.SHEDS, ...Object.values(D.DUNGEON_SETS).flatMap(s => s.sheds || [])]) assert.ok(D.ALL_SHEDS.includes(s), s);
assert.ok(D.ALL_SHEDS.length >= 21);
console.log('holiday shed life checks passed');
