import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Store, 2026-12-29: "Could not create eBay variation listing: AddFixedPriceItem failed: Ack=none" -- yet the
// Black Cat #19 listing was live. A lost eBay reply must link the live listing, and pressing LIST again must not
// make a duplicate.
const worker = fs.readFileSync(new URL('../cloudflare-worker-full.js', import.meta.url), 'utf8');
const start = worker.indexOf('async function findRecentTradingListingByTitle(');
const end = worker.indexOf('\n    }\n', start) + 6;
const calls = [];
const ctx = vm.createContext({ ebayTradingApiCall: async (tok, name, body) => { calls.push({ name, body }); return { raw: ctx.reply }; } });
vm.runInContext(worker.slice(start, end), ctx);
ctx.reply = '<GetSellerListResponse><ItemArray>' +
  '<Item><ItemID>111</ItemID><Title>Other Book</Title><ListingStatus>Active</ListingStatus></Item>' +
  '<Item><ItemID>257923614192</ItemID><Title>BLACK CAT #19 Marvel 2027 Cover A B C D E 1:25 Variant - PRESALE</Title><ListingStatus>Active</ListingStatus>' +
  '<Variations><Variation><SKU>lbagrp-x-0</SKU><VariationSpecifics><NameValueList><Name>Cover</Name><Value>Cover A</Value></NameValueList></VariationSpecifics></Variation>' +
  '<Variation><SKU>lbagrp-x-1</SKU><VariationSpecifics><NameValueList><Name>Cover</Name><Value>Cover Bundle (A, D, B &amp; E, 4 Books)</Value></NameValueList></VariationSpecifics></Variation>' +
  '<Pictures><VariationSpecificPictureSet><VariationSpecificValue>Cover A</VariationSpecificValue></VariationSpecificPictureSet></Pictures></Variations></Item>' +
  '</ItemArray></GetSellerListResponse>';
const found = await ctx.findRecentTradingListingByTitle('tok', 'BLACK CAT #19 Marvel 2027 Cover A B C D E 1:25 Variant - PRESALE', Date.now() - 60000);
assert.equal(found.itemId, '257923614192');
assert.deepEqual(JSON.parse(JSON.stringify(found.variations)), [{ sku: 'lbagrp-x-0', label: 'Cover A' }, { sku: 'lbagrp-x-1', label: 'Cover Bundle (A, D, B & E, 4 Books)' }]);
assert.equal(calls[0].name, 'GetSellerList');
assert.equal(await ctx.findRecentTradingListingByTitle('tok', 'Not Listed', 0), null);
ctx.reply = ctx.reply.replace('<ListingStatus>Active</ListingStatus></Item><Item><ItemID>2579', '<ListingStatus>Active</ListingStatus></Item><Item><ItemID>2579').replace(/(<ItemID>257923614192<\/ItemID><Title>[^<]*<\/Title>)<ListingStatus>Active/, '$1<ListingStatus>Completed');
assert.equal(await ctx.findRecentTradingListingByTitle('tok', 'BLACK CAT #19 Marvel 2027 Cover A B C D E 1:25 Variant - PRESALE', 0), null, 'ended listings are not linked');

// Wiring: check eBay before creating, recover after a lost reply, never save covers twice.
assert.match(worker, /const earlier = await findRecentTradingListingByTitle\(ebayToken, listingTitle, Date\.now\(\) - 24 \* 3600000\)/);
assert.match(worker, /if \(!err\.noAnswer\) throw err;/);
assert.match(worker, /e\.noAnswer = !ack;/);
assert.match(worker, /if \(listingResult\.adopted\) \{[\s\S]{0,300}data->>ebayListingId=eq\./);
console.log('eBay lost-reply recovery and duplicate guard checks passed');
