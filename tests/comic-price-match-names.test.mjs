import assert from 'node:assert/strict';
import { staffHeaders, withSupabase, answeringStaffLogin } from './helpers/signed-in-worker.mjs';

// (2026-12-16) "Books aren't really getting the dynamic pricing ... it's not really finding them."
// 233 unmatched comics said only "No such product (PriceCharting HTTP 404)" (the barcode miss hid the
// title search), series like "THUNDERCATS (2026)" never matched PriceCharting's "Thundercats", and a
// plain "Cover A" had nothing to pick PriceCharting's "[Larraz]" by.

const sync = await import('../scripts/pricecharting-daily-sync.mjs');
{
  const t = sync.comicTitleHint({ name: 'THUNDERCATS (2026) #1 CVR N INC 1:20 RATIO DAVID COUSENS LINE ART VAR -- David Cousens' });
  assert.equal(t.series, 'THUNDERCATS');
  assert.equal(t.issue, '1');
  assert.match(t.cover, /COUSENS/);
  assert.doesNotMatch(t.cover, /2026/);
  const g = sync.comicTitleHint({ name: 'Godzilla: Revenge of the Deadzone [Kai-Sei Era] #1 Cover A (Tunica)', focComicDetail: { coverArtists: '["Pablo Tunica"]' } });
  assert.equal(g.series, 'Godzilla: Revenge of the Deadzone');
  assert.equal(g.cover, 'Cover A (Tunica)');
  assert.deepEqual(g.artists, ['Pablo Tunica']);
  assert.equal(sync.comicTitleHint({ name: 'Disney The Haunted Mansion Issue #1' }).series, 'Disney The Haunted Mansion');
  assert.equal(sync.comicTitleHint({ name: 'AVENGERS #2' }).artists, undefined, 'no artist, no field');
}

const products = {
  asm: [
    { id: '9001', 'product-name': 'Amazing Spider-Man #1001 [Larraz Virgin]', 'console-name': 'Comic Books Amazing Spider-Man', 'loose-price': 2500 },
    { id: '9002', 'product-name': 'Amazing Spider-Man #1001 [Larraz]', 'console-name': 'Comic Books Amazing Spider-Man', 'loose-price': 600 },
    { id: '9003', 'product-name': 'Amazing Spider-Man #1001 [Campbell]', 'console-name': 'Comic Books Amazing Spider-Man', 'loose-price': 900 },
  ],
  tc: [
    { id: '9101', 'product-name': 'Thundercats (2026) #1', 'console-name': 'Comic Books Thundercats', 'loose-price': 500 },
    { id: '9102', 'product-name': 'Thundercats Cheetara #1', 'console-name': 'Comic Books Thundercats Cheetara', 'loose-price': 500 },
  ],
  av: [
    { id: '9201', 'product-name': 'Avengers #2 [Young]', 'console-name': 'Comic Books Avengers', 'loose-price': 500 },
    { id: '9202', 'product-name': 'Avengers #2 [Allen]', 'console-name': 'Comic Books Avengers', 'loose-price': 500 },
  ],
};
const originalFetch = globalThis.fetch, originalCaches = globalThis.caches;
globalThis.caches = { default: { match: async () => null, put: async () => {} } };
let searchStatus = 200;
globalThis.fetch = answeringStaffLogin(async input => {
  const url = new URL(String(input));
  const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  if (url.hostname.endsWith('pricecharting.com') && url.pathname === '/api/product') return reply({ status: 'error', 'error-message': 'No such product' }, 404);
  if (url.hostname.endsWith('pricecharting.com') && url.pathname === '/api/products') {
    if (searchStatus !== 200) return reply({ status: 'error', 'error-message': 'Too many requests' }, searchStatus);
    const q = String(url.searchParams.get('q') || '').toLowerCase();
    return reply({ status: 'success', products: q.includes('spider') ? products.asm : q.includes('thundercats') ? products.tc : q.includes('avengers') ? products.av : [] });
  }
  return reply({});
});
try {
  const { default: api } = await import('../cloudflare-worker-full.js');
  const env = withSupabase({ PRICECHARTING_TOKEN: 'test-only' });
  const post = async body => (await api.fetch(new Request('https://worker.test/pricing/pricecharting/comics/by-upc', { method: 'POST', headers: staffHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(body) }), env, { waitUntil() {} })).json();
  const data = await post({ items: [
    { key: 'asm', upc: '75960620946800111', series: 'AMAZING SPIDER-MAN', issue: '1001', cover: 'Cover A', artists: ['Pepe Larraz'] },
    { key: 'tc', series: 'THUNDERCATS (2026)', issue: '1', cover: '' },
    { key: 'av', upc: '75960620000000211', series: 'AVENGERS', issue: '2', cover: 'Cover A' },
    { key: 'none', upc: '12345678901200111', series: 'NOBODY HAS THIS', issue: '1', cover: '' },
  ] });
  assert.equal(data.products.asm.ok, true, JSON.stringify(data.products.asm));
  assert.equal(data.products.asm.product.productId, '9002', 'the catalog artist picks "[Larraz]" -- never the Virgin');
  assert.equal(data.products.tc.ok, true, JSON.stringify(data.products.tc));
  assert.equal(data.products.tc.product.productId, '9101', '"(2026)" no longer blocks the series match');
  assert.equal(data.products.av.ok, false);
  assert.match(data.products.av.error, /^PriceCharting lists AVENGERS #2 but no single cover matched/, 'the barcode 404 no longer hides what the title search found');
  assert.match(data.products.none.error, /^No PriceCharting comic for NOBODY HAS THIS #1 yet/);

  searchStatus = 429;
  const paused = await post({ items: [{ key: 'p', series: 'SOMETHING NEW', issue: '3', cover: '' }] });
  assert.equal(paused.products.p.ok, false);
  assert.doesNotMatch(paused.products.p.error, /No PriceCharting comic/, 'a paused search is not "no comic yet"');
} finally {
  globalThis.fetch = originalFetch; globalThis.caches = originalCaches;
}
console.log('comic price match name checks passed');
