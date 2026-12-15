import assert from 'node:assert/strict';
import { handleFocRequest } from '../scripts/foc-preorders.mjs';

// Store request: after placing the real order on PRH's own ordering site,
// getting that reality (what was actually ordered, which can differ from
// this store's own computed demand -- carton minimums, buying a few extra)
// back into the dashboard meant clicking into every single cover and
// retyping its store-stock quantity by hand. This feeds PRH's own
// cart-export CSV in directly: matches rows to comic_skus by UPC, sets
// secured_quantity (ground truth of what's coming) and recomputes
// store_quantity (what's left over after subtracting committed website +
// eBay demand), then reconciles every live FOC eBay listing in the cycle
// against that real order -- ending listings for anything left out, and
// adjusting still-live ordered-cover listings down to match reality.

function mockRequest(body) {
  return { method:'POST', headers:{ get:() => null }, json: async () => body };
}

function mockDeps(overrides = {}) {
  return {
    json:(data, status = 200) => ({ status, data }),
    readJsonWithLimit:async (request) => ({ data:await request.json() }),
    requireStoreUser:async () => ({ user:{ id:'user-1' } }),
    supabaseAdminFetch:async () => ({ data:[] }),
    ...overrides,
  };
}

const skus = [
  { id:'sku-A', upc:'111', title:'Ordered With Extra', variant_label:'Cover A' },
  { id:'sku-B', upc:'222', title:'Not Ordered', variant_label:'Cover A' },
  { id:'sku-C', upc:'333', title:'Ordered Exactly Committed', variant_label:'Cover A' },
  { id:'sku-D', upc:'444', title:'Ordered, Not Yet Listed', variant_label:'Cover A' },
];
const presaleRows = [
  { id:'inv-A', status:'presale', data:{ source:'foc_presale', focCycleId:'cycle-1', focSkuId:'sku-A', ebayOfferId:'offer-A', qty:2, quantity:2, focPresaleOriginalQty:2 } },
  { id:'inv-B', status:'presale', data:{ source:'foc_presale', focCycleId:'cycle-1', focSkuId:'sku-B', ebayOfferId:'offer-B', qty:5, quantity:5, focPresaleOriginalQty:5 } },
];

function buildDb(patchCalls) {
  return async (env, path, options = {}) => {
    if (path.startsWith('comic_skus?cycle_id=eq.cycle-1')) return { data:skus };
    if (options.method === 'PATCH' && path.startsWith('comic_skus?id=eq.')) { patchCalls.push({ path, body:JSON.parse(options.body) }); return { data:[] }; }
    if (path.startsWith('foc_preorder_orders?')) return { data:[{ id:'order-1' }] };
    if (path.startsWith('foc_preorder_items?')) return { data:[{ sku_id:'sku-A', quantity:1 }, { sku_id:'sku-C', quantity:2 }, { sku_id:'sku-D', quantity:1 }] };
    if (path.includes('status=in.(presale,sold,in_stock)')) return { data:presaleRows };
    if (path.includes('&status=in.(presale)&')) return { data:presaleRows.filter(r => r.status === 'presale') };
    if (path.includes('status=eq.presale')) { if (options.method === 'PATCH') { patchCalls.push({ path, body:JSON.parse(options.body) }); return { data:[] }; } return { data:presaleRows }; }
    return { data:[] };
  };
}

