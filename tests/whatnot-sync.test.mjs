import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  whatnotCategoryId, whatnotDesired, syncWhatnotItem, runWhatnotListingSync,
  processWhatnotOrder, reconcileWhatnotOrders, whatnotFee, whatnotOrderTitleMatch, whatnotClient, WHATNOT_PROFILES,
  summarizeWhatnotShow, refreshWhatnotShow, whatnotShowOrders, refreshRecentWhatnotShows, whatnotAttributes,
} from '../scripts/whatnot-sync.mjs';

// Store, 2026-10-31: "Anything I checkbox will be put on whatnot and synced.
// Whenever we run a price update, the whatnot should update also." -- same
// price as the dashboard, Buy It Now any time, simple shipping profiles.

// Categories (Whatnot's product taxonomy ids).
assert.equal(whatnotCategoryId({ categorySlug: 'pokemon' }), '2');
assert.equal(whatnotCategoryId({ categorySlug: 'mtg' }), '9');
assert.equal(whatnotCategoryId({ categorySlug: 'comics', year: '2024' }), '244');
assert.equal(whatnotCategoryId({ categorySlug: 'comics', year: '1978' }), '243', 'vintage comics');
assert.equal(whatnotCategoryId({ categorySlug: 'sports-cards', sport: 'Baseball' }), '586');
assert.equal(whatnotCategoryId({ categorySlug: 'sports-cards', sport: 'Basketball' }), '593');
assert.equal(whatnotCategoryId({ categorySlug: 'sports-cards', sport: '' , name: 'Lacrosse star' }), '139');
assert.equal(whatnotCategoryId({ categorySlug: 'other' }), null);

// What Whatnot should show.
const row = (over = {}) => ({ id: '11111111-1111-4111-8111-111111111111', status: 'in_stock', updated_at: 't1', data: { name: 'Charizard', sellOnWhatnot: true, quantity: 3, ...over } });
const shape = r => ({ name: r.data.name, price: r.data.price ?? 12.5, categorySlug: r.data.slug || 'pokemon', photos: ['https://img.example/a.jpg', 'data:image/png;base64,xx'], set: 'Base Set', condition: 'NM', category: 'Pokemon' });
let w = whatnotDesired(row(), shape(row()));
assert.equal(w.qty, 3); assert.equal(w.price, 13, 'whole dollars on Whatnot, rounded up'); assert.equal(whatnotDesired(row({ price: 5 }), shape(row({ price: 5 }))).price, 5); assert.equal(w.categoryId, '2');
assert.deepEqual(w.media, [{ url: 'https://img.example/a.jpg' }], 'only real https photos');
assert.equal(whatnotDesired(row({ sellOnWhatnot: false }), shape(row())).qty, 0, 'unchecked: 0 on Whatnot');
assert.equal(whatnotDesired(row({ status: 'sold' }), shape(row())).qty, 0, 'sold: 0');
assert.equal(whatnotDesired({ ...row(), status: 'presale', data: { ...row().data, status: 'presale' } }, shape(row())).qty, 0, 'presales stay off');

// A fake Whatnot.
function fakeWhatnot() {
  const calls = [];
  const products = new Map();
  let n = 0;
  const api = async (method, path, body) => {
    calls.push({ method, path, body });
    if (method === 'POST' && path === '/products') { const id = 'p' + (++n); products.set(id, { variant: 'v' + n, qty: 0 }); return { ok: true, status: 201, data: { id, url: 'https://whatnot.example/' + id, dimension_profile: { id: '900' + n } } }; }
    let m = path.match(/^\/products\/(p\d+)\/variants\?/);
    if (method === 'GET' && m) return { ok: true, status: 200, data: { data: products.has(m[1]) ? [{ id: products.get(m[1]).variant }] : [], next_cursor: null } };
    m = path.match(/^\/products\/(p\d+)\/variants$/);
    if (method === 'PATCH' && m) return products.has(m[1]) ? { ok: true, status: 200, data: { variants: body.variants } } : { ok: false, status: 404, data: { title: 'Not found' } };
    if (method === 'POST' && path.startsWith('/merchandising/products/')) return { ok: true, status: 200, data: {} };
    if (method === 'POST' && path === '/inventory/set') {
      const it = body.items[0];
      const p = [...products.values()].find(x => x.variant === it.variant_id);
      if (!p) return { ok: true, status: 200, data: { results: [{ status: 'variant_not_found' }] } };
      p.qty = it.quantity;
      return { ok: true, status: 200, data: { results: [{ status: 'applied' }] } };
    }
    throw new Error('unexpected ' + method + ' ' + path);
  };
  return { api, calls, products };
}

// Created: product (external id = our id, category, simple shipping profile),
// Buy It Now any time, price and quantity.
let wn = fakeWhatnot();
const profiles = {};
const opts = { profileId: k => profiles[k] || '', saveProfileId: (k, id) => { profiles[k] = id; } };
let r = await syncWhatnotItem(wn.api, row(), shape(row()), null, opts);
assert.equal(r.action, 'created');
const create = wn.calls.find(c => c.path === '/products').body;
assert.equal(create.external_id, row().id);
assert.deepEqual(create.category, { id: '2' });
assert.deepEqual(create.dimension_profile, WHATNOT_PROFILES['v2-pwe'], 'a $13 single: the envelope profile is made the first time');
assert.equal(profiles['v2-pwe'], '9001', 'and reused after');
assert.deepEqual(wn.calls.find(c => c.path.startsWith('/merchandising')).body, { transaction_type: 'buy_it_now', reserve_for_live: false });
assert.deepEqual(wn.calls.find(c => c.method === 'PATCH').body.variants[0].price, { amount: '13.00', currency: 'USD' }, 'the single variant price (Whatnot 2026-11 migration)');
assert.equal(wn.calls.find(c => c.method === 'PATCH').body.variants[0].pricing, undefined, 'never the retired pricing field');
assert.equal(wn.products.get('p1').qty, 3);
let link = r.link;
assert.equal(link.productId, 'p1'); assert.equal(link.qty, 3); assert.equal(link.price, 13);

