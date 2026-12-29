import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addItemsToWhatnotShow } from '../scripts/whatnot-sync.mjs';

// Store ask (2026-12-29): "I need an add to auction at x in the dashboard. I
// have auction at 50 or 4 .. I need to set prices at x bulk. Say I want
// things to start at $1." Every selected item starts at the one bid typed.
const run = async (auction, cost) => {
  const kv = new Map([['whatnot-link:S:a', { productId:'pa', variantId:'va', price:40, qty:1, published:true }], ['whatnot-link:S:b', { productId:'pb', variantId:'vb', price:5, qty:1, published:true }]]);
  const calls = [];
  const deps = { api:async (m, path, body) => { calls.push([m, path, body]); return { ok:true, status:200, data:{} }; }, storeId:'S', kvGet:async k => kv.get(k) ?? null, kvPut:async (k, v) => { kv.set(k, v); },
    rows:async ids => ids.map(id => ({ id, status:'in_stock', data:{ name:id, sellOnWhatnot:true, quantity:1, cost } })), shape:() => ({ price:40 }) };
  const res = await addItemsToWhatnotShow(['a', 'b'], 'show-1', deps, { auction });
  return { starts:res.map(r => r.startPrice), merch:calls.filter(c => c[1].startsWith('/merchandising/')).map(c => c[2].transaction_type) };
};
{
  const r = await run({ amount:1, min:1, exact:true }, 10);
  assert.deepEqual(r.starts, [1, 1], 'all start at $1, even an item that cost $10');
  assert.deepEqual(r.merch, ['auction', 'auction']);
  assert.deepEqual((await run({ amount:7, min:1, exact:true }, 0)).starts, [7, 7]);
  assert.deepEqual((await run({ percent:50, min:4 }, 10)).starts.map(n => n >= 12), [true, true], 'the 50% / $4 rule still never starts under break-even');
}
const worker = readFileSync(new URL('../cloudflare-worker-full.js', import.meta.url), 'utf8');
assert.ok(worker.includes('auction: whatnotStartAt(parsed.data?.startAt) ? { amount: whatnotStartAt(parsed.data.startAt), min: 1, exact: true }'));
const startAt = new Function(worker.match(/function whatnotStartAt\(v\) \{[^\n]*\}/)[0] + '; return whatnotStartAt;')();
assert.deepEqual([startAt(1), startAt('2.4'), startAt(0), startAt(-3), startAt('x'), startAt(20000)], [1, 2, 0, 0, 0, 0]);
const ui = readFileSync(new URL('../scripts/dashboard-app.js', import.meta.url), 'utf8');
assert.ok(ui.includes('value="fixed"') && ui.includes('id="wn-show-start-at"'), 'AUCTION AT $ choice in the show picker');
assert.ok(ui.includes("kind === 'fixed' ? 'fixed'"));
assert.ok(readFileSync(new URL('../dashboard.html', import.meta.url), 'utf8').includes(`onclick="addSelectedToWhatnotShowPicker('fixed')"`), 'bulk bar button');
console.log('Whatnot auction at $X: passed');
