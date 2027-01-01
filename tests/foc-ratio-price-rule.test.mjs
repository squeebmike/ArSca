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
