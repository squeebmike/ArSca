import fs from 'node:fs';
import assert from 'node:assert/strict';
import { cachedPublicCatalog } from '../scripts/public-catalog-cache.mjs';
// 2026-12-04: "Hit the bandwidth on the website again" -- the website catalog (~3,000 rows, ~6 MB) reloaded in full after
// any item edit, ~125 times a day. A reload now asks only for rows edited since the last one and merges them in.

// The cache hands the last snapshot to the loader, and keeps what it returns besides the items (meta).
{
  const kv = new Map();
  const env = { LBA_KV: { get: async (k, t) => (kv.has(k) ? (t === 'json' ? JSON.parse(kv.get(k)) : kv.get(k)) : null), put: async (k, v) => { kv.set(k, v); } } };
  let seen = 'unset';
  await cachedPublicCatalog(env, null, 't', async (_s, saved) => { seen = saved; return { items: [1], at: Date.now(), meta: { maxAt: 'a', count: 1, ids: ['x'] } }; }, { freshMs: 0 });
  assert.equal(seen, null, 'nothing saved yet');
  assert.deepEqual(JSON.parse(kv.get('public-catalog:t')).meta, { maxAt: 'a', count: 1, ids: ['x'] });
  await cachedPublicCatalog(env, null, 't', async (_s, saved) => { seen = saved; return { items: [2], at: Date.now() }; }, { freshMs: 0 });
  assert.deepEqual(seen.meta, { maxAt: 'a', count: 1, ids: ['x'] }, 'the next load gets the snapshot');
}

// The delta: changed rows merged, a now-unlisted one dropped, a deletion (lower count) means a full reload.
const w = fs.readFileSync('cloudflare-worker-full.js', 'utf8');
const src = w.slice(w.indexOf('async function fetchStorefrontDelta('), w.indexOf('\n}\n', w.indexOf('async function fetchStorefrontDelta(')) + 2);
const make = (rows, count) => new Function('supabaseAdminFetch', 'shapeStorefrontItem', 'storefrontProjectedRow', 'storefrontListable', 'ITEM_DETAIL_STORE_ID', src + 'return fetchStorefrontDelta;')(
  async (_env, path) => path.includes('updated_at=gt.') ? { response: { ok: true }, data: rows } : { response: { ok: true, headers: { get: () => '0-0/' + count } }, data: [] },
  r => ({ id: r.id, name: r.data.name, updatedAt: r.updated_at, listed: r.data.listed }), r => r, i => i.listed !== false, 'S');
const prev = { items: [{ id: 'a', name: 'A', updatedAt: '1' }, { id: 'b', name: 'B', updatedAt: '2' }], meta: { ids: ['a', 'b', 'c'], maxAt: '2', count: 3 } };
const changed = [{ id: 'a', updated_at: '3', data: { name: 'A2' } }, { id: 'b', updated_at: '4', data: { name: 'B', listed: false } }, { id: 'd', updated_at: '5', data: { name: 'D' } }];
const d = await make(changed, 4)({}, prev);
assert.deepEqual(d.items.map(i => i.name), ['D', 'A2'], 'edited one replaced, unlisted one gone, new one in, newest first');
assert.deepEqual(d.meta.ids.sort(), ['a', 'b', 'c', 'd']); assert.equal(d.meta.count, 4); assert.equal(d.meta.maxAt, '5');
assert.equal(await make(changed, 3)({}, prev), null, 'a row deleted: the whole catalog');
assert.equal(await make([], 3)({}, { items: [] }), null, 'no snapshot meta: the whole catalog');
assert.ok(w.includes('(sharedSignal,saved)=>fetchAllListableStorefrontItems(env,{signal:sharedSignal},saved||{})'));
console.log('Website catalog reloads only what changed: passed');
