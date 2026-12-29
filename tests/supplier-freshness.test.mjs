import assert from 'node:assert/strict';
import fs from 'node:fs';
import { supplierFresh, dropshipCheckoutBlock, presalePastDue, backlistRequestOnlyReason, BCW_FRESH_DAYS, BACKLIST_FRESH_DAYS } from '../scripts/supplier-freshness.mjs';

// Store, 2026-12-29: "so we have a lot of good product for people that we can actually fulfill."
const now = Date.parse('2026-12-29T12:00:00Z'), day = 86400000;
const ago = n => new Date(now - n * day).toISOString();
assert.equal(BCW_FRESH_DAYS, 7); assert.equal(BACKLIST_FRESH_DAYS, 35);
assert.equal(supplierFresh(ago(3), now), true);
assert.equal(supplierFresh(ago(92), now), false, 'BCW checked Sept 28 is stale in late Dec');
assert.equal(supplierFresh('', now), false);

const bcw = { name: 'Bags', dropship: true, supplierAvailability: 'in_stock', supplierCheckedAt: ago(1) };
assert.equal(dropshipCheckoutBlock(bcw, 2, now), '');
assert.match(dropshipCheckoutBlock({ ...bcw, supplierCheckedAt: ago(30) }, 1, now), /re-checking supplier stock/);
assert.match(dropshipCheckoutBlock({ ...bcw, supplierAvailability: 'out_of_stock' }, 1, now), /./);
assert.match(dropshipCheckoutBlock(bcw, 6, now), /Up to 5/);

const pre = { source: 'foc_presale', onSaleDate: '2026-11-11' };
assert.equal(presalePastDue(pre, now), true);
assert.equal(presalePastDue({ ...pre, onSaleDate: '2026-12-23' }, now), false, 'inside two-week grace');
assert.equal(presalePastDue({ ...pre, focReceivedAt: ago(10) }, now), false);
assert.equal(presalePastDue({ ...pre, focStillComingUntil: new Date(now + 5 * day).toISOString() }, now), false);
assert.equal(presalePastDue({ ...pre, focStillComingUntil: ago(1) }, now), true);
assert.equal(presalePastDue({ source: 'manual', onSaleDate: '2026-01-01' }, now), false);

assert.equal(backlistRequestOnlyReason({ is_incentive: true }, ago(1), now), 'incentive');
assert.equal(backlistRequestOnlyReason({}, ago(101), now), 'stale', 'Sept 19 file is stale');
assert.equal(backlistRequestOnlyReason({}, ago(10), now), '');
assert.equal(backlistRequestOnlyReason({}, '', now), 'stale');

const worker = fs.readFileSync(new URL('../cloudflare-worker-full.js', import.meta.url), 'utf8');
assert.match(worker, /handleSupplierOrders\(request, env, url/);
const deploy = fs.readFileSync(new URL('../.github/workflows/deploy-worker.yml', import.meta.url), 'utf8');
for (const f of ['scripts/supplier-freshness.mjs', 'scripts/supplier-orders.mjs']) assert.ok(deploy.includes(f), f + ' deploys with the Worker');
const dash = fs.readFileSync(new URL('../dashboard.html', import.meta.url), 'utf8');
assert.match(dash, /id="supplier-orders-panel"/); assert.match(dash, /scripts\/supplier-orders-dashboard\.js\?v=/);
console.log('Supplier freshness, request-only backlist, past-due presales and needs-ordering wiring checks passed');
