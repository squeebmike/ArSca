import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ebayItemLink, ratioShopCopies } from '../scripts/foc-preorders.mjs';

// Store, 2026-12-13: a ratio cover with no website price but a live eBay presale copy is sold on our own site at
// the eBay price; the preorder page, cover page and articles link to that copy's shop page.
assert.equal(ebayItemLink('123456789012', ''), 'https://www.ebay.com/itm/123456789012');
assert.match(ebayItemLink('123456789012', '5338123456'), /campid=5338123456/);

const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
let asked = '';
const db = async path => { asked = path; return { data:[
  { id:A, skuId:'a', listingId:'111111111111', price:'40', qty:'2' },
  { id:B, skuId:'a', listingId:'222222222222', price:'35', qty:'1' },
  { id:A, skuId:'b', listingId:'333333333333', price:'50', qty:'0' },
  { id:A, skuId:'c', listingId:'444444444444', price:'0', qty:'3' },
] }; };
const copies = await ratioShopCopies(db, 'store', ['a', 'b', 'c']);
assert.deepEqual([...copies.keys()], ['a'], 'sold-out and unpriced copies are skipped');
assert.deepEqual(copies.get('a'), { href:'/item/' + B, priceCents:3500 }, 'cheapest copy, linked to its shop page');
assert.match(asked, /select=id,skuId:data->>focSkuId,listingId:data->>ebayListingId,price:data->>market,qty:data->>qty/, 'small query');
assert.match(asked, /ebayWithdrawnAt=is\.null/, 'ended listings never show');
assert.equal((await ratioShopCopies(async () => { throw new Error('no call'); }, 'store', [])).size, 0, 'no ratio covers, no query');

const service = fs.readFileSync('scripts/foc-preorders.mjs', 'utf8');
assert.match(service, /' · ships when it arrives'/);
assert.match(service, /Buy it now or make an offer →/);
const articles = fs.readFileSync('scripts/comic-articles.mjs', 'utf8');
assert.match(articles, /kind: 'shop'/);
assert.match(articles, /closest\('button\.mp-cover'\)/, 'tapping a shop cover link never saves it as a website pick');

// The shop sells those copies: ratio presale rows pass the shop gate while their eBay listing is live.
const worker = fs.readFileSync('cloudflare-worker-full.js', 'utf8');
const fn = name => { const s = worker.indexOf('function ' + name + '('); assert.ok(s >= 0, name); return worker.slice(s, worker.indexOf('\n}\n', s) + 2); };
const shopSellsFocPresale = new Function(fn('shopSellsFocPresale') + 'return shopSellsFocPresale;')();
const row = (d, status = 'presale') => ({ status, data:{ source:'foc_presale', focIncentive:true, ebayListingId:'1', market:40, ...d } });
assert.ok(shopSellsFocPresale(row({})));
assert.ok(!shopSellsFocPresale(row({ focIncentive:undefined })), 'regular covers stay on the preorders page');
assert.ok(!shopSellsFocPresale(row({ ebayWithdrawnAt:'x' })), 'ended on eBay: not sold here either');
assert.ok(!shopSellsFocPresale(row({}, 'sold')));
assert.ok(!shopSellsFocPresale(row({ market:0 })));
console.log('Ratio covers in the shop: passed');
