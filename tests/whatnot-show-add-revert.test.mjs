// (store, 2026-12-18) "145 selected, only 135 in the show as an auction ... if I click not on Whatnot, it's not on
// Whatnot" and "the bar at the bottom is in the way of my pagination".
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const app = read('scripts/dashboard-app.js'), wk = read('cloudflare-worker-full.js');
const i = wk.indexOf("if (url.pathname === '/whatnot/show-only' && request.method === 'POST') {"), route = wk.slice(i, wk.indexOf('    // POST /whatnot/spots-list', i));
assert.ok(i > 0 && route.length > 0);
// The setting each item had is kept before it is marked, and the items Whatnot refused go back to it.
assert.ok(route.indexOf('before.set(row.id, { sellOnWhatnot: row.data?.sellOnWhatnot, whatnotShowOnly: row.data?.whatnotShowOnly })') < route.indexOf('sellOnWhatnot: true, whatnotShowOnly: !bin'));
assert.ok(route.includes("results.filter(r => !r.added && r.error && !/^In the show/.test(r.error) && before.has(r.id)).map(r => r.id)"), 'only items not in the show change');
// Off Whatnot unless really there: a live Buy It Now stays, one lined up as an auction in another show stays, the rest OFF.
assert.ok(route.includes("const mode = wasBin && link?.published === true && !link?.auction ? 'bin' : link?.auction && (link?.shows || []).length ? 'auction' : 'off';"));
assert.ok(route.includes("sellOnWhatnot: mode !== 'off', whatnotShowOnly: mode === 'auction'"));
assert.ok(route.indexOf('addItemsToWhatnotShow(') < route.indexOf('const failed = '), 'changed only after the add was tried');
assert.ok(route.includes('return json({ ok: true, added: results.filter(r => r.added).length, reverted, results });'));
// Auction status: which auction-marked books are in a live or scheduled show; the rest can be set OFF in one tap.
const j = wk.indexOf("if (url.pathname === '/whatnot/auction-status'"), st = wk.slice(j, wk.indexOf('    // POST /whatnot/show-only', j));
assert.ok(j > 0 && st.includes("await requireStoreUser(request, env, storeId, ['owner','admin','manager'])"));
assert.ok(st.includes("(link?.shows || []).map(String).some(id => active.has(id))") && st.includes('upcomingWhatnotShows(deps.api)') && st.includes('cur?.live'));
assert.ok(st.includes("notInShow.filter(r => want.has(r.id))") && st.includes("sellOnWhatnot: false, whatnotShowOnly: false"), 'only listed books not in a show go off');
assert.ok(app.includes("if(mode === 'auction' && whatnotAuctionStatus && !whatnotAuctionStatus.inShow.has(String(item.supabaseRowId || item.id))) return 'off';"));
assert.ok(app.includes("const mode = whatnotShownMode(item);") && app.includes("if(listing === 'whatnot_auction') return whatnotShownMode(i) === 'auction';") && app.includes("if(listing === 'not_on_whatnot') return whatnotShownMode(i) === 'off' && !i.whatnotListedAt;"));
assert.ok(app.includes("if(!confirm('Set these ' + list.length + ' to OFF (not on Whatnot)?"), 'the list is shown before anything changes');
// The picker says how many didn't go in and that they were put back, and reloads inventory.
assert.ok(app.includes("reverted += Number(d.reverted || 0);") && app.includes("' set back: off Whatnot unless they were already up there)'"));
assert.ok(app.includes("if((added || reverted) && typeof loadInventory === 'function')"));
// The bulk bar leaves room at the bottom of the page for the page buttons.
assert.ok(app.includes("document.body.style.paddingBottom = h ? (h + 16) + 'px' : '';") && app.includes('padForInvBulkBar(bar);'));
console.log('whatnot show add revert ok');
