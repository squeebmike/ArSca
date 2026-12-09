import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cameoFor, makeEffect, validateSettings, DEFAULT_STUDIO, CAMEO_EVERY_MS } from '../scripts/live-studio-model.mjs';
import { crtGame, addEightBitPosters, GRID, RESIDENTS, residentsAt, lightningAt, SPRITE_KINDS, kartsAt, KART_SHEDS, layoutFor } from '../scripts/shed-crawl-fp.mjs';
import { clockDay } from '../scripts/garage-3d.mjs';

test('auto cameos: a regular buying brings their cameo, once every 10 minutes', () => {
  const settings = { cameoBuyers: JSON.stringify({ smashley: 'HulkFan, @otherone', amos: 'amosT' }) };
  const stats = {};
  assert.equal(cameoFor('hulkfan', settings, stats, 1000), 'smashley');
  assert.equal(cameoFor('HULKFAN', settings, stats, 2000), '', 'cooldown');
  assert.equal(cameoFor('otherone', settings, stats, 3000), '', 'same cameo, same cooldown');
  assert.equal(cameoFor('AmosT', settings, stats, 3000), 'amos');
  assert.equal(cameoFor('hulkfan', settings, stats, 1000 + CAMEO_EVERY_MS), 'smashley');
  assert.equal(cameoFor('stranger', settings, stats, 9e9), '');
  assert.equal(cameoFor('hulkfan', { cameoBuyers: 'not json' }, {}, 1), '');
  assert.equal(cameoFor('x', { cameoBuyers: JSON.stringify({ hacker: 'x' }) }, {}, 1), '');
});

test('auto cameos ride the sale effect and the setting saves', () => {
  const s = validateSettings({ ...DEFAULT_STUDIO, cameoBuyers: JSON.stringify({ seen: 'quietone' }) });
  assert.equal(s.cameoBuyers, JSON.stringify({ seen: 'quietone' }));
  assert.equal(makeEffect('jackpot', s, 1, { cameo: 'seen' }).cameo, 'seen');
  assert.equal(makeEffect('jackpot', s, 1, { cameo: 'nope' }).cameo, undefined);
  const ov = fs.readFileSync('scripts/live-studio-overlay.mjs', 'utf8');
  assert.ok(ov.includes("e.cameo&&!initial&&e.kind!=='winner'"));
  const ctl = fs.readFileSync('scripts/live-studio-controls.js', 'utf8');
  assert.ok(ctl.includes('name="cameoBuyers"') && ctl.includes('data-cbu') && ctl.includes('cameo-auto-save'));
  assert.ok(fs.readFileSync('scripts/live-studio-room.mjs', 'utf8').includes('cameoFor(event.data?.buyer?.username'));
});

test('8-bit shed: posters on the walls and CRT games on a fixed clock', () => {
  const grid = Array.from({ length: GRID }, (_, y) => Array.from({ length: GRID }, (_, x) => (x === 5 && y > 3 && y < 20 ? 1 : x === 9 ? 12 : 0)));
  addEightBitPosters({ grid });
  assert.ok(grid.flat().includes(30) && grid.flat().includes(31));
  assert.deepEqual(crtGame(0.5, 0.5, 12.3), crtGame(0.5, 0.5, 12.3), 'same time, same picture');
});

test('garage follows the clock; sounds, doors and shout-outs are wired', () => {
  assert.equal(clockDay(new Date(2026, 11, 8, 12)), 'day');
  assert.equal(clockDay(new Date(2026, 11, 8, 23)), 'night');
  const bg = fs.readFileSync('scripts/shed-background.mjs', 'utf8');
  assert.ok(bg.includes('doorWipe(') && bg.includes('g3?.shout?.(m.effect.buyer)'));
  const ov = fs.readFileSync('scripts/live-studio-overlay.mjs', 'utf8');
  assert.ok(ov.includes('shed-sounds.mjs?v=1') && ov.includes("settings.shedSounds!==false"));
});

test('auto cameos need no typing: their Whatnot name is the cameo name', async () => {
  const { cameoByName } = await import('../scripts/live-studio-model.mjs');
  for (const [n, id] of [['HulkSmashley', 'smashley'], ['Pretty_Hippie', 'prettyhippie'], ['jedisquirrel', 'squirrel'], ['MrFister', 'fister'], ['IceBerg12', 'iceberg'], ['seen.but.not.heard', 'seen'], ['Amos', 'amos'], ['@amos7', 'amos']]) assert.equal(cameoByName(n), id, n);
  for (const n of ['famous', 'amostrader', 'icebergs_fan', 'bob', '']) assert.equal(cameoByName(n), '', n);
  const stats = {};
  assert.equal(cameoFor('HulkSmashley', {}, stats, 5), 'smashley');
  assert.equal(cameoFor('hulksmashley', {}, stats, 6), '', 'cooldown');
});

