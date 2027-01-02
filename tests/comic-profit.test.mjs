import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildComicProfit, ratioLabel, coverName, handleComicProfit } from '../scripts/comic-profit.mjs';
// Store, 2027-01-02: "build the profit page.. plus what ratio are still available per each issue so we know."
const fam = { id: 'f1', title: 'AMAZING SPIDER-MAN #1005', publisher: 'Marvel', on_sale_date: '2026-12-09' };
const skus = [
  { id: 'a', family_id: 'f1', title: 'ASM #1005 CVR A', variant_label: 'Cover A', store_quantity: 50, msrp_cents: 499 },
  { id: 'r25', family_id: 'f1', title: 'AMAZING SPIDER-MAN #1005 LEO CHIOLA 1:25 VARIANT', variant_label: 'Variant Title', is_incentive: true, ratio_threshold: 25, store_quantity: 2, msrp_cents: 499 },
  { id: 'r50', family_id: 'f1', title: 'ASM #1005 1:50', variant_label: 'Cover C 1:50 Virgin', is_incentive: true, order_requirement: '1:50', store_quantity: 1, msrp_cents: 499 },
  { id: 'b', family_id: 'f2', title: 'LOBO #9 CVR A', variant_label: 'Cvr A', store_quantity: 10, msrp_cents: 399, on_sale_date: '2026-11-18' },
  { id: 'c', family_id: 'f3', title: 'NEXT MONTH #1', store_quantity: 4, msrp_cents: 500, on_sale_date: '2027-02-01' },
];
const items = [
  { id: 'ia', skuId: 'a', status: 'in_stock', cost: '2.5', qty: '40', price: '4.99' },
  { id: 'ir25', skuId: 'r25', status: 'in_stock', cost: '2.5', qty: '2', price: '30' },
  { id: 'ir50', skuId: 'r50', status: 'sold', cost: '2.5', qty: '0', price: '120' },
  { id: 'ib', skuId: 'b', status: 'archived', cost: '3', qty: '0', archiveReason: 'Past-due presale cleanup (sold on Whatnot/eBay)' },
  { id: 'ic', skuId: 'c', status: 'presale', cost: '', qty: '4', price: '5' },
];
const lines = [{ item_id: 'ia', quantity: 5, unit_price: 5.4 }, { item_id: 'ir50', quantity: 1, unit_price: 120 }];
const { issues, totals } = buildComicProfit({ skus, families: [fam], items, lines }, { today: '2027-01-02' });
const asm = issues.find(i => i.id === 'f1');
assert.equal(asm.spent, 132.5); assert.equal(asm.revenue, 147); assert.equal(asm.ratioRevenue, 120); assert.equal(asm.net, 14.5);
assert.equal(asm.verdict, 'ratio-paid', 'the 1:50 paid for the order');
assert.equal(asm.ratioLeft, 2);
assert.deepEqual(asm.ratios.map(r => [r.ratio, r.left, r.sold]), [['1:25', 2, 0], ['1:50', 0, 1]], 'ratio covers still here come first');
assert.equal(asm.ratios[0].cover, 'AMAZING SPIDER-MAN #1005 LEO CHIOLA 1:25 VARIANT', '"Variant Title" shows the real cover name');
assert.equal(asm.ratios[0].price, 30);
const lobo = issues.find(i => i.id === 'f2');
assert.equal(lobo.verdict, 'no-sales'); assert.equal(lobo.soldNoPrice, 1, 'books marked sold on Whatnot with no price are counted');
const next = issues.find(i => i.id === 'f3');
assert.equal(next.verdict, 'upcoming'); assert.equal(next.spent, 10); assert.equal(next.costEstimated, true, 'no cost: half the cover price');
assert.equal(totals.issues, 2, 'upcoming issues stay out of the totals'); assert.equal(totals.upcoming, 1); assert.equal(totals.ratioPaid, 1);
assert.equal(buildComicProfit({ skus: [skus[0]], families: [fam], items, lines }, { today: '2027-01-02' }).issues[0].verdict, 'behind');
assert.equal(buildComicProfit({ skus: [skus[0]], families: [fam], items, lines: [{ item_id: 'ia', quantity: 30, unit_price: 5 }] }, { today: '2027-01-02' }).issues[0].verdict, 'paid');
assert.equal(ratioLabel({ title: 'X #1 CVR C INC 1:10 VIRGIN' }), '1:10');
assert.equal(coverName({ variant_label: 'Cvr B Smith', title: 'Y' }), 'Cvr B Smith');
// Staff only: money numbers are for owner/admin/manager.
let roles = null;
const denied = await handleComicProfit({ method: 'GET' }, {}, new URL('https://w/reports/comic-profit?store_id=s'), { requireStoreUser: async (_r, _e, _s, r) => { roles = r; return { error: 'nope' }; } });
assert.equal(denied, 'nope'); assert.deepEqual(roles, ['owner', 'admin', 'manager']);
assert.equal(await handleComicProfit({ method: 'GET' }, {}, new URL('https://w/reports/other'), {}), null);
const w = fs.readFileSync(new URL('../cloudflare-worker-full.js', import.meta.url), 'utf8');
assert.ok(w.includes("import { handleComicProfit } from './scripts/comic-profit.mjs';"));
assert.ok(w.includes("await handleComicProfit(request, env, url, { supabaseAdminFetch, requireStoreUser, json })"));
assert.ok(fs.readFileSync(new URL('../.github/workflows/deploy-worker.yml', import.meta.url), 'utf8').includes('- scripts/comic-profit.mjs'));
const html = fs.readFileSync(new URL('../dashboard.html', import.meta.url), 'utf8');
assert.ok(html.includes('id="comic-profit-panel"') && html.includes('scripts/comic-profit-dashboard.js?v='));
const ui = fs.readFileSync(new URL('../scripts/dashboard-app.js', import.meta.url), 'utf8');
assert.ok(ui.includes("if(typeof renderComicProfit === 'function') renderComicProfit();"));
const panel = fs.readFileSync(new URL('../scripts/comic-profit-dashboard.js', import.meta.url), 'utf8');
assert.ok(panel.includes("'/reports/comic-profit?store_id='") && panel.includes('RATIOS STILL HERE'));
console.log('Comic profit by issue: passed');
