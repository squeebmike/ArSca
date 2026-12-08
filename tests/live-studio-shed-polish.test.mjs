import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cameoFor, makeEffect, validateSettings, DEFAULT_STUDIO, CAMEO_EVERY_MS } from '../scripts/live-studio-model.mjs';
import { crtGame, addEightBitPosters, GRID } from '../scripts/shed-crawl-fp.mjs';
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