// Published only after the price and quantity are set (Whatnot publishes a
// product once it has both); a draft is published on a later run.
{
  const order = wn.calls.map(c => c.method + ' ' + c.path.split('?')[0]);
  assert.ok(order.indexOf('POST /merchandising/products/p1') > order.indexOf('POST /inventory/set'), 'publish after inventory: ' + order.join(', '));
  assert.ok(order.indexOf('POST /merchandising/products/p1') > order.indexOf('PATCH /products/p1/variants'), 'publish after price');
  assert.equal(link.published, true);
  const w2 = fakeWhatnot();
  let refuse = true;
  const api2 = async (m, path, body) => (m === 'POST' && path.startsWith('/merchandising') && refuse) ? { ok: false, status: 422, data: { title: 'Cannot publish', detail: 'missing image' } } : w2.api(m, path, body);
  let r2 = await syncWhatnotItem(api2, row(), shape(row()), null, opts);
  assert.equal(r2.link.published, undefined);
  assert.match(r2.link.note, /^Draft on Whatnot \(not in your shop yet\): Cannot publish: missing image/);
  refuse = false;
  r2 = await syncWhatnotItem(api2, row(), shape(row()), r2.link, opts);
  assert.equal(r2.link.published, true, 'the draft goes out on the next run'); assert.equal(r2.link.note, undefined);
}

// Nothing changed: no calls.
wn.calls.length = 0;
r = await syncWhatnotItem(wn.api, row(), shape(row()), link, opts);
assert.equal(r.action, 'none'); assert.equal(wn.calls.length, 0);

// A price update: only the price goes.
wn.calls.length = 0;
r = await syncWhatnotItem(wn.api, row({ price: 14 }), shape(row({ price: 14 })), link, opts);
assert.equal(r.action, 'updated');
assert.deepEqual(wn.calls.map(c => c.method + ' ' + c.path), ['PATCH /products/p1/variants']);
link = r.link;

// Sold one in the store: quantity follows.
r = await syncWhatnotItem(wn.api, row({ price: 14, quantity: 2 }), shape(row({ price: 14 })), link, opts);
assert.equal(wn.products.get('p1').qty, 2); link = r.link;

// Unchecked: 0 on Whatnot, the link kept.
r = await syncWhatnotItem(wn.api, row({ sellOnWhatnot: false, price: 14 }), shape(row({ price: 14 })), link, opts);
assert.equal(wn.products.get('p1').qty, 0); assert.equal(r.link.qty, 0); link = r.link;

// Deleted on Whatnot: link dropped and made again next time.
wn.products.delete('p1');
r = await syncWhatnotItem(wn.api, row({ price: 15 }), shape(row({ price: 15 })), link, opts);
assert.equal(r.link, null); assert.equal(r.retry, true);

// A problem with the item is kept to show, not retried every run.
r = await syncWhatnotItem(wn.api, row({ slug: 'other' }), { ...shape(row()), categorySlug: 'other', category: 'Misc' }, null, opts);
assert.match(r.link.error, /No Whatnot category/); assert.equal(r.retry, false);
// Never created and not wanted: nothing.
wn.calls.length = 0;
r = await syncWhatnotItem(wn.api, row({ sellOnWhatnot: false }), shape(row()), null, opts);
assert.equal(r.link, null); assert.equal(wn.calls.length, 0);

// Whatnot's errors are readable.
const failing = async () => ({ ok: false, status: 422, data: { detail: [{ loc: ['body', 'title'], msg: 'String too long' }] } });
r = await syncWhatnotItem(failing, row(), shape(row()), null, opts);
assert.equal(r.link.error, 'title: String too long');

// The store run: only items edited since last time are looked at.
{
  wn = fakeWhatnot();
  const kv = new Map();
  const items = new Map([['a', { id: 'a', status: 'in_stock', updated_at: '1', data: { name: 'A', sellOnWhatnot: true, quantity: 1 } }], ['b', { id: 'b', status: 'in_stock', updated_at: '1', data: { name: 'B', sellOnWhatnot: true, quantity: 2 } }]]);
  const dbCalls = [];
  const deps = {
    api: wn.api, shape,
    kvGet: async k => kv.has(k) ? structuredClone(kv.get(k)) : null,
    kvPut: async (k, v) => { if (v == null) kv.delete(k); else kv.set(k, structuredClone(v)); },
    db: async path => {
      dbCalls.push(path);
      if (path.includes('select=id,updated_at')) { assert.match(path, /data->>sellOnWhatnot=eq\.true/); return { data: [...items.values()].filter(r => r.data.sellOnWhatnot).map(r => ({ id: r.id, updated_at: r.updated_at })) }; }
      const ids = decodeURIComponent(path.match(/id=in\.\(([^)]*)\)/)[1]).split(',');
      return { data: ids.map(id => items.get(id)).filter(Boolean) };
    },
  };
  let out = await runWhatnotListingSync('S', deps);
  assert.equal(out.created, 2);
  assert.equal(wn.calls.filter(c => c.path === '/products').length, 2);
  // Quiet run: one small query, nothing sent.
  wn.calls.length = 0; dbCalls.length = 0;
  out = await runWhatnotListingSync('S', deps);
  assert.equal(out.checked, 0); assert.equal(wn.calls.length, 0); assert.equal(dbCalls.length, 1);
  // Item B unchecked (it drops out of the checked list): goes to 0.
  items.get('b').data.sellOnWhatnot = false; items.get('b').updated_at = '2';
  out = await runWhatnotListingSync('S', deps);
  assert.equal(out.checked, 1);
  assert.equal(wn.products.get('p2').qty, 0, 'unchecked item set to 0 on Whatnot');
  wn.calls.length = 0;
  out = await runWhatnotListingSync('S', deps);
  assert.equal(wn.calls.length, 0, 'and then left alone');
  // Item A deleted from the store: 0 too.
  items.delete('a');
  out = await runWhatnotListingSync('S', deps);
  assert.equal(wn.products.get('p1').qty, 0);
  // The links live in KV, never in the item's data.
  assert.ok(kv.get('whatnot-link:S:b').productId === 'p2');
}

