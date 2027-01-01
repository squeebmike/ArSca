import assert from 'node:assert/strict';
import fs from 'node:fs';
import { preorderPriceCents } from '../scripts/foc-preorders.mjs';
// 2027-01-01: "They should if I have a price over cover on it. Means I added a price. Foils are fine at cover or if I put in a price"
assert.equal(preorderPriceCents({ is_incentive:true, msrp_cents:499, customer_price_cents:3499 }), 3499);
assert.equal(preorderPriceCents({ is_incentive:true, msrp_cents:499, customer_price_cents:499 }), 0);
assert.equal(preorderPriceCents({ is_incentive:true, msrp_cents:499, customer_price_cents:0 }), 0);
assert.equal(preorderPriceCents({ is_incentive:false, msrp_cents:899, customer_price_cents:0, flags:{ foil:true } }), 899);
assert.equal(preorderPriceCents({ is_incentive:false, msrp_cents:899, customer_price_cents:1499, flags:{ foil:true } }), 1499);
assert.equal(preorderPriceCents({ is_incentive:false, msrp_cents:399, customer_price_cents:399 }), 399);
assert.equal(preorderPriceCents({ is_incentive:false, msrp_cents:399, customer_price_cents:0 }), 0);
const src = fs.readFileSync(new URL('../scripts/foc-preorders.mjs', import.meta.url), 'utf8');
assert.match(src, /const customerPriceCents = preorderPriceCents\(row\);/);
assert.match(src, /incentiveReady = !!row\.is_incentive && customerPriceCents > 0 && \(!\(Number\(row\.secured_quantity \|\| 0\) > 0\) \|\| securedRemaining > 0\)/);
assert.match(src, /const unitPriceCents = preorderPriceCents\(sku\);/);
assert.match(src, /sku\.is_incentive && Number\(sku\.secured_quantity \|\| 0\) > 0 && Number\(sku\.secured_quantity/);
console.log('FOC ratio price rule: passed');

// Priced ratio preorders go in the Google Merchant feed as preorders linking to their /preorder page.
{
  const { preorderFeedEntry, googleShoppingFeed } = await import('../scripts/google-shopping-feed.mjs');
  const p = { id:'foc-abc', title:'DAREDEVIL #11 CVR C 1:25 RATIO VAR', link:'https://www.themanapocket.com/preorder/abc/daredevil-11', image:'https://example.com/c.jpg', price:34.99, onSaleDate:'2027-02-10', publisher:'Marvel' };
  const e = preorderFeedEntry(p);
  assert.match(e, /<g:availability>preorder<\/g:availability><g:availability_date>2027-02-10T00:00:00-08:00<\/g:availability_date><g:price>34\.99 USD<\/g:price>/);
  assert.match(e, /<g:link>https:\/\/www\.themanapocket\.com\/preorder\/abc\/daredevil-11<\/g:link>/);
  assert.equal(preorderFeedEntry({ ...p, image:'' }), null);
  assert.equal(preorderFeedEntry({ ...p, onSaleDate:'' }), null);
  assert.match(googleShoppingFeed([], { preorders:[p] }), /<g:id>foc-abc<\/g:id>/);
  const w = fs.readFileSync(new URL('../cloudflare-worker-full.js', import.meta.url), 'utf8');
  assert.match(w, /googleShoppingFeed\(feedItems, \{ itemSlug: itemDetailSlug, isAvailable: isStorefrontItemAvailable, preorders \}\)/);
  assert.match(src, /export async function ratioPreorderFeedItems\(env, deps, now = new Date\(\)\)/);
  // After FOC only cart-scan copies nobody has bought yet, counted the same way as the wall.
  assert.match(src, /secured_quantity=gt\.0&on_sale_date=gt\.\$\{today\}/);
  assert.match(src, /afterFocAvailability\(db, cycle\.store_id, cycle, cycleSkus \|\| \[\], \{ now, includePending:true \}\)/);
  assert.match(src, /candidates\.filter\(row => Number\(left\.get\(row\.id\) \|\| 0\) > 0\)/);
  console.log('Ratio preorders in the Google feed: passed');
}
