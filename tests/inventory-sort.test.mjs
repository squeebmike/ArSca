import fs from 'node:fs';
import assert from 'node:assert/strict';
// 2026-11-30: "I should be able to hit the things up top in inventory and it'll sort price, cost, quantity etc." --
// a tapped heading only re-drew the list in the old order (renderTable, not filterTable), and phones hide the
// headings. Now the heading re-sorts, by the numbers the row shows, and the SORT menu has the same sorts for phones.
const src = fs.readFileSync('scripts/dashboard-app.js', 'utf8'), html = fs.readFileSync('dashboard.html', 'utf8');
const srt = src.slice(src.indexOf('function srt(col){'), src.indexOf('// What each column sorts by'));
assert.ok(srt.includes('page=1; filterTable();') && !srt.includes('renderTable()'), 'a tapped heading sorts again');
// The sort key, with the row's own money numbers.
const key = new Function('inventoryProfitStats', src.slice(src.indexOf('function inventorySortKey('), src.indexOf('}', src.indexOf("return String(i[col]??'').toLowerCase();")) + 1) + 'return inventorySortKey;')(i => i.money);
const items = [{ name: 'B', qty: 0, money: { list: 12, cost: 3, profit: 9 } }, { name: 'A', qty: 5, money: { list: 0, market: 4.99, cost: 2.5, profit: 2.49 } }, { name: 'C', money: { list: 100, cost: 60, profit: 40 } }];
const sortBy = (col, dir) => [...items].sort((a, b) => { const av = key(a, col), bv = key(b, col); return av < bv ? -dir : av > bv ? dir : 0; }).map(i => i.name).join('');
assert.equal(sortBy('market', -1), 'CBA', 'price high to low (the list price, or the market when there is none)');
assert.equal(sortBy('cost', 1), 'ABC');
assert.equal(sortBy('qty', -1), 'ACB', 'a 0 quantity sorts as 0 (no crash); no quantity counts as 1');
assert.equal(sortBy('profit', -1), 'CBA');
assert.equal(sortBy('name', 1), 'ABC');
assert.ok(src.includes("const m=/^col:(\\w+):(-?1)$/.exec(relSort); if(m){ts2.col=m[1];ts2.dir=Number(m[2]);}"));
for (const v of ['col:market:-1', 'col:market:1', 'col:cost:-1', 'col:cost:1', 'col:qty:-1', 'col:qty:1', 'col:profit:-1', 'col:profit:1', 'col:name:1', 'col:added:-1']) assert.ok(html.includes('<option value="' + v + '">'), v);
console.log('Inventory sorts by price, cost, quantity, margin (headings and the SORT menu): passed');