// The store run picks a draft up again even though the item didn't change.
{
  const w3 = fakeWhatnot();
  let refuse = true;
  const api3 = async (m, path, body) => (m === 'POST' && path.startsWith('/merchandising') && refuse) ? { ok: false, status: 422, data: { detail: 'missing image' } } : w3.api(m, path, body);
  const kv = new Map();
  const item = { id: 'z', status: 'in_stock', updated_at: '1', data: { name: 'Z', sellOnWhatnot: true, quantity: 1 } };
  const deps = { api: api3, shape, kvGet: async k => kv.has(k) ? structuredClone(kv.get(k)) : null, kvPut: async (k, v) => { if (v == null) kv.delete(k); else kv.set(k, structuredClone(v)); },
    db: async path => path.includes('select=id,updated_at') ? { data: [{ id: 'z', updated_at: '1' }] } : { data: [item] } };
  await runWhatnotListingSync('S', deps);
  assert.equal(kv.get('whatnot-linked:S').z, 'draft');
  refuse = false;
  const out = await runWhatnotListingSync('S', deps);
  assert.equal(out.checked, 1, 'rechecked without an edit');
  assert.equal(kv.get('whatnot-link:S:z').published, true);
  assert.equal(kv.get('whatnot-linked:S').z, 'ok');
  assert.equal((await runWhatnotListingSync('S', deps)).checked, 0, 'and left alone once published');
  // A link from before publishing was checked (marked 1) is checked once.
  kv.set('whatnot-linked:S', { z: 1 });
  assert.equal((await runWhatnotListingSync('S', deps)).checked, 1);
}

// Item details (Whatnot's search filters), only allowed values.
{
  const v = (attrs, id) => attrs.find(a => a.id === String(id))?.value;
  let a = whatnotAttributes({ name: 'Charizard ex', set: 'Obsidian Flames', cardNumber: '223', condition: 'NM', language: 'English' }, {}, '2');
  assert.equal(v(a, 84), 'Near Mint'); assert.equal(v(a, 936), 'Obsidian Flames'); assert.equal(v(a, 893), 'Card'); assert.equal(v(a, 197), '223'); assert.equal(v(a, 937), 'English');
  a = whatnotAttributes({ name: 'Surging Sparks Elite Trainer Box', isSealed: true }, {}, '2');
  assert.equal(v(a, 84), 'New'); assert.equal(v(a, 893), 'Elite Trainer Box'); assert.equal(v(a, 197), undefined);
  a = whatnotAttributes({ name: 'Pikachu', gradingCompany: 'PSA', grade: '10' }, { cert_number: '12345' }, '2');
  assert.equal(v(a, 84), 'Graded'); assert.equal(v(a, 193), 'PSA'); assert.equal(v(a, 194), '10'); assert.equal(v(a, 195), '12345');
  a = whatnotAttributes({ player: 'Cal Raleigh', brand: 'Topps', variant: 'Refractor', year: '2023', cardNumber: '192', condition: 'NM' }, { is_rookie: true }, '586');
  assert.equal(v(a, 11264), 'Raw - Near Mint or Better'); assert.equal(v(a, 198), 'Cal Raleigh'); assert.equal(v(a, 199), 'Refractor'); assert.equal(v(a, 10665), 'Yes'); assert.equal(v(a, 10663), 'No');
  a = whatnotAttributes({ condition: 'NM', comic: { publisher: 'DC Comics', seriesName: 'Absolute Batman', number: '25', coverDate: '2026-11-01', coverArtists: [{ name: 'Clay Mann' }] }, gradingCompany: 'CGC', grade: '9.8' }, {}, '244');
  assert.equal(v(a, 13483), 'Graded'); assert.equal(v(a, 141), 'DC Comics'); assert.equal(v(a, 137), 'Absolute Batman'); assert.equal(v(a, 138), '25'); assert.equal(v(a, 136), '2026'); assert.equal(v(a, 139), 'Clay Mann');
  assert.equal(v(a, 144), 'Certified Guaranty Company (CGC)'); assert.equal(v(a, 145), '9.8');
  a = whatnotAttributes({ condition: 'Weird' }, {}, '9');
  assert.equal(v(a, 84), 'Near Mint', 'an unknown condition is never left blank (Whatnot would show "Graded")');
  // 2026-11-11: comics with no condition showed "Graded" on Whatnot.
  for (const condition of ['', '05cbd3bb538b65343a8f40c0fbe31282', 'Graded']) {
    a = whatnotAttributes({ condition, comic: { publisher: 'Marvel', seriesName: 'X-Men', number: '1' } }, {}, '244');
    assert.equal(v(a, 13483), 'Near Mint', 'ungraded comic: ' + condition); assert.equal(v(a, 389), undefined);
  }
  assert.equal(v(whatnotAttributes({ condition: 'VF' }, {}, '244'), 13483), 'Very Fine');
  assert.equal(v(whatnotAttributes({ name: 'Pikachu' }, {}, '2'), 84), 'Near Mint');
}
// Title, description, details and photos edited here go to the same listing.
{
  const w = fakeWhatnot();
  const patches = [];
  const api = async (m, path, body) => { if (m === 'PATCH' && /^\/products\/p\d+$/.test(path)) { patches.push(body); return { ok: true, status: 200, data: {} }; } return w.api(m, path, body); };
  let r = await syncWhatnotItem(api, row(), shape(row()), null, opts);
  assert.ok(r.link.contentKey && r.link.mediaKey);
  assert.ok(w.calls.find(c => c.path === '/products').body.attributes.length > 0, 'details sent when listing');
  r = await syncWhatnotItem(api, row(), shape(row()), r.link, opts);
  assert.equal(patches.length, 0, 'nothing changed: nothing sent');
  r = await syncWhatnotItem(api, row({ name: 'Charizard (Base Set)' }), shape(row({ name: 'Charizard (Base Set)' })), r.link, opts);
  assert.equal(patches.length, 1); assert.equal(patches[0].title, 'Charizard (Base Set)');
  assert.equal(patches[0].media, undefined, 'photos not re-sent when they did not change');
  assert.equal(r.link.productId, 'p1', 'same listing');
  const newPhoto = it => ({ ...shape(it), photos: ['https://img.example/b.jpg'] });
  r = await syncWhatnotItem(api, row({ name: 'Charizard (Base Set)' }), newPhoto(row({ name: 'Charizard (Base Set)' })), r.link, opts);
  assert.deepEqual(patches[1].media, [{ url: 'https://img.example/b.jpg' }]);
  // Details Whatnot turns down: the rest still goes.
  let tries = 0;
  const picky = async (m, path, body) => { if (m === 'PATCH' && /^\/products\/p\d+$/.test(path)) { tries++; return body.attributes ? { ok: false, status: 422, data: { detail: [{ loc: ['body', 'attributes'], msg: 'bad' }] } } : { ok: true, status: 200, data: {} }; } return w.api(m, path, body); };
  r = await syncWhatnotItem(picky, row({ name: 'New name' }), shape(row({ name: 'New name' })), r.link, opts);
  // All details, then just the condition (Whatnot needs it to publish), then none.
  assert.equal(tries, 3); assert.equal(r.link.detailsNote, 'Item details not accepted by Whatnot'); assert.equal(r.link.error, undefined);
}

