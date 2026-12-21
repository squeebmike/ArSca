// RESERVE, PAY AT PICKUP (store, 2026-12-20: "send Sean the books we got in.. he can reserve them somehow without
// payment" -- "I want it to show up in the orders section for pull list also").
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { handleFocRequest, reserveBooks, reservableRow, reserveHoldGroups, reservePrice, reserveStatusMap } from '../scripts/foc-preorders.mjs';
import { buildOrdersBoard, holdOrders } from '../scripts/orders-board.mjs';
import { reservePageBody } from '../scripts/reserve-page.mjs';

const STORE = '0f9dd4bc-42a7-487e-a972-2905d24513e9', ITEM = '11111111-1111-4111-8111-111111111111', LAST = '22222222-2222-4222-8222-222222222222', CUST = '33333333-3333-4333-8333-333333333333';
const shelf = (id, qty, extra = {}) => ({ id, status: 'in_stock', created_at: '2026-12-18T10:00:00Z', data: { source: 'foc_receive', name: 'X-MEN #4', qty, quantity: qty, salePrice: 4.99, image: 'https://img/x.jpg', publisher: 'Marvel', focSkuId: 'sku1', ebayListingId: 'E1', photoDataUrl: 'data:...', ...extra } });

// What shows on the page: in-stock comics just received, never held / dropship / archived ones; one per book.
assert.ok(reservableRow(shelf(ITEM, 2)) && !reservableRow(shelf(ITEM, 0)) && !reservableRow(shelf(ITEM, 2, { lifecycle: 'hold' })) && !reservableRow({ ...shelf(ITEM, 2), status: 'sold' }) && !reservableRow(shelf(ITEM, 2, { dropship: true })));
const list = reserveBooks([shelf(ITEM, 2), shelf(LAST, 1), shelf('x', 3, { name: 'ABSOLUTE BATMAN #27', focSkuId: 'sku2' }), shelf('h', 1, { lifecycle: 'hold', name: 'HELD' })]);
assert.deepEqual(list.map(b => [b.name, b.qty]), [['ABSOLUTE BATMAN #27', 3], ['X-MEN #4', 3]]);
assert.equal(list[1].id, ITEM, 'reserves come off the row with the most copies');
assert.equal(reservePrice({ salePrice: 4.99, priceOverride: 6 }), 6);

// A fake database: the REST calls the handler makes, applied to rows in memory.
function fakeDb(rows, customers = []) {
  const calls = [];
  const match = (r, q) => {
    for (const [k, v] of q) {
      if (k === 'select' || k === 'limit' || k === 'order') continue;
      const val = k === 'id' ? r.id : k === 'status' ? r.status : k === 'store_id' ? STORE : k === 'created_at' ? r.created_at : k.startsWith('data->>') ? String(r.data[k.slice(7)] ?? '') : k === 'data->reserveHold->>customerId' ? String(r.data.reserveHold?.customerId ?? '') : null;
      if (val === null) continue;
      if (v.startsWith('eq.') && val !== v.slice(3)) return false;
    }
    return true;
  };
  const db = async (path, opt = {}) => {
    calls.push([opt.method || 'GET', path]);
    const [table, qs] = path.split('?'), q = [...new URLSearchParams(qs || '')];
    if (table === 'customers') { if (opt.method === 'POST') { const c = { id: CUST, ...JSON.parse(opt.body)[0] }; customers.push(c); return { data: [c] }; } return { data: customers.slice(0, 1) }; }
    if (table !== 'inventory_items') return { data: [] };
    if (opt.method === 'POST') { const made = JSON.parse(opt.body).map((r, k) => ({ id: '44444444-4444-4444-8444-44444444444' + (rows.length + k), created_at: '2026-12-20T00:00:00Z', ...r })); rows.push(...made); return { data: made }; }
    const hit = rows.filter(r => match(r, q));
    if (opt.method === 'PATCH') { const b = JSON.parse(opt.body); for (const r of hit) Object.assign(r, b); return { data: hit }; }
    return { data: hit };
  };
  return { db, calls, rows, customers };
}
const user = { id: 'u1', email: 'reader@example.com' };
const deps = f => ({ supabaseAdminFetch: (env, p, o) => f.db(p, o), json: (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } }), requireAuthenticatedUser: async () => ({ user }), readJsonWithLimit: async r => ({ data: await r.json() }) });
const post = (f, body) => { const u = 'https://x/public/preorders/reserve'; return handleFocRequest(new Request(u, { method: 'POST', body: JSON.stringify({ storeId: STORE, ...body }) }), {}, new URL(u), deps(f)).then(r => r.json().then(d => ({ status: r.status, ...d }))); };

