import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { consignorLookupAllowed, consignorFields, consignorForced, consignorPayout, consignorPrice, handleConsignorPortal, shapeConsignorItem } from '../scripts/consignor-portal.mjs';
import { lookupNeedsLogin } from '../scripts/lookup-auth.mjs';

// Store ask (2026-12-29): Sean Van Overbeke gets a login that sees only the
// Add Comics screen and his own books; each book is his consignment, $3 to
// him, then 50/50 after fees. He must not see any of the store's information.

// Only the comic lookups the Add Comics screen uses.
for (const p of ['/pricing/pricecharting/comic-sweep', '/pricing/pricecharting/comics/by-upc', '/pricing/pricecharting/resolve-url', '/pricing/pricecharting/product/12345', '/identify/comic']) assert.ok(consignorLookupAllowed(p), p);
for (const p of ['/pricing/pricecharting/csv', '/pricing/pricecharting/product/1/../csv', '/pricing/sportscardspro/x', '/pricing/tcg', '/comps/sold', '/psa/cert/1', '/store/storefront-orders', '/inventory/record-external-sale', '/database/table']) assert.ok(!consignorLookupAllowed(p), p);
assert.ok(lookupNeedsLogin('/pricing/pricecharting/comic-sweep'), 'the lookups still need a login');

// What he may set, and what is always forced.
{
  const f = consignorFields({ name:'Batman (1940) #1', qty:2, cost:0.01, ownershipType:'store', consignorName:'Someone Else', consignorUserId:'x', status:'sold', priceOverride:12, imageUrl:'javascript:alert(1)', thumbnail:'https://img.example/x.jpg', upc:'761941311250 00111', profit:99 });
  assert.equal(f.cost, undefined); assert.equal(f.ownershipType, undefined); assert.equal(f.consignorName, undefined); assert.equal(f.consignorUserId, undefined); assert.equal(f.status, undefined); assert.equal(f.profit, undefined);
  assert.equal(f.minPrice, 12, 'a typed price is his floor'); assert.equal(f.priceOverride, undefined);
  assert.equal(f.imageUrl, undefined, 'only https pictures'); assert.equal(f.thumbnail, 'https://img.example/x.jpg');
  assert.equal(f.upc, '76194131125000111'); assert.equal(f.qty, 2);
  const forced = consignorForced({ consignor_name:'Sean VanOverbeke', unit_cost:3 }, 'u-1');
  assert.deepEqual([forced.ownershipType, forced.consignorName, forced.inventoryOwner, forced.consignorUserId, forced.cost], ['consignor', 'Sean VanOverbeke', 'Sean VanOverbeke', 'u-1', 3]);
}
// Price: the PriceCharting guide, never under his floor.
assert.equal(consignorPrice({ market:8, minPrice:5 }), 8);
assert.equal(consignorPrice({ market:3, minPrice:5 }), 5);
// $20 sale, $3 fees: $17 left, $3 to him first, $14 split 7/7 -> he gets $10.
assert.deepEqual(consignorPayout({ salePrice:20, fee:3, ownerFirst:3, storeSplit:50 }), { fee:3, ownerFirst:3, storeCut:7, ownerPayout:10 });
assert.deepEqual(consignorPayout({ salePrice:2, fee:0, ownerFirst:3, storeSplit:50 }), { fee:0, ownerFirst:2, storeCut:0, ownerPayout:2 }, 'never more than the sale');
// Output never carries store-only fields.
assert.deepEqual(Object.keys(shapeConsignorItem({ id:'i', status:'in_stock', data:{ name:'A', profit:5, ebayListingId:'1', whatnotCost:2, market:4 } })).sort(), ['id', 'lifecycle', 'listPrice', 'market', 'name', 'price', 'status']);

