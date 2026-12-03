import fs from 'node:fs';
import assert from 'node:assert/strict';
import { auctionSku, auctionItemIdFromSku, checkAuctionTerms, withAuctionStarted, withAuctionSold, withAuctionReturned, auctionStateFromGetItem } from '../scripts/ebay-auctions.mjs';
// 2026-12-01: "What if I have 10 books and they're all buy it now, and then I have one that I start an auction. I don't
// have 11 books, so I need that figured out too." -- and the eBay templates filled from what the cards already say.

// ── One copy to an auction ──────────────────────────────────────────────────────────────────────
const id = '3f2a9c1e-0b7d-4e55-9a11-22c3d4e5f607';
const sku = auctionSku(id, 1764547200000);
assert.match(sku, /^auc-[0-9a-f]{32}-[0-9a-z]+$/);
assert.ok(sku.length <= 50, 'eBay SKUs are 50 characters at most');
assert.equal(auctionItemIdFromSku(sku), id, 'the sale finds its item from the SKU');
assert.equal(auctionItemIdFromSku('lba-abc-123'), '', 'an ordinary SKU is not an auction');

assert.equal(checkAuctionTerms({ startPrice: 0.5 }).error, 'Start price must be at least $0.99');
assert.match(checkAuctionTerms({ startPrice: 10, binPrice: 12 }).error, /30% over the start \(\$13\.00/);
assert.match(checkAuctionTerms({ startPrice: 10, reservePrice: 10 }).error, /Reserve/);
assert.deepEqual(checkAuctionTerms({ startPrice: 10, binPrice: 13, reservePrice: 20, duration: 'DAYS_3' }), { startPrice: 10, binPrice: 13, reservePrice: 20, duration: 'DAYS_3' });
assert.equal(checkAuctionTerms({ startPrice: 10, duration: 'GTC' }).duration, 'DAYS_7', 'an auction never runs GTC');

// 10 books -> 9 for Buy It Now + 1 on auction.
const row = { id, status: 'in_stock', data: { name: 'Absolute Batman #1 1:25', qty: 10, quantity: 10 } };
const started = withAuctionStarted(row, { sku, listingId: '1111', startPrice: 10 });
assert.equal(started.data.qty, 9); assert.equal(started.data.quantity, 9);
assert.equal(started.data.ebayAuctionOpen, true);
assert.equal(started.data.ebayAuctions[0].status, 'live');
assert.equal(withAuctionStarted({ id, status: 'in_stock', data: { qty: 0 } }, {}).error, 'No copy left to put on auction');
assert.equal(withAuctionStarted({ id, status: 'sold', data: { qty: 3 } }, {}).error, 'No copy left to put on auction');

// It sells: no second copy comes off.
const sold = withAuctionSold({ ...row, data: started.data }, sku, { salePrice: 42, profit: 30, soldAt: '2026-12-08T00:00:00Z', orderId: 'o1' });
assert.equal(sold.data.qty, 9, 'still 9 -- the auction copy came off when it started');
assert.equal(sold.status, 'in_stock'); assert.equal(sold.soldOut, false);
assert.equal(sold.data.ebayAuctions[0].status, 'sold'); assert.equal(sold.data.ebayAuctionOpen, false);
// The last copy on auction sells: the item is sold out.
const last = withAuctionStarted({ id, status: 'in_stock', data: { qty: 1 } }, { sku });
const lastSold = withAuctionSold({ id, status: 'in_stock', data: last.data }, sku, { salePrice: 5, soldAt: 't' });
assert.equal(lastSold.status, 'sold'); assert.equal(lastSold.data.soldAt, 't');

// It ends unsold: the copy comes back.
const back = withAuctionReturned({ ...row, data: started.data }, sku, 'now');
assert.equal(back.data.qty, 10); assert.equal(back.data.ebayAuctions[0].status, 'unsold'); assert.equal(back.data.ebayAuctionOpen, false);
assert.equal(withAuctionReturned({ ...row, data: back.data }, sku, 'now'), null, 'returned once only');
// Sold out elsewhere while the last copy sat on auction, then unsold: back in stock with 1.
const backFromSold = withAuctionReturned({ id, status: 'sold', data: { ...last.data, qty: 0 } }, sku, 'now');
assert.equal(backFromSold.status, 'in_stock'); assert.equal(backFromSold.data.qty, 1);

assert.equal(auctionStateFromGetItem('<Item><SellingStatus><QuantitySold>0</QuantitySold><ListingStatus>Completed</ListingStatus></SellingStatus></Item>'), 'unsold');
assert.equal(auctionStateFromGetItem('<Item><SellingStatus><QuantitySold>1</QuantitySold><ListingStatus>Completed</ListingStatus></SellingStatus></Item>'), 'sold');
assert.equal(auctionStateFromGetItem('<Item><SellingStatus><QuantitySold>0</QuantitySold><ListingStatus>Active</ListingStatus></SellingStatus></Item>'), 'live');

// The Worker: auction pricing, the auction's own SKU, a sale that does not double-count, and unsold returns.
const w = fs.readFileSync('cloudflare-worker-full.js', 'utf8');
const ps = new Function(w.slice(w.indexOf('function ebayPricingSummary('), w.indexOf('\n}\n', w.indexOf('function ebayPricingSummary(')) + 2) + 'return ebayPricingSummary;')();
assert.deepEqual(ps({ price: '12.5' }), { price: { value: '12.50', currency: 'USD' } });
assert.deepEqual(ps({ format: 'AUCTION', auctionStartPrice: 10, auctionBinPrice: 13, auctionReservePrice: 15 }), { auctionStartPrice: { value: '10.00', currency: 'USD' }, price: { value: '13.00', currency: 'USD' }, auctionReservePrice: { value: '15.00', currency: 'USD' } });
assert.deepEqual(ps({ format: 'AUCTION', auctionStartPrice: 10, auctionBinPrice: 11 }), { auctionStartPrice: { value: '10.00', currency: 'USD' } }, 'a Buy It Now under 30% over is left off');
assert.ok(w.includes("if (url.pathname === '/ebay/auction' && request.method === 'POST')"));
assert.ok(w.includes("if (!isAuctionCopy) invRow = await shelfCopyForPresaleSale("));
assert.ok(w.includes('const done = withAuctionSold(invRow, sku,'));
assert.ok(w.includes('await addEbayAuctionRows(env, storeId, orders, skuMap);'));
assert.ok(w.includes("'/ebay/internal/auction-returns'"));

// ── Sports cards: everything read out of the PriceCharting-style name and set ─────────────────────
const src = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
const grab = n => { const i = src.indexOf(n); return src.slice(i, src.indexOf('\n}\n', i) + 2); };
const ebaySportsCardDetails = new Function(src.match(/const EBAY_SPORT_CARDS_PREFIX[^\n]*\n/)[0] + src.match(/const EBAY_SPORT_WORDS[\s\S]*?\];\n/)[0] + grab('function ebaySportsCardDetails') + 'return ebaySportsCardDetails;')();
const c = ebaySportsCardDetails({ category: 'Sports', name: 'Caden Dana [Refractor] #RA-CAD /99', set: 'Baseball Cards 2025 Topps Chrome Rookie Autograph' });
assert.equal(c.player, 'Caden Dana'); assert.equal(c.parallel, 'Refractor'); assert.equal(c.card_number, 'RA-CAD');
assert.equal(c.year, '2025'); assert.equal(c.manufacturer, 'Topps'); assert.equal(c.sport, 'Baseball'); assert.equal(c.league, 'MLB');
assert.equal(c.serial_number, '/99'); assert.equal(c.printRun, '99'); assert.equal(c.isRookie, true); assert.equal(c.is_auto, true);
assert.equal(c.set, '2025 Topps Chrome Rookie Autograph');
const j = ebaySportsCardDetails({ category: 'Sports', name: 'Julio Rodriguez [Purple] #91 /250', set: 'Baseball Cards 2022 Bowman Chrome' });
assert.equal(j.player, 'Julio Rodriguez'); assert.equal(j.manufacturer, 'Bowman'); assert.equal(j.isRookie, false); assert.equal(j.is_auto, false);
const k = ebaySportsCardDetails({ category: 'Sports', name: 'Mahomes', player: 'Patrick Mahomes', is_rookie: false, set: 'Football Cards 2017 Panini Prizm', variant: 'Football Cards' });
assert.equal(k.player, 'Patrick Mahomes', 'a typed-in player wins'); assert.equal(k.variant, '', '"Football Cards" is never a parallel'); assert.equal(k.league, 'NFL');
assert.equal(ebaySportsCardDetails({ category: 'Comic', name: 'Venom #1' }).player, undefined, 'only sports cards');
const mixed = ebaySportsCardDetails({ category: 'Sports', name: 'Jac Caglianone [Green Border] #PRV-JC /99', set: 'Baseball Cards 2026 Bowman Paper Rookie & Veteran Autograph' });
assert.equal(mixed.isRookie, false, 'a "Rookie & Veteran" set is not a rookie card by itself'); assert.equal(mixed.is_auto, true);
assert.equal(ebaySportsCardDetails({ category: 'Sports', name: 'Jac Caglianone [Green Border] #PRV-JC RC', set: 'Baseball Cards 2026 Bowman Paper Rookie & Veteran Autograph' }).isRookie, true, 'RC on the card still counts');

