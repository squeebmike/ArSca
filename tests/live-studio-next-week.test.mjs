// NEXT WEEK'S DUNGEON (store, 2026-12-06): seven new sheds with the cameo bosses, on their own set, so this week's
// crawl stays as it is until the Wednesday reset.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const D = await import('../scripts/live-studio-dungeon.mjs');
const B = await import('../scripts/live-studio-bosses.mjs');
const set = D.DUNGEON_SETS.wk1210;
assert.equal(set.sheds.length, 7); assert.equal(set.bosses.length, 7);
assert.ok(set.sheds.every(n => /SHED|GARAGE/.test(n)), 'every floor is a shed');
assert.deepEqual(set.bosses.slice(0, 2), ['fister', 'iceberg']);
for (const id of set.bosses) assert.ok(B.BOSS_ORDER.includes(id), 'a boss: ' + id);
// This week's order is untouched.
assert.deepEqual(B.BOSS_ORDER.slice(0, 15), ['fister', 'iceberg', 'golem', 'kraken', 'raccoonking', 'mimic', 'lich', 'lowballer', 'dragon', 'hydra', 'scalper', 'flipper', 'grader', 'dinged', 'shipping']);
// Which set: this week stays classic; from the Wednesday it starts; 'classic' forces the old one; a pick forces a set.
assert.equal(D.crawlSetFor({ crawlSet: '' }, '2026-12-02'), '');
assert.equal(D.crawlSetFor({ crawlSet: '' }, '2026-12-09'), 'wk1210');
assert.equal(D.crawlSetFor({ crawlSet: 'classic' }, '2026-12-09'), '');
assert.equal(D.crawlSetFor({ crawlSet: 'wk1210' }, '2026-12-02'), 'wk1210');
assert.equal(D.shedFor(1), 'GARDEN SHED'); assert.equal(D.shedFor(3, 'wk1210'), 'THE GARAGE');
assert.equal(D.bossForFloor(7, 'wk1210'), 'squirrel'); assert.equal(D.bossForFloor(8, 'wk1210'), B.BOSS_ORDER[7]);
assert.equal(D.bossForFloor(3), 'golem');
// The live state carries the set: this week (Dec 6) classic, the week of Dec 9 the new sheds and wide halls.
const s = { ...D.DUNGEON_DEFAULTS };
const now = Date.parse('2026-12-06T20:00:00Z'), later = Date.parse('2026-12-10T20:00:00Z');
let pd = D.publicDungeon(D.emptyDungeon(D.weekKey(now)), s, 0, now);
assert.equal(pd.shed, 'GARDEN SHED'); assert.equal(pd.set, ''); assert.equal(pd.wide, false); assert.equal(pd.boss.character, 'fister');
pd = D.publicDungeon(D.emptyDungeon(D.weekKey(later)), s, 0, later);
assert.equal(pd.shed, 'THE 8-BIT SHED'); assert.equal(pd.set, 'wk1210'); assert.equal(pd.wide, true);
assert.equal(pd.plan[2].shed, 'THE GARAGE'); assert.equal(pd.plan[2].boss.id, 'fisterclaws');
// The setting is checked.
const M = await import('../scripts/live-studio-model.mjs');
const check = M.validateStudioSettings || M.cleanStudioSettings || M.validateSettings;
if (check) { assert.doesNotThrow(() => check({ crawlSet: 'wk1210' })); assert.throws(() => check({ crawlSet: 'nope' })); }
// WIDER HALLS: next week's floors are their own 3-wide layouts; this week's stay 1 wide.
const F = await import('../scripts/shed-crawl-fp.mjs');
assert.equal(F.crawlKey(3), 3); assert.equal(F.crawlKey(3, true), 1003);
for (let f = 1; f <= 7; f++) {
  const L = F.layoutFor(F.crawlKey(f, true)), m = F.buildMap(F.crawlKey(f, true));
  assert.equal(L.hw, 1); assert.equal(F.layoutFor(f).hw, undefined);
  assert.deepEqual(F.generateLayout(F.crawlKey(f, true)), L, 'seeded, the same every time');
  assert.equal(L.peeks.length, 2);
  // Every step of the walk has open floor a cell to each side.
  for (let t = 0.02; t < 0.95; t += 0.01) { const p = F.poseAt(L, t), cx = Math.floor(p.x), cy = Math.floor(p.y), nx = Math.round(-Math.sin(p.ang)), ny = Math.round(Math.cos(p.ang)); assert.equal(m.grid[cy][cx], 0); assert.equal(m.grid[cy + ny][cx + nx], 0, 'wide at floor ' + f + ' t ' + t.toFixed(2)); assert.equal(m.grid[cy - ny][cx - nx], 0); }
}
// The new sheds have their own looks and weather.
assert.equal(F.shedWeather('THE SNOWED-IN SHED'), 'snow'); assert.equal(F.shedWeather('GARDEN SHED'), '');
assert.ok(F.propsFor(F.layoutFor(1001), 1, 'THE 8-BIT SHED').filter(p => p.kind === 'arcade').length >= 4);
// THE GARAGE: open garage doors onto the street, the van on a fixed clock (the same on every screen).
{ const m = F.addGarageDoors(F.buildMap(F.crawlKey(3, true)));
  assert.ok(m.garage.size >= 3, 'open garage doors along the walk'); for (const k of m.garage.keys()) assert.equal(m.grid[Math.floor(k / F.GRID)][k % F.GRID], 29);
  const px = (u, v, t) => F.streetPixel(u, v, t, 'day');
  assert.deepEqual(px(0, 0.5, 10), px(0, 0.5, 10), 'nothing by chance');
  const van = [238, 238, 242], at = t => { for (let u = -0.6; u <= 0.6; u += 0.05) for (let v = 0.45; v < 0.86; v += 0.02) if (JSON.stringify(px(u, v, t)) === JSON.stringify(van)) return true; return false; };
  assert.ok(at(12), 'the Mana Pocket Express van parked out front'); assert.ok(!at(50), 'and gone later');
  const legs = JSON.stringify([40, 44, 60]); let driver = false; for (let u = -0.4; u <= 0.8; u += 0.01) for (let v = 0.89; v < 1; v += 0.01) if (JSON.stringify(px(u, v, 14)) === legs) driver = true;
  assert.ok(driver, 'the driver walks the box up');
  assert.ok(fs.readFileSync('scripts/shed-crawl-fp.mjs', 'utf8').includes('mana-pocket-label-logo.png'), 'our logo on the van'); }
