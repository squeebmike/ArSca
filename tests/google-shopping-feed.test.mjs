import assert from 'node:assert/strict';
import fs from 'node:fs';
import { googleShoppingFeed, feedEntry, feedCondition, merchantShippingWeight } from '../scripts/google-shopping-feed.mjs';

const slug = item => String(item.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const base = { id: '11111111-2222-3333-4444-555555555555', name: 'Spawn #1 <Cvr A> & "friends"', price: 12.5, image: 'https://cdn.test/a.jpg', photos: ['https://cdn.test/a.jpg', 'https://cdn.test/b.jpg', 'http://insecure.test/c.jpg'], category: 'Comics', condition: 'NM', cost: 3, customerEmail: 'private@test' };
const one = feedEntry(base, { itemSlug: slug });
assert.match(one, /<g:id>11111111-2222-3333-4444-555555555555<\/g:id>/);
assert.match(one, /<g:title>Spawn #1 &lt;Cvr A&gt; &amp; &quot;friends&quot;<\/g:title>/, 'titles are XML-escaped');
assert.match(one, /<g:link>https:\/\/www\.themanapocket\.com\/item\/11111111-2222-3333-4444-555555555555\/spawn-1-cvr-a-friends<\/g:link>/);
assert.match(one, /<g:price>12\.50 USD<\/g:price>/);
assert.match(one, /<g:availability>in_stock<\/g:availability>/);
assert.match(one, /<g:condition>used<\/g:condition>/, 'NM is a used collectible');
assert.equal((one.match(/additional_image_link/g) || []).length, 2, 'only the one extra https photo');
assert.match(one, /<g:identifier_exists>no<\/g:identifier_exists>/, 'no barcode -> say so instead of inventing one');
assert.doesNotMatch(one, /private@test|<g:cost|>3</, 'no private fields');

// Real barcode with a valid check digit is sent; a 17-digit comic UPC never is.
assert.match(feedEntry({ ...base, gtinCandidates: ['036000291452'] }, { itemSlug: slug }), /<g:gtin>036000291452<\/g:gtin>/);
assert.doesNotMatch(feedEntry({ ...base, comic: { upc: '76194134182900111' } }, { itemSlug: slug }), /<g:gtin>/);

// Unknown condition stays unset (Google reads missing as new); sealed new says new; graded says used.
assert.equal(feedCondition({ condition: '' }), '');
assert.equal(feedCondition({ condition: 'New' }), 'new');
assert.equal(feedCondition({ condition: '9.8', gradingCompany: 'CGC' }), 'used');

// Skipped: no price, no photo, sold, a link-out item, a presale with no date.
assert.equal(feedEntry({ ...base, price: 0 }, { itemSlug: slug }), null);
assert.equal(feedEntry({ ...base, image: '', photos: [] }, { itemSlug: slug }), null);
assert.equal(feedEntry(base, { itemSlug: slug, available: false }), null);
assert.equal(feedEntry({ ...base, linkUrl: '/bcw/x' }, { itemSlug: slug }), null);
assert.equal(feedEntry({ ...base, presaleShipsLater: true }, { itemSlug: slug }), null);
const pre = feedEntry({ ...base, presaleShipsLater: true, onSaleDate: '2027-01-20' }, { itemSlug: slug });
assert.match(pre, /<g:availability>preorder<\/g:availability><g:availability_date>2027-01-20T00:00:00-08:00<\/g:availability_date>/);

const feed = googleShoppingFeed([base, base, { ...base, id: 'x2', price: 0 }], { itemSlug: slug, isAvailable: () => true });
assert.match(feed, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<rss version="2\.0" xmlns:g="http:\/\/base\.google\.com\/ns\/1\.0">/);
assert.equal((feed.match(/<item>/g) || []).length, 1, 'duplicates and unsellable rows dropped');

const worker = fs.readFileSync(new URL('../cloudflare-worker-full.js', import.meta.url), 'utf8');
assert.match(worker, /url\.pathname === '\/feeds\/google-shopping\.xml'/);
assert.match(worker, /const allListable = await fetchAllListableStorefrontItemsCached\(env, ctx\)/, 'feed uses the cached shop list');
assert.match(worker, /googleShoppingFeed\(feedItems, \{ itemSlug: itemDetailSlug, isAvailable: isStorefrontItemAvailable(?:, preorders)? \}\)/, 'feed uses the shop availability rule');
// Store, 2026-12-29: only advertise what we can fulfill -- no supplier items on old stock data, no past-due presales.
assert.match(worker, /allListable\.filter\(item => !\(item\.dropship && !supplierFresh\(item\.supplierCheckedAt\)\) && !item\.awaitingReceipt\)/);
assert.match(fs.readFileSync(new URL('../wrangler.deploy.jsonc', import.meta.url), 'utf8'), /"www\.themanapocket\.com\/feeds\/\*"/, 'the website domain routes /feeds/ to the Worker');
console.log('Google Shopping feed: fields, escaping, identifiers, condition, presale and skips passed');

assert.equal(feedEntry({...base,name:'Pikachu PSA 10',image:'https://tcgplayer-cdn.tcgplayer.com/product/1.jpg',photos:[]}),null,'raw reference photos do not represent the graded item');
assert.match(feedEntry({...base,name:'Pikachu PSA 10',image:'https://tcgplayer-cdn.tcgplayer.com/product/1.jpg',photos:['https://shop.test/actual-slab.jpg']}),/<g:image_link>https:\/\/shop.test\/actual-slab.jpg/);
assert.equal(feedCondition({name:'Pikachu PSA 10',condition:'New'}),'used','graded listing does not become a new raw card');

// Carrier-calculated shipping receives saved weights, with explicit units only.
assert.equal(merchantShippingWeight({shipWeightOz:8}), '8 oz');
assert.equal(merchantShippingWeight({weightValue:1.25,weightUnit:'POUND'}), '1.25 lb');
assert.equal(merchantShippingWeight({weightValue:250,weightUnit:'GRAM'}), '250 g');
assert.equal(merchantShippingWeight({shipWeightOz:2,weightValue:1,weightUnit:'POUND'}), '2 oz');
for (const item of [{}, {weightValue:5}, {weightValue:5,weightUnit:'stone'}, {shipWeightOz:-1}, {shipWeightOz:Infinity}, {shipWeightOz:32001}, {shippingWeight:'2 oz<script>'}]) assert.equal(merchantShippingWeight(item),'');
assert.match(feedEntry({...base,shippingWeight:'8 oz'}), /<g:shipping_weight>8 oz<\/g:shipping_weight>/);
assert.doesNotMatch(feedEntry(base), /<g:shipping_weight>/, 'missing data stays missing instead of publishing an invented weight');
assert.match(worker,/shippingWeight: merchantShippingWeight\(d,/, 'saved inventory shipping weights survive the storefront boundary');
