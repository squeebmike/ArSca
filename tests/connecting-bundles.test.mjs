import fs from 'node:fs';
import assert from 'node:assert/strict';
// Store, 2026-11-25: "build the one tap bundle maker. I want to select what goes in each bundle ... mostly for connecting
// sets. What's the easiest way to see all connectors in inventory?" + "Robin Hood won't load in inventory from FOC".
const src = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
const a = src.indexOf('function isConnectingCover'), b = src.indexOf('function openConnectingBundleMaker');
const rows = [
  ['ABSOLUTE BATMAN #25 CVR D BRYAN HITCH CONNECTING CARD STOCK VAR', 3], ['ABSOLUTE SUPERMAN #25 CVR D BRYAN HITCH CONNECTING CARD STOCK VAR', 5], ['ABSOLUTE WONDER WOMAN #25 CVR D BRYAN HITCH CONNECTING CARD STOCK VAR', 4],
  ['ABSOLUTE BATMAN #25 CVR H NICK DRAGOTTA LEFT CONNECTING CARD STOCK VAR', 4], ['ABSOLUTE BATMAN #25 CVR I NICK DRAGOTTA MIDDLE CONNECTING CARD STOCK VAR', 5], ['ABSOLUTE BATMAN #25 CVR J NICK DRAGOTTA RIGHT CONNECTING CARD STOCK VAR', 4],
  ['DNX #3 FEDERICO VICENTINI 5-PART CONNECTING VARIANT', 2], ['DNX #4 FEDERICO VICENTINI 5-PART CONNECTING VARIANT', 4],
  ['Power Rangers Green #3 C Tommy Oliver Card Stock Connecting Variant (Full Art, Mooneyham)', 2], ['Power Rangers Green #4 C Tommy Oliver Card Stock Connecting Variant (Full Art, Mooneyham)', 2],
  ['SPIDER-MAN #1 COVER A', 9],
].map(([name, qty], k) => ({ id: 'r' + k, name, qty, market: 10, status: 'in_stock' }));
const groups = new Function('all', 'inventoryItemBundleEligible', 'inventoryAvailableQuantity', src.slice(a, b) + 'return connectingSetGroups();')(rows, () => true, i => i.qty);
const find = k => groups.find(g => g.key === k);
assert.equal(find('BRYAN HITCH CONNECTING').rows.length, 3); assert.equal(find('BRYAN HITCH CONNECTING').complete, true);
assert.equal(find('NICK DRAGOTTA CONNECTING').complete, true);
assert.equal(find('FEDERICO VICENTINI 5 PART CONNECTING').complete, false, '2 of 5');
assert.equal(groups.find(g => /TOMMY OLIVER/.test(g.key)).complete, false, 'one series, no part count: unticked');
assert.ok(!groups.some(g => g.rows.some(r => r.name === 'SPIDER-MAN #1 COVER A')), 'only connecting covers');
const html = fs.readFileSync('dashboard.html', 'utf8');
assert.ok(html.includes("setF('listing','connecting',this)") && html.includes('onclick="openConnectingBundleMaker()"'));
assert.ok(src.includes("if(listing === 'connecting') return isConnectingCover(i)") && src.includes('await createInventoryBundleSets(sets, j.name, j.price, { description: j.description }); made += sets.length;') && src.includes('items.push(...await splitInventoryCopies(it, 1))'));
// Robin Hood: covers that came in go on the shelf while their multi-cover eBay listing waits on a later cover.
const w = fs.readFileSync('cloudflare-worker-full.js', 'utf8');
assert.ok(w.includes('for (const r of live) if (arrived(r.data)) arrivedAhead.push(r);') && w.includes("focArrivedInStock: true") && w.includes("&& d.focArrivedInStock !== true;"));
console.log('Connecting set bundles, the Connecting filter, arrived covers to the shelf: passed');
// 2026-11-28: "the title has to say it includes cover this, this, and this ... let's not say it's a complete set if it's
// not ... it should tell how many books are in it" -- the bundle's name and description come from the pieces in it.
{ const src = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
  const fn = new Function(src.slice(src.indexOf('function connectingBundleText'), src.indexOf('function connectingSetParts')) + 'return connectingBundleText;')();
  const lmr = ['LEFT', 'MIDDLE', 'RIGHT'].map((p, k) => ({ name: 'ABSOLUTE BATMAN #25 CVR ' + 'HIJ'[k] + ' NICK DRAGOTTA ' + p + ' CONNECTING CARD STOCK VAR -- x' }));
  const all3 = fn(lmr, 3, true, 'NICK DRAGOTTA CONNECTING');
  assert.equal(all3.name, 'ABSOLUTE BATMAN #25 NICK DRAGOTTA CONNECTING -- COMPLETE 3-COVER SET -- CVRS H, I, J');
  assert.ok(all3.description.startsWith('3 books in this bundle') && /complete 3-cover connecting set/.test(all3.description));
  const two = fn(lmr.slice(0, 2), 3, true, 'NICK DRAGOTTA CONNECTING');
  assert.ok(/2 OF 3 COVERS -- NOT A COMPLETE SET -- CVRS H, I$/.test(two.name) && !/COMPLETE 3/.test(two.name), 'a partial set never reads complete');
  assert.ok(/NOT the complete connecting set: 2 of the 3 covers \(missing the right cover\)/.test(two.description));
  const across = fn(['MIDNIGHT FANTASTIC FOUR #1 COVER F CLAYTON CRAIN 3-PART CONNECTING VARIANT', 'MIDNIGHT SPIDER-MAN #1 COVER F CLAYTON CRAIN 3-PART CONNECTING VARIANT', 'MIDNIGHT X-MEN #1 COVER F CLAYTON CRAIN 3-PART CONNECTING VARIANT'].map(name => ({ name })), 3, true, 'CLAYTON CRAIN 3 PART CONNECTING');
  assert.equal(across.name, 'CLAYTON CRAIN CONNECTING -- COMPLETE 3-COVER SET -- MIDNIGHT FANTASTIC FOUR #1 + MIDNIGHT SPIDER-MAN #1 + MIDNIGHT X-MEN #1 (CVR F)');
  assert.ok(src.includes('await createInventoryBundleSets(sets, j.name, j.price, { description: j.description }); made += sets.length;'));
  assert.ok(/const description = extra\.description \|\| /.test(src) && /\.\.\.\(description \? \{ description: String\(description\)/.test(src), 'the bundle keeps the description');
  assert.ok(fs.readFileSync('scripts/whatnot-sync.mjs', 'utf8').includes("!/\\bbooks? in this bundle\\b/i.test(String(item.description || ''))"), 'Whatnot lists the books once');
  console.log('Connecting bundle names and descriptions say exactly what is in them: passed'); }
// 2026-11-28: "Yes build it" -- several of the same set make ONE bundle listing with a quantity, each set remembered.
{ const src = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
  const make = src.slice(src.indexOf('async function createInventoryBundleSets('), src.indexOf('async function createInventoryBundle(items'));
  assert.ok(make.includes('qty:sets.length') && make.includes('bundleSets: sets.map(set => set.map(i => i.id))') && make.includes('bundleMemberNames: first.map(i => i.name)'), 'one row, quantity = sets, one set\'s books named');
  assert.ok(make.includes('cost:Math.round(setCost * 100) / 100'), 'cost is one set\'s cost');
  assert.ok(src.includes("['bundleSets',[],'array']"), 'the dashboard keeps bundleSets');
  const cascade = src.slice(src.indexOf('async function cascadeMarkBundleMembersSold'), src.indexOf('function isSealedInventoryItem'));
  assert.ok(cascade.includes('let want = Math.max(1, Math.floor(Number(line.quantity || 1)));') && cascade.includes("if(member.status !== 'bundled') continue;"), 'the register closes out only the sets it sold');
  const dissolve = src.slice(src.indexOf('async function dissolveBundle('), src.indexOf('async function breakBoosterBox('));
  assert.ok(dissolve.includes("!['sold', 'sold_pending_pickup', 'sold_pending_shipment'].includes(String(m.status || ''))"), 'breaking it apart never brings back sold books');
  console.log('Same sets make one bundle listing with a quantity: passed'); }
// 2026-11-28: a pre-bid on the Tommy Oliver cover's Whatnot auction -- the bundle maker keeps 1 copy of a show-auction cover.
{ const src = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
  const hold = new Function('inventoryAvailableQuantity', src.slice(src.indexOf('function bundleHoldBack('), src.indexOf('function connectingSetParts')) + 'return { bundleHoldBack, bundleableQuantity };')(i => Number(i.qty));
  assert.equal(hold.bundleableQuantity({ qty: 2, sellOnWhatnot: true, whatnotShowOnly: true }), 1, 'one copy stays for the auction');
  assert.equal(hold.bundleableQuantity({ qty: 1, sellOnWhatnot: true, whatnotShowOnly: true }), 0, 'the last copy never goes in a bundle');
  assert.equal(hold.bundleableQuantity({ qty: 2, sellOnWhatnot: true, whatnotShowOnly: false }), 2, 'Buy It Now copies can all bundle');
  assert.ok(src.includes('const max = Math.min(...g.rows.map(r => bundleableQuantity(r)));') && src.includes("if(bundleableQuantity(it) < 1) throw new Error('the last copy of '"));
  assert.ok(src.includes('(1 held for its Whatnot auction)'));
  console.log('A Whatnot auction cover keeps a copy out of bundles: passed'); }
// 2026-11-28: "how to see bundles in inventory tab?" -- a 🎁 Bundles filter next to 🧩 Connecting.
{ const src = fs.readFileSync('scripts/dashboard-app.js', 'utf8'), html = fs.readFileSync('dashboard.html', 'utf8');
  assert.ok(html.includes(`onclick="setF('listing','bundles',this)"`) && html.includes('🎁 Bundles</button>'));
  assert.ok(src.includes("if(listing === 'bundles') return i.isBundle === true && (i.status || 'in_stock') === 'in_stock';"));
  console.log('Bundles filter in Inventory: passed'); }
