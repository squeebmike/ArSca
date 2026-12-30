import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { loadMtgSetCards } from '../scripts/mtg/mtg-set-cards.mjs';
import { catalogEdgeCache, storeAtEdge } from '../scripts/catalog-edge-cache.mjs';

// Per-set MTG ranges: only the requested set's bytes are read and unzipped.
{
  const a = gzipSync('{"setCode":"aaa","name":"One"}\n{"setCode":"aaa","name":"Two"}\n');
  const b = gzipSync('{"setCode":"bbb","name":"Three"}\n');
  const blob = Buffer.concat([a, b]);
  const index = { format:'gzip-member-per-set', sets:{ aaa:{ offset:0, length:a.length, count:2 }, bbb:{ offset:a.length, length:b.length, count:1 } } };
  const reads = [];
  const bucket = { async get(key, opts) {
    reads.push([key, opts?.range]);
    if(key === 'mtg/v/cards-by-set-index.json') return { json:async () => index };
    if(key === 'mtg/v/cards-by-set.gz') { const r = opts.range; return { body:new Blob([blob.subarray(r.offset, r.offset + r.length)]).stream() }; }
    return null;
  } };
  const files = { cardsBySet:{ path:'mtg/v/cards-by-set.gz', sha256:'x' }, cardsBySetIndex:{ path:'mtg/v/cards-by-set-index.json', sha256:'y' } };
  let fellBack = false;
  const rows = await loadMtgSetCards(bucket, files, 'BBB', async () => { fellBack = true; return []; });
  assert.deepEqual(rows.map(r => r.name), ['Three']);
  assert.equal(fellBack, false);
  assert.deepEqual(reads.at(-1), ['mtg/v/cards-by-set.gz', { offset:a.length, length:b.length }]);
  assert.deepEqual(await loadMtgSetCards(bucket, files, 'zzz', async () => ['fallback']), [], 'unknown set has no cards');
  assert.deepEqual(await loadMtgSetCards(bucket, {}, 'aaa', async () => ['fallback']), ['fallback'], 'older bundle falls back');
}

// Edge cache: a day at the edge, five minutes in the browser, served from cache on the next hit.
{
  const store = new Map();
  const cache = { async match(req) { return store.get(req.url)?.clone() || undefined; }, async put(req, res) { store.set(req.url, res); } };
  globalThis.caches = { default:cache };
  let renders = 0;
  const page = () => { renders++; return new Response('<h1>hi</h1>', { headers:{ 'Content-Type':'text/html', 'Cache-Control':'no-store' } }); };
  const req = new Request('https://www.themanapocket.com/baseball/x');
  const waits = [];
  const first = await catalogEdgeCache(req, { waitUntil:p => waits.push(p) }, page);
  await Promise.all(waits);
  assert.equal(first.headers.get('Cache-Control'), 'public, max-age=300');
  assert.equal(await first.text(), '<h1>hi</h1>');
  const stored = [...store.values()][0];
  assert.equal(stored.headers.get('Cache-Control'), 'public, max-age=86400');
  const second = await catalogEdgeCache(req, {}, page);
  assert.equal(await second.text(), '<h1>hi</h1>');
  assert.equal(second.headers.get('Cache-Control'), 'public, max-age=300', 'cached copy still tells browsers 5 minutes');
  assert.equal(renders, 1, 'second visit served from the edge');
  const suggest = await catalogEdgeCache(new Request('https://www.themanapocket.com/sports/checklists?suggest=a'), {}, page);
  assert.equal(renders, 2, 'search suggestions are not cached');
  await catalogEdgeCache(new Request('https://www.themanapocket.com/baseball/missing'), {}, () => new Response('nope', { status:404, headers:{ 'Content-Type':'text/html' } }));
  assert.equal(store.size, 1, 'errors are not cached');
  const withCookie = storeAtEdge(cache, new Request('https://x/y'), new Response('a', { headers:{ 'Set-Cookie':'a=b' } }));
  assert.equal(store.size, 1, 'responses that set cookies are not cached');
  assert.ok(withCookie && suggest);
  delete globalThis.caches;
}
console.log('catalog CPU cache ok');