{
  // The core reconciliation: matches by UPC, sums committed demand,
  // withdraws the unordered cover's listing, adjusts the ordered cover's
  // listing up to the real total, and flags the ordered-but-unlisted cover.
  const patchCalls = [];
  const ebayRevised = [];
  const ebayWithdrawn = [];
  const deps = mockDeps({
    supabaseAdminFetch: buildDb(patchCalls),
    getEbayUserAccessToken: async () => 'token-1',
    withdrawEbayOffer: async (env, token, offerId) => { ebayWithdrawn.push(offerId); },
    ebayReviseOfferQuantity: async (env, token, offerId, qty) => { ebayRevised.push({ offerId, qty }); },
  });
  const rows = [
    { upc:'111', quantity:4 },  // sku-A: committed 1 (website) -> store_quantity 3, listing 2->3
    { upc:'333', quantity:2 },  // sku-C: committed 2 -> store_quantity 0
    { upc:'444', quantity:5 },  // sku-D: committed 1 -> store_quantity 4, no listing yet
    { upc:'999', quantity:7 },  // matches nothing in this cycle
  ];
  const res = await handleFocRequest(mockRequest({ storeId:'store-1', cycleId:'cycle-1', rows }), {}, new URL('https://x/foc/admin/prh-cart-import'), deps);
  assert.equal(res.data.ok, true, JSON.stringify(res.data));
  assert.equal(res.data.matchedCount, 3, 'sku-A, sku-C, sku-D were matched and ordered; sku-B was not');
  assert.deepEqual(res.data.unmatchedRows, [{ upc:'999', code:'', title:'', quantity:7 }], 'a UPC matching nothing in this cycle must be reported, not silently dropped');

  const patchBySku = Object.fromEntries(patchCalls.filter(c => c.path.startsWith('comic_skus?id=eq.')).map(c => [c.path.match(/id=eq\.([^&]+)/)[1], c.body]));
  assert.deepEqual(patchBySku['sku-A'], { secured_quantity:4, store_quantity:3 }, 'sku-A: 4 ordered minus 1 committed = 3 left over for store/eBay');
  assert.deepEqual(patchBySku['sku-B'], { secured_quantity:0, store_quantity:0 }, 'a cover left out of the real cart must be zeroed, not left at a stale value');
  assert.deepEqual(patchBySku['sku-C'], { secured_quantity:2, store_quantity:0 }, 'ordered exactly what customers already committed to leaves nothing extra');
  assert.deepEqual(patchBySku['sku-D'], { secured_quantity:5, store_quantity:4 }, 'sku-D: 5 ordered minus 1 committed = 4 left over');

  assert.deepEqual(ebayWithdrawn, ['offer-B'], 'the listing for the cover left out of the real order must be withdrawn');
  // 4 ordered, 1 already bought on the website: eBay may offer only the 3
  // nobody has bought (it used to offer all 4, so the website customer's
  // copy could sell a second time on eBay).
  assert.deepEqual(ebayRevised, [{ offerId:'offer-A', qty:3 }], 'the ordered cover\'s live listing must offer the real ordered total minus copies already bought on the website');
  assert.equal(res.data.ebayWithdrawnCount, 1);
  assert.equal(res.data.ebayQuantityUpdatedCount, 1);

  assert.equal(res.data.needsListing.length, 1, 'only the ordered-with-leftover-stock cover that has no live listing at all belongs here');
  assert.equal(res.data.needsListing[0].skuId, 'sku-D');
  assert.equal(res.data.needsListing[0].availableQty, 4);
}

{
  // Validation: no cycleId.
  const deps = mockDeps();
  const res = await handleFocRequest(mockRequest({ storeId:'store-1', rows:[{ upc:'111', quantity:1 }] }), {}, new URL('https://x/foc/admin/prh-cart-import'), deps);
  assert.equal(res.status, 400);
}

{
  const patches=[];let ebayCalls=0;
  const deps=mockDeps({supabaseAdminFetch:buildDb(patches),getEbayUserAccessToken:async()=>{ebayCalls++;throw Error('Must not contact eBay');},withdrawEbayOffer:async()=>{ebayCalls++;},ebayReviseOfferQuantity:async()=>{ebayCalls++;}});
  const res=await handleFocRequest(mockRequest({storeId:'store-1',cycleId:'cycle-1',websiteOnly:true,rows:[{upc:'111',quantity:4}]}),{},new URL('https://x/foc/admin/prh-cart-import'),deps);
  assert.equal(res.data.websiteOnly,true);assert.equal(ebayCalls,0);
  assert.equal(res.data.ebayWithdrawnCount,0);assert.equal(res.data.ebayQuantityUpdatedCount,0);
  assert.ok(patches.some(c=>c.path.startsWith('comic_skus?')&&c.body.secured_quantity===4));
  assert.ok(patches.every(c=>c.path.startsWith('comic_skus?')),'no inventory/eBay attribution writes');
}

{
  // Validation: no rows at all.
  const deps = mockDeps();
  const res = await handleFocRequest(mockRequest({ storeId:'store-1', cycleId:'cycle-1', rows:[] }), {}, new URL('https://x/foc/admin/prh-cart-import'), deps);
  assert.equal(res.status, 400);
}

{
  // Validation: rows present but none has both a UPC and a positive quantity
  // (e.g. a header-only paste, or an all-zero-quantity file).
  const deps = mockDeps();
  const res = await handleFocRequest(mockRequest({ storeId:'store-1', cycleId:'cycle-1', rows:[{ upc:'', quantity:0 }, { upc:'111', quantity:0 }] }), {}, new URL('https://x/foc/admin/prh-cart-import'), deps);
  assert.equal(res.status, 400);
}

{
  // Duplicate UPC rows in the same cart (PRH splitting a large quantity
  // across rows, or the same cover added twice) must sum, not overwrite.
  const patchCalls = [];
  const deps = mockDeps({
    supabaseAdminFetch: buildDb(patchCalls),
    getEbayUserAccessToken: async () => 'token-1',
    withdrawEbayOffer: async () => {},
    ebayReviseOfferQuantity: async () => {},
  });
  const res = await handleFocRequest(mockRequest({ storeId:'store-1', cycleId:'cycle-1', rows:[{ upc:'111', quantity:2 }, { upc:'111', quantity:2 }] }), {}, new URL('https://x/foc/admin/prh-cart-import'), deps);
  assert.equal(res.data.ok, true);
  const patchA = patchCalls.find(c => c.path.includes('sku-A'));
  assert.equal(patchA.body.secured_quantity, 4, 'two 2-quantity rows for the same UPC must sum to 4, not overwrite to 2');
}

