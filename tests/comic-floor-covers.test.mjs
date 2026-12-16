import fs from 'node:fs';
import assert from 'node:assert/strict';
import { defaultAutoFloor, planRow, comicFloor } from '../scripts/pricecharting-daily-sync.mjs';
// 2026-12-01: "I need comics to have a built in floor so we don't lose money. I also need my cover to pop up when I am
// hitting the sync so I can see what cover it thinks is what. And the PriceCharting cover can show too?"

const app = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
const grab2 = n => { const i = app.indexOf(n); return app.slice(i, app.indexOf('\n}\n', i) + 2); };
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
assert.ok(src.includes('const checked = { ...d, ...floorFields(d, kind, sku), priceSyncCheckedAt: at };'));
assert.ok(src.includes("const checked = { ...d, ...floorFields(d, 'comic', null, cover), priceSyncCheckedAt: at, soldCompsCheckedAt: at,"));
const row = { id: 'r1', data: { category: 'Comic', name: 'Venom #1', cost: 2.5, market: 10.87, marketPrice: 10.87 } };
const product = { productId: '123', productName: 'Venom [1:25 Bradshaw] #1 (2026)', comicPrices: { raw: 11 }, prices: { ungraded: 11 }, url: '' };
const planned = planRow(row, 'comic', product, {});
assert.equal(planned.data.autoFloor, 4, 'a comic the sync checks gets its floor');
// "The built in floor should be cover price for non ratio books."
assert.deepEqual(comicFloor({ name: 'Absolute Batman #3', cost: 2.5, coverPrice: 4.99 }), { floor: 4.99, cover: 4.99 });
assert.deepEqual(comicFloor({ name: 'Absolute Batman #3', cost: 2.5 }, { msrp_cents: 499, is_incentive: false }), { floor: 4.99, cover: 4.99 }, 'cover price from the PRH catalog');
assert.equal(comicFloor({ name: 'Venom #1 1:25 Bradshaw', cost: 2.5, coverPrice: 4.99 }).floor, 4, 'a ratio book keeps the cost floor');
assert.equal(comicFloor({ name: 'Venom #1', cost: 2.5 }, { msrp_cents: 499, is_incentive: true }).floor, 4, 'the catalog says incentive');
assert.equal(comicFloor({ name: 'Big Book #1', cost: 6, coverPrice: 4.99 }).floor, 8, 'cost more than cover: the cost floor, never a loss');
assert.equal(comicFloor({ name: 'Old Book #9', cost: 2 }).floor, 4, 'no cover price known: the cost floor');
// The sync puts a comic on its cover-price floor (even over an older cost floor), and keeps the cover price on it.
const regular = planRow({ id: 'r3', data: { category: 'Comic', name: 'Absolute Batman #3', cost: 2.5, autoFloor: 4, market: 6, marketPrice: 6 } }, 'comic', product, { sku: { msrp_cents: 499 } });
assert.equal(regular.data.autoFloor, 4.99); assert.equal(regular.data.coverPrice, 4.99);
// Not comics: a floor already set stays.
const card = planRow({ id: 'r4', data: { category: 'Sports', name: 'Card #1', cost: 2.5, autoFloor: 9, market: 6, marketPrice: 6 } }, 'sports', { productId: '1', productName: 'Card', prices: { ungraded: 6 } }, {});
assert.equal(card.data.autoFloor, 9, 'a sports floor already set stays');
// The dashboard uses the same rule, so a save never puts a comic back on the cost floor.
const caf = new Function('inventoryIsDropship', 'floorProfitRuleFor', 'roundSellPrice', 'ebayFloorPrice', 'inventoryCostBasis',
  grab2('function inventoryComicCoverPrice(') + grab2('function inventoryComicIsRatio(') + grab2('function computeAutoFloor(') + 'return computeAutoFloor;')(
  () => false, () => ({ profit: 0.5 }), v => Math.ceil(v), c => c > 0 ? defaultAutoFloor({ cost: c }) : 0, i => Number(i.cost || 0));