test('chat picks: each door says what the host will actually do, and its WIN', async () => {
  const { roomDoes, ROOMS } = await import('../scripts/live-studio-dungeon.mjs');
  for (const r of ROOMS) assert.ok(roomDoes(r.id).length > 3, r.id);
  assert.equal(roomDoes('crypt'), 'LOW STARTS FROM THE LONG BOX');
  assert.equal(roomDoes('armory', { roomActions: 'armory: spider-man keys next' }), 'SPIDER-MAN KEYS NEXT');
  // Store, 2026-12-08: "$1 starts need to say low start on things in the dungeon".
  assert.doesNotMatch(JSON.stringify(ROOMS) + DEFAULT_STUDIO.bossReward, /\$1 START/i);
});

test('crawl sections: each third of a floor gets its own floor, ceiling and walls', async () => {
  const { sectionAt, sectionSurfaces, SECTIONS } = await import('../scripts/shed-crawl-fp.mjs');
  assert.equal(SECTIONS, 3);
  assert.deepEqual([0, 0.2, 0.4, 0.49].map(f => sectionAt(f, 0.5)), [0, 1, 2, 2]);
  const s = sectionSurfaces('GARDEN SHED', 2);
  assert.equal(new Set(s.map(x => x.f)).size, 3);
  assert.equal(new Set(s.map(x => x.c)).size, 3);
});

test('ratio books: titles and inventory search say "ratio"', async () => {
  const { whatnotTitle, comicRatio } = await import('../scripts/whatnot-sync.mjs');
  assert.equal(comicRatio('Teenage Mutant Ninja Turtles #25 Variant RI (25) (Morian)'), 25);
  assert.equal(comicRatio('BLACK CAT #18 COVER C EMA LUPACCHINO 1:25 VARIANT'), 25);
  assert.equal(comicRatio('Spawn #1 Cover A'), 0);
  assert.match(whatnotTitle({ categorySlug: 'comics', name: 'Teenage Mutant Ninja Turtles #25 Variant RI (25) (Morian)' }), /^Teenage Mutant Ninja Turtles #25 Variant RI \(25\) \(Morian\) 1:25 Ratio/);
  assert.doesNotMatch(whatnotTitle({ categorySlug: 'comics', name: 'X #1 1:25 Ratio Var' }), /Ratio.*Ratio/);
  const app = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
  assert.match(app, /function inventoryRatioWords/);
  assert.match(app, /\.\.\.inventoryRatioWords\(item\)/);
});

test('every floor feels alive: its residents are always about, on the clock', () => {
  for (const shed of ['THE 8-BIT SHED', 'THE SNOWED-IN SHED', 'THE STORM SHED', 'THE OVERGROWN SHED', 'THE NIGHT SHIFT SHED', 'THE BIG SHED']) {
    const kind = RESIDENTS[shed]; assert.ok(kind, shed + ' has residents');
    for (let t = 0; t < 60; t += 0.7) { const out = residentsAt(kind, 5.5, 5.5, 1, 0, 2, t); assert.ok(out.length >= 2, shed + ' at ' + t);
      for (const s of out) { assert.ok(SPRITE_KINDS.includes(s.kind), s.kind); assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y)); } }
    assert.deepEqual(residentsAt(kind, 5.5, 5.5, 1, 0, 2, 123.4), residentsAt(kind, 5.5, 5.5, 1, 0, 2, 123.4), 'the same on every screen');
  }
  let flashes = 0; for (let t = 0; t < 60; t += 0.05) if (lightningAt('THE STORM SHED', t) > 0) flashes++; assert.ok(flashes > 0, 'lightning in the storm');
  for (let t = 0; t < 60; t += 0.05) assert.equal(lightningAt('THE BIG SHED', t), 0);
});

test('the garage renders realistic: full size, smooth, shaded, shadows', () => {
  const g = fs.readFileSync('scripts/garage-3d.mjs', 'utf8');
  assert.match(g, /antialias: true/); assert.match(g, /shadowMap\.enabled = true/); assert.match(g, /MeshStandardMaterial/); assert.match(g, /ACESFilmicToneMapping/);
  assert.doesNotMatch(g, /NearestFilter/);
  assert.doesNotMatch(fs.readFileSync('shed-background.html', 'utf8'), /#shed-3d\{[^}]*pixelated/);
});

test('8-bit shed: go-kart racers lap the floor; the chests are floating MANA blocks', () => {
  assert.ok(KART_SHEDS.has('THE 8-BIT SHED'));
  const L = layoutFor(1001), a = kartsAt(L, 10), b = kartsAt(L, 10.5);
  assert.equal(a.length, 3); for (const k of a) { assert.ok(SPRITE_KINDS.includes(k.kind)); assert.ok(Number.isFinite(k.x) && Number.isFinite(k.y)); }
  assert.ok(a.some((k, i) => Math.hypot(k.x - b[i].x, k.y - b[i].y) > 0.01), 'they move');
  assert.deepEqual(kartsAt(L, 77.7), kartsAt(L, 77.7), 'on the clock');
  assert.ok(SPRITE_KINDS.includes('block') && SPRITE_KINDS.includes('blockopen'));
  assert.match(fs.readFileSync('scripts/shed-crawl-fp.mjs', 'utf8'), /state\.shed === EIGHT_BIT \? \(chestOpen\(k\) \? 'blockopen' : 'block'\)/);
});