// The listing's item specifics use the read-out fields, never the whole card name as the player.
const pay = src.slice(src.indexOf('function collectDashboardEbayFormPayload(item){'), src.indexOf('  return { payload };', src.indexOf('function collectDashboardEbayFormPayload(item){')));
assert.ok(pay.includes('const sp = ebaySportsCardDetails(item);'));
assert.ok(pay.includes("|| sp.player || ''") && !pay.includes('item.player || item.name'));
assert.ok(pay.includes('isRookie:!!sp.isRookie,') && pay.includes("league:sp.league || ''") && pay.includes("'Print Run':sp.printRun || ''"));

// Template spots that were always blank now fill.
for (const t of ['synopsis:', 'bookName:', 'numberedLine:', 'league:', 'printRun:', 'setName:', 'sealedProduct:', 'tokens.collectorAppeal =', 'tokens.cardName =', 'tokens.productType =']) assert.ok(src.includes(t), t);
assert.ok(src.includes("autograph:(item.is_signed||item.is_auto)?'Autograph':''"));
assert.ok(src.includes('function ebayAuctionPanelHtml(') && src.includes("storeWorkerFetch('/ebay/auction'"));
console.log('eBay auctions take one copy (never an 11th book) and the templates fill every spot, sports first: passed');

// eBay: "availableQuantity is not applicable for auction offer" (2026-12-02).
{
  const wsrc = fs.readFileSync('cloudflare-worker-full.js', 'utf8');
  assert.ok(wsrc.includes("...(format === 'AUCTION' ? {} : { availableQuantity: parseInt(quantity) || 1 }),"));
  const appsrc = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
  assert.ok(appsrc.includes("if(payload.format === 'AUCTION'){ toast_dash('LIST ON EBAY is Buy It Now. For an auction use 🔨 START EBAY AUCTION (1 COPY) below.'); return; }"));
  console.log('An eBay auction sends no quantity; LIST ON EBAY is Buy It Now only: passed');
}

