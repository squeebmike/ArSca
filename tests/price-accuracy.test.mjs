import fs from 'node:fs';
import assert from 'node:assert/strict';
// 2026-11-30: "Do all three ... Any way to get more accurate prices and matches?"
const PC = await import('../scripts/pricecharting-daily-sync.mjs');
const { autoApplies } = await import('../scripts/pokemon-daily-sync.mjs');
const { planRow, variantMismatch, comicSoldQuery, soldPriceFromComps, planSold } = PC;
// 1. Sensible changes apply by themselves: under half and under $25.
assert.ok(autoApplies(8, 11) && autoApplies(4.03, 5.99) && !autoApplies(8, 12) && !autoApplies(100, 130) && !autoApplies(4.99, 199.99));
const comic = { id: 'c1', status: 'in_stock', data: { category: 'Comic', name: 'New Mutants #2', market: 8, pricechartingProductId: '1' } };
const prod = p => ({ productId: '1', productName: 'New Mutants #2 (2020)', consoleName: 'Comic Books New Mutants', comicPrices: { ungraded: p } });
assert.equal(planRow(comic, 'comic', prod(11)).kind, 'applied', '+37% on an exact match applies');
assert.equal(planRow(comic, 'comic', prod(12)).kind, 'review', '+50% waits');
// 2. A title match whose cover doesn't agree is thrown out -- the $199.99 Jean Grey.
assert.equal(variantMismatch('JEAN GREY #1 COVER B ITO VARIANT', 'Jean Grey [Ito Virgin 1:100] #1 (2026)'), 'ratio');
assert.equal(variantMismatch('JEAN GREY #1 COVER B ITO VARIANT', 'Jean Grey [Ito] #1 (2026)'), '');
assert.equal(variantMismatch('X-ORCISTS #1 COVER F JENNY FRISON VIRGIN 1:100 RATIO VARIANT', 'X-Orcists [1:100 Frison Virgin] #1'), '');
assert.equal(variantMismatch('WADE WILSON: DEADPOOL #9 GURIHIRU ART STYLE VARIANT', 'Wade Wilson: Deadpool [Casanovas] #9'), 'cover', 'another artist\'s cover');
assert.equal(variantMismatch('BATMAN #1 FOIL VARIANT', 'Batman #1'), 'foil');
const jean = { id: 'j1', status: 'in_stock', data: { category: 'Comic', name: 'JEAN GREY #1 COVER B ITO VARIANT', market: 4.99 } };
const rej = planRow(jean, 'comic', { productId: '9', productName: 'Jean Grey [Ito Virgin 1:100] #1 (2026)', consoleName: 'Comic Books Jean Grey', comicPrices: { ungraded: 199.99 } }, { viaTitle: true });
assert.equal(rej.kind, 'no-price'); assert.equal(rej.rejected, 'ratio'); assert.equal(rej.data.market, 4.99, 'its price is left alone'); assert.equal(rej.data.pricechartingRejected.productId, '9');
// "It thinks it's the other Venom #1": a title match from another year is thrown out too.
{ const venom = { id: 'v1', status: 'in_stock', data: { category: 'Comic', name: 'VENOM #1 MARTIN COCCOLO VARIANT', year: '2026', release_date: '2026-10-14', market: 4.99 } };
  const old = planRow(venom, 'comic', { productId: '7', productName: 'Venom [Coccolo] #1 (2018)', consoleName: 'Comic Books Venom', comicPrices: { ungraded: 4.57 } }, { viaTitle: true });
  assert.equal(old.kind, 'no-price'); assert.equal(old.rejected, 'year');
  const same = planRow(venom, 'comic', { productId: '8', productName: 'Venom [Coccolo] #1 (2026)', consoleName: 'Comic Books Venom', comicPrices: { ungraded: 5.25 } }, { viaTitle: true });
  assert.equal(same.kind, 'review', 'the right year: still checked by a person (title match)');
  assert.equal(PC.comicYear({ focComicDetail: { storeDate: '2026-11-04' } }), 2026); }
