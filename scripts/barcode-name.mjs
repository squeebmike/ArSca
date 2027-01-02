// WHAT IS THIS BARCODE? (store, 2027-01-02: "I scanned the bar code in google and it knew what it was.. so how can
// you make it so I scan the bar code. Get the secret lair and confirm... to add to system?") PriceCharting and Metron
// only know games and comics by UPC; a Secret Lair drop or other sealed product came back empty. This asks a general
// UPC product database (UPCitemdb's free lookup: no key, about 100 lookups a day) for the product's name, then the
// name is searched like a typed query. Answers are cached for 30 days so the daily allowance goes a long way, and a
// barcode the store has already confirmed never gets here (the saved match answers first).
export const UPC_NAME_URL = 'https://api.upcitemdb.com/prod/trial/lookup?upc=';
const CACHE_DAYS = 30;

// The product database's title, cleaned into a search phrase: no retailer noise, a sensible length.
export function searchPhraseFromTitle(title = '') {
  let t = String(title).replace(/\s+/g, ' ').trim();
  t = t.replace(/\b(sold separately|new|sealed|factory sealed|brand new|free shipping|in hand|ships fast|fast shipping|nib|nisb)\b/gi, ' ')
    .replace(/^\s*[-–—:]+\s*/, '')
    .replace(/[|•·]+/g, ' ').replace(/\s*[-–—,]\s*$/g, '').replace(/\s+/g, ' ').trim();
  // "FOIL - Secret Lair x ..." -> "Secret Lair x ... FOIL": a one- or two-word lead-in goes to the end.
  const lead = t.match(/^(\S+(?:\s\S+)?)\s+[-–—:]\s+(.{12,})$/);
  if (lead) t = lead[2] + ' ' + lead[1];
  return t.split(' ').slice(0, 12).join(' ');
}

// items: UPCitemdb's `items` array. The first one with a title, in the shape the dashboard shows.
export function productNameFromItems(items = [], code = '') {
  const it = (items || []).find(x => x && String(x.title || '').trim());
  if (!it) return null;
  const image = (Array.isArray(it.images) ? it.images : []).find(u => /^https:\/\//i.test(String(u || ''))) || '';
  return { title: String(it.title).trim().slice(0, 200), brand: String(it.brand || '').trim().slice(0, 80), image, barcode: String(it.upc || it.ean || code), source: 'upcitemdb', query: searchPhraseFromTitle(it.title) };
}

// codes: the barcode's candidate forms (UPC-A, EAN-13...). Tries up to two; null when nobody knows it.
export async function lookupBarcodeName(codes = [], { fetchImpl = fetch, cache = (typeof caches !== 'undefined' ? caches.default : null) } = {}) {
  for (const code of (codes || []).filter(c => /^\d{8,14}$/.test(String(c))).slice(0, 2)) {
    const key = new Request('https://cache.local/barcode-name/v1/' + code);
    const hit = cache ? await cache.match(key).catch(() => null) : null;
    if (hit) { const saved = await hit.json().catch(() => null); if (saved?.title) return saved; if (saved) continue; }
    let found = null, known = false;
    try {
      const res = await fetchImpl(UPC_NAME_URL + encodeURIComponent(code), { headers: { Accept: 'application/json' } });
      if (res.ok) { known = true; const data = await res.json().catch(() => ({})); found = productNameFromItems(data.items, code); }
    } catch (_) { /* network trouble: answer nothing, cache nothing */ }
    // Remember both answers ("this is X" and "nobody knows this code"), but not a failed call (rate limit, outage).
    if (cache && known) await cache.put(key, new Response(JSON.stringify(found || { none: true }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=' + CACHE_DAYS * 86400 } })).catch(() => {});
    if (found) return found;
  }
  return null;
}

// Second source: eBay listings carry the barcode (UPC/EAN "GTIN") for most sealed product -- Secret Lair drops
// included -- so a Browse search by GTIN names what the free database doesn't know. `search(code)` returns eBay's
// itemSummaries. The title most listings share wins; seller noise is trimmed. Cached like the first source.
export function productNameFromEbay(items = [], code = '') {
  const list = (items || []).filter(x => x && String(x.title || '').trim());
  if (!list.length) return null;
  const words = t => new Set(searchPhraseFromTitle(t).toLowerCase().split(' ').filter(w => w.length > 2));
  const sets = list.map(x => words(x.title));
  let best = 0, bestScore = -1;
  sets.forEach((s, i) => { const score = sets.reduce((n, o, j) => n + (i === j ? 0 : [...s].filter(w => o.has(w)).length), 0); if (score > bestScore) { best = i; bestScore = score; } });
  const it = list[best];
  const image = [it.image?.imageUrl, it.thumbnailImages?.[0]?.imageUrl].find(u => /^https:\/\//i.test(String(u || ''))) || '';
  // What the same barcode is listed for on eBay right now (USD, fixed price or current bid): the middle price.
  const prices = list.map(x => Number(x.price?.currency === 'USD' || !x.price?.currency ? x.price?.value : NaN)).filter(n => n > 0).sort((a, b) => a - b);
  const mid = prices.length ? (prices.length % 2 ? prices[(prices.length - 1) / 2] : (prices[prices.length / 2 - 1] + prices[prices.length / 2]) / 2) : 0;
  return { title: searchPhraseFromTitle(it.title) || String(it.title).trim().slice(0, 200), brand: '', image, barcode: String(code), source: 'ebay', query: searchPhraseFromTitle(it.title),
    price: Math.round(mid * 100) / 100, priceCount: prices.length, priceLow: prices[0] || 0, priceHigh: prices[prices.length - 1] || 0 };
}

export async function lookupBarcodeNameOnEbay(codes = [], { search, cache = (typeof caches !== 'undefined' ? caches.default : null) } = {}) {
  if (typeof search !== 'function') return null;
  for (const code of (codes || []).filter(c => /^\d{8,14}$/.test(String(c))).slice(0, 2)) {
    const key = new Request('https://cache.local/barcode-name/ebay-v2/' + code);
    const hit = cache ? await cache.match(key).catch(() => null) : null;
    if (hit) { const saved = await hit.json().catch(() => null); if (saved?.title) return saved; if (saved) continue; }
    let items = null;
    try { items = await search(code); } catch (_) { items = null; }
    if (!Array.isArray(items)) continue; // eBay trouble: answer nothing, cache nothing
    const found = productNameFromEbay(items, code);
    if (cache) await cache.put(key, new Response(JSON.stringify(found || { none: true }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=' + (found ? CACHE_DAYS : 3) * 86400 } })).catch(() => {});
    if (found) return found;
  }
  return null;
}
