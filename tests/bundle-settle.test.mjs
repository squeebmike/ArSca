import fs from 'node:fs';
import assert from 'node:assert/strict';
// Store, 2026-11-24: "I can bundle books from the inventory ... push it to Whatnot ... when that bundle sells it takes
// off 1 of each book ... calcs correct cost and profit". Do both fixes: books marked sold when a bundle sells anywhere,
// and a BUNDLE THESE button on the bulk bar.
const { bundleMembersToSettle, settleSoldBundleMembers, BUNDLE_SOLD } = await import('../scripts/bundle-settle.mjs');
const B = '11111111-1111-1111-1111-111111111111', C = '22222222-2222-2222-2222-222222222222';
const members = [{ id: 'm1', data: { name: 'A #1', bundledIntoId: B, cost: 2 } }, { id: 'm2', data: { name: 'A #2', bundledIntoId: B } }, { id: 'm3', data: { bundledIntoId: C } }];
const out = bundleMembersToSettle(members, [{ id: B, status: 'sold', data: { soldAt: '2026-11-24T10:00:00Z', saleId: 's1' } }, { id: C, status: 'in_stock', data: {} }]);
assert.deepEqual(out.map(o => o.id), ['m1', 'm2'], 'only books in a sold bundle');
assert.equal(out[0].data.status, 'sold'); assert.equal(out[0].data.soldAt, '2026-11-24T10:00:00Z'); assert.equal(out[0].data.saleId, 's1'); assert.equal(out[0].data.cost, 2, 'keeps its cost');
assert.ok(BUNDLE_SOLD.includes('sold_pending_shipment'), 'a Whatnot/website sale waiting to ship counts');
// The sweep: reads only bundled rows and the sold bundles, writes each book once (guarded on still-bundled).
const calls = [];
const db = async (path, init) => { calls.push([path, init]); if (/status=eq\.bundled&select/.test(path)) return { data: members }; if (/bundleSets:data->bundleSets/.test(path)) return { data: [{ id: B, status: 'sold_pending_shipment', soldAt: '2026-11-24T10:00:00Z', saleId: 's9' }] }; return { data: null }; };
const r = await settleSoldBundleMembers('0f9dd4bc-42a7-487e-a972-2905d24513e9', db);
assert.equal(r.settled, 2);
const writes = calls.filter(([, i]) => i?.method === 'PATCH');
assert.equal(writes.length, 2); assert.ok(writes.every(([p]) => p.includes('&status=eq.bundled')));
assert.equal(JSON.parse(writes[0][1].body).status, 'sold');
const worker = fs.readFileSync('cloudflare-worker-full.js', 'utf8');
assert.ok(worker.includes("import { settleSoldBundleMembers } from './scripts/bundle-settle.mjs';") && worker.includes('await settleSoldBundleMembers(storeId,'), 'runs with every Whatnot sync (every 10 minutes)');
const html = fs.readFileSync('dashboard.html', 'utf8'), app = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
assert.ok(html.includes('onclick="bundleSelectedItems()"') && html.includes('🎁 BUNDLE THESE'));
assert.ok(app.includes('function bundleSelectedItems(){') && /ok = picked\.filter\(inventoryItemBundleEligible\)/.test(app) && app.includes('openBundleBuilderModal();\n}'));
console.log('Bundles: books sold with the bundle on every channel; BUNDLE THESE: passed');
// 2026-11-24: "I want all BIN items available all the time" -- BUY IT NOW from an auction goes back to the shop on Whatnot.
{ const w = fs.readFileSync('cloudflare-worker-full.js', 'utf8'), app = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
  assert.ok(app.includes("whatnotShowOnly: mode === 'auction', ...(mode === 'bin' ? { whatnotToBin: true } : {}) }"));
  assert.ok(w.includes("data->>whatnotToBin=eq.true&select=id,data&limit=50") && w.includes('const res = move.length ? await backToBuyItNow(move.map(r => r.id), deps) : [];') && w.includes('(inShow ? kept : move).push(r);'), 'the 10-minute run puts them back in the shop');
  console.log('Auction items back to Buy It Now: passed'); }
// 2026-11-25: "add the per-show item list so we can see the gap".
{ const w = fs.readFileSync('cloudflare-worker-full.js', 'utf8'), app = fs.readFileSync('scripts/dashboard-app.js', 'utf8'), html = fs.readFileSync('dashboard.html', 'utf8');
  assert.ok(w.includes("if (url.pathname === '/whatnot/show-items' && request.method === 'GET') {") && w.includes('switched: listed.has(r.id) && !sold && d.whatnotShowOnly !== true'));
  assert.ok(html.includes('onclick="openWhatnotShowItems()"') && app.includes('async function openWhatnotShowItems(){') && app.includes("'/whatnot/show-only?store_id='"));
  console.log("What's in each show: passed"); }
// 2026-11-28: one listing with a quantity ("Qty 4") instead of 4 identical bundles -- each sale takes one set's books.
{ const { bundleSetsSold } = await import('../scripts/bundle-settle.mjs');
  const G = '33333333-3333-3333-3333-333333333333';
  const sets = [['a1', 'b1'], ['a2', 'b2'], ['a3', 'b3']];
  const mem = sets.flat().map(id => ({ id, data: { bundledIntoId: G } }));
  const grp = (status, qty) => ({ id: G, status, data: { bundleSets: sets, quantity: qty } });
  assert.equal(bundleSetsSold(grp('in_stock', 3)), 0); assert.equal(bundleSetsSold(grp('in_stock', 1)), 2); assert.equal(bundleSetsSold(grp('sold', 0)), 3);
  assert.deepEqual(bundleMembersToSettle(mem, [grp('in_stock', 3)]), [], 'none sold: no book closes out');
  assert.deepEqual(bundleMembersToSettle(mem, [grp('in_stock', 2)]).map(o => o.id), ['a1', 'b1'], 'one sold: exactly one set');
  assert.deepEqual(bundleMembersToSettle(mem, [grp('sold_pending_shipment', 0)]).map(o => o.id).sort(), sets.flat().sort(), 'all sold: every set');
  assert.deepEqual(bundleMembersToSettle(mem, [grp('in_stock', 9)]), [], 'qty raised by hand never sells books');
  console.log('Bundle with a quantity: each sale closes out one set: passed'); }