assert.equal(caf({ category: 'Comic', name: 'Absolute Batman #3', cost: 2.5, coverPrice: 4.99 }, { on: true }), 4.99);
assert.equal(caf({ category: 'Comic', name: 'X #1', cost: 2.5, raw: { focComicDetail: { coverPrice: 3.99 } } }, { on: true }), 3.99);
assert.equal(caf({ category: 'Comic', name: 'Venom #1 1:25 Bradshaw', cost: 2.5, coverPrice: 4.99 }, { on: true }), 4);
assert.equal(caf({ category: 'Pokemon TCG', name: 'Pikachu', cost: 2.5, coverPrice: 4.99 }, { on: true }), 4);

// The dashboard gives an item its floor on any save (a price sync included), not only a cost change.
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
assert.ok(app.includes("const raw = String(d?.match?.imageUrl || d?.imageUrl || '');"), 'the page reader answers { match: { imageUrl } }');
assert.ok(app.includes("/^https:\\/\\/storage\\.googleapis\\.com\\/images\\.pricecharting\\.com\\//.test(raw)"));
// The inventory link for a linked comic opens its page by id.
assert.ok(app.includes("if(comicId) return { label:'PriceCharting', icon:'📈', url:'https://www.pricecharting.com/game/' + comicId };"));
console.log('Comics carry a floor from their cost, and the price sync shows your cover next to PriceCharting\'s: passed');
// Books received from a scanned slip keep their cover price (the catalog retail) and get their floor right away.
const foc = fs.readFileSync('scripts/foc-preorders.mjs', 'utf8');
assert.ok(foc.includes("import { comicFloor, comicIsIncentive } from './pricecharting-daily-sync.mjs';"));
assert.ok(foc.includes("return {...(f.cover>0?{coverPrice:f.cover}:{}),...(f.floor>0?{autoFloor:f.floor}:{})};"));
console.log('Received comics keep their cover price and floor: passed');

// ── Linking comics to PriceCharting (2026-12-01: "Clay Mann foil Absolute Batman 25?! No matches") ──
const w = fs.readFileSync('cloudflare-worker-full.js', 'utf8');
const words = new Function(w.match(/const COMIC_COVER_LOOK_WORDS = [^\n]*\n/)[0] + w.match(/const comicCoverSearchWords = [^\n]*\n/)[0] + 'return comicCoverSearchWords;')();
assert.deepEqual(words({ words: ['clay', 'mann', 'nick', 'dragotta', 'foil'] }), ['dragotta', 'clay', 'mann'], 'each name on its own, never "foil"');
assert.deepEqual(words({ words: ['gabriele', 'dell', 'otto', 'showcase', 'wraparound', 'foil'] }), ['gabriele', 'dell', 'otto']);
assert.ok(w.includes("queries.push(...comicCoverSearchWords(cover).map(word => [req.series, '#' + req.issue, word].join(' ')));"));
assert.ok(w.includes("if (cover.ratio) queries.push([req.series, '#' + req.issue, '1:' + cover.ratio].join(' '));"));
assert.ok(w.includes('if (qi >= 2 && (!req.deep || !matchingComicPcCandidates([...seen.values()], issue).length)) break;'), 'extra searches only for a "deep" book, and only when PriceCharting lists the issue');
// "Why do I hit limits overnight?" -- the extra searches are capped: 30 books a run, each at most every 3 days.
const sync = await import('../scripts/pricecharting-daily-sync.mjs');
assert.equal(sync.DEEP_SEARCHES_PER_RUN, 30);
assert.equal(sync.DEEP_SEARCH_EVERY_MS, 3 * 86400000);
assert.equal(sync.deepSearchDue({}, Date.now()), true);
assert.equal(sync.deepSearchDue({ priceMatchMiss: { deepAt: new Date().toISOString() } }, Date.now()), false, 'not again within 3 days');
assert.equal(sync.deepSearchDue({ priceMatchMiss: { deepAt: new Date(Date.now() - 8 * 86400000).toISOString() } }, Date.now()), true);
assert.ok(src.includes('...(deepSearchDue(x.row.data, now) && deepBudget-- > 0 ? { deep: true } : {})'));
// Why a comic didn't match is kept on it, and cleared once it does.
const { withMatchMiss } = await import('../scripts/pricecharting-daily-sync.mjs');
assert.deepEqual(withMatchMiss({ a: 1 }, 'No PriceCharting comic for X #1 yet', 0), { a: 1, priceMatchMiss: { why: 'No PriceCharting comic for X #1 yet', at: '1970-01-01T00:00:00.000Z' } });
assert.deepEqual(withMatchMiss({ a: 1, priceMatchMiss: { why: 'x' } }, ''), { a: 1 });
assert.ok(src.includes("data: withMatchMiss(plan.data, hit.product ? '' : missWhy.get(row.id) || '', now, deepDone.has(row.id) ? now"));
assert.ok(app.includes('function priceMatchMissHtml(') && app.includes('el.innerHTML = hiddenHtml + changesHtml + issuesHtml + missHtml;'));
console.log('Comics search PriceCharting by each artist name and keep why they did not match: passed');

