// AFFILIATE LINKS + CLICK COUNT (store, 2027-01-01: "I dont think we have been paid by ebay affliate or tcgplayer
// ever ... Track the clicks?"). Links the site builds for the eBay Partner Network and TCGplayer (Impact) go through
// /go/ebay or /go/tcg on our own domain: the Worker counts the click, then sends the shopper straight on to the
// tagged link. No eBay or TCGplayer API call is ever made for a link -- they are plain search/cart URLs.

export const EBAY_CAMPAIGN_FALLBACK = '5339046175';
export const TCG_PARTNER_BASE = 'https://partner.tcgplayer.com/k443Ov';

// An eBay search for the exact words, tagged with the store's EPN campaign.
export function ebaySearchAffiliateUrl(words, campaignId = EBAY_CAMPAIGN_FALLBACK) {
  const q = String(words || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!q || !/^\d+$/.test(String(campaignId || ''))) return '';
  const url = new URL('https://www.ebay.com/sch/i.html');
  url.searchParams.set('_nkw', q);
  url.searchParams.set('mkcid', '1'); url.searchParams.set('mkrid', '711-53200-19255-0'); url.searchParams.set('siteid', '0');
  url.searchParams.set('campid', String(campaignId)); url.searchParams.set('toolid', '10001'); url.searchParams.set('mkevt', '1');
  return url.href;
}

// TCGplayer's mass entry page with the whole list in its cart form, through the store's partner link.
export function tcgMassEntryUrl(rows = []) {
  const lines = (rows || []).map(r => [Math.max(1, Math.min(250, Math.floor(Number(r.qty) || 1))), String(r.name || '').replace(/\|/g, ' ').trim()]).filter(([, n]) => n).slice(0, 250);
  if (!lines.length) return '';
  const target = 'https://www.tcgplayer.com/massentry?productline=Magic&c=' + lines.map(([q, n]) => q + ' ' + n).join('||');
  return TCG_PARTNER_BASE + '?u=' + encodeURIComponent(target);
}

// Only our own tagged links may be sent through /go (no open redirect).
export function goTarget(network, to, campaignId = EBAY_CAMPAIGN_FALLBACK) {
  let url;
  try { url = new URL(String(to || '')); } catch { return ''; }
  if (url.protocol !== 'https:') return '';
  if (network === 'ebay') return url.hostname === 'www.ebay.com' && url.searchParams.get('campid') === String(campaignId) ? url.href : '';
  if (network === 'tcg') return url.hostname === 'partner.tcgplayer.com' ? url.href : '';
  return '';
}

export function goLink(network, to, src = '') {
  if (!to) return '';
  return '/go/' + network + '?to=' + encodeURIComponent(to) + (src ? '&src=' + encodeURIComponent(String(src).slice(0, 60)) : '');
}

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse/i;

// GET /go/ebay|tcg?to=...&src=... -> count it (people only) and 302 on.
export async function handleGo(request, env, ctx, { supabaseAdminFetch, storeId }) {
  const url = new URL(request.url);
  const network = url.pathname.replace(/\/+$/, '').split('/').pop();
  const target = goTarget(network, url.searchParams.get('to'), env.EBAY_PARTNER_CAMPAIGN_ID || EBAY_CAMPAIGN_FALLBACK);
  if (!target) return new Response('Link not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const ua = request.headers.get('User-Agent') || '';
  if (!BOT.test(ua) && typeof supabaseAdminFetch === 'function' && env.SUPABASE_URL) {
    const row = { store_id: storeId, network, source: String(url.searchParams.get('src') || '').slice(0, 60) || null, target: target.slice(0, 500), referrer: String(request.headers.get('Referer') || '').slice(0, 300) || null };
    ctx?.waitUntil?.(supabaseAdminFetch(env, 'affiliate_clicks', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) }).catch(() => {}));
  }
  return new Response(null, { status: 302, headers: { Location: target, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer-when-downgrade', 'X-Robots-Tag': 'noindex' } });
}
