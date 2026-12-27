import assert from 'node:assert/strict';
import { giveawayQueueMatch, processWhatnotOrder } from '../scripts/whatnot-sync.mjs';

// Store, 2026-12-26: "I might not type the whole thing in!" -- giveaway books picked on the dashboard before a show;
// a Whatnot giveaway's short title is matched against only those.
const IVY = { id: '11111111-1111-4111-8111-111111111111', name: 'POISON IVY #50 CVR E JIM LEE FOIL VAR -- Cvr E Jim Lee Foil' };
const ASM = { id: '22222222-2222-4222-8222-222222222222', name: 'AMAZING SPIDER-MAN #1004 RON LIM 1:25 RATIO VARIANT' };
const ASM2 = { id: '33333333-3333-4333-8333-333333333333', name: 'AMAZING SPIDER-MAN #1001 SIMONE BIANCHI VARIANT' };

assert.equal(giveawayQueueMatch('anything at all', [IVY])?.id, IVY.id, 'one book queued: that one');
assert.equal(giveawayQueueMatch('Ivy foil', [IVY, ASM])?.id, IVY.id);
assert.equal(giveawayQueueMatch('FREE GIVEAWAY spidey 1004', [IVY, ASM, ASM2])?.id, ASM.id, 'the number decides');
assert.equal(giveawayQueueMatch('spider-man giveaway', [IVY, ASM, ASM2]), null, 'two fit: ask which one');
assert.equal(giveawayQueueMatch('mystery pack', [IVY, ASM]), null, 'nothing fits');
assert.equal(giveawayQueueMatch('ivy', []), null);

const order = (title, queue, extra = {}) => {
  const kv = new Map(), sales = [], unmatched = [], taken = [];
  const deps = {
    storeId: 'S', feeSettings: {}, kvGet: async k => kv.get(k) ?? null, kvPut: async (k, v) => { kv.set(k, v); },
    api: async () => ({ ok: true, status: 200, data: { data: [{ id: 'L1', quantity: 1, unit_price: { amount: '0.00' }, purchased_item: { title } }], next_cursor: null } }),
    recordSale: async body => { sales.push(body); return { ok: true, status: 200, data: { ok: true } }; },
    voidOrder: async () => 0,
    giveawayQueue: async () => queue,
    takeFromGiveawayQueue: async id => { taken.push(id); },
    noteUnmatchedGiveaway: async g => { unmatched.push(g); },
    ...extra,
  };
  return { deps, sales, unmatched, taken };
};

// A short title finds the queued book: recorded at $0 against it, then taken off the queue.
{
  const t = order('Ivy foil', [IVY, ASM]);
  await processWhatnotOrder({ id: 'o1', status: 'completed', transaction_type: 'giveaway' }, t.deps);
  assert.equal(t.sales.length, 1);
  assert.equal(t.sales[0].itemId, IVY.id); assert.equal(t.sales[0].giveaway, true); assert.equal(t.sales[0].salePrice, 0);
  assert.equal(t.sales[0].externalRef, 'whatnot-api:o1:L1');
  assert.deepEqual(t.taken, [IVY.id]);
  assert.equal(t.unmatched.length, 0);
}
// Can't tell which: nothing recorded, it waits under "Which one?".
{
  const t = order('spider-man', [ASM, ASM2]);
  const r = await processWhatnotOrder({ id: 'o2', status: 'completed', transaction_type: 'giveaway' }, t.deps);
  assert.equal(t.sales.length, 0);
  assert.equal(t.unmatched.length, 1); assert.equal(t.unmatched[0].orderId, 'o2'); assert.equal(t.unmatched[0].lineId, 'L1');
  assert.equal(r.recorded[0].skipped, 'which one?');
}
// A paid sale never touches the queue.
{
  const t = order('Ivy foil', [IVY]);
  t.deps.api = async () => ({ ok: true, status: 200, data: { data: [{ id: 'L1', quantity: 1, unit_price: { amount: '12.00' }, purchased_item: { title: 'Ivy foil' } }], next_cursor: null } });
  await processWhatnotOrder({ id: 'o3', status: 'completed', transaction_type: 'auction' }, t.deps);
  assert.equal(t.taken.length, 0); assert.equal(t.unmatched.length, 0);
  assert.notEqual(t.sales[0]?.itemId, IVY.id);
}
// No queue: giveaways behave as before.
{
  const t = order('Sticker', []);
  const r = await processWhatnotOrder({ id: 'o4', status: 'completed', transaction_type: 'giveaway' }, t.deps);
  assert.equal(t.sales.length, 0); assert.equal(r.recorded[0].skipped, 'not ours');
}
console.log('whatnot giveaway queue ok');