// ── "That Ito Jean Grey isn't the virgin. I don't have 21 at 199 per" ──
const { kindMismatch } = sync;
assert.equal(kindMismatch('JEAN GREY #1 COVER B ITO VARIANT', 'Jean Grey [Ito Virgin] #1 (2026)'), 'virgin');
assert.equal(kindMismatch('JEAN GREY #1 COVER C MIGUEL MERCADO 1:25 RATIO VARIANT', 'Jean Grey [2nd Print 1:25] #1 (2023)'), 'reprint');
assert.equal(kindMismatch('MAXIMUM X-MEN #1 1:25', 'Maximum X-Men [1:50 Nakayama] #1'), 'ratio');
assert.equal(kindMismatch('VENOM #1 NICK BRADSHAW VARIANT', 'Venom [1:25 Bradshaw] #1 (2026)'), '', 'a ratio book whose name never says 1:25 still matches');
assert.equal(kindMismatch('X #1 FOIL VAR', 'X [Mann Foil] #1'), '');
// A barcode match or saved link to another kind of cover is thrown out, link and all.
const ito = planRow({ id: 'j1', data: { category: 'Comic', name: 'JEAN GREY #1 COVER B ITO VARIANT', cost: 2.49, market: 4.99, marketPrice: 4.99, pricechartingProductId: '15301660', pricechartingProductName: 'Jean Grey [Ito Virgin] #1 (2026)' } },
  'comic', { productId: '15301660', productName: 'Jean Grey [Ito Virgin] #1 (2026)', consoleName: 'Comic Books Jean Grey', comicPrices: { raw: 199.99 }, prices: { ungraded: 199.99 } }, {});
assert.equal(ito.kind, 'no-price'); assert.equal(ito.rejected, 'virgin');
assert.equal(ito.data.pricechartingProductId, ''); assert.equal(ito.data.market, 4.99, 'the price is left alone');
assert.ok(w.includes("const off = req.cover ? KINDS.filter(re => re.test(req.cover) !== re.test(product.productName || '')) : [];") && w.includes('const kindOff = off.length > 0;'), 'the Worker barcode match checks the kind too');
assert.ok(app.includes("comicKindMismatch([item.name,item.title,item.variant].filter(Boolean).join(' '),product.productName||'');"), 'and the dashboard sync');
console.log('A regular cover is never priced from its virgin, foil, sketch or 2nd print: passed');