{
  // Auth gating: requireStoreUser's error is returned as-is.
  const deps = mockDeps({ requireStoreUser: async () => ({ error:{ status:403, data:{ ok:false, error:'forbidden' } } }) });
  const res = await handleFocRequest(mockRequest({ storeId:'store-1', cycleId:'cycle-1', rows:[{ upc:'111', quantity:1 }] }), {}, new URL('https://x/foc/admin/prh-cart-import'), deps);
  assert.equal(res.status, 403);
}

console.log('PRH cart import (upload real PRH order -> set quantities + reconcile eBay listings) functional checks passed');

// ADD TO MY EXISTING ORDER (store, 2026-11-23): a second PRH order for the week, its file listing only the extra books.
// Each cover in the file goes UP by the file's count; every other cover keeps its order and its eBay listing.
{
  const already = skus.map(s => ({ ...s, secured_quantity: { 'sku-A': 4, 'sku-B': 5, 'sku-C': 2, 'sku-D': 0 }[s.id] }));
  const patchCalls = [], ebayRevised = [], ebayWithdrawn = [];
  const base = buildDb(patchCalls);
  const deps = mockDeps({
    supabaseAdminFetch: async (env, path, options = {}) => path.startsWith('comic_skus?cycle_id=eq.cycle-1') ? { data: already } : base(env, path, options),
    getEbayUserAccessToken: async () => 'token-1',
    withdrawEbayOffer: async (env, token, offerId) => { ebayWithdrawn.push(offerId); },
    ebayReviseOfferQuantity: async (env, token, offerId, qty) => { ebayRevised.push({ offerId, qty }); },
  });
  const res = await handleFocRequest(mockRequest({ storeId: 'store-1', cycleId: 'cycle-1', mode: 'add', rows: [{ upc: '111', quantity: 2 }, { upc: '444', quantity: 3 }] }), {}, new URL('https://x/foc/admin/prh-cart-import'), deps);
  assert.equal(res.data.ok, true, JSON.stringify(res.data)); assert.equal(res.data.addMode, true);
  const patchBySku = Object.fromEntries(patchCalls.filter(c => c.path.startsWith('comic_skus?id=eq.')).map(c => [c.path.match(/id=eq\.([^&]+)/)[1], c.body]));
  assert.deepEqual(patchBySku['sku-A'], { secured_quantity: 6, store_quantity: 5 }, '4 already + 2 more = 6; minus 1 committed');
  assert.deepEqual(patchBySku['sku-D'], { secured_quantity: 3, store_quantity: 2 }, '0 + 3 = 3; minus 1 committed');
  assert.equal(patchBySku['sku-B'], undefined, 'a cover not in the add-on file is not touched');
  assert.equal(patchBySku['sku-C'], undefined);
  assert.deepEqual(ebayWithdrawn, [], 'no listing is ended for covers missing from an add-on file');
  assert.deepEqual(res.data.updated.map(u => [u.skuId, u.added]), [['sku-A', 2], ['sku-D', 3]]);
  console.log('PRH cart import: ADD TO MY EXISTING ORDER: passed');
}
{ const fs = await import('node:fs'); const dash = fs.readFileSync('scripts/foc-dashboard.js', 'utf8');
  if (!dash.includes('<input type="checkbox" id="foc-import-add"> <b>ADD TO MY EXISTING ORDER</b>') || !dash.includes("...(document.getElementById('foc-import-add')?.checked?{mode:'add'}:{})")) throw new Error('the ADD TO MY EXISTING ORDER box');
  console.log('PRH cart import: the add box is on the review screen: passed'); }
