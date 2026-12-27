import assert from 'node:assert/strict';
import { ladderTable, ladderPairs, ghostHtml, ghostClient } from '../scripts/mtg/deck-lab-ghosts.mjs';
import { handleDeckLabApi, cleanGhostText } from '../scripts/mtg/deck-lab-builder.mjs';
import { deckLabBody, deckLabClient } from '../scripts/mtg/deck-lab-page.mjs';
import { houseDecks } from '../scripts/mtg/deck-lab-house-decks.mjs';

// Store, 2026-12-27: "Even byild decks people can upload to play against ... see who can buold the best deck win percent"
assert.deepEqual(ladderPairs(3), [[0, 1], [0, 2], [1, 2]]);
const t = ladderTable([{ id: 'a', name: 'A' }, { id: 'b', name: 'B', kind: 'ghost', owner: 'Mike' }, { id: 'c', name: 'C' }],
  [{ a: 'a', b: 'b', winsA: 1, winsB: 1, draws: 0 }, { a: 'a', b: 'c', winsA: 2, winsB: 0, draws: 0 }, { a: 'b', b: 'c', winsA: 2, winsB: 0, draws: 0 }]);
assert.deepEqual(t.map(x => x.id), ['a', 'b', 'c']); // a and b tie at 75%; head to head is even, so by name
assert.equal(t[0].rank, 1); assert.equal(t[1].owner, 'Mike'); assert.equal(t[2].rate, 0);
assert.equal(cleanGhostText(' Gym  Leader <b>Mike</b> http://x.com ', 24), 'Gym Leader bMikeb httpxc');
assert.ok(!/[<>:\/.]/.test(cleanGhostText('<script>a.b/c:d</script>', 60)));

// API: list by family, share with checks, take down; only the Worker's db calls.
const calls = [];
const deps = { limit: async () => null, auth: async r => r.headers.get('Authorization') === 'Bearer ok' ? { user: { id: 'u1' } } : { error: 'no' },
  db: async (p, o = {}) => { calls.push([p, o.method || 'GET', o.body]); return { response: { ok: true }, data: o.method === 'POST' ? [{ id: 'g1', name: 'Elf Ball', owner: 'Mike' }] : p.includes('select=name') ? [] : [{ id: 'g1', owner: 'Mike', name: 'Elf Ball', family: 'standard', list: '4 Llanowar Elves', card_count: 60 }] }; } };
const req = (path, init) => new Request('https://x.test/deck-lab/api/' + path, init);
let r = await handleDeckLabApi(req('ghosts?family=commander'), {}, deps); let d = await r.json();
assert.equal(d.ok, true); assert.equal(d.ghosts.length, 1); assert.ok(calls.at(-1)[0].startsWith('deck_lab_ghosts?family=eq.commander'));
r = await handleDeckLabApi(req('ghosts', { method: 'POST', body: '{}' }), {}, deps); assert.equal(r.status, 401);
const list = houseDecks.find(h => h.format === 'standard').list;
r = await handleDeckLabApi(req('ghosts', { method: 'POST', headers: { Authorization: 'Bearer ok' }, body: JSON.stringify({ owner: 'Mike', name: 'Elf Ball', format: 'standard', list: '4 Forest' }) }), {}, deps);
assert.equal(r.status, 400, 'a 4-card deck is not a ghost');
r = await handleDeckLabApi(req('ghosts', { method: 'POST', headers: { Authorization: 'Bearer ok' }, body: JSON.stringify({ owner: '', name: 'Elf Ball', format: 'standard', list }) }), {}, deps);
assert.equal(r.status, 400, 'needs a league name');
r = await handleDeckLabApi(req('ghosts', { method: 'POST', headers: { Authorization: 'Bearer ok' }, body: JSON.stringify({ owner: 'Mike', name: 'Elf Ball', format: 'standard', list }) }), {}, deps);
d = await r.json(); assert.equal(d.ok, true);
const saved = JSON.parse(calls.at(-1)[2]); assert.equal(saved.user_id, 'u1'); assert.equal(saved.family, 'standard'); assert.ok(saved.card_count >= 60);
r = await handleDeckLabApi(req('ghosts?id=00000000-0000-0000-0000-000000000001', { method: 'DELETE', headers: { Authorization: 'Bearer ok' } }), {}, deps);
assert.equal(r.status, 200); assert.ok(calls.at(-1)[0].includes('user_id=eq.u1&id=eq.'), 'only your own');

assert.ok(deckLabBody().includes('id="dl-ghosts"') && ghostHtml.includes('dl-ladder-run'));
assert.ok(deckLabClient.includes('window.DeckLabGhosts=ghosts'));
assert.ok(!/Math\.random/.test(ghostClient));
console.log('deck lab ghosts ok');
