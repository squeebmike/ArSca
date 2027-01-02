// A pasted PriceCharting product link -> that exact product, found through PriceCharting's catalog search when the
// product page itself can't be read. Links are compared with only letters and digits kept, because PriceCharting's
// own link drops characters the set name has ("Pokemon Chinese CSV9.5C" -> /game/pokemon-chinese-csv95c/).
export function pcLinkKey(value = '') {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function pcLinkParts(link = '') {
  let path = '';
  try { path = new URL(link).pathname; } catch (_) { return null; }
  const m = path.match(/^\/game\/([^/]+)\/([^/]+)/);
  if (!m) return null;
  return { consoleSlug: decodeURIComponent(m[1]).toLowerCase(), productSlug: decodeURIComponent(m[2]).toLowerCase() };
}

export function pcLinkQueries(parts) {
  if (!parts) return [];
  const words = s => s.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  const product = words(parts.productSlug), consoleWords = words(parts.consoleSlug);
  const lang = (consoleWords.match(/\b(chinese|japanese|korean|german|french|italian|spanish|portuguese)\b/) || [])[1] || '';
  return [...new Set([consoleWords + ' ' + product, lang ? product + ' ' + lang : '', product].map(q => q.trim()).filter(Boolean))];
}

export function pcProductMatchesLink(p = {}, parts) {
  if (!parts) return false;
  const name = p['product-name'] || p.productName || '', consoleName = p['console-name'] || p.consoleName || '';
  return pcLinkKey(name) === pcLinkKey(parts.productSlug) && pcLinkKey(consoleName) === pcLinkKey(parts.consoleSlug);
}

// search(q) -> { products: [...] } (PriceCharting /api/products). At most three searches, stops at the first match.
export async function pcProductByLinkSearch(link, search) {
  const parts = pcLinkParts(link);
  for (const q of pcLinkQueries(parts)) {
    const data = await search(q).catch(() => null);
    const hit = (data?.products || []).find(p => pcProductMatchesLink(p, parts));
    if (hit) return hit;
  }
  return null;
}
