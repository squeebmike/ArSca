import assert from 'node:assert/strict';
import { lossReason, gauntletSummary, LOSS_REASONS, gauntletHtml, gauntletClient } from '../scripts/mtg/deck-lab-gauntlet.mjs';
import { deckLabBody, deckLabClient } from '../scripts/mtg/deck-lab-page.mjs';
import { deckLabBatchSource } from '../scripts/mtg/deck-lab-batch.mjs';

// Store, 2026-12-27: "then you test it against other decks. Other random decks."
const land = { type_line: 'Basic Land — Forest' }, bear = { type_line: 'Creature — Bear', keywords: [] }, bird = { type_line: 'Creature — Bird', keywords: ['Flying'] };
const st = (turn, me, them, reason = 'Life reached zero') => ({ turn, result: { winner: 1, reason }, players: [me, them] });
const P = (field, hand = [], life = 0) => ({ field, hand, life, library: [] });
assert.equal(lossReason(st(9, P([land]), P([]), 'Tried to draw from an empty library'), 0), 'decked');
assert.equal(lossReason(st(5, P([land, land]), P([bear])), 0), 'fast');
assert.equal(lossReason(st(9, P([land, land, land, land, land, bear]), P([bird, bird])), 0), 'flyers');
assert.equal(lossReason(st(10, P([land, land, bear]), P([bear])), 0), 'screw');
assert.equal(lossReason(st(8, P([land, land, land, land, land, land, land]), P([bear])), 0), 'flood');
assert.equal(lossReason(st(9, P([land, land, land, land, land, bear, bird]), P([bear, bear, bear, bear, bear])), 0), 'wide');
assert.equal(lossReason(st(14, P([land, land, land, land, land, bear], [bear]), P([bear])), 0), 'grind');
assert.equal(lossReason(st(9, P([land, land, land, land, land, bear], [bear]), P([bear])), 0), 'race');
assert.ok(Object.values(LOSS_REASONS).every(r => r.text && r.fix && r.job));

const sum = gauntletSummary([
  { id: 'a', name: 'Alpha', results: [{ outcome: 'win' }, { outcome: 'loss', why: 'flyers' }, { outcome: 'loss', why: 'flyers' }, { outcome: 'error' }] },
  { id: 'b', name: 'Beta', kind: 'ghost', results: [{ outcome: 'win' }, { outcome: 'win' }, { outcome: 'draw' }, { outcome: 'loss', why: 'screw' }] },
]);
assert.equal(sum.played, 7); assert.equal(sum.wins, 3);
assert.equal(sum.worst.name, 'Alpha'); assert.equal(sum.best.name, 'Beta');
assert.equal(sum.per[0].top, 'flyers'); assert.equal(sum.per[0].errors, 1);
assert.equal(sum.per[1].kind, 'ghost'); assert.equal(sum.per[1].draws, 1);
assert.deepEqual(sum.reasons.map(r => r.id), ['flyers', 'screw']);

// On the page; the batch game reports why a game was lost when asked.
assert.ok(deckLabBody().includes('id="dl-gauntlet"'), 'gauntlet panel on the page');
assert.ok(deckLabClient.includes(gauntletClient.slice(0, 60)));
assert.ok(/inspect=null/.test(deckLabBatchSource) && /why=inspect\(s,seat\)/.test(deckLabBatchSource));
assert.ok(gauntletHtml.includes('dl-gaunt-run'));
assert.ok(!/Math\.random/.test(gauntletClient));
console.log('deck lab gauntlet ok');
