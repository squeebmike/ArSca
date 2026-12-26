import assert from 'node:assert/strict';
import fs from 'node:fs';
import { combinedShippingSummary, shippingFingerprint } from '../scripts/ebay-combined-shipping.mjs';

// Store, 2026-12-26: a 4-book eBay order was charged $27.40 shipping (4 x $6.85) -- no combined-shipping rule.
const flat = (extra = {}) => ({ name: 'Ground Advantage', shippingOptions: [{ optionType: 'DOMESTIC', costType: 'FLAT_RATE', shippingServices: [{ sortOrder: 1, shippingCost: { value: '6.85', currency: 'USD' }, additionalShippingCost: { value: '6.85', currency: 'USD' } }], ...extra }] });
{
  const s = combinedShippingSummary(flat());
  assert.equal(s.combines, false); assert.equal(s.firstItem, 6.85); assert.equal(s.eachAdditional, 6.85);
  assert.match(s.why, /full \$6\.85 shipping/);
  assert.equal(combinedShippingSummary(flat({ shippingDiscountProfileId: '123456' })).combines, true, 'a combined-shipping rule attached');
  assert.equal(combinedShippingSummary(flat({ shippingDiscountProfileId: '0' })).combines, false, 'eBay\'s "0" means none');
  const free = combinedShippingSummary({ shippingOptions: [{ optionType: 'DOMESTIC', shippingServices: [{ freeShipping: true }] }] });
  assert.equal(free.combines, true); assert.equal(free.firstItem, 0);
  assert.match(combinedShippingSummary({ shippingOptions: [{ optionType: 'DOMESTIC', costType: 'CALCULATED', shippingServices: [{}] }] }).why, /Calculated/);
  assert.equal(combinedShippingSummary({}).combines, false);
}
// A rule added to the base policy changes its fingerprint, so the FOC copies get re-synced.
assert.notEqual(shippingFingerprint(flat()), shippingFingerprint(flat({ shippingDiscountProfileId: '123456' })));
assert.equal(shippingFingerprint(flat()), shippingFingerprint(flat()));

const w = fs.readFileSync('cloudflare-worker-full.js', 'utf8');
const fn = w.slice(w.indexOf('async function getFocPresaleFulfillmentPolicyId'), w.indexOf('async function findEbayFulfillmentPolicyIdByName'));
assert.match(fn, /if \(cachedFp === fp\) return \{ id: cachedId/, 'an up-to-date copy is reused as is');
assert.match(fn, /method: 'PUT'[\s\S]*cachedId/, 'a stale copy is updated in place (the listings on it follow)');
assert.match(fn, /if \(!baseRes\.ok && cachedId\) return \{ id: cachedId/, 'a copy we have still works when the base cannot be read');
assert.match(fn, /JSON\.stringify\(\{ id: newId, fp \}\)/, 'new copies remember the shipping they were made from');
assert.match(w, /shipping: combinedShippingSummary\(p\)/, 'the policy list reports combined shipping');
const app = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
assert.match(app, /paintEbayCombinedShipping\(d\.fulfillment\?\.policies \|\| \[\]\)/);
assert.match(app, /COMBINED SHIPPING IS OFF/);
console.log('ebay combined shipping ok');