// BACKGROUND MOMENTS: one every MOMENT_EVERY seconds, in turn, the same on every screen.
{ const seen = new Set(); for (let t = 0; t < F.MOMENT_EVERY * 6; t += 0.5) { const m = F.momentAt('THE BIG SHED', t); if (m) { seen.add(m.kind); assert.ok(m.f >= 0 && m.f < 1); } }
  assert.ok(['forklift', 'parade', 'cat', 'ghost', 'lights', 'raccoon'].every(k => seen.has(k)), 'every moment comes round');
  assert.deepEqual(F.momentAt('THE STORM SHED', 1234.5), F.momentAt('THE STORM SHED', 1234.5));
  let dark = false; for (let t = 0; t < 400; t += 0.5) if (F.momentDim('THE NIGHT SHIFT SHED', t) < 0.2) dark = true; assert.ok(dark, 'the lights go out now and then'); }
  // Each shed's own event (2026-12-07): the water rising, snow at the door, the storm's blackout, the night shift's cameras, the forklift.
  for (const [shed, kind] of [['THE 8-BIT SHED', 'rising'], ['THE SNOWED-IN SHED', 'drift'], ['THE STORM SHED', 'blackout'], ['THE NIGHT SHIFT SHED', 'cctv'], ['THE BIG SHED', 'forklift']]) { let hit = false; for (let t = 0; t < 400; t += 0.5) if (F.momentAt(shed, t)?.kind === kind) hit = true; assert.ok(hit, kind + ' in ' + shed); }