{ // First time: asks for a name, then one copy comes off the shelf row onto its own held row.
  const f = fakeDb([shelf(ITEM, 2)]);
  const ask = await post(f, { itemId: ITEM }); assert.equal(ask.needsName, true);
  const ok = await post(f, { itemId: ITEM, name: 'Sean V' }); assert.equal(ok.ok, true);
  assert.equal(f.rows[0].data.qty, 1, 'one copy left on the shelf');
  const held = f.rows[1]; assert.equal(held.data.lifecycle, 'hold'); assert.equal(held.data.source, 'foc_hold'); assert.equal(held.data.qty, 1);
  assert.equal(held.data.reserveHold.customerName, 'Sean V'); assert.equal(held.data.reserveHold.fromItemId, ITEM);
  assert.ok(!('ebayListingId' in held.data) && !('photoDataUrl' in held.data), 'the held copy never carries the shelf row\'s listings');
  assert.equal(ok.reserved.length, 1);
  assert.ok(f.calls.some(([m, p]) => m === 'PATCH' && p.includes('data->>qty=eq.2')), 'only if nobody changed the row meanwhile');
  // Cancel: back on the shelf.
  const back = await post(f, { itemId: held.id, cancel: true }); assert.equal(back.ok, true, JSON.stringify(back)); assert.equal(held.data.lifecycle, ''); assert.equal(held.data.source, 'foc_receive'); assert.equal(held.data.reserveHold.releasedHow, 'customer_cancelled');
}
{ // The last copy: the shelf row itself goes on hold; a second tap finds it gone.
  const f = fakeDb([shelf(LAST, 1)], [{ id: CUST, name: 'Sean V' }]);
  assert.equal((await post(f, { itemId: LAST })).ok, true);
  assert.equal(f.rows.length, 1); assert.equal(f.rows[0].data.lifecycle, 'hold'); assert.equal(f.rows[0].data.reserveHold.customerId, CUST);
  const again = await post(f, { itemId: LAST }); assert.equal(again.status, 409); assert.match(again.error, /sold out/);
}

// Staff side: grouped per customer on ON HOLD, and on the Orders board with the pull lists, ready for pickup.
const holdRows = [
  { id: 'a', status: 'in_stock', created_at: '2026-12-20', data: { source: 'foc_hold', lifecycle: 'hold', name: 'X-MEN #4', qty: 1, salePrice: 4.99, reserveHold: { customerId: CUST, customerName: 'Sean V', reservedAt: '2026-12-20T10:00:00Z' } } },
  { id: 'b', status: 'in_stock', created_at: '2026-12-18', data: { source: 'foc_hold', lifecycle: 'hold', name: 'BATMAN #3', qty: 1, salePrice: 3.99, pullHold: { subscriptionId: 's1', customerId: CUST, customerName: 'Sean V', heldAt: '2026-12-18' } } },
  { id: 'c', status: 'in_stock', created_at: '2026-12-18', data: { source: 'foc_hold', lifecycle: 'hold', name: 'ROBIN #1', qty: 1, salePrice: 3.99, pullHold: { subscriptionId: 's2', customerId: CUST, customerName: 'Sean V', heldAt: '2026-12-19' } } },
  { id: 'd', status: 'in_stock', created_at: '2026-12-18', data: { source: 'foc_hold', lifecycle: 'hold', name: 'PAID', qty: 1, preorderHold: { orderId: 'o1' } } },
];
assert.deepEqual(reserveHoldGroups(holdRows).map(g => [g.customerName, g.books.length]), [['Sean V', 1]]);
const board = buildOrdersBoard({ today: '2026-12-20', holdRows });
const web = board.channels.website;
assert.deepEqual(web.map(o => [o.kind, o.buyer, o.status, o.items.length, o.total]).sort(), [['pull', 'Sean V', 'ready', 2, 7.98], ['reserve', 'Sean V', 'ready', 1, 4.99]]);
assert.deepEqual(web.find(o => o.kind === 'pull').subscriptionIds.sort(), ['s1', 's2'], 'one card per customer, every series');
assert.ok(web.every(o => o.pickup && o.reason === 'on hold -- pays at pickup'));
assert.equal(board.counts.website.ready, 2);
assert.equal(holdOrders([{ ...holdRows[0], data: { ...holdRows[0].data, reserveHold: { ...holdRows[0].data.reserveHold, releasedAt: 'x' } } }]).length, 0);

