import fs from 'node:fs';
import assert from 'node:assert/strict';
import { defaultAutoFloor, planRow } from '../scripts/pricecharting-daily-sync.mjs';
// 2026-12-01: "I need comics to have a built in floor so we don't lose money. I also need my cover to pop up when I am
// hitting the sync so I can see what cover it thinks is what. And the PriceCharting cover can show too?"

// ── The built-in floor: cost + $0.50 after eBay's 13.25% and order fee, rounded up to a whole dollar ──
assert.equal(defaultAutoFloor({ cost: 2.49 }), 4);
assert.equal(defaultAutoFloor({ cost: 2.5 }), 4);
assert.equal(defaultAutoFloor({ cost: 3.29 }), 5);
assert.equal(defaultAutoFloor({ cost: 30 }), 36);
assert.equal(defaultAutoFloor({ cost: 60 }), 71, 'the same floors the store already carries');
assert.equal(defaultAutoFloor({ cost: 0 }), 0, 'no cost, no floor');
assert.equal(defaultAutoFloor({ cost: 5, dropship: true }), 0, 'dropship items have none');

// The overnight sync stamps a missing floor, and keeps one already set.
const src = fs.readFileSync('scripts/pricecharting-daily-sync.mjs', 'utf8');
assert.ok(src.includes('const checked = { ...d, ...floorFields(d), priceSyncCheckedAt: at };'));
assert.ok(src.includes('const checked = { ...d, ...floorFields(d), priceSyncCheckedAt: at, soldCompsCheckedAt: at,'));
const row = { id: 'r1', data: { category: 'Comic', name: 'Venom #1', cost: 2.5, market: 10.87, marketPrice: 10.87 } };
const product = { productId: '123', productName: 'Venom [1:25 Bradshaw] #1 (2026)', comicPrices: { raw: 11 }, prices: { ungraded: 11 }, url: '' };
const planned = planRow(row, 'comic', product, {});
assert.equal(planned.data.autoFloor, 4, 'a comic the sync checks gets its floor');
const kept = planRow({ id: 'r2', data: { ...row.data, autoFloor: 9 } }, 'comic', product, {});
assert.equal(kept.data.autoFloor, 9, 'a floor already set stays');

// The dashboard gives an item its floor on any save (a price sync included), not only a cost change.
const app = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
assert.ok(app.includes("['cost','costBasis','category','name','dropship','ownershipType'].some(k => k in updates) || !(inventoryAutoFloor(item) > 0))"));

// ── Covers in the price sync ──
const grab = n => { const i = app.indexOf(n); return app.slice(i, app.indexOf('\n}\n', i) + 2); };
const priceSyncPcLink = new Function(grab('function priceSyncPcLink(') + 'return priceSyncPcLink;')();
assert.equal(priceSyncPcLink({ providerUrl: 'https://www.pricecharting.com/game/comic-books-venom/venom-1' }), 'https://www.pricecharting.com/game/comic-books-venom/venom-1');
assert.equal(priceSyncPcLink({ pricechartingProductId: '987', mode: 'comic-live' }), 'https://www.pricecharting.com/game/987', 'linked by id: its page, never a search');
assert.equal(priceSyncPcLink({ pricechartingProductId: '55', mode: 'sports-live' }), 'https://www.sportscardspro.com/game/55');
assert.equal(priceSyncPcLink({ providerUrl: 'https://evil.example/game/1' }), '');
for (const t of ['function priceSyncCoverThumbs(', 'function openPriceSyncCovers(', 'function pickPriceSyncCover(', 'function fillPriceSyncPcCovers(',
  "${priceSyncCoverThumbs(p, idx)}", 'onclick="openPriceSyncCovers()">🖼 CHECK COVERS</button>', 'fillPriceSyncPcCovers().catch(() => {});',
  "storeWorkerFetch('/pricing/sportscardspro/resolve-url?url=' + encodeURIComponent(link))", "pricechartingImageUrl:product.imageUrl||''",
  "url=priceSyncPcLink(p)||String(p.providerUrl||'').trim()"]) assert.ok(app.includes(t), t);
// Only PriceCharting's own picture host is shown as their cover.
assert.ok(app.includes("/^https:\\/\\/storage\\.googleapis\\.com\\/images\\.pricecharting\\.com\\//.test(String(d?.imageUrl || ''))"));
// The inventory link for a linked comic opens its page by id.
assert.ok(app.includes("if(comicId) return { label:'PriceCharting', icon:'📈', url:'https://www.pricecharting.com/game/' + comicId };"));
console.log('Comics carry a floor from their cost, and the price sync shows your cover next to PriceCharting\'s: passed');