// 3. New books: eBay's sold listings -- lots, slabs and other covers left out, the middle sale, never under cover.
assert.equal(comicSoldQuery({ name: 'JEAN GREY #1 COVER B ITO VARIANT -- COVER B ITO VARIANT' }), 'JEAN GREY #1 ITO');
const sold = soldPriceFromComps(jean.data, [
  { title: 'Jean Grey #1 Ito Variant NM', price: 6 }, { title: 'Jean Grey 1 Ito cover', price: 7 }, { title: 'Jean Grey #1 Ito', price: 6.5 },
  { title: 'Jean Grey #1 Ito Virgin 1:100', price: 150 }, { title: 'Jean Grey #1 lot of 5 covers', price: 25 }, { title: 'Jean Grey #1 CGC 9.8 Ito', price: 80 }, { title: 'Jean Grey #2 Ito', price: 5 }]);
assert.deepEqual(sold, { price: 6.5, sales: 3 }, 'only the 3 real sales of this cover');
const p1 = planSold(jean, sold, { cover: 4.99 });
assert.equal(p1.kind, 'review', 'fewer than 8 sales: checked by a person'); assert.match(p1.proposal.matchStatus, /eBay sold/);
const many = { price: 6.5, sales: 9 };
const p2 = planSold(jean, many, { cover: 4.99 });
assert.equal(p2.kind, 'applied'); assert.equal(p2.data.market, 6.5); assert.equal(p2.data.marketPriceSource, 'eBay sold (9 sales)');
assert.equal(planSold(jean, { price: 3, sales: 9 }, { cover: 4.99 }).kind, 'unchanged', 'never under the cover price');
// The runner: eBay only for comics PriceCharting can't price, a few a run; settled items leave the review list.
{ const rows = [{ id: 'a', status: 'in_stock', data: { category: 'Comic', name: 'NEW BOOK #1 COVER B SMITH VARIANT', market: 4.99, comicMetadata: { coverPrice: 4.99 } } }];
  const kv = new Map([['price-sync-review:s', [{ itemId: 'a', newPrice: 99 }, { itemId: 'z', newPrice: 3 }]]]); let asked = 0, saved = null;
  const res = await PC.runPriceChartingServerSync('s', { kvGet: async k => kv.get(k), kvPut: async (k, v) => kv.set(k, v), products: async () => ({}), comicLookup: async () => ({}),
    soldComps: async q => { asked++; assert.equal(q, 'NEW BOOK #1 SMITH'); return Array.from({ length: 9 }, () => ({ title: 'New Book #1 Smith variant', price: 6 })); },
    db: async (path, opts) => { if (opts?.method === 'PATCH') { saved = JSON.parse(opts.body).data; return { response: { ok: true } }; } return { data: path.includes('k_category') ? rows.map(r => ({ id: r.id, status: r.status, k_category: 'Comic', k_name: r.data.name, k_market: 4.99 })) : rows }; } },
    Date.parse('2026-11-30T15:00:00Z'));
  assert.equal(asked, 1); assert.equal(res.soldPriced, 1); assert.equal(saved.market, 6); assert.ok(saved.soldCompsCheckedAt);
  assert.deepEqual(kv.get('price-sync-review:s').map(p => p.itemId), ['z'], 'its old proposal is gone'); }
const w = fs.readFileSync('cloudflare-worker-full.js', 'utf8'), app = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
assert.ok(w.includes('soldComps: env.SOLDCOMPS_API_KEY ? async query =>'));
assert.ok(app.includes("selected:!(/title match|eBay sold/i.test(String(p.matchStatus || '')) && (Number(p.deltaPct) || 0) > 50)"), 'a big title-match jump starts unticked');
assert.ok(app.includes('function priceSyncMatchLine(p){') && app.includes('TITLE MATCH -- CHECK THE COVER') && app.includes('DIFFERENT YEAR (ours ') && app.includes('${priceSyncMatchLine(p)}'), 'each change says what it matched and how');
console.log('Price accuracy: auto-apply sensible changes, cover-checked title matches, eBay sold for new books: passed');