// Orders: each item recorded once, through record-external-sale.
{
  const kv = new Map();
  const sales = [];
  const order = { id: 'ord1', status: 'pending_fulfillment', created_at: '2026-10-31T20:00:00Z' };
  const api = async (method, path) => {
    assert.equal(path, '/orders/ord1/items?limit=50');
    return { ok: true, status: 200, data: { data: [
      { id: 'oi1', quantity: 1, unit_price: { amount: '20.00', currency: 'USD' }, product_external_id: '11111111-1111-4111-8111-111111111111', purchased_item: { title: 'Charizard' } },
      { id: 'oi2', quantity: 2, unit_price: { amount: '5.00', currency: 'USD' }, product_external_id: null, purchased_item: { title: 'Mystery pack' } },
    ], next_cursor: null } };
  };
  let voids = 0;
  const deps = {
    storeId: 'S', api, feeSettings: {},
    kvGet: async k => kv.get(k) ?? null, kvPut: async (k, v) => { kv.set(k, v); },
    recordSale: async body => { sales.push(body); return { ok: true, status: 200, data: { ok: true } }; },
    voidOrder: async () => { voids++; return 1; },
  };
  let res = await processWhatnotOrder(order, deps);
  assert.equal(sales.length, 2);
  assert.deepEqual(sales[0], { itemId: '11111111-1111-4111-8111-111111111111', title: 'Charizard', channel: 'Whatnot', salePrice: 20, quantitySold: 1, soldAt: '2026-10-31T20:00:00Z', feeAmount: whatnotFee(20, {}), externalRef: 'whatnot-api:ord1:oi1' });
  assert.equal(sales[1].itemId, '', 'a Whatnot-only listing is recorded by its title');
  assert.equal(sales[1].salePrice, 10);
  assert.equal(sales[1].feeAmount, whatnotFee(10, {}, { first: false }), 'the $0.30 is once per order');
  assert.equal(whatnotFee(20, {}), 2.48, '8% + 2.9% + $0.30');
  assert.equal(whatnotFee(20, { whatnotFeePct: 10, whatnotFeeFlat: 0 }), 2, "the store's own rate wins");
  res = await processWhatnotOrder(order, deps);
  assert.equal(res.skipped, 'already recorded'); assert.equal(sales.length, 2);
  // Cancelled: voided once.
  await processWhatnotOrder({ ...order, status: 'cancelled' }, deps);
  await processWhatnotOrder({ ...order, status: 'cancelled' }, deps);
  assert.equal(voids, 1);
  // Already sold here: the money is still recorded, unlinked.
  kv.clear(); sales.length = 0;
  deps.recordSale = async body => { sales.push(body); return body.itemId ? { ok: false, status: 409, data: { error: 'That item is already marked sold' } } : { ok: true, status: 200, data: { ok: true, unlinked: true } }; };
  res = await processWhatnotOrder(order, deps);
  assert.deepEqual(sales.map(s => s.itemId), ['11111111-1111-4111-8111-111111111111', '', '']);
  // A failure is not marked done, so the next run retries.
  kv.clear();
  deps.recordSale = async () => ({ ok: false, status: 500, data: { error: 'Supabase 522' } });
  await assert.rejects(() => processWhatnotOrder(order, deps), /Supabase 522/);
  assert.equal(kv.get('whatnot-order:S:ord1'), undefined);
  // Reconcile goes through recent orders.
  kv.clear(); sales.length = 0;
  deps.recordSale = async body => { sales.push(body); return { ok: true, status: 200, data: { ok: true } }; };
  deps.api = async (m, path) => path.startsWith('/orders?') ? { ok: true, status: 200, data: { data: [order], next_cursor: null } } : api(m, path);
  const rec = await reconcileWhatnotOrders(deps);
  assert.equal(rec[0].recorded.length, 2);
}

