import assert from 'node:assert/strict';
import { fxSnapshot, fxChanges, fxStyles, fxClient } from '../scripts/mtg/deck-lab-fx.mjs';
import { deckLabClient, deckLabBody } from '../scripts/mtg/deck-lab-page.mjs';

// Store, 2026-12-27: "We need Better visuals and card animations."
const P = (hand, field, graveyard, life) => ({ hand: hand.map(id => ({ id })), field: field.map(id => ({ id })), graveyard: graveyard.map(id => ({ id })), life });
const a = fxSnapshot({ players: [P(['h1'], ['c1', 'c2'], [], 20), P(['x1'], ['d1'], [], 20)], attackers: [] });
const b = fxSnapshot({ players: [P(['h1', 'h2'], ['c1'], ['c2'], 17), P(['x1', 'x2'], ['d1'], [], 20)], attackers: ['d1'] });
const ch = fxChanges(a, b);
assert.deepEqual(ch.drawn, [{ id: 'h2', p: 0 }, { id: 'x2', p: 1 }]);
assert.deepEqual(ch.attacking, ['d1']);
assert.deepEqual(ch.hurt, [{ p: 0, by: 3 }]);
assert.deepEqual(ch.died, [{ id: 'c2', p: 0 }]);
// A card going back to hand from the field is not a draw; a fresh game shows nothing.
const c = fxSnapshot({ players: [P(['h1', 'h2', 'c1'], [], ['c2'], 17), P(['x1', 'x2'], ['d1'], [], 20)], attackers: [] });
assert.deepEqual(fxChanges(b, c).drawn, []);
assert.deepEqual(fxChanges(null, c), { drawn: [], attacking: [], hurt: [], died: [] });

assert.ok(deckLabClient.includes('function deckLabFx(') && deckLabClient.includes('try{deckLabFx(s,oldRects);}catch(_){}'));
assert.ok(/prefers-reduced-motion: reduce/.test(fxClient) && /prefers-reduced-motion:reduce/.test(fxStyles));
assert.ok(/scale\(1\.55\)/.test(deckLabClient), 'cast zoom');
assert.ok(deckLabBody().includes('.dl-shine{'));
assert.ok(!/Math\.random/.test(fxClient));
console.log('deck lab fx ok');