// THE 8-BIT SHED: floor 1, chunky pixels in the console colours.
{ assert.equal(D.DUNGEON_SETS.wk1210.sheds[0], F.EIGHT_BIT);
  const W = 256, H = 8, px = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < px.length; i += 4) { px[i] = (i * 7) % 255; px[i + 1] = (i * 3) % 255; px[i + 2] = (i * 11) % 255; px[i + 3] = 255; }
  F.nesify(px, W, H); const pal = new Set(F.NES_COLORS.map(c => c.join(','))); for (let i = 0; i < px.length; i += 4) assert.ok(pal.has([px[i], px[i + 1], px[i + 2]].join(',')), 'only the palette');
  assert.equal(px[0], px[4], 'chunky pixels'); }
// 2026-12-07: the boss intro and signature moves, the big sale, the 3D garage.
{ assert.ok(F.ATTACKS.includes('smash') && F.ATTACKS.includes('saber'));
  const B = await import('../scripts/live-studio-bosses.mjs'); assert.equal(B.BOSSES.smashley.move, 'smash'); assert.equal(B.BOSSES.squirrel.move, 'saber');
  for (const id of ['fisterclaws', 'smashley', 'prettyhippie', 'fisterink', 'squirrel']) assert.ok(B.BOSSES[id].sig, 'a signature move: ' + id);
  const fs = await import('node:fs'), src = fs.readFileSync('scripts/shed-crawl-fp.mjs', 'utf8'), bg = fs.readFileSync('scripts/shed-background.mjs', 'utf8'), ov = fs.readFileSync('scripts/live-studio-overlay.mjs', 'utf8');
  for (const k of ['intro(move)', 'bigSale()', 'setHeadless(on)', 'camera: () => cam3']) assert.ok(src.includes(k), k);
  assert.ok(bg.includes("fp.intro?.(") && bg.includes("fp?.bigSale?.()") && bg.includes("import('./garage-3d.mjs?v=6')"));
  assert.ok(ov.includes('fp?.intro?.(') && ov.includes("e.kind==='jackpot'&&!initial){fp?.bigSale?.();front?.bigSale?.();}") && ov.includes('garage3dFloor(d)'));
  const G = await import('../scripts/garage-3d.mjs'); assert.equal(typeof G.createGarage3D, 'function');
  // The garage is one room now, the door always in view, and the street on the studio's clock (2026-12-07).
  const g3 = fs.readFileSync('scripts/garage-3d.mjs', 'utf8');
  for (const k of ['const STATIONS', 'const LAP = 150', 'function frontPage', 'function dog(', 'function cat(', 'function bird(', 'sale(idx = -1)']) assert.ok(g3.includes(k), k);
  assert.ok(!/Math\.random/.test(g3), 'the street runs on the clock, never chance');
  assert.ok(src.includes('prog: shown') && bg.includes('if (g3On) g3?.sale?.(si);') && bg.includes('|| g3On /* the 3D garage is one room: no map */')); }
// 2026-12-07: the delivery on every sale, stream boost, the settings.
{ const fs = await import('node:fs'), src = fs.readFileSync('scripts/shed-crawl-fp.mjs', 'utf8'), bg = fs.readFileSync('scripts/shed-background.mjs', 'utf8'), ov = fs.readFileSync('scripts/live-studio-overlay.mjs', 'utf8'), ctl = fs.readFileSync('scripts/live-studio-controls.js', 'utf8');
  for (const k of ['sale(idx = -1, { courier: withCourier = true, kind: pileKind = \'comics\', inView = false } = {})', 'setBoost(on)', "'courier'", "'parcel'", 'streetT()']) assert.ok(src.includes(k), k);
  assert.ok(bg.includes("settings0.deliveries !== false && stats?.dungeon?.shed === 'THE GARAGE') { const si = picUrls.indexOf(stage.now?.image); fp?.sale?.(si, { courier: true });") && bg.includes('setBoost?.('));
  assert.ok(ov.includes("settings.deliveries!==false&&stats?.dungeon?.shed==='THE GARAGE'){const o={courier:true};"));
  const M = await import('../scripts/live-studio-model.mjs'); for (const k of ['streamBoost', 'deliveries', 'garage3d']) { assert.equal(M.DEFAULT_STUDIO[k], true, k); assert.ok(ctl.includes("box('" + k + "'"), k); } }
console.log('next week dungeon set checks passed');