// ── "It's right there ... why is it not connected?" (Amazing Spider-Man [1:25 Bianchi] #1001) ──
const asm = sync.comicTitleHint({ name: 'AMAZING SPIDER-MAN #1001 SIMONE BIANCHI VARIANT -- 1:25 RATIO Variant Title', series: 'THE AMAZING SPIDER-MAN' });
assert.equal(asm.series, 'AMAZING SPIDER-MAN', 'no leading "The" -- PriceCharting calls it "Amazing Spider-Man"');
assert.equal(asm.issue, '1001'); assert.match(asm.cover, /BIANCHI/); assert.match(asm.cover, /1:25/);
const noSeries = sync.comicTitleHint({ name: 'ABSOLUTE BATMAN #25 CVR L CLAY MANN & NICK DRAGOTTA FOIL VAR -- Cvr L Clay Mann & Nick Dragotta Foil', issue: '25' });
assert.equal(noSeries.series, 'ABSOLUTE BATMAN', 'a book with no series takes it from its name, so the title search runs at all');
assert.ok(w.includes("const seriesMatch = !!seriesPhrase && noThe(identity.series) === seriesPhrase;"), 'the Worker ignores a leading "The" too');
assert.ok(app.includes("const nameSeries=(name.split(' -- ')[0].match(/^(.*?)\\s*#\\s*\\d/)||[])[1]||'';"), 'and the dashboard sync');
console.log('Comics with no series, or "The ...", search PriceCharting by title: passed');

// A link the store pasted itself is never dropped by the cover-kind check.
{
  const handRow = { id: 'h1', data: { category: 'Comic', name: 'JEAN GREY #1 COVER B ITO VARIANT', cost: 2.49, market: 4.99, marketPrice: 4.99, pricechartingProductId: '15301660', pricechartingLinkedByHand: true } };
  const p = planRow(handRow, 'comic', { productId: '15301660', productName: 'Jean Grey [Ito Virgin] #1 (2026)', consoleName: 'Comic Books Jean Grey', comicPrices: { ungraded: 9 }, prices: { ungraded: 9 } }, {});
  assert.notEqual(p.kind, 'no-price'); assert.equal(p.data.pricechartingProductId, '15301660');
  assert.ok(app.includes("['pricechartingLinkedByHand',false,'bool'],"), 'the flag survives every save');
  assert.ok(app.includes("...(verified?.id && String(verified.id) !== String(inventoryPcReferenceState.originalId || '') ? { pricechartingLinkedByHand:true } : {}),"));
  console.log('A hand-pasted PriceCharting link stays: passed');
}

// ── "We need to have more matches" (2026-12-04): PriceCharting names most DC foil covers "Foil Virgin" ──
{
  const jim = { id: 'b16', data: { category: 'Comic', name: 'BATMAN #16 CVR E JORGE JIMENEZ FOIL VAR -- Cvr E Jorge Jimenez Foil', cost: 5.19, market: 7.99, marketPrice: 7.99, year: '2026' } };
  const pc = { productId: '9', productName: 'Batman [Jimenez Foil Virgin] #16 (2026)', consoleName: 'Comic Books Batman', comicPrices: { ungraded: 14 }, prices: { ungraded: 14 } };
  const p = planRow(jim, 'comic', pc, { viaTitle: true, checkCover: true });
  assert.equal(p.kind, 'review', 'an exact barcode PriceCharting calls Virgin goes to review, never thrown out');
  assert.match(p.proposal.matchStatus, /calls it Virgin .*check the cover/);
  assert.equal(planRow(jim, 'comic', pc, { viaTitle: true }).kind, 'no-price', 'a title match to a virgin is still thrown out');
  assert.ok(w.includes("if (off.length === 1 && off[0] === KINDS[0] && !/\\bvirgin\\b/i.test(req.cover)) { found = product; via = 'barcode-check'; break; }"));
  assert.ok(src.includes("checkCover: got[x.row.id].via === 'barcode-check'") && app.includes("viaTitle=upcResult.via==='title'||upcResult.via==='barcode-check';"));
  assert.ok(app.includes("...(/check the cover/i.test(String(p.matchStatus || '')) && p.pricechartingProductId ? { pricechartingLinkedByHand:true } : {}),"), 'approved in review: kept');
  console.log('Exact barcodes PriceCharting calls "Virgin" go to review with both covers: passed');
}
