import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// Store, 2027-01-02: "With consignment for me. How can I put what I need out of the item. Ie my cost? And then the
// store keeps the profit?" A cost-first consignment pays the owner their cost first; the store keeps 100% of the rest.
const ui = readFileSync(new URL('../scripts/dashboard-app.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../dashboard.html', import.meta.url), 'utf8');
const pick = name => { const start = ui.indexOf('function ' + name + '('); assert.ok(start >= 0, name); return ui.slice(start, ui.indexOf('\n', start)); };
const names = ['consignMoney', 'consignSaleValue', 'consignFee', 'consignOwnerFirst', 'consignSplitBase', 'consignStoreCut', 'consignOwnerCut', 'consignIsCostFirst'];
const lib = new Function(names.map(pick).join('\n') + '; return { consignFee, consignStoreCut, consignOwnerCut, consignIsCostFirst };')();
const r2 = n => Math.round(n * 100) / 100;
{
  const shop = { salePrice: 50, split: 100, ownerFirst: 20, costBasis: 20 };
  assert.equal(lib.consignOwnerCut(shop), 20, 'register sale: owner gets their $20 cost');
  assert.equal(lib.consignStoreCut(shop), 30, 'store keeps the $30 profit');
  const ebay = { salePrice: 50, split: 100, ownerFirst: 20, marketplaceFee: 7 };
  assert.equal(lib.consignOwnerCut(ebay), 20, 'online fees do not touch the owner cost');
  assert.equal(r2(lib.consignStoreCut(ebay) + lib.consignOwnerCut(ebay) + lib.consignFee(ebay)), 50);
  const under = { salePrice: 15, split: 100, ownerFirst: 20 };
  assert.equal(lib.consignOwnerCut(under), 15, 'sold under cost: owner gets the whole sale, store nothing');
  assert.equal(lib.consignStoreCut(under), 0);
  assert.ok(lib.consignIsCostFirst({ split: 100, ownerFirst: 20 }) && !lib.consignIsCostFirst({ split: 30, ownerFirst: 0 }));
}
assert.match(html, /id="cs-cost-first" onchange="consignCostFirstToggle\(\)"/);
assert.ok(html.includes('Owner gets their cost back, store keeps the profit'));
assert.ok(ui.includes("split: costFirst ? 100 : split, ...(costFirst ? { ownerFirst: costBasis } : {}),"), 'saved as owner_first + 100% store');
assert.ok(ui.includes("if(costFirst && !(costBasis > 0)) { toast_dash('Enter the owner cost so they get it back first'); return; }"));
assert.ok(ui.includes("...(consignMoney(c.ownerFirst)>0?{owner_first:consignMoney(c.ownerFirst)}:{})"), 'owner_first reaches the cloud row');
assert.ok(ui.includes("const wantCf=editorCf!==null?editorCf:(typeof consignIsCostFirst==='function'&&(active?consignIsCostFirst(active):consignCostFirstFor(owner)));if(wantCf&&c.costBasis>0){c.split=100;c.ownerFirst=c.costBasis;}"), 'inventory editor keeps cost-first for this owner (or uses the editor checkbox)');
console.log('Consignment cost-first payouts: passed');
