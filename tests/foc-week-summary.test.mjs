import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deadlineWeeks, buildWeekSummary, loadWeekSummary } from '../scripts/foc-week-summary.mjs';

const now = Date.parse('2026-12-10T12:00:00Z');
const weeks = deadlineWeeks([
  { id: 'lunar', status: 'open', distributor: 'Lunar', foc_date: '2026-12-14', customer_cutoff_at: '2026-12-14T08:01:00Z' },
  { id: 'prh', status: 'open', distributor: 'PRH', foc_date: '2026-12-14', customer_cutoff_at: '2026-12-14T08:01:00Z' },
  { id: 'next', status: 'open', foc_date: '2026-12-21', customer_cutoff_at: '2026-12-21T08:01:00Z' },
  { id: 'gone', status: 'open', foc_date: '2026-12-07', customer_cutoff_at: '2026-12-07T08:01:00Z' },
  { id: 'closed', status: 'closed', foc_date: '2026-12-14', customer_cutoff_at: '2026-12-14T08:01:00Z' },
], now);
assert.equal(weeks.length, 2);
assert.equal(weeks[0].day, '2026-12-13', 'deadline reads as Sunday');
assert.deepEqual(weeks[0].cycles.map(c => c.id), ['lunar', 'prh'], 'both distributors share the deadline');

const skus = [
  { id: 'a', family_id: 'f', title: 'Hulk #1', variant_label: 'Cover A', customer_price_cents: 499, store_quantity: 8 },
  { id: 'r10', family_id: 'f', title: 'Hulk #1', variant_label: '1:10', is_incentive: true, ratio_threshold: 10 },
  { id: 'r25', family_id: 'f', title: 'Hulk #1', variant_label: '1:25', is_incentive: true, ratio_threshold: 25, secured_quantity: 1 },
  { id: 'r12', family_id: 'f', title: 'Hulk #1', variant_label: '1:12', is_incentive: true, ratio_threshold: 12 },
];
const w = buildWeekSummary({
  skus,
  orders: [{ id: 'o1', user_id: 'u1', total_cents: 1497 }],
  orderItems: [{ order_id: 'o1', sku_id: 'a', quantity: 3 }, { order_id: 'o1', sku_id: 'zzz', quantity: 9 }],
  pickLists: [{ id: 'l1', user_id: 'u2' }],
  pickItems: [{ pick_list_id: 'l1', sku_id: 'a', quantity: 2 }],
  requests: [{ sku_id: 'r10', user_id: 'u2', requested_quantity: 1, status: 'waitlisted' }],
  profiles: [{ id: 'u1', display_name: 'Sean' }, { id: 'u2', email: 'pat@example.com' }],
});
assert.deepEqual({ ...w.paid, customers: undefined }, { orders: 1, covers: 3, cents: 1497, customers: undefined }, 'other weeks\' covers are not counted');
assert.equal(w.paid.customers[0].name, 'Sean');
assert.equal(w.saved.people, 1);
assert.equal(w.saved.cents, 998);
assert.equal(w.saved.customers[0].name, 'pat@example.com');
assert.deepEqual(w.ratio.unlocked.map(r => r.ratio), [10], '3 paid + 8 shelf = 11 unlocks 1:10');
assert.deepEqual(w.ratio.close.map(r => [r.ratio, r.needed]), [[12, 1]], '1:12 is one away; 1:25 is not close');
assert.equal(w.requests[0].unlocked, true);
assert.equal(w.shelfCopies, 8);

// Queries stay lean: no select=*, scoped to the week's cycles.
const calls = [];
const db = async path => { calls.push(path); if (path.startsWith('foc_cycles')) return { data: [{ id: 'c1', status: 'open', customer_cutoff_at: new Date(Date.now() + 864e5).toISOString() }] }; return { data: [] }; };
const out = await loadWeekSummary(db, 'store-1');
assert.equal(out.week.cycles[0].id, 'c1');
assert.ok(calls.every(p => !/select=\*/.test(p)), 'no select=*');
assert.ok(calls.some(p => p.startsWith('comic_skus?cycle_id=in.(c1)')));

const route = readFileSync(new URL('../scripts/foc-preorders.mjs', import.meta.url), 'utf8');
assert.match(route, /path==='\/foc\/admin\/week-summary'[\s\S]{0,300}requireStoreUser\(request,env,storeId,\['owner','admin','manager','employee'\]\)/, 'staff only');
const dash = readFileSync(new URL('../scripts/foc-dashboard.js', import.meta.url), 'utf8');
assert.match(dash, /id="foc-week-summary"/);
assert.match(dash, /\/foc\/admin\/week-summary\?store_id=/);
console.log('FOC This week summary passed');
