import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lookupBarcodeName, lookupBarcodeNameOnEbay, productNameFromEbay, productNameFromItems, searchPhraseFromTitle, UPC_NAME_URL } from '../scripts/barcode-name.mjs';
// Store, 2027-01-02: "I scanned the bar code in google and it knew what it was.. so how can you make it so I scan the
// bar code. Get the secret lair and confirm... to add to system? And anything with a barcode saved can be scanned to
// cart or looked up?"
assert.equal(searchPhraseFromTitle('Magic The Gathering Secret Lair x Masters of the Universe Traditional Foil - NEW SEALED'), 'Magic The Gathering Secret Lair x Masters of the Universe Traditional Foil');
assert.equal(productNameFromItems([{ title: '' }, { title: 'Secret Lair Drop', brand: 'Wizards', images: ['http://x', 'https://img/a.jpg'], upc: '195166000000' }]).image, 'https://img/a.jpg');
assert.equal(productNameFromItems([]), null);

function memCache() { const m = new Map(); return { m, match: async k => m.has(k.url) ? new Response(m.get(k.url)) : undefined, put: async (k, r) => { m.set(k.url, await r.text()); } }; }
{
  const cache = memCache(); let calls = [];
  const fetchImpl = async url => { calls.push(url); return new Response(JSON.stringify({ code: 'OK', items: [{ title: 'Secret Lair x Masters of the Universe', brand: 'Wizards of the Coast', upc: '195166342218' }] }), { status: 200 }); };
  const a = await lookupBarcodeName(['195166342218', '0195166342218'], { fetchImpl, cache });
  assert.equal(a.title, 'Secret Lair x Masters of the Universe');
  assert.equal(calls[0], UPC_NAME_URL + '195166342218');
  const b = await lookupBarcodeName(['195166342218'], { fetchImpl, cache });
  assert.equal(b.title, a.title); assert.equal(calls.length, 1, 'second scan is answered from the 30-day cache');
}
{
  const cache = memCache(); let calls = 0;
  const unknown = async () => { calls++; return new Response(JSON.stringify({ code: 'OK', items: [] }), { status: 200 }); };
  assert.equal(await lookupBarcodeName(['111111111111'], { fetchImpl: unknown, cache }), null);
  assert.equal(await lookupBarcodeName(['111111111111'], { fetchImpl: unknown, cache }), null);
  assert.equal(calls, 1, '"nobody knows this code" is remembered too');
  const limited = async () => new Response('{"code":"TOO_FAST"}', { status: 429 });
  assert.equal(await lookupBarcodeName(['222222222222'], { fetchImpl: limited, cache }), null);
  assert.ok(![...cache.m.keys()].some(k => k.includes('222222222222')), 'a rate-limited answer is not cached');
  assert.equal(await lookupBarcodeName(['333333333333'], { fetchImpl: async () => { throw new Error('down'); }, cache }), null);
}
// eBay by GTIN: the free database didn't know the store's Secret Lair (2027-01-02, "google did though").
{
  const listings = [
    { title: 'MTG Secret Lair Masters of the Universe Foil NEW SEALED', image: { imageUrl: 'https://i.ebayimg.com/a.jpg' } },
    { title: 'Magic the Gathering Secret Lair Drop Masters of the Universe Rainbow Foil' },
    { title: 'Secret Lair Masters of the Universe Foil Edition Sealed' },
    { title: 'lot of random cards' },
  ];
  const named = productNameFromEbay(listings, '195166342218');
  assert.ok(/Secret Lair/.test(named.title) && /Masters of the Universe/.test(named.title), 'the title most listings agree on');
  assert.equal(named.source, 'ebay'); assert.ok(!/SEALED/i.test(named.query));
  assert.equal(productNameFromEbay([], 'x'), null);
  const cache = memCache(); let calls = 0;
  const search = async () => { calls++; return listings; };
  assert.ok((await lookupBarcodeNameOnEbay(['195166342218'], { search, cache })).title);
  await lookupBarcodeNameOnEbay(['195166342218'], { search, cache }); assert.equal(calls, 1, 'cached');
  assert.equal(await lookupBarcodeNameOnEbay(['444444444444'], { search: async () => null, cache }), null);
  assert.ok(![...cache.m.keys()].some(k => k.includes('444444444444')), 'eBay trouble is not cached');
  assert.equal(await lookupBarcodeNameOnEbay(['555555555555'], { cache }), null, 'no eBay search wired: nothing');
}
const w = fs.readFileSync(new URL('../cloudflare-worker-full.js', import.meta.url), 'utf8');
assert.ok(w.includes("import { lookupBarcodeName, lookupBarcodeNameOnEbay } from './scripts/barcode-name.mjs';"));
assert.match(w, /if \(!found\.length && typeof lookupBarcodeName === 'function'\) \{\s*productName = await lookupBarcodeName\(barcode\.candidates\)/, 'only asked when no priced source knows the UPC');
assert.ok(w.includes("const fallbackQuery = query || productName?.query ||"), 'the name is searched on PriceCharting');
assert.ok(w.includes('candidates:found, productName, sourceCalls'));
assert.match(w, /if \(!found\.length && !productName && typeof lookupBarcodeNameOnEbay === 'function'\) \{\s*productName = await lookupBarcodeNameOnEbay\(barcode\.candidates, \{ search: code => ebayItemsByGtin\(env, code\) \}\)/, 'eBay is asked when the free database has nothing');
assert.ok(w.includes("item_summary/search?gtin="));
assert.ok(fs.readFileSync(new URL('../.github/workflows/deploy-worker.yml', import.meta.url), 'utf8').includes('- scripts/barcode-name.mjs'));
const ui = fs.readFileSync(new URL('../scripts/dashboard-app.js', import.meta.url), 'utf8');
const html = fs.readFileSync(new URL('../dashboard.html', import.meta.url), 'utf8');
assert.ok(html.includes('<div id="barcode-product-name" style="margin-top:10px"></div>'));
assert.ok(ui.includes("if(typeof applyPendingBarcode === 'function' && qplResults[idx]) applyPendingBarcode(qplResults[idx]);"), 'the item picked in Research takes the scanned barcode');
assert.ok(ui.includes('const BARCODE_PENDING_MS=20*60*1000;'));
assert.ok(ui.includes("await saveInventoryEdit(item,fields);"), 'SAVE BARCODE HERE writes the barcode onto an item already in stock');
// A barcode saved on an item is what the scan matches (IN YOUR INVENTORY with ADD TO CART).
const digits = ui.slice(ui.indexOf('function inventoryItemsForBarcode'), ui.indexOf('function inventoryItemsForBarcode') + 400);
assert.ok(digits.includes('i.barcode') && digits.includes('i.barcodePrimary'));
assert.ok(ui.includes('onclick="dashAddToCart(${id})">ADD TO CART<'));
// Pending barcode: used once, then forgotten.
const pick = name => { const s = ui.indexOf('function ' + name + '('); return ui.slice(s, ui.indexOf('\n', s)); };
const lib = new Function('toast_dash', 'let barcodePendingAttach=null;const BARCODE_PENDING_MS=20*60*1000;' + ['barcodePendingActive', 'barcodePendingFields', 'applyPendingBarcode'].map(pick).join('\n') + ';return { set:v=>{barcodePendingAttach=v;}, apply:applyPendingBarcode };')(() => {});
lib.set({ n: { primary: '195166342218', supplement: '' }, at: Date.now(), name: 'Secret Lair' });
const row = { name: 'Secret Lair x Masters of the Universe' };
lib.apply(row); assert.equal(row.barcodePrimary, '195166342218'); assert.equal(row.barcodeEvidence.confirmed, true);
const next = { name: 'Something else' }; lib.apply(next); assert.equal(next.barcode, undefined, 'used once');
lib.set({ n: { primary: '1' }, at: Date.now() - 21 * 60 * 1000 }); const old = {}; lib.apply(old); assert.equal(old.barcode, undefined, 'forgotten after 20 minutes');
const own = { barcode: '999' }; lib.set({ n: { primary: '5' }, at: Date.now() }); lib.apply(own); assert.equal(own.barcode, '999', 'a row with its own barcode keeps it');
// Store, 2027-01-02: "Any sealed product ... Scan to find. Scan to cart ... so I dont need to have our qr code
// sticker on it." The register/find/show scanner falls back to the maker's barcode saved on items.
assert.ok(ui.includes('const made=cartScanMakerBarcodeItems(lookupValue);'));
assert.ok(ui.includes("if(live.length===1){ cartScanUseItem(live[0]); return; }"), 'one box in stock: rung up straight away');
assert.ok(ui.includes("renderCartScanCoverPicker(made,lookupValue,'WHICH ONE?')"));
assert.ok(ui.includes('onclick="cartScanLookUp('), 'unknown barcode: LOOK IT UP opens the Research barcode lookup');
assert.ok(ui.includes("if(!inventoryHits.length&&typeof renderBarcodeSoldOutHits==='function')renderBarcodeSoldOutHits(n);"), 'sold out before: open it to restock');
const catFn = new Function(pick('barcodeNameCategory') + ui.slice(ui.indexOf('function barcodeNameCategory(') + pick('barcodeNameCategory').length, ui.indexOf('function searchBarcodeName(')) + ';return barcodeNameCategory;')();
assert.equal(catFn('Pokemon Scarlet & Violet Prismatic Evolutions Elite Trainer Box'), 'Pokemon TCG');
assert.equal(catFn('Secret Lair x Masters of the Universe'), 'Magic: The Gathering');
assert.equal(catFn('Disney Lorcana Archazia\'s Island Booster Box'), 'Sealed');
assert.equal(catFn('Yu-Gi-Oh! 25th Anniversary Tin'), 'Yu-Gi-Oh!');
assert.ok(ui.includes('oninput="barcodeAttachFilter(this.value)"'), 'find the item in stock by typing, then SAVE BARCODE HERE');
// 2027-01-03: "If it shows the correct item right here, why can't I just have this item pop in there?"
{
  const p = productNameFromEbay([{ title: 'SOLD SEPARATELY FOIL - Secret Lair x Masters of the Universe MTG MOTU Sealed', price: { value: '44.99', currency: 'USD' } },
    { title: 'MTG Secret Lair Masters of the Universe Foil NEW', price: { value: '39.50', currency: 'USD' } }, { title: 'Secret Lair x Masters of the Universe Foil Edition', price: { value: '52', currency: 'USD' } }], '195166344218');
  assert.equal(p.price, 44.99, 'middle eBay price for this barcode'); assert.equal(p.priceCount, 3); assert.equal(p.priceLow, 39.5);
  assert.ok(!/sold separately/i.test(p.title) && !/^foil/i.test(p.title), p.title);
  assert.equal(searchPhraseFromTitle('SOLD SEPARATELY FOIL - Secret Lair x Masters of the Universe MTG MOTU Sealed'), 'Secret Lair x Masters of the Universe MTG MOTU FOIL');
}
assert.ok(ui.includes("if(!rows.length&&data.productName?.title&&typeof barcodeNameCandidate==='function')rows=[barcodeNameCandidate(data.productName,n)];"), 'the named product is a result with ADD INVENTORY / ADD TO CART');
assert.ok(ui.includes("row.source='barcode_named'") && ui.includes('>TCGPLAYER</a>'));
console.log('Barcode name lookup and save-to-item: passed');