// A giveaway still uses up the item (recorded at $0); a Whatnot-only giveaway has nothing to record.
{
  const kv = new Map(), sales = [];
  const deps = {
    storeId: 'S', feeSettings: {}, kvGet: async k => kv.get(k) ?? null, kvPut: async (k, v) => { kv.set(k, v); },
    api: async () => ({ ok: true, status: 200, data: { data: [
      { id: 'g1', quantity: 1, unit_price: { amount: '0.00' }, product_external_id: '22222222-2222-4222-8222-222222222222', purchased_item: { title: 'Pack giveaway' } },
      { id: 'g2', quantity: 1, unit_price: { amount: '0.00' }, product_external_id: null, purchased_item: { title: 'Sticker' } },
    ], next_cursor: null } }),
    recordSale: async body => { sales.push(body); return { ok: true, status: 200, data: { ok: true } }; },
    voidOrder: async () => 0,
  };
  const res = await processWhatnotOrder({ id: 'ordG', status: 'completed', transaction_type: 'giveaway' }, deps);
  assert.equal(sales.length, 1);
  assert.equal(sales[0].giveaway, true); assert.equal(sales[0].salePrice, 0); assert.equal(sales[0].feeAmount, 0);
  assert.equal(res.recorded[1].skipped, 'not ours');
}

// Shows: worked out from Whatnot's own orders and analytics, no import.
{
  const order = (id, sub, { buyer = 'amy', ...extra } = {}) => ({ id, status: 'completed', show_id: 'show1', created_at: '2026-10-31T23:00:00Z', amounts: { subtotal: { amount: String(sub) } }, buyer: { username: buyer }, ...extra });
  const orders = [order('o1', 20), order('o2', 10, { buyer: 'bob' }), order('o3', 0, { transaction_type: 'giveaway' }), order('o4', 50, { status: 'cancelled' })];
  const costs = { o1: 5, o2: 4, o3: 2 };
  let sum = summarizeWhatnotShow({ orders, analytics: { calculation_status: 'PENDING' }, costs });
  assert.equal(sum.final, false);
  assert.equal(sum.gross, 30); assert.equal(sum.sold, 2); assert.equal(sum.giveaways, 1); assert.equal(sum.cancelled, 1);
  assert.equal(sum.fees, whatnotFee(20, {}) + whatnotFee(10, {}), 'estimated until Whatnot has the numbers');
  assert.equal(sum.cogs, 9); assert.equal(sum.giveawayCost, 2);
  assert.equal(sum.net, Math.round((30 - sum.fees - 9 - 2) * 100) / 100);
  assert.deepEqual(sum.buyers.map(b => b.buyer), ['amy', 'bob']);
  sum = summarizeWhatnotShow({ orders, analytics: { calculation_status: 'GENERATED', sales: { amount: '30.00' }, estimated_earnings: { amount: '25.50' }, max_concurrent_viewers: 41, buyers_count: 2 }, costs });
  assert.equal(sum.final, true); assert.equal(sum.fees, 4.5, "Whatnot's real fees: gross minus earnings"); assert.equal(sum.earnings, 25.5);
  assert.equal(sum.net, 25.5 - 9 - 2); assert.equal(sum.peakViewers, 41);
  assert.equal(summarizeWhatnotShow({ orders: [order('o9', 10)], costs: {} }).missingCost, 1, 'an order with nothing recorded yet is flagged');

  // Orders paging stops once past the show's start.
  let pages = 0;
  const pagedApi = async (m, path) => { pages++; return { ok: true, status: 200, data: pages === 1 ? { data: [order('a', 1), { ...order('b', 1), show_id: 'other' }], next_cursor: 'c2' } : { data: [{ ...order('c', 1), created_at: '2026-10-01T00:00:00Z' }], next_cursor: 'c3' } }; };
  const got = await whatnotShowOrders(pagedApi, 'show1', '2026-10-30T00:00:00Z');
  assert.deepEqual(got.map(o => o.id), ['a', 'c']); assert.equal(pages, 2);

  // refresh: saved with its Whatnot id; final once analytics are generated.
  const kv = new Map(), saved = [];
  let analyticsStatus = 'PENDING';
  const api = async (m, path) => {
    if (path === '/shows/show1') return { ok: true, status: 200, data: { id: 'show1', title: 'Friday Rips', status: 'ended', scheduled_start_at: '2026-10-31T22:00:00.000Z', ended_at: '2026-11-01T01:00:00.000Z' } };
    if (path === '/analytics/shows/show1') return { ok: true, status: 200, data: analyticsStatus === 'GENERATED' ? { calculation_status: 'GENERATED', start_time: '2026-10-31T22:05:00.000Z', sales: { amount: '30.00' }, estimated_earnings: { amount: '25.50' } } : { calculation_status: analyticsStatus } };
    if (path.startsWith('/orders?')) return { ok: true, status: 200, data: { data: orders, next_cursor: null } };
    throw new Error(path);
  };
  const deps = { storeId: 'S', api, feeSettings: {}, kvGet: async k => kv.get(k) ?? null, kvPut: async (k, v) => { kv.set(k, v); }, costsForOrders: async ids => { assert.deepEqual(ids, ['o1', 'o2', 'o3', 'o4']); return costs; }, upsertShow: async row => { saved.push(row); } };
  await refreshWhatnotShow('show1', deps);
  assert.equal(saved[0].whatnot_show_id, 'show1'); assert.equal(saved[0].status, 'ended'); assert.equal(saved[0].title, 'Friday Rips');
  assert.equal(saved[0].report_summary.final, false);
  analyticsStatus = 'GENERATED';
  await refreshWhatnotShow('show1', deps);
  assert.equal(saved[1].report_summary.final, true); assert.equal(saved[1].started_at, '2026-10-31T22:05:00.000Z');
  await refreshWhatnotShow('show1', deps);
  assert.equal(saved[2].report_summary, undefined, 'once final, the numbers are left alone');
  // A scheduled show is kept as planning, no numbers yet.
  saved.length = 0;
  await refreshWhatnotShow({ id: 'show2', title: 'Next week', status: 'scheduled' }, deps);
  assert.deepEqual(saved[0], { whatnot_show_id: 'show2', platform: 'whatnot', title: 'Next week', status: 'planning', started_at: null, ended_at: null });
  assert.equal((await refreshWhatnotShow({ id: 'show3', status: 'cancelled' }, deps)).skipped, 'cancelled');
}