// eBay: "To require immediate payment, you must specify a Buy It Now price" (2026-12-03): an auction with no Buy It Now
// uses a payment policy without immediate payment (found on the account or made once).
{
  const wsrc = fs.readFileSync('cloudflare-worker-full.js', 'utf8');
  const body = new Function('toEbayHtmlDescription', 'ebayPricingSummary', wsrc.slice(wsrc.indexOf('function buildEbayOfferBody('), wsrc.indexOf('\n}\n', wsrc.indexOf('function buildEbayOfferBody(')) + 2) + 'return buildEbayOfferBody;')(t => t, () => ({}));
  const env = { EBAY_PAYMENT_POLICY_ID: 'pay1' };
  const auc = body({ title: 'X', price: 5, format: 'AUCTION', auctionStartPrice: 5, duration: 'DAYS_7', paymentPolicyId: 'payAuction' }, 'auc-1', 'loc', env);
  assert.equal(auc.listingPolicies.paymentPolicyId, 'payAuction', 'the auction payment policy');
  assert.equal(auc.availableQuantity, undefined, 'and no quantity');
  const bin = body({ title: 'X', price: 5, quantity: 3 }, 'lba-1', 'loc', env);
  assert.equal(bin.listingPolicies.paymentPolicyId, 'pay1', 'Buy It Now keeps the store policy'); assert.equal(bin.availableQuantity, 3);
  assert.ok(wsrc.includes('async function ebayAuctionPaymentPolicyId(env, ebayToken)') && wsrc.includes("if (!(terms.binPrice > 0)) {") && wsrc.includes("immediatePay: false })"));
  console.log('eBay auctions: a pay-after-win payment policy when there is no Buy It Now: passed');
}

