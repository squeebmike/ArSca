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
assert.ok(route.includes("results.filter(r => !r.added && r.error && !/^In the show/.test(r.error) && before.has(r.id))"), 'only items not in the show go back');
assert.ok(route.includes("for (const k of ['sellOnWhatnot', 'whatnotShowOnly']) { if (b[k] === undefined) delete data[k]; else data[k] = b[k]; }"));
assert.ok(route.indexOf('addItemsToWhatnotShow(') < route.indexOf('const failed = '), 'put back only after the add was tried');
assert.ok(route.includes('return json({ ok: true, added: results.filter(r => r.added).length, reverted, results });'));
// The picker says how many didn't go in and that they were put back, and reloads inventory.
assert.ok(app.includes("reverted += Number(d.reverted || 0);") && app.includes("' put back to how they were on Whatnot, so they aren\\'t marked as auctions)'"));
assert.ok(app.includes("if((added || reverted) && typeof loadInventory === 'function')"));
// The bulk bar leaves room at the bottom of the page for the page buttons.
assert.ok(app.includes("document.body.style.paddingBottom = h ? (h + 16) + 'px' : '';") && app.includes('padForInvBulkBar(bar);'));
console.log('whatnot show add revert ok');