// The page, the route, the dashboard buttons.
const page = reservePageBody(STORE);
for (const k of ['/public/preorders/reserve/books', "call('POST','/public/preorders/reserve'", 'data-res=', 'data-cancel=', 'pay when you pick it up', "SK='mp-foc-session-v1'"]) assert.ok(page.includes(k), k);
const worker = fs.readFileSync('cloudflare-worker-full.js', 'utf8'), dash = fs.readFileSync('scripts/dashboard-app.js', 'utf8'), foc = fs.readFileSync('scripts/foc-dashboard.js', 'utf8');
assert.ok(worker.includes("url.pathname === '/preorders/reserve'") && worker.includes('reservePageBody(ITEM_DETAIL_STORE_ID)'));
assert.ok(fs.readFileSync('.github/workflows/deploy-worker.yml', 'utf8').includes('scripts/reserve-page.mjs'));
assert.ok(dash.includes("o.kind === 'reserve' ? ' · RESERVED'") && dash.includes('async function releaseHoldFromBoard(o, how)') && dash.includes('reserveCustomerId:o.customerId'));
assert.ok(foc.includes('window.focCopyReserveLink=focCopyReserveLink') && foc.includes("var FOC_RESERVE_URL='https://www.themanapocket.com/preorders/reserve'") && foc.includes('RESERVED ON THE WEBSITE'));
console.log('reserve, pay at pickup: passed');

// Doubled distributor names show once (2026-12-20).
{
  const { comicDisplayName } = await import('../scripts/comic-display-name.mjs');
  const eq = (a, b) => { if (a !== b) throw new Error(JSON.stringify(a) + ' !== ' + JSON.stringify(b)); };
  eq(comicDisplayName('ABSOLUTE BATMAN BEYOND ARK-M #1 (ONE SHOT) CVR B DUSTIN NGUYEN CARD STOCK VAR -- Cvr B Dustin Nguyen Card Stock'), 'ABSOLUTE BATMAN BEYOND ARK-M #1 (ONE SHOT) CVR B DUSTIN NGUYEN CARD STOCK VAR');
  eq(comicDisplayName('12-Foot Skeleton #1 Cover C 1:20 Ratio Signed by Tim Seeley -- Cover C 1:20 Ratio Signed by Tim Seeley'), '12-Foot Skeleton #1 Cover C 1:20 Ratio Signed by Tim Seeley');
  eq(comicDisplayName('AMAZING SPIDER-MAN #1005 MARK SPEARS VARIANT -- Variant Title'), 'AMAZING SPIDER-MAN #1005 MARK SPEARS VARIANT');
  eq(comicDisplayName('MAXIMUM X-MEN #1 POSTER -- Non-Book Item'), 'MAXIMUM X-MEN #1 POSTER');
  eq(comicDisplayName('LAST DRIVER #3 (OF 5) 2ND PTG -- Simon Gough'), 'LAST DRIVER #3 (OF 5) 2ND PTG · Simon Gough');
  eq(comicDisplayName('Plain Book #2'), 'Plain Book #2');
  console.log('comic display names: ok');
}

// The dashboard Status dropdown saves to the shared KV status map, not the row: Archived / On hold there hides the book too.
{
  const kv = { get: async k => k === `lba:${STORE}:inventory_lifecycle` ? JSON.stringify({ [ITEM]: 'archived', [LAST]: 'in_stock' }) : null };
  const statuses = await reserveStatusMap({ LBA_KV: kv }, STORE);
  assert.equal(statuses[ITEM], 'archived');
  assert.ok(!reservableRow(shelf(ITEM, 2), statuses) && reservableRow(shelf(LAST, 1), statuses));
  assert.ok(reservableRow(shelf(LAST, 1, { lifecycle: 'hold' }), statuses), 'the dashboard map is the newest word');
  assert.deepEqual(reserveBooks([shelf(ITEM, 2), shelf(LAST, 1)], { [ITEM]: 'hold' }).map(b => [b.id, b.qty]), [[LAST, 1]]);
  assert.deepEqual(await reserveStatusMap({}, STORE), {});
  assert.deepEqual(await reserveStatusMap({ LBA_KV: { get: async () => 'not json' } }, STORE), {});
  console.log('reserve page follows dashboard status: ok');
}