// Sports: the title in search order, a search-terms line, and the team filled in (2026-12-03).
{
  const app = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
  const g = n => { const i = app.indexOf(n); return app.slice(i, app.indexOf('\n}\n', i) + 2); };
  const f = new Function(app.match(/const EBAY_SPORT_CARDS_PREFIX[^\n]*\n/)[0] + app.match(/const EBAY_SPORT_WORDS[\s\S]*?\];\n/)[0] + g('function ebaySportsCardDetails') + g('function ebaySportsTitle') + g('function ebaySeoLine') + 'return { d: ebaySportsCardDetails, t: ebaySportsTitle, s: ebaySeoLine };')();
  const jac = f.d({ category: 'Sports', name: 'Jac Caglianone [Green Border] #PRV-JC /99', set: 'Baseball Cards 2026 Bowman Paper Rookie & Veteran Autograph', team: 'Kansas City Royals' });
  const t = f.t(jac);
  assert.ok(t.length <= 80 && /^2026 Bowman/.test(t) && t.includes('Jac Caglianone') && t.includes('/99') && t.endsWith('Kansas City Royals'), 'a long set never pushes out the /99 or team: ' + t);
  assert.equal(f.t(f.d({ category: 'Sports', name: 'Caden Dana [Refractor] #RA-CAD', set: 'Baseball Cards 2025 Topps Chrome Rookie Autograph' })), '2025 Topps Chrome Rookie Autograph Caden Dana Refractor #RA-CAD RC Auto');
  assert.match(f.s(jac), /numbered \/99 .*Kansas City Royals Baseball MLB trading card$/);
  assert.match(f.s({ category: 'Comic', name: 'ABSOLUTE BATMAN #25 CVR L CLAY MANN FOIL VAR', publisher: 'DC Comics', raw: { focComicDetail: { coverArtists: ['Clay Mann'], writers: ['Scott Snyder'] } } }, { isComic: true }), /cover by Clay Mann Scott Snyder comic book$/);
  assert.ok(app.includes("const title = ebaySportsTitle(item, isGraded) || [") && app.includes('seoLine:ebaySeoLine(item, { isComic, isSealed, isGraded, cat }),'));
  assert.ok(app.includes('  fillSportsTeamGuess(id).catch(() => {});') && app.includes("if(!team || /unknown|not sure|i don'?t|cannot/i.test(team)"), 'the team asked of AI, never a guess it is unsure of');
  assert.ok(app.split("...(payload.team && !item.team ? { team:payload.team } : {})").length === 3, 'kept on the item once listed');
  console.log('Sports eBay title in search order, search terms, and the team: passed');
}