// A kept show that should have started is asked about directly, even when
// Whatnot's show list doesn't include it.
{
  const asked = [];
  const deps = { storeId: 'S', feeSettings: {}, kvGet: async () => null, kvPut: async () => {}, costsForOrders: async () => ({}), upsertShow: async () => {},
    openShowIds: async () => ['listed', 'old-one'],
    api: async (m, path) => {
      asked.push(path);
      if (path.startsWith('/shows?')) return { ok: true, status: 200, data: { data: [{ id: 'listed', title: 'L', status: 'scheduled' }] } };
      if (path === '/shows/old-one') return { ok: true, status: 200, data: { id: 'old-one', title: 'Today', status: 'ended', ended_at: '2026-10-31T20:00:00.000Z', created_at: '2026-10-31T18:00:00.000Z' } };
      if (path.startsWith('/analytics/')) return { ok: true, status: 200, data: { calculation_status: 'PENDING' } };
      if (path.startsWith('/orders?')) return { ok: true, status: 200, data: { data: [], next_cursor: null } };
      throw new Error(path);
    } };
  const res = await refreshRecentWhatnotShows(deps);
  assert.ok(asked.includes('/shows/old-one'), 'the kept show is looked up directly');
  assert.equal(asked.filter(p => p === '/shows/listed').length, 0, 'one already in the list is not asked twice');
  assert.equal(res.find(r => r.showId === 'old-one').status, 'ended');
  assert.match(fs.readFileSync('cloudflare-worker-full.js', 'utf8'), /openShowIds: async \(\) => \{/);
}

// The client: Bearer token, retries a 429.
{
  const seen = [];
  let first = true;
  const client = whatnotClient({ WHATNOT_API_KEY: ' wn_pat_tk_abc\n' }, { wait: async () => {}, fetchImpl: async (url, init) => {
    seen.push([url, init.headers.Authorization]);
    if (first) { first = false; return new Response('{}', { status: 429, headers: { 'retry-after': '1' } }); }
    return new Response(JSON.stringify({ id: 'u' }), { status: 200 });
  } });
  const res = await client('GET', '/users/me');
  assert.equal(res.ok, true); assert.equal(seen.length, 2);
  assert.deepEqual(seen[1], ['https://api.whatnot.com/seller-api/rest/v2/users/me', 'Bearer wn_pat_tk_abc']);
}

// Wiring.
const worker = fs.readFileSync('cloudflare-worker-full.js', 'utf8');
assert.match(worker, /const WHATNOT_SYNC_CRON = '\*\/10 \* \* \* \*';/);
assert.match(worker, /if \(event\?\.cron === WHATNOT_SYNC_CRON\) \{[\s\S]{0,300}await Promise\.allSettled\(\[runScheduledWhatnotSync\(env, ctx\), runWhatnotShowEventsSync\(env\), sixHourRun \? null : runScheduledEbayNewSales\(env\), runFocEbayMatchOnce\(env, ctx\), runScheduledWebOrderNotify\(env\), runWhatnotDuplicateCleanup\(env, ctx\)\]\);/);
assert.match(fs.readFileSync('wrangler.deploy.jsonc', 'utf8'), /"\*\/10 \* \* \* \*"/, 'the 10-minute trigger is deployed');
assert.match(worker, /handleWhatnotWebhook\(request, env, \{ json, onEvent: record => ctx\?\.waitUntil\?\.\(handleWhatnotEventRecord\(env, ctx, record\)\), background: /);
assert.match(worker, /focInternalPost\(env, ctx, storeId, '\/inventory\/record-external-sale', body\)/);
assert.equal((worker.match(/confirmed_by: auth\.user\.id \|\| null, confirmed_at: soldAt/g) || []).length, 2, 'internal callers have no user id; the payment row takes null');
assert.match(worker, /url\.pathname === '\/whatnot\/sync' && request\.method === 'POST'[\s\S]{0,200}\['owner','admin','manager'\]/);
const app = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
assert.match(app, /\['sellOnWhatnot', false, 'bool'\],/);
assert.equal((app.match(/\.\.\.whatnotModePatchFor\(document\.getElementById\('edit-whatnot-mode'\)\?\.value, /g) || []).length, 2, 'both edit screens save the Whatnot mode (a blank is kept Off)');
assert.match(app, /if\(nextData\.sellOnWhatnot === true \|\| item\.sellOnWhatnot === true\) queueWhatnotSync\(\);/);
assert.match(fs.readFileSync('dashboard.html', 'utf8'), /<select id="edit-whatnot-mode"[^>]*><option value="off">Off<\/option><option value="bin">Buy It Now<\/option><option value="auction">Auction \(show only\)<\/option><\/select>/);
assert.doesNotMatch(app, /\['whatnotProductId'/, 'Whatnot ids are never saved from the dashboard copy');
// The show-report import skips sales already recorded from Whatnot's notifications.
const bridge = fs.readFileSync('scripts/whatnot-bridge.js', 'utf8');
assert.match(bridge, /\.or\('reference\.like\.whatnot-live:%,reference\.like\.whatnot-api:%'\)/);
assert.match(bridge, /reason = liveHit\.auto \? 'Already recorded from Whatnot automatically'/);
assert.match(worker, /reference=like\.\$\{encodeURIComponent\('whatnot-api:' \+ orderId \+ ':'\)\}\*/, 'a cancellation voids only that order\'s automatic sales');
assert.match(worker, /whatnot_shows\?on_conflict=store_id,whatnot_show_id/);
assert.match(worker, /const showId = type\.startsWith\('shows\.'\) \? \(data\.show_id \|\| data\.id\) : '';/);
assert.match(fs.readFileSync('supabase-migrations/2026-10-31-whatnot-show-id.sql', 'utf8'), /create unique index if not exists whatnot_shows_store_whatnot_id on public\.whatnot_shows\(store_id, whatnot_show_id\)/);
// Bulk SELL ON WHATNOT / STOP ON WHATNOT from the inventory bulk bar.
{
  const dash = fs.readFileSync('dashboard.html', 'utf8') + fs.readFileSync('scripts/dashboard-app.js', 'utf8'); // the app script moved out of the page
  // WHATNOT MODE buttons (2026-11-05); setSellOnWhatnotSelected stays for older callers.
  assert.match(dash, /onclick="setWhatnotModeSelected\('bin'\)"[^>]*>BUY IT NOW</);
  assert.match(dash, /onclick="setWhatnotModeSelected\('auction'\)"[^>]*>AUCTION</);
  assert.match(dash, /onclick="setWhatnotModeSelected\('off'\)"[^>]*>OFF</);
  assert.match(dash, /onclick="addSelectedToWhatnotShowPicker\('bin'\)"[^>]*>ADD TO SHOW AS BUY IT NOW</);
  const src = dash.match(/async function setSellOnWhatnotSelected\(on\)\{[\s\S]*?\n\}\n/)[0];
  const run = (items, selected, answer = true) => {
    const saved = [], toasts = []; let syncs = 0;
    const fn = new Function('all', 'inventoryBulkSelectedIds', 'updateBuiltInInventoryItem', 'confirm', 'toast_dash', 'queueWhatnotSync', 'renderAll',
      `let _whatnotItemsCache = 1; ${src}; return setSellOnWhatnotSelected;`)(items, new Set(selected), async (item, u) => { saved.push([item.id, u.sellOnWhatnot]); item.sellOnWhatnot = u.sellOnWhatnot; }, () => answer, t => toasts.push(t), () => { syncs++; }, () => {});
    return { fn, saved, toasts, get syncs() { return syncs; } };
  };
  const items = [{ id: 'a', source: 'built_in' }, { id: 'b', source: 'built_in', sellOnWhatnot: true }, { id: 'c', source: 'webflow' }, { id: 'd', source: 'built_in' }];
  let r = run(items, ['a', 'b', 'c']);
  await r.fn(true);
  assert.deepEqual(r.saved, [['a', true]], 'only selected dashboard items not already on Whatnot');
  assert.equal(r.syncs, 1, 'one sync after the saves');
  r = run(items, ['a', 'b']);
  await r.fn(false);
  assert.deepEqual(r.saved, [['a', false], ['b', false]]);
  r = run([{ id: 'x', source: 'built_in' }], ['x'], false);
  await r.fn(true);
  assert.equal(r.saved.length, 0, 'cancel changes nothing');
  assert.match(fs.readFileSync('scripts/dashboard-app.js', 'utf8'), /\$\{whatnotModeChipHtml\(i\)\}/, 'the list shows each item\'s Whatnot mode');
  assert.match(worker, /runWhatnotSyncForStore\(env, ctx, whatnotStoreId\(env\), \{ limit: 100 \}\)/, 'the 10-minute run takes up to 100');
  assert.match(worker, /job: 'whatnot-sync', store_id: storeId/, 'Whatnot runs are kept where they can be checked');
}
console.log('whatnot sync checks passed');
// 2026-11-12: "yes" -- every auction starts at break-even or more once we know the cost (chests and hooks too).
{
  const { breakEvenStart, auctionStartPrice } = await import('../scripts/whatnot-sync.mjs');
  const be = breakEvenStart({ cost: 3.99 });
  assert.ok(be >= 5, 'a $3.99 book can\'t start at $4: ' + be);
  assert.equal(breakEvenStart({}), 0, 'no cost known: the rule stands');
  assert.equal(Math.max(auctionStartPrice({ amount: 1 }), breakEvenStart({ costBasis: 10 })), 12);
  const src = (await import('node:fs')).readFileSync(new URL('../scripts/whatnot-sync.mjs', import.meta.url), 'utf8');
  assert.match(src, /if \(start != null && !\(rule === auction && auction\?\.exact === true\)\) start = Math\.max\(start, breakEvenStart\(row\.data, deps\.whatnotFee\)\);/, 'never a losing start, unless a bid was typed for the batch (AUCTION AT $X)');
  console.log('whatnot-sync: break-even floor on auction starts passed');
}

// Store, 2026-12-26: a slab listed straight on Whatnot sold there (Nov 11) with
// none of our ids on the order, so it stayed in stock and sold again (Dec 25).
// A line with no id of ours now finds the in-stock item by its title -- only
// when it's clear-cut.
{
  const slab = { id: '7d86e4f1-312a-4cc1-9108-d7ce926ec319', name: 'Felnin Celesten #SHA-FC', qty: '1' };
  const yellow = { id: '218d07b4-2990-47db-9956-0f99d835ad65', name: 'Felnin Celesten [Yellow] #BDC-178 /75', qty: '1' };
  const nov = "Felnin Celesten #SHA-FC - Baseball Cards 2023 Bowman's Best Shellacked Autographs - #SHA-FC - Shellacked Autograph";
  assert.equal(whatnotOrderTitleMatch(nov, [yellow, slab])?.id, slab.id, 'the real November order finds the slab');
  assert.equal(whatnotOrderTitleMatch('Felnin Celesten #BDC-178 Yellow Refractor /75', [yellow, slab]), null, 'not the slab, and the yellow name has words the title lacks');
  assert.equal(whatnotOrderTitleMatch(nov, [{ ...slab, qty: '0' }]), null, 'out of stock: no match');
  assert.equal(whatnotOrderTitleMatch('Felnin Celesten #SHA-JJ Shellacked Autograph', [slab]), null, 'another card number');
  // Comics: the issue number has to agree, and a title for another cover is not this copy.
  const bat1 = { id: '11111111-1111-4111-8111-111111111111', name: 'Absolute Batman #1', qty: 2 };
  const bat1b = { id: '22222222-2222-4222-8222-222222222222', name: 'Absolute Batman #1 Cover B', qty: 1 };
  assert.equal(whatnotOrderTitleMatch('Absolute Batman #1 DC Comics 2024', [bat1, bat1b])?.id, bat1.id);
  assert.equal(whatnotOrderTitleMatch('Absolute Batman #1 Cover B', [bat1, bat1b])?.id, bat1b.id, 'the most specific item wins');
  assert.equal(whatnotOrderTitleMatch('Absolute Batman #1 Cover C Virgin', [bat1, bat1b]), null, 'another cover: no match, not the plain copy');
  assert.equal(whatnotOrderTitleMatch('Absolute Batman #12', [bat1]), null, '#1 is not #12');
  assert.equal(whatnotOrderTitleMatch('Absolute Batman #1 2nd printing', [bat1]), null);
  assert.equal(whatnotOrderTitleMatch('Absolute Batman #1', [bat1, { ...bat1, id: '33333333-3333-4333-8333-333333333333' }]), null, 'two items alike: no guess');
  assert.equal(whatnotOrderTitleMatch('Charizard Pokemon', [{ id: bat1.id, name: 'Charizard', qty: 1 }]), null, 'a name with no number is too loose');
  assert.equal(whatnotOrderTitleMatch('Mystery pack', [slab, bat1]), null);
  // Seen in the store's own past orders: a 3-book connecting set is not one copy of #1.
  const crain = { id: bat1.id, name: 'MIDNIGHT X-MEN #1 COVER F CLAYTON CRAIN 3-PART CONNECTING VARIANT', qty: 1 };
  assert.equal(whatnotOrderTitleMatch('MIDNIGHT X-MEN #1,  SPIDER-MAN #1, FANTASTIC FOUR #1 COVER F CLAYTON CRAIN 3-PART CONNECTING VARIANT (3-issue set)', [crain]), null);
  assert.equal(whatnotOrderTitleMatch('Absolute Batman #1 lot', [bat1]), null);

  // Through the order: the matched line takes the item out of stock (its own cost); others stay as before.
  const sales = [];
  const deps = {
    storeId: 'S', feeSettings: {}, kvGet: async () => null, kvPut: async () => {},
    api: async () => ({ ok: true, status: 200, data: { data: [
      { id: 'oi1', quantity: 1, unit_price: { amount: '44.00' }, product_external_id: null, purchased_item: { title: nov } },
      { id: 'oi2', quantity: 1, unit_price: { amount: '44.00' }, product_external_id: null, purchased_item: { title: nov } },
      { id: 'oi3', quantity: 1, unit_price: { amount: '5.00' }, product_external_id: null, purchased_item: { title: 'Mystery pack' } },
    ], next_cursor: null } }),
    whatnotItems: async () => [yellow, { ...slab }],
    recordSale: async body => { sales.push(body); return { ok: true, status: 200, data: { ok: true } }; },
    voidOrder: async () => 0,
  };
  const res = await processWhatnotOrder({ id: '1534282132', status: 'completed', created_at: '2026-11-11T21:24:55Z' }, deps);
  assert.equal(sales[0].itemId, slab.id); assert.equal(sales[0].cost, undefined, "the item's own cost counts");
  assert.equal(res.recorded[0].matchedByTitle, true);
  assert.equal(sales[1].itemId, '', 'one copy: a second line of the same order is not matched to it too');
  assert.equal(sales[2].itemId, '');
  // Without the lookup (or if it fails) orders record exactly as before.
  sales.length = 0; deps.whatnotItems = async () => { throw new Error('db down'); };
  await processWhatnotOrder({ id: 'x2', status: 'completed' }, deps);
  assert.deepEqual(sales.map(s => s.itemId), ['', '', '']);
  const worker = fs.readFileSync(new URL('../cloudflare-worker-full.js', import.meta.url), 'utf8');
  assert.match(worker, /whatnotItems: async \(\) => .*status=eq\.in_stock&data->>sellOnWhatnot=eq\.true/, 'only in-stock items set to sell on Whatnot');
  console.log('whatnot-sync: orders from Whatnot-made listings find the item by title passed');
}