// The handler, with a stubbed Supabase.
const SEAN = '11111111-1111-4111-8111-111111111111', STORE = '0f9dd4bc-42a7-487e-a972-2905d24513e9';
const calls = [];
const json = (d, s = 200) => new Response(JSON.stringify(d), { status:s, headers:{ 'Content-Type':'application/json' } });
globalThis.fetch = async (u, o) => { if (String(u).endsWith('/auth/v1/user')) { const t = new Headers(o.headers).get('Authorization'); return t === 'Bearer sean' || t === 'Bearer staff' ? json({ id:t === 'Bearer sean' ? SEAN : '22222222-2222-4222-8222-222222222222', email:'x' }) : json({}, 401); } throw new Error('unexpected fetch ' + u); };
const deps = {
  json, supabaseAdminConfig:() => ({ base:'https://db', key:'k' }), enforceUsageLimit:async () => null,
  readJsonWithLimit:async r => ({ data:await r.json() }),
  supabaseAdminFetch:async (env, path, opts = {}) => {
    calls.push({ path, opts });
    if (path.startsWith('consignor_accounts')) return { data:path.includes(SEAN) ? [{ user_id:SEAN, store_id:STORE, consignor_name:'Sean VanOverbeke', consignor_person_id:'person_1', unit_cost:3, store_split_percent:50 }] : [], response:{ ok:true } };
    if (path === 'inventory_items' && opts.method === 'POST') { const b = JSON.parse(opts.body); return { data:[{ id:'33333333-3333-4333-8333-333333333333', status:b.status, data:b.data }], response:{ ok:true } }; }
    if (path.startsWith('inventory_items?id=') && !opts.method) return { data:path.includes(`consignorUserId=eq.${SEAN}`) && path.includes('33333333') ? [{ id:'33333333-3333-4333-8333-333333333333', status:'in_stock', data:{ name:'A', consignmentId:'cs_1' } }] : [], response:{ ok:true } };
    return { data:[], response:{ ok:true } };
  },
};
const req = (path, token, body) => new Request('https://w' + path, { method:body ? 'POST' : 'GET', headers:{ ...(token ? { Authorization:'Bearer ' + token } : {}), 'Content-Type':'application/json' }, body:body ? JSON.stringify(body) : undefined });
const go = (path, token, body) => handleConsignorPortal(req(path, token, body), {}, new URL('https://w' + path), deps);

assert.equal(await go('/inventory', 'sean'), null, 'only /consignor/ routes');
assert.equal((await go('/consignor/me')).status, 401);
assert.equal((await go('/consignor/me', 'staff')).status, 403, 'a login without a consignor row (even staff) gets nothing here');
const meRes = await (await go('/consignor/me', 'sean')).json();
assert.deepEqual([meRes.name, meRes.unitCost, meRes.storeSplitPercent], ['Sean VanOverbeke', 3, 50]);

calls.length = 0;
await go('/consignor/items', 'sean');
assert.ok(calls.some(c => c.path.startsWith('inventory_items?') && c.path.includes(`store_id=eq.${STORE}`) && c.path.includes(`data->>consignorUserId=eq.${SEAN}`)), 'his books only');
assert.ok(!calls.some(c => c.path.startsWith('inventory_items?') && !c.path.includes('consignorUserId')), 'never the whole inventory');

calls.length = 0;
const added = await (await go('/consignor/items', 'sean', { item:{ name:'Saga #1', cost:0, consignorUserId:'someone', ownershipType:'store', market:6, priceOverride:9 } })).json();
assert.ok(added.ok);
const made = JSON.parse(calls.find(c => c.path === 'inventory_items').opts.body);
assert.equal(made.store_id, STORE);
assert.deepEqual([made.data.ownershipType, made.data.consignorName, made.data.consignorUserId, made.data.cost, made.data.minPrice, made.data.onlineListed, made.data.status], ['consignor', 'Sean VanOverbeke', SEAN, 3, 9, true, 'in_stock']);
const record = JSON.parse(calls.find(c => c.path === 'consignment_items').opts.body);
assert.deepEqual([record.owner_name, record.consignor_id, record.store_split_percent, record.owner_first, record.cost_basis, record.list_price, record.inventory_item_id], ['Sean VanOverbeke', 'person_1', 50, 3, 3, 9, '33333333-3333-4333-8333-333333333333']);

assert.equal((await go('/consignor/items/44444444-4444-4444-8444-444444444444', 'sean', { patch:{ qty:1 } })).status, 404, 'not his book');
calls.length = 0;
const edited = await go('/consignor/items/33333333-3333-4333-8333-333333333333', 'sean', { patch:{ qty:4, minPrice:7, cost:0, consignorName:'X' } });
assert.equal(edited.status, 200);
const patched = JSON.parse(calls.find(c => c.opts.method === 'PATCH' && c.path.startsWith('inventory_items')).opts.body).data;
assert.deepEqual([patched.qty, patched.minPrice, patched.cost, patched.consignorName], [4, 7, 3, 'Sean VanOverbeke']);

