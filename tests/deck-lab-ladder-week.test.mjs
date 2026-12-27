import assert from 'node:assert/strict';
import { ladderWeek, checkLadderRun, pickLadderBoard, ghostClient } from '../scripts/mtg/deck-lab-ghosts.mjs';
import { handleDeckLabApi } from '../scripts/mtg/deck-lab-builder.mjs';
import { houseDecks } from '../scripts/mtg/deck-lab-house-decks.mjs';

// Store, 2026-12-27: "Make the ladder save a weekly leaderboard."
// Weeks start Monday, Pacific time.
assert.equal(ladderWeek(new Date('2026-12-27T05:00:00Z')), '2026-12-21'); // Sat night Pacific
assert.equal(ladderWeek(new Date('2026-12-28T07:59:00Z')), '2026-12-21'); // Sun 11:59pm Pacific
assert.equal(ladderWeek(new Date('2026-12-28T08:00:00Z')), '2026-12-28'); // Mon midnight Pacific

const decks = { 'house:a': { name: 'Alpha', kind: 'house' }, 'house:b': { name: 'Beta', kind: 'house' }, 'ghost:g': { name: 'Elf Ball', owner: 'Mike', kind: 'ghost' } };
const H = ['house:a', 'house:b'];
const good = { n: 2, standings: [{ id: 'house:a', wins: 1, losses: 3, draws: 0 }, { id: 'house:b', wins: 2, losses: 2, draws: 0 }, { id: 'ghost:g', wins: 3, losses: 1, draws: 0, name: 'FAKE NAME' }] };
const ok = checkLadderRun(good, decks, H);
assert.equal(ok.error, undefined);
assert.deepEqual(ok.standings.map(x => [x.rank, x.name]), [[1, 'Elf Ball'], [2, 'Beta'], [3, 'Alpha']], 'names come from the server');
assert.equal(ok.standings[0].owner, 'Mike'); assert.equal(ok.standings[0].rate, 0.75);
assert.match(checkLadderRun({ ...good, standings: good.standings.slice(1) }, decks, H).error, /every house deck/);
assert.match(checkLadderRun({ ...good, standings: [...good.standings.slice(0, 2), { id: 'ghost:x', wins: 3, losses: 1, draws: 0 }] }, decks, H).error, /no longer shared/);
assert.match(checkLadderRun({ ...good, standings: [{ id: 'house:a', wins: 4, losses: 0, draws: 0 }, good.standings[1], good.standings[2]] }, decks, H).error, /add up/);
assert.match(checkLadderRun({ ...good, standings: [{ id: 'house:a', wins: 1, losses: 2, draws: 0 }, good.standings[1], good.standings[2]] }, decks, H).error, /finish/);
assert.match(checkLadderRun({ ...good, n: 0 }, decks, H).error, /games per pairing/);

// The board: most players agreeing wins, within the biggest deck set; a lone different result is flagged.
const R = (id, d, r, n, c, t) => ({ id, deckset_hash: d, result_hash: r, games_per_pair: n, deck_count: c, created_at: t });
let b = pickLadderBoard([R('1', 'D', 'X', 2, 12, '2026-12-22'), R('2', 'D', 'Y', 2, 12, '2026-12-21'), R('3', 'D', 'Y', 2, 12, '2026-12-23')]);
assert.equal(b.confirmations, 2); assert.equal(b.id, '2'); assert.equal(b.disputed, true);
b = pickLadderBoard([R('1', 'D', 'X', 2, 12, '2026-12-22'), R('2', 'E', 'Z', 2, 13, '2026-12-24')]);
assert.equal(b.id, '2', 'a bigger deck set (a new ghost) takes over'); assert.equal(b.disputed, false);
assert.equal(pickLadderBoard([]), null);

// API.
const calls = [];
const house = houseDecks.filter(d => d.format === 'standard');
const deps = { limit: async () => null, auth: async r => r.headers.get('Authorization') === 'Bearer ok' ? { user: { id: 'u1' } } : { error: 'no' },
  db: async (p, o = {}) => { calls.push([p, o.method || 'GET', o.body]);
    if (p.startsWith('deck_lab_ghosts')) return { response: { ok: true }, data: [{ id: 'g1', name: 'Elf Ball', owner: 'Mike' }] };
    if (p.includes('select=standings')) return { response: { ok: true }, data: [{ standings: [{ rank: 1, id: 'ghost:g1', name: 'Elf Ball', owner: 'Mike', kind: 'ghost', wins: 9, losses: 1, draws: 0, rate: .9 }] }] };
    if (p.startsWith('deck_lab_ladder_runs?family=')) return { response: { ok: true }, data: [R('r1', 'D', 'X', 2, 11, '2026-12-22'), { ...R('p1', 'D', 'X', 2, 11, '2026-12-15'), week: '2026-12-14', champ_name: 'Nut Squad', champ_owner: '' }].map(x => ({ week: ladderWeek(), champ_name: 'Elf Ball', champ_owner: 'Mike', ...x })) };
    return { response: { ok: true }, data: [] }; } };
const req = (path, init) => new Request('https://x.test/deck-lab/api/' + path, init);
let r = await handleDeckLabApi(req('ladder?family=standard'), {}, deps), d = await r.json();
assert.equal(d.ok, true); assert.equal(d.board.standings[0].name, 'Elf Ball'); assert.equal(d.board.confirmations, 1);
assert.deepEqual(d.past, [{ week: '2026-12-14', champ: 'Nut Squad', owner: '', confirmations: 1 }]);
r = await handleDeckLabApi(req('ladder', { method: 'POST', body: '{}' }), {}, deps); assert.equal(r.status, 401);
const k = house.length + 1, n = 2, per = (k - 1) * n;
const standings = [...house.map(h => 'house:' + h.id), 'ghost:g1'].map((id, i) => ({ id, wins: per / 2, losses: per / 2, draws: 0 }));
r = await handleDeckLabApi(req('ladder', { method: 'POST', headers: { Authorization: 'Bearer ok' }, body: JSON.stringify({ family: 'standard', n, standings }) }), {}, deps);
d = await r.json(); assert.equal(d.ok, true, JSON.stringify(d));
const saved = JSON.parse(calls.at(-1)[2]);
assert.equal(saved.user_id, 'u1'); assert.equal(saved.week, ladderWeek()); assert.equal(saved.deck_count, k); assert.match(saved.deckset_hash, /^[0-9a-f]{64}$/);
assert.ok(calls.at(-1)[0].startsWith('deck_lab_ladder_runs?on_conflict='));
r = await handleDeckLabApi(req('ladder', { method: 'POST', headers: { Authorization: 'Bearer ok' }, body: JSON.stringify({ family: 'standard', n, standings: standings.slice(1) }) }), {}, deps);
assert.equal(r.status, 400);

assert.ok(ghostClient.includes("fetch('/deck-lab/api/ladder',{method:'POST'") && ghostClient.includes('Untick “Include deck 1”'));
console.log('deck lab weekly ladder ok');
