import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ebayItemLink, ebayOffersForSkus } from '../scripts/foc-preorders.mjs';

// Store, 2026-12-13: a ratio cover with no website price but a live eBay presale listing shows the eBay price and
// sends the click to that listing, with the affiliate tags when the campaign ID is set.
assert.equal(ebayItemLink('123456789012', ''), 'https://www.ebay.com/itm/123456789012', 'no campaign ID: plain listing link');
assert.match(ebayItemLink('123456789012', '5338123456'), /campid=5338123456/, 'campaign ID: affiliate link');
assert.equal(ebayItemLink('not-an-id', '5338123456'), '', 'never builds a link from a bad listing id');

let asked = '';
const db = async path => { asked = path; return { data:[
  { skuId:'a', listingId:'111111111111', price:'40', qty:'2' },
  { skuId:'a', listingId:'222222222222', price:'35', qty:'1' },
  { skuId:'b', listingId:'333333333333', price:'50', qty:'0' },
  { skuId:'c', listingId:'444444444444', price:'0', qty:'3' },
] }; };
const offers = await ebayOffersForSkus(db, 'store', ['a', 'b', 'c'], '');
assert.deepEqual([...offers.keys()], ['a'], 'sold-out and unpriced listings are skipped');
assert.equal(offers.get('a').priceCents, 3500, 'cheapest live listing wins');
assert.match(offers.get('a').href, /222222222222/);
assert.match(asked, /select=skuId:data->>focSkuId,listingId:data->>ebayListingId,price:data->>salePrice,qty:data->>qty/, 'small query: only the fields it needs');
assert.match(asked, /ebayWithdrawnAt=is\.null/, 'ended listings never show');
assert.equal((await ebayOffersForSkus(async () => { throw new Error('no call'); }, 'store', [], '')).size, 0, 'no ratio covers, no query');

const service = fs.readFileSync('scripts/foc-preorders.mjs', 'utf8');
assert.match(service, /' on eBay'/, 'the cover page shows the eBay price');
assert.match(service, /rel="noopener sponsored">Buy it on eBay/, 'the cover page button goes to eBay');
const articles = fs.readFileSync('scripts/comic-articles.mjs', 'utf8');
assert.match(articles, /kind: 'ebay'/, 'article cover picker shows eBay ratio covers');
assert.match(articles, /closest\('button\.mp-cover'\)/, 'tapping an eBay cover link never saves it as a website pick');
console.log('Ratio covers on eBay: passed');