// Store ask (2026-12-15): KEEP copies (mine, or held for someone who hasn't
// paid) come off what eBay offers, and DON'T LIST takes a cover off eBay.
{
  const kept = [
    { id:'sku-A', upc:'111', title:'Kept Two', variant_label:'Cover A', safety_stock_qty:2 },
    { id:'sku-B', upc:'222', title:'Do Not List', variant_label:'Foil', flags:{ foil:true, noEbay:true } },
    { id:'sku-C', upc:'333', title:'Ordered Exactly Committed', variant_label:'Cover A' },
    { id:'sku-D', upc:'444', title:'All Kept', variant_label:'Cover A', safety_stock_qty:4 },
  ];
  const patchCalls = []; const ebayRevised = []; const ebayWithdrawn = [];
  const base = buildDb(patchCalls);
  const deps = mockDeps({
    supabaseAdminFetch: async (env, path, options = {}) => { if (options.method === 'PATCH' && path.startsWith('inventory_items?id=eq.')) { patchCalls.push({ path, body:JSON.parse(options.body) }); return { data:[] }; } return path.startsWith('comic_skus?cycle_id=eq.cycle-1') ? { data: kept } : base(env, path, options); },
    getEbayUserAccessToken: async () => 'token-1',
    withdrawEbayOffer: async (env, token, offerId) => { ebayWithdrawn.push(offerId); },
    ebayReviseOfferQuantity: async (env, token, offerId, qty) => { ebayRevised.push({ offerId, qty }); },
  });
  const res = await handleFocRequest(mockRequest({ storeId:'store-1', cycleId:'cycle-1', rows:[{ upc:'111', quantity:6 }, { upc:'222', quantity:3 }, { upc:'444', quantity:5 }] }), {}, new URL('https://x/foc/admin/prh-cart-import'), deps);
  assert.equal(res.data.ok, true, JSON.stringify(res.data));
  const patchBySku = Object.fromEntries(patchCalls.filter(c => c.path.startsWith('comic_skus?id=eq.')).map(c => [c.path.match(/id=eq\.([^&]+)/)[1], c.body]));
  assert.deepEqual(patchBySku['sku-A'], { secured_quantity:6, store_quantity:5 }, 'KEEP never shrinks what is ordered');
  assert.deepEqual(ebayRevised, [{ offerId:'offer-A', qty:3 }], '6 ordered - 1 website - 2 kept = 3 on eBay');
  assert.deepEqual(ebayWithdrawn, ['offer-B'], 'a DON\'T LIST cover is taken off eBay even though it was ordered');
  assert.ok(patchCalls.some(c => c.path.includes('inv-B') && c.body.data && c.body.data.ebayDontList === true));
  assert.deepEqual(res.data.needsListing, [], 'sku-D keeps every leftover copy, sku-B is DON\'T LIST: neither needs a listing');
  console.log('PRH cart import: KEEP comes off eBay, DON\'T LIST takes it off: passed');
}
{
  const patches = []; let noEbayPatch = null;
  const deps = mockDeps({ supabaseAdminFetch: async (env, path, options = {}) => {
    if (path.startsWith('comic_skus?id=eq.sku-B') && !options.method) return { data:[{ flags:{ foil:true } }] };
    if (options.method === 'PATCH') { noEbayPatch = JSON.parse(options.body); patches.push(path); return { data:[{ id:'sku-B' }] }; }
    return { data:[] };
  } });
  const req = { method:'PATCH', headers:{ get:() => null }, json: async () => ({ storeId:'store-1', skuId:'sku-B', noEbay:true }) };
  const res = await handleFocRequest(req, {}, new URL('https://x/foc/admin/sku'), deps);
  assert.equal(res.data.ok, true, JSON.stringify(res.data));
  assert.deepEqual(noEbayPatch.flags, { foil:true, noEbay:true }, 'DON\'T LIST is saved without losing the foil flag');
  console.log('PRH cart import: DON\'T LIST saves on the cover: passed');
}
// After the upload, the cover wall (the screen covers are listed from) opens
// on just the covers that still need an eBay listing.
{ const fs = await import('node:fs'); const dash = fs.readFileSync('scripts/foc-dashboard.js', 'utf8');
  const handler = dash.slice(dash.indexOf('async function handleFocPrhCartImportFile'), dash.indexOf('async function matchFocEbayToOrder'));
  assert.ok(handler.includes("if(!d.websiteOnly&&allFocSkus().some(focNeedsEbayListing)){"), 'website-only uploads leave eBay alone');
  assert.ok(handler.includes("state.ebay='NEEDS_LISTING'") && handler.includes('renderCycle()'), 'opens the cover wall filtered to covers that need a listing');
  assert.ok(!dash.includes('openFocListWeek(true)'), 'the list-week screen no longer pops up');
  assert.ok(dash.includes('KEEP · NOT FOR SALE') && dash.includes('data-field="noEbay"'), 'each cover has KEEP and DON\'T LIST');
  assert.ok(dash.includes('ORDER UPLOADED -- ') && dash.includes('Needs a price first: '), 'the banner explains, and names foils / ratio covers with no price');
  const need = dash.slice(dash.indexOf('function focNeedsEbayListing'), dash.indexOf('function focRatioQty'));
  assert.ok(need.includes('!v.noEbay') && need.includes('focListableQty(v)>0'));
  const listable = dash.slice(dash.indexOf('function focListableQty'), dash.indexOf('function focCartIsIn'));
  assert.ok(listable.includes('have-focKeepQty(v)'), 'KEEP comes off the eBay quantity');
  console.log('PRH cart import: upload opens the cover wall on the covers to list: passed'); }