// His own photos (store ask 2026-12-29: "He can add images also?").
{
  const mine = `https://w/inventory/photo/inventory-photos/${STORE}/consignor-${SEAN}-1-a.jpg`;
  assert.deepEqual(consignorFields({ photos:[mine, mine, 'https://evil.example/x.jpg', `https://w/inventory/photo/inventory-photos/other-store/consignor-x.jpg`, 'http://w/a.jpg'] }, STORE).photos, [mine], 'only photos uploaded through the portal for this store');
  assert.equal(consignorFields({ photos:Array.from({ length:12 }, (_, n) => mine.replace('-a.', `-${n}.`)) }, STORE).photos.length, 8, 'up to 8 a book');
  assert.deepEqual(consignorFields({ photos:[] }, STORE).photos, [], 'he can remove them all');
  const puts = [];
  const env = { MTG_CATALOG_R2:{ put:async (k, b, o) => puts.push([k, b.byteLength, o.httpMetadata.contentType]) } };
  const up = r => handleConsignorPortal(r, env, new URL(r.url), deps);
  const photo = (type, bytes, token = 'sean') => new Request('https://w/consignor/photo', { method:'POST', headers:{ Authorization:'Bearer ' + token, 'Content-Type':type }, body:new Uint8Array(bytes) });
  assert.equal((await up(photo('image/jpeg', 10, 'staff'))).status, 403);
  assert.equal((await up(photo('text/html', 10))).status, 400, 'pictures only');
  assert.equal((await up(photo('image/jpeg', 8 * 1024 * 1024 + 1))).status, 400, 'under 8MB');
  const res = await (await up(photo('image/jpeg', 10))).json();
  assert.ok(res.ok && res.url.startsWith(`https://w/inventory/photo/inventory-photos/${STORE}/consignor-${SEAN}-`) && res.url.endsWith('.jpg'));
  assert.equal(puts.length, 1); assert.equal(puts[0][2], 'image/jpeg');
  assert.deepEqual(consignorFields({ photos:[res.url] }, STORE).photos, [res.url], 'an uploaded photo is accepted on his book');
  calls.length = 0;
  await go('/consignor/items/33333333-3333-4333-8333-333333333333', 'sean', { patch:{ photos:[res.url] } });
  const saved = JSON.parse(calls.find(c => c.opts.method === 'PATCH' && c.path.startsWith('inventory_items')).opts.body).data;
  assert.deepEqual(saved.photos, [res.url]); assert.equal(saved.thumbnail, res.url, 'a book with no picture shows his photo');
  assert.deepEqual(shapeConsignorItem({ id:'i', data:{ photos:[res.url] } }).photos, [res.url]);
}

// Worker: the portal and the lookups are wired; nothing else lets him in.
const worker = readFileSync(new URL('../cloudflare-worker-full.js', import.meta.url), 'utf8');
assert.ok(worker.includes("import { handleConsignorPortal, requireConsignor, consignorLookupAllowed } from './scripts/consignor-portal.mjs';"));
assert.ok(worker.includes('if (!consignorLookupAllowed(url.pathname) ||'), 'consignor access is only for the listed lookups');
assert.ok(worker.includes('if (asked && asked !== c.account.store_id) return null;'), 'own store only');
assert.ok(worker.includes('const ownerFirst = Math.min(price - marketplaceFee, Math.max(0, Number(c.owner_first || 0)));'), 'an eBay/Whatnot sale pays his $3 first');
assert.ok(readFileSync(new URL('../.github/workflows/deploy-worker.yml', import.meta.url), 'utf8').includes('scripts/consignor-portal.mjs'));
const migration = readFileSync(new URL('../supabase-migrations/2026-12-29-consignor-accounts.sql', import.meta.url), 'utf8');
assert.match(migration, /enable row level security;\nrevoke all on public\.consignor_accounts from anon, authenticated;/);
assert.match(migration, /add column if not exists owner_first numeric not null default 0;/);

// Dashboard: his $3 comes first in the consignment math too.
const ui = readFileSync(new URL('../scripts/dashboard-app.js', import.meta.url), 'utf8');
const pick = name => { const s = ui.indexOf('function ' + name + '('); assert.ok(s >= 0, name); return ui.slice(s, ui.indexOf('\n', s)); };
const lib = new Function(['consignMoney', 'consignSaleValue', 'consignFee', 'consignOwnerFirst', 'consignSplitBase', 'consignStoreCut', 'consignOwnerCut'].map(pick).join('\n') + '; return { consignStoreCut, consignOwnerCut, consignFee };')();
const sale = { salePrice:20, marketplaceFee:3, split:50, ownerFirst:3 };
assert.equal(lib.consignOwnerCut(sale), 10); assert.equal(lib.consignStoreCut(sale), 7);
assert.equal(lib.consignOwnerCut({ salePrice:20, split:50 }), 10, 'others unchanged: no $3 first');
assert.ok(ui.includes('...(consignMoney(c.ownerFirst)>0?{owner_first:consignMoney(c.ownerFirst)}:{}),'), 'a device never writes the $3 back to 0');

// The page loads only Add Comics -- no dashboard, no store data.
const page = readFileSync(new URL('../consignor.html', import.meta.url), 'utf8');
assert.ok(page.includes('scripts/comic-add.js') && !page.includes('dashboard-app.js') && !/ByteRider|deck-lab|judge/i.test(page));
assert.ok(page.includes("storeWorkerFetch('/consignor/photo'") && page.includes('📷 ADD PHOTO'), 'photo button on each book');
assert.ok(page.includes("api('/consignor/items')") && !/supabase\s*\.\s*from\(|sb\.from\(/.test(page), 'reads go through the Worker only');
console.log('Consignor portal checks passed');
