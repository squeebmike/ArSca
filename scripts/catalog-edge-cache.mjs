// Edge cache for public catalog pages (sports checklists, Pokémon, Secret Lair, MTG).
// Crawlers walk tens of thousands of these pages; serving a stored copy for a day
// keeps Worker CPU (and the Cloudflare bill) down. Browsers keep a page for 5 minutes,
// so a shopper who reloads sees fresh stock sooner than the edge copy expires.
export const EDGE_TTL_SECONDS = 86400;
export const BROWSER_TTL_SECONDS = 300;

export function storeAtEdge(cache, key, response, waitUntil) {
  if(!cache || !response || response.status !== 200 || response.headers.has('Set-Cookie')) return response;
  const stored = new Response(response.clone().body, response);
  stored.headers.set('Cache-Control', 'public, max-age=' + EDGE_TTL_SECONDS);
  const write = cache.put(key, stored).catch(() => {});
  if(waitUntil) waitUntil(write);
  const out = new Response(response.body, response);
  out.headers.set('Cache-Control', 'public, max-age=' + BROWSER_TTL_SECONDS);
  return out;
}

// A stored copy carries the one-day edge lifetime; browsers get the short one.
export function fromEdge(hit) {
  if(!hit) return hit;
  const out = new Response(hit.body, hit);
  out.headers.set('Cache-Control', 'public, max-age=' + BROWSER_TTL_SECONDS);
  return out;
}

export async function catalogEdgeCache(request, ctx, produce) {
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const url = new URL(request.url);
  if(!cache || request.method !== 'GET' || url.searchParams.has('suggest') || url.searchParams.has('reference')) return produce();
  const key = new Request(url.origin + url.pathname + url.search + (url.search ? '&' : '?') + 'edge-cache=v1');
  const hit = await cache.match(key).catch(() => null);
  if(hit) return fromEdge(hit);
  const response = await produce();
  if(!response || response.status !== 200) return response;
  const type = response.headers.get('Content-Type') || '';
  if(!/text\/html|application\/xml/i.test(type)) return response;
  return storeAtEdge(cache, key, response, promise => ctx?.waitUntil?.(promise));
}
