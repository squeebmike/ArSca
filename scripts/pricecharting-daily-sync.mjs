// Daily comic and sports price update on the Worker's schedule (store,
// 2026-10-31: "Have all prices been running automatically each day after the
// sources have their new prices?" -- comics, sports and Magic last updated
// 10/28: their update only ran when a dashboard was open after 3 AM).
//
// Same rules as the dashboard's SYNC COMIC PRICES / SYNC SPORTS PRICES, for
// every in-stock comic and sports card with an exact PriceCharting product:
//   comics -- the raw guide (adjusted for condition), or the nearest graded
//             guide for a slab (comicSyncedGuidePrice on the dashboard);
//             a book with no link is looked up by its full barcode, then by
//             series + issue + cover (the Worker's /comics/by-upc).
//   sports -- the ungraded guide, or the slab's grade (pcGradeBucket).
// A change under 10% is applied; a bigger one -- and any comic found only by
// its title -- waits in PRICE SYNC for review. A batch each hour from 3 AM
// Pacific until all are checked. Cards with no PriceCharting link are left to
// the dashboard's own sync (it searches by name).
import { pacificDay, pacificHour, SMALL_CHANGE_PCT, autoApplies, markPriceReview } from './pokemon-daily-sync.mjs';

// BETTER MATCHES (2026-11-30: "Any way to get more accurate prices and matches?" -- a regular Jean Grey #1 Ito cover was
// matched by title to the $199.99 1:100 virgin). A title match is thrown out when the cover's kind doesn't agree:
// a ratio (and its number), virgin, foil, sketch/blank, facsimile, newsstand, a reprint -- on one side and not the other.
// Covers named in brackets on PriceCharting ("[Ito Virgin 1:100]") also need one of their names in ours.
const KIND_WORDS = { virgin: /\bvirgin\b/i, foil: /\bfoil\b/i, sketch: /\b(sketch|blank)\b/i, facsimile: /\bfacsimile\b/i, newsstand: /\bnewsstand\b/i, reprint: /\b(2nd|second|3rd|third)\s+print/i };
const GENERIC = /^(cover|cvr|variant|var|edition|the|and|of|by|art|ratio|incentive|inc|regular|main|standard|copy|copies|issue|comic|comics|book|marvel|dc|image|boom|idw|dynamite|connecting|homage|color|block|black|white|red|blue|green|gold|silver|card|stock|cardstock|wraparound|virgin|foil|sketch|blank|[a-z])$/i;
// (2026-12-01: "That Ito Jean Grey isn't the virgin. I don't have 21 at 199 per") The ratio and the kind of cover --
// virgin, foil, sketch, facsimile, newsstand, 2nd print -- have to agree on EVERY match, a barcode or a saved link
// included: publishers put one barcode on a cover and its virgin, and PriceCharting stores it on both.
export function kindMismatch(ours = '', theirs = '') {
  const a = String(ours), b = String(theirs);
  const ratio = t => (t.match(/\b1\s*:\s*(\d{1,4})\b/) || [])[1] || '';
  if (ratio(a) && ratio(b) && ratio(a) !== ratio(b)) return 'ratio';
  for (const [k, re] of Object.entries(KIND_WORDS)) if (re.test(a) !== re.test(b)) return k;
  return '';
}
export function variantMismatch(ours = '', theirs = '') {
  const a = String(ours), b = String(theirs);
  const ratio = t => (t.match(/\b1\s*:\s*(\d{1,4})\b/) || [])[1] || '';
  if (ratio(a) !== ratio(b)) return 'ratio';
  for (const [k, re] of Object.entries(KIND_WORDS)) if (re.test(a) !== re.test(b)) return k;
  const bracket = (b.match(/\[([^\]]+)\]/) || [])[1] || '';
  const names = bracket.split(/[\s,/&.-]+/).filter(w => w.length >= 3 && !GENERIC.test(w));
  if (names.length && !names.some(w => new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(a))) return 'cover';
  return '';
}

// (2026-11-30: "the Venom 1 -- it thinks it's the other Venom 1") -- same title, another volume: a title match whose
// year (PriceCharting's "(2018)") is more than a year from ours (the book's year or release date) is thrown out.
export function comicYear(d = {}) {
  const meta = d.comicMetadata || {}, foc = d.focComicDetail || {};
  for (const v of [d.year, d.release_date, foc.storeDate, meta.storeDate, meta.coverDate, meta.year]) { const y = Number(String(v || '').slice(0, 4)); if (y >= 1930 && y <= 2100) return y; }
  return 0;
}
export function yearMismatch(d = {}, product = {}) {
  const ours = comicYear(d), theirs = Number((String(product.productName || '').match(/\((\d{4})\)/) || [])[1] || String(product.releaseDate || '').slice(0, 4)) || 0;
  return ours && theirs && Math.abs(ours - theirs) > 1 ? 'year' : '';
}

// NEW BOOKS WITH NO PRICECHARTING PRICE YET: eBay's sold listings (SoldComps), checked at most once a week a book and a
// few a run. The search is the series, issue and the cover's own names; lots, slabs, signed copies and other covers'
// kinds are left out; the middle sale is the price -- never below the cover price. 8+ sales and a sensible change
// apply by themselves; fewer, or a big jump, wait in PRICE SYNC.
export const SOLD_LOOKUPS_PER_RUN = 12, SOLD_RECHECK_DAYS = 7, SOLD_MIN_SALES = 3, SOLD_AUTO_SALES = 8;
export function comicSoldQuery(d = {}) {
  let t = String(d.name || d.title || '').split(' -- ')[0];
  t = t.replace(/\((?:MR|OF \d+|ONE SHOT|NET|RES)\)/gi, ' ').replace(/\bMarvel\b\s*-\s*PRESALE|-\s*PRESALE|PRESALE/gi, ' ')
    .replace(/\b(?:COVER|CVR)\s+[A-Z]{1,2}\b/gi, ' ').replace(/\b(?:VARIANT|VAR|CARD STOCK|CARDSTOCK)\b/gi, ' ').replace(/\bINC(?:V)?\b/gi, ' ')
    .replace(/[()\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
  return t.slice(0, 90);
}
const BAD_COMP = /\b(lot|lots|set of|bundle|run|collection|cgc|cbcs|pgx|graded|slab|signed|sketched|remark|ss\b|facsimile|tpb|hardcover|omnibus|poster|print run|choose|pick|you pick|complete set|\d+\s*(books|comics|issues))\b/i;
export function soldPriceFromComps(d = {}, comps = []) {
  const ours = [d.name, d.title, d.variant].filter(Boolean).join(' ');
  const issue = (String(d.name || '').match(/#\s*(\d+)/) || [])[1] || '';
  const ok = comps.filter(c => { const t = String(c.title || ''); const p = Number(c.price) || 0;
    return p > 0 && !BAD_COMP.test(t) && (!issue || new RegExp('(#|\\b)' + issue + '\\b').test(t)) && !variantMismatch(ours, t.replace(/\[|\]/g, ' ')); });
  const prices = ok.map(c => Number(c.price)).sort((x, y) => x - y);
  if (prices.length < SOLD_MIN_SALES) return { price: 0, sales: prices.length };
  const mid = prices.length % 2 ? prices[(prices.length - 1) / 2] : (prices[prices.length / 2 - 1] + prices[prices.length / 2]) / 2;
  return { price: Math.round(mid * 100) / 100, sales: prices.length };
}
export function planSold(row, sold, { now = Date.now(), cover = 0 } = {}) {
  const d = row.data || {}, at = new Date(now).toISOString();
  const checked = { ...d, ...floorFields(d, 'comic', null, cover), priceSyncCheckedAt: at, soldCompsCheckedAt: at, soldCompsSales: sold.sales, soldCompsMedian: sold.price || 0 };
  if (!(sold.price > 0)) return { kind: 'no-price', data: checked };
  const fresh = Math.max(sold.price, cover || 0), old = marketOf(d), source = 'eBay sold (' + sold.sales + ' sales)';
  if (old > 0 && Math.abs(fresh - old) < 0.01) return { kind: 'unchanged', data: { ...checked, priceUpdatedAt: at, lastPriceUpdate: at, marketPriceSource: source } };
  const deltaPct = old > 0 ? Math.abs(fresh - old) / old * 100 : 100;
  if (!(old > 0) || sold.sales < SOLD_AUTO_SALES || !autoApplies(old, fresh)) {
    return { kind: 'review', data: checked, proposal: { itemId: row.id, name: d.name || '', oldPrice: old, newPrice: fresh, deltaPct: Math.round(deltaPct * 10) / 10, direction: fresh >= old ? 'up' : 'down',
      mode: 'comic-live', source, matchStatus: 'eBay sold listings -- ' + sold.sales + ' sales (check the cover)', pricePath: 'ebay.sold.median', lastUpdated: at, at } };
  }
  const locked = Number(d.priceOverride || 0) > 0;
  const list = locked ? {} : { salePrice: ruled(fresh, d.priceRule), listPrice: ruled(fresh, d.priceRule) };
  return { kind: 'applied', oldPrice: old, newPrice: fresh, data: { ...checked, ...list, market: fresh, price: fresh, displayPrice: fresh, marketPrice: fresh, rawMarketPrice: fresh,
    lastMarketPrice: old, previousMarketPrice: old, marketPriceSource: source, priceSource: source + ' server sync', priceSyncRequestPath: 'ebay.sold.median', lastPriceUpdate: at, priceUpdatedAt: at, stalePrice: false, livePriceStatus: 'live' } };
}

export function withMatchMiss(data = {}, why = '', now = Date.now(), deepAt = 0) {
  if (!why) { if (!data.priceMatchMiss) return data; const { priceMatchMiss, ...rest } = data; return rest; }
  return { ...data, priceMatchMiss: { why, at: new Date(now).toISOString(), ...(deepAt > 0 ? { deepAt: new Date(deepAt).toISOString() } : {}) } };
}

// The extra artist-name searches (the Worker's /comics/by-upc "deep") cost PriceCharting calls, and PriceCharting's
// "too many requests" pauses every lookup for 45 minutes (2026-12-01: "Why do I hit limits overnight?"). So: at most
// 15 books a run, and a book that still didn't match is searched that way again only after a week.
// (2026-12-16: "it's not really finding them" -- more searches are OK) 30 a run, again after 3 days.
export const DEEP_SEARCHES_PER_RUN = 30, DEEP_SEARCH_EVERY_MS = 3 * 86400000;
export function deepSearchDue(d = {}, now = Date.now()) {
  const at = Date.parse(d.priceMatchMiss?.deepAt || '');
  return !Number.isFinite(at) || now - at >= DEEP_SEARCH_EVERY_MS;
}

export const PC_SYNC_BATCH = 80;
export const PC_SYNC_START_HOUR = 3; // Pacific
const IDS_PER_CALL = 40;      // /pricing/pricecharting/products/batch
const LOOKUPS_PER_CALL = 15;  // /pricing/pricecharting/comics/by-upc
const TRANSIENT_LOOKUP = /paused|unavailable|timed? ?out|no answer|PriceCharting (?:429|5\d\d)|invalid price response|too large/i;
const CHUNK = 20;             // looked up, then saved, a group at a time

const SPORTS_CATEGORY = /^(sports?(\s+cards?)?|baseball|basketball|football|hockey|soccer|wrestling|ufc|mma|racing|golf|tennis|boxing)(\s+cards?)?$/i;
const SLAB_RE = /\b(PSA|BGS|BECKETT|CGC|SGC|TAG|HGA|CBCS)\s*(?:GEM\s*(?:MINT|MT)\s*|MINT\s*|PRISTINE\s*)?(10|[1-9](?:\.\d)?)(?![\d.])/i;
const MERCH = /suppl|plush|figure|funko|\bpop\b|toy|apparel|shirt|memorabilia|accessor/i;

function money(v) { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0; }
// THE BUILT-IN FLOOR (store, 2026-12-01: "I need comics to have a built in floor so we don't lose money"). A repriced
// item with a cost and no floor yet gets one: the lowest whole-dollar price that still covers its cost plus $0.50 after
// eBay's 13.25% + order fee -- the dashboard's own automatic floor (DEFAULT_FLOOR_RULES / ebayFloorPrice in
// scripts/dashboard-app.js; the store's floors match it). Every sale price (website, register, eBay) is never under it.
export const DEFAULT_FLOOR = { ebayPct: 13.25, orderFee: 0.30, orderFeeOver10: 0.40, profit: 0.50 };
export function defaultAutoFloor(d = {}) {
  const cost = Number(d.cost || 0);
  if (!(cost > 0) || d.dropship === true || String(d.ownershipType || '') === 'dropship') return 0;
  const solve = fee => (cost + fee + DEFAULT_FLOOR.profit) / (1 - DEFAULT_FLOOR.ebayPct / 100);
  let price = solve(DEFAULT_FLOOR.orderFee);
  if (price > 10) price = solve(DEFAULT_FLOOR.orderFeeOver10);
  return Math.ceil(price - 1e-9);
}
// (2026-12-01: "The built in floor should be cover price for non ratio books") A regular comic's floor is its cover
// price; a ratio/incentive book (or one whose cover price isn't known) keeps the cost floor above. A book that cost more
// than its cover keeps the cost floor too, so it never sells at a loss. The store's own minimum (minPrice) is separate
// and always wins when higher.
export function comicFloor(d = {}, sku = null, cover = 0) {
  const price = money(cover) || comicCoverPrice(d, sku);
  if (!(price > 0) || comicIsIncentive(d, sku)) return { floor: defaultAutoFloor(d), cover: price };
  return { floor: Number(d.cost || 0) > price ? defaultAutoFloor(d) : price, cover: price };
}
// Comics: the floor follows the rule above every check, and the cover price is kept on the item (the dashboard reads
// it). Everything else: only a missing floor is filled -- one already set is kept.
function floorFields(d = {}, kind = '', sku = null, cover = 0) {
  if (kind === 'comic' && !(d.dropship === true || String(d.ownershipType || '') === 'dropship')) {
    const { floor, cover: price } = comicFloor(d, sku, cover);
    const out = {};
    if (price > 0 && !(money(d.coverPrice) > 0)) out.coverPrice = price;
    if (floor > 0 && money(d.autoFloor) !== floor) out.autoFloor = floor;
    return out;
  }
  const floor = Number(d.autoFloor || 0) > 0 ? 0 : defaultAutoFloor(d); return floor > 0 ? { autoFloor: floor } : {};
}
function marketOf(d = {}) { for (const v of [d.marketPrice, d.rawMarketPrice, d.market, d.price, d.displayPrice]) { const n = money(v); if (n > 0) return n; } return 0; }
function ruled(market, rule) {
  const bump = Math.max(market * (Number(rule?.pct) || 0) / 100, Number(rule?.flat) || 0, 0);
  return market > 0 ? Math.ceil(market + bump - 1e-9) : 0;
}

export function syncKind(row = {}) {
  const d = row.data || {};
  if (row.status !== 'in_stock' || d.archivedAt) return '';
  // None left (store, 2026-12-14: "We should only do in stock books").
  if (Number(d.quantity ?? d.qty ?? 1) <= 0) return '';
  if (d.dropship === true || d.ownershipType === 'supplier') return '';
  if (/^foc_presale/.test(String(d.source || ''))) return ''; // sells at the preorder price until received
  const cat = String(d.category || '').trim();
  if (/comic/i.test(cat)) return 'comic';
  if (SPORTS_CATEGORY.test(cat)) return 'sports';
  // Video games, and trading cards nothing free can price (graded, or not
  // linked to TCGplayer) -- Crull001's import, 2026-11-05: "Use my
  // pricecharting ... His video games should connect to pricecharting".
  if (VIDEO_GAME_CATEGORY.test(cat)) return 'game';
  if (TCG_CATEGORY.test(cat) && (gradingOf(d).grade || !tcgIdOf(d))) return 'tcg';
  return '';
}
const VIDEO_GAME_CATEGORY = /^video\s*games?$/i;
const TCG_CATEGORY = /^(pok[eé]mon|magic|mtg|yu-?gi-?oh|disney lorcana|lorcana|one piece|tcg)\b/i;
function tcgIdOf(d = {}) {
  const refs = d.externalRefs && typeof d.externalRefs === 'object' ? d.externalRefs : {};
  return /^\d+$/.test(String(d.tcgPlayerId || d.tcgplayerId || refs.tcgPlayerId || '').trim()) || /tcgplayer\.com\/product\/\d+/i.test(String(d.tcgPlayerUrl || ''));
}
// A video game's guide price: complete-in-box, new/sealed, or loose.
export function gameGuidePrice(d = {}, product = {}) {
  const prices = product.prices || {}, cfg = [d.configuration, d.condition, d.variant].filter(Boolean).join(' ').toLowerCase();
  const [path, label] = /complete|\bcib\b|box and manual/.test(cfg) ? ['grade7', 'complete in box'] : /\bnew\b|sealed/.test(cfg) ? ['grade8', 'new'] : ['ungraded', 'loose'];
  const price = Number(prices[path] || 0);
  return price > 0 ? { price, path: 'prices.' + path, label: 'PriceCharting ' + label } : null;
}
export function checkedToday(d = {}, now = Date.now()) {
  return !!d.priceSyncCheckedAt && pacificDay(d.priceSyncCheckedAt) === pacificDay(now);
}

// The exact PriceCharting product saved on the item.
export function pricechartingIdOf(kind, d = {}) {
  if (kind === 'comic') {
    const meta = d.comicMetadata || {}, cover = meta.selectedCover || d.selectedComicCover || {}, refs = d.externalRefs || {};
    const id = String(d.pricechartingProductId || d.providerProductId || meta.pricechartingProductId || cover.pricechartingProductId || refs.pricechartingProductId || '').trim();
    return /^\d+$/.test(id) ? id : '';
  }
  const id = [d.pricechartingProductId, d.sourceProductId].map(v => String(v || '').trim()).find(v => /^\d+$/.test(v));
  if (id) return id;
  return (String(d.providerUrl || '').match(/^https?:\/\/(?:www\.)?(?:pricecharting|sportscardspro)\.com\/game\/(\d+)\/?(?:[?#].*)?$/i) || [])[1] || '';
}
export function comicFullUpc(d = {}) {
  const digits = String(d.upc || d.barcode || '').replace(/\D/g, '');
  return digits.length === 17 ? digits : '';
}
// Same as comicInventoryTitleHint on the dashboard.
export function comicTitleHint(d = {}) {
  const detail = d.focComicDetail || {}, meta = d.comicMetadata || {};
  const name = String(d.name || d.title || '').replace(/\s+/g, ' ').trim();
  // (2026-12-02: "It's right there ... why is it not connected?") 174 unmatched books had no series at all, so no title
  // search ever ran -- the series now comes from the name ("AMAZING SPIDER-MAN #1001 ..."), and a leading "The" goes
  // ("THE AMAZING SPIDER-MAN" is PriceCharting's "Amazing Spider-Man").
  const nameSeries = (name.split(' -- ')[0].match(/^(.*?)\s*#\s*\d/) || [])[1] || '';
  const seriesRaw = String(d.series || meta.seriesName || meta.series || detail.seriesName || nameSeries || '').replace(/\s+/g, ' ').trim().replace(/^the\s+/i, '');
  // (2026-12-16) PriceCharting never has the store's "(2026)", "[Kai-Sei Era]" or a trailing "Issue" on a series.
  const series = seriesRaw.replace(/\[[^\]]*\]/g, ' ').replace(/\(\s*(?:(?:19|20)\d{2}|one[\s-]*shot)\s*\)/gi, ' ').replace(/\s+issue\s*$/i, '').replace(/\s+/g, ' ').trim();
  if (!series) return null;
  let issue = String(d.issue || d.issueNumber || meta.number || meta.issueNumber || detail.number || '').replace(/^#/, '').trim();
  if (!issue) issue = (name.match(/#\s*(\d+(?:\.\d+)?[a-z]?)\b/i) || [])[1] || '';
  const escaped = seriesRaw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const cover = [name.replace(new RegExp(escaped, 'i'), ' ').replace(/^.*?#\s*\d+(?:\.\d+)?[a-z]?\b/i, ' '), d.variant || '']
    .join(' ').replace(/#\s*\d+(?:\.\d+)?[a-z]?\b/i, ' ').replace(/--/g, ' ').replace(/\s+/g, ' ').trim();
  // The catalog's cover artist: PriceCharting names covers by the artist's last name ("[Larraz]").
  let artists = detail.coverArtists ?? meta.coverArtists ?? d.coverArtist ?? '';
  if (typeof artists === 'string') { try { artists = /^\s*\[/.test(artists) ? JSON.parse(artists) : artists.split(/\s*[,;&]\s*/); } catch (_) { artists = []; } }
  artists = (Array.isArray(artists) ? artists : []).map(a => String(a || '').trim()).filter(Boolean).slice(0, 4);
  return { series, issue: issue || '1', cover, ...(artists.length ? { artists } : {}) };
}
export function gradingOf(d = {}) {
  const grader = String(d.grader || d.grading_company || '').trim(), grade = String(d.grade || '').trim();
  if (grader && grade) return { grader, grade };
  if (MERCH.test(String(d.category || ''))) return { grader, grade };
  const m = [d.selectedGrade, d.name, d.cardName].map(v => String(v || '').match(SLAB_RE)).find(Boolean);
  return m ? { grader: grader || m[1], grade: grade || m[2] } : { grader, grade };
}
// Same buckets as pcGradeBucket on the dashboard.
export function pcGradeBucket(company = '', grade = '') {
  const g = String(grade || '').toLowerCase().replace(/^(psa|bgs|cgc|sgc)\s*/, '').replace(/[^0-9.]/g, '');
  const c = String(company || '').toLowerCase();
  if (g === '10' && (c.includes('bgs') || c.includes('beckett'))) return 'bgs10';
  if (g === '10' && c.includes('cgc')) return 'cgc10';
  if (g === '10' && c.includes('sgc')) return 'sgc10';
  if (g === '10') return 'psa10';
  if (g === '9.5') return 'grade9_5';
  if (g.startsWith('9')) return 'grade9';
  if (g.startsWith('8')) return 'grade8';
  if (g.startsWith('7')) return 'grade7';
  return '';
}
// Same as comicSyncedGuidePrice on the dashboard.
export function comicGuidePrice(d = {}, product = {}) {
  const prices = product.comicPrices || {};
  const meta = d.comicMetadata || {};
  const slabbed = !!(d.isSlabbed || d.is_slabbed || meta.isSlabbed || d.grader || d.certNumber || d.cert_number);
  const numeric = Number(d.numericGrade || d.grade || d.comic_grade || meta.numericGrade || 0);
  if (slabbed && numeric) {
    const nearest = [['grade4', 4], ['grade6', 6], ['grade8', 8], ['grade9_2', 9.2], ['grade9_4', 9.4], ['grade9_8', 9.8], ['grade10', 10]]
      .filter(([k]) => Number(prices[k] || 0) > 0).sort((a, b) => Math.abs(a[1] - numeric) - Math.abs(b[1] - numeric))[0];
    return nearest ? { price: Number(prices[nearest[0]]), path: 'comicPrices.' + nearest[0], label: 'PriceCharting graded ' + nearest[1] + ' guide' } : null;
  }
  const raw = Number(prices.ungraded || 0);
  if (!raw) return null;
  const condition = String(d.conditionText || meta.conditionText || d.condition || 'Near Mint');
  const factors = { Poor: .20, Fair: .30, Good: .45, 'Very Good': .60, Fine: .75, 'Very Fine': .90, 'Near Mint': 1, NM: 1, LP: .90, MP: .75, HP: .45, DMG: .20 };
  const factor = Number(factors[condition] ?? 1);
  return { price: Math.round(raw * factor * 100) / 100, path: 'comicPrices.ungraded' + (factor === 1 ? '' : ' * ' + condition + ' condition estimate'), label: 'PriceCharting raw guide' + (factor === 1 ? '' : ' · ' + condition + ' estimate') };
}
// Cover-price fallback (store, 2026-11-01: "do the cover price fallback").
// A comic PriceCharting has no price for yet (most new releases) and that has
// no price of any kind -- no market, sale price, floor or override -- gets
// its cover price as its floor, so it can sell on the website and Whatnot.
// Ratio / incentive variants and foils start higher (store, same day: "Ratio
// and foils should have higher default prices than the cover"), in line with
// the floors the store set on its own ratio books (1:10 $12-15, 1:25 $23-44,
// foils $10):
//   1:N ratio -> cover x (1 + N/5)   (1:10 = 3x, 1:25 = 6x)
//   foil      -> cover x 2
//   both      -> the higher one
// rounded up to the dollar. A ratio book with no number found counts as 1:10.
// With no cover price known, the book is listed as needing a price.
const INCENTIVE_RE = /\b1\s*:\s*\d+\b|\bratio\b|\binc(?:v|entive)?\b|\bRI\b/i;
const RATIO_NUM_RE = /\b1\s*:\s*(\d{1,4})\b|\bRI\b\s*\(?\s*(\d{1,4})\b/i;
const FOIL_RE = /\bfoil\b/i;
export function comicDefaultPrice(d = {}, sku = null, cover = comicCoverPrice(d, sku)) {
  if (!(cover > 0)) return null;
  const text = [d.name, d.title, d.variant].filter(Boolean).join(' ');
  const incentive = comicIsIncentive(d, sku);
  const m = text.match(RATIO_NUM_RE);
  const n = incentive ? Math.max(2, Number(m?.[1] || m?.[2] || 10)) : 0;
  const ratioX = incentive ? 1 + n / 5 : 1;
  const foilX = FOIL_RE.test(text) ? 2 : 1;
  const x = Math.max(ratioX, foilX);
  if (x === 1) return { price: cover, label: 'Cover price' };
  const why = ratioX >= foilX ? '1:' + n + ' ratio' : 'foil';
  return { price: Math.ceil(cover * x - 1e-9), label: 'Cover price x ' + (Math.round(x * 10) / 10) + ' (' + why + ')' };
}
export function comicHasAnyPrice(d = {}) {
  return [d.marketPrice, d.rawMarketPrice, d.market, d.price, d.displayPrice, d.salePrice, d.listPrice, d.minPrice, d.autoFloor, d.priceOverride].some(v => money(v) > 0);
}
export function comicIsIncentive(d = {}, sku = null) {
  if (sku?.is_incentive === true) return true;
  return INCENTIVE_RE.test([d.name, d.title, d.variant].filter(Boolean).join(' '));
}
export function comicCoverPrice(d = {}, sku = null) {
  const meta = d.comicMetadata || {};
  for (const v of [meta.selectedCover?.coverPrice, d.selectedComicCover?.coverPrice, meta.coverPrice, d.focComicDetail?.coverPrice, d.coverPrice]) { const n = money(v); if (n > 0) return n; }
  return money(Number(sku?.msrp_cents || 0) / 100);
}
export function sportsGuidePrice(d = {}, product = {}) {
  const prices = product.prices || {};
  const { grader, grade } = gradingOf(d);
  if (grader && grade) {
    const bucket = pcGradeBucket(grader, grade);
    const price = Number(bucket ? prices[bucket] || 0 : 0);
    return price > 0 ? { price, path: 'prices.' + bucket, label: 'PriceCharting graded (' + grader + ' ' + grade + ')' } : null;
  }
  const price = Number(prices.ungraded || 0);
  return price > 0 ? { price, path: 'prices.ungraded', label: 'PriceCharting' } : null;
}

// One row + its PriceCharting product -> what to write now, and/or what to queue.
// viaTitle: a comic matched by title only -- never applied or linked without review.
export function planRow(row, kind, product, { viaTitle = false, now = Date.now(), sku = null, checkCover = false } = {}) {
  const d = row.data || {};
  const at = new Date(now).toISOString();
  const checked = { ...d, ...floorFields(d, kind, sku), priceSyncCheckedAt: at };
  // A title match whose cover doesn't agree is thrown out (2026-11-30).
  // An exact barcode PriceCharting calls "Virgin" (checkCover) is judged without that word -- the review decides.
  if (kind === 'comic' && viaTitle && product?.productId) { const why = variantMismatch([d.name, d.title, d.variant].filter(Boolean).join(' '), String(product.productName || '').replace(checkCover ? /\s*\bvirgin\b/ig : /$^/, '')) || yearMismatch(d, product); if (why) { const { priceReview, ...clean } = checked; return { kind: 'no-price', rejected: why, data: { ...clean, pricechartingRejected: { productId: String(product.productId), name: String(product.productName || '').slice(0, 120), why, at } } }; } } // a thrown-out match's old review goes too
  // A barcode match or a saved link to another kind of cover is dropped, link and all, so the book matches again.
  const byHand = d.pricechartingLinkedByHand === true && String(d.pricechartingProductId || '') === String(product?.productId || '');
  if (kind === 'comic' && !viaTitle && product?.productId && !byHand) {
    const why = kindMismatch([d.name, d.title, d.variant].filter(Boolean).join(' '), product.productName || '');
    if (why) {
      const { priceReview, ...clean } = checked;
      const linked = String(d.pricechartingProductId || '') === String(product.productId);
      return { kind: 'no-price', rejected: why, data: { ...clean, ...(linked ? { pricechartingProductId: '', pricechartingProductName: '', providerUrl: /pricecharting\.com/i.test(String(d.providerUrl || '')) ? '' : d.providerUrl || '' } : {}),
        pricechartingRejected: { productId: String(product.productId), name: String(product.productName || '').slice(0, 120), why, at } } };
    }
  }
  const okProduct = product && product.productId && (kind !== 'comic' || /^comic books\b/i.test(String(product.consoleName || '')));
  const guide = okProduct ? (kind === 'comic' ? comicGuidePrice(d, product) : kind === 'game' ? gameGuidePrice(d, product) : sportsGuidePrice(d, product)) : null;
  const fresh = money(guide?.price);
  if (!(fresh > 0)) {
    if (kind === 'comic' && !comicHasAnyPrice(d)) {
      const def = comicDefaultPrice(d, sku);
      if (def) return { kind: 'cover', newPrice: def.price, data: { ...checked, minPrice: def.price, coverPriceFloor: true,
        marketPriceSource: def.label + ' (no PriceCharting price yet)', priceSource: def.label + ' -- server sync', priceUpdatedAt: at, lastPriceUpdate: at } };
      return { kind: 'no-price', needsPrice: true, data: checked };
    }
    return { kind: 'no-price', data: checked };
  }
  const link = viaTitle ? {} : kind === 'comic'
    ? { pricechartingProductId: String(product.productId), pricechartingProductName: product.productName || d.pricechartingProductName || '', pricechartingComicPrices: product.comicPrices || null, providerUrl: d.providerUrl || product.url || '' }
    : { pricechartingProductId: String(product.productId), ...(String(d.providerUrl || '').trim() ? {} : product.url ? { providerUrl: product.url } : {}) };
  const source = kind === 'comic' ? guide.label : guide.label + ' (#' + product.productId + ')';
  const old = marketOf(d);
  if (old > 0 && Math.abs(fresh - old) < 0.01) {
    return { kind: 'unchanged', data: { ...checked, ...link, priceUpdatedAt: at, lastPriceUpdate: at, stalePrice: false, livePriceStatus: 'live', marketPriceSource: source, priceSource: source + ' server sync' } };
  }
  const deltaPct = old > 0 ? Math.abs(fresh - old) / old * 100 : 100;
  if (viaTitle || (old > 0 && !autoApplies(old, fresh))) {
    return { kind: 'review', data: checked, proposal: {
      itemId: row.id, name: d.name || '', oldPrice: old, newPrice: fresh, deltaPct: Math.round(deltaPct * 10) / 10, direction: fresh >= old ? 'up' : 'down',
      mode: kind === 'comic' ? 'comic-live' : 'sports-live', source, matchStatus: checkCover ? 'exact barcode, but PriceCharting calls it Virgin (server daily check) -- check the cover' : viaTitle ? 'PriceCharting title match (server daily check) -- check the cover' : 'exact PriceCharting product (server daily check)',
      pricechartingProductId: String(product.productId), pricechartingProductName: product.productName || '', pricechartingComicPrices: kind === 'comic' ? product.comicPrices || null : null,
      providerUrl: product.url || '', pricePath: guide.path, linkFields: kind === 'sports' ? link : null, lastUpdated: at, at,
    } };
  }
  const locked = Number(d.priceOverride || 0) > 0;
  const list = locked ? {} : { salePrice: ruled(fresh, d.priceRule), listPrice: ruled(fresh, d.priceRule) };
  return { kind: 'applied', oldPrice: old, newPrice: fresh, data: { ...checked, ...link, ...list,
    market: fresh, price: fresh, displayPrice: fresh, marketPrice: fresh, rawMarketPrice: fresh, lastMarketPrice: old, previousMarketPrice: old,
    marketPriceSource: source, priceSource: source + ' server sync', priceSyncRequestPath: guide.path, lastPriceUpdate: at, priceUpdatedAt: at, stalePrice: false, livePriceStatus: 'live' } };
}

// This hour's rows: linked ones, plus comics a barcode or title can look up.
// Trading cards and video games move slowly: checked every 3 days, so the
// PriceCharting allowance goes to comics and sports first (2026-11-05: 429s).
export const SLOW_KINDS_EVERY_DAYS = 3;
export function dueForCheck(kind, d = {}, now = Date.now()) {
  if (kind !== 'tcg' && kind !== 'game') return !checkedToday(d, now);
  const at = Date.parse(d.priceSyncCheckedAt || '');
  return !Number.isFinite(at) || now - at >= (SLOW_KINDS_EVERY_DAYS * 24 - 2) * 3600000;
}
export function nextBatch(rows = [], now = Date.now(), size = PC_SYNC_BATCH) {
  return rows.map(row => ({ row, kind: syncKind(row) })).filter(x => x.kind && dueForCheck(x.kind, x.row.data, now))
    .filter(x => pricechartingIdOf(x.kind, x.row.data) || (x.kind === 'comic' && (comicFullUpc(x.row.data) || comicTitleHint(x.row.data) || !comicHasAnyPrice(x.row.data) || soldDue(x.row.data, now)))) // (2026-11-30) or due an eBay sold check
    .sort((a, b) => String(a.row.data?.priceSyncCheckedAt || '').localeCompare(String(b.row.data?.priceSyncCheckedAt || '')))
    .slice(0, size);
}

// Picking the batch needs only these keys. 2026-10-31: the first run asked
// for every in-stock item's whole record at once (some carry photos, ~25 KB
// each); the API caps a request at 1,000 rows and the answer was too big to
// use, so nothing was checked. Now: comic and sports rows only, these keys
// only, a page at a time.
const PICK_KEYS = ['category', 'archivedAt', 'dropship', 'ownershipType', 'source', 'priceSyncCheckedAt', 'soldCompsCheckedAt',
  'pricechartingProductId', 'providerProductId', 'sourceProductId', 'providerUrl', 'upc', 'barcode',
  'name', 'title', 'series', 'issue', 'issueNumber', 'variant', 'comicMetadata', 'selectedComicCover', 'externalRefs', 'focComicDetail',
  // For the cover-price fallback: a comic with none of these is picked too.
  'marketPrice', 'rawMarketPrice', 'market', 'price', 'displayPrice', 'salePrice', 'listPrice', 'minPrice', 'autoFloor', 'priceOverride', 'focSkuId',
  // Trading cards and video games: graded? linked to TCGplayer?
  'grader', 'grade', 'grading_company', 'selectedGrade', 'tcgPlayerId', 'tcgplayerId', 'tcgPlayerUrl', 'configuration'];
const PICK_SELECT = 'id,status,' + PICK_KEYS.map(k => `k_${k}:data->${k}`).join(',');
const PICK_CATEGORY = 'comic|sport|baseball|basketball|football|hockey|soccer|wrestling|ufc|mma|racing|golf|tennis|boxing|pok|magic|mtg|yu-?gi-?oh|lorcana|one piece|tcg|video';
async function loadCandidateRows(deps, s) {
  const rows = [];
  for (let offset = 0; offset < 20000; offset += 1000) {
    const { data } = await deps.db(`inventory_items?store_id=eq.${s}&status=eq.in_stock&data->>category=imatch.${encodeURIComponent(PICK_CATEGORY)}&select=${PICK_SELECT}&order=id.asc&limit=1000&offset=${offset}`);
    const page = data || [];
    for (const r of page) rows.push(r.data ? r : { id: r.id, status: r.status, data: Object.fromEntries(PICK_KEYS.filter(k => r['k_' + k] != null).map(k => [k, r['k_' + k]])) });
    if (page.length < 1000) break;
  }
  return rows;
}

// deps: { db(path, opts), products(ids) -> { [id]: { ok, product } }, comicLookup(items) -> { [key]: { ok, via, product } }, kvGet, kvPut }
export async function runPriceChartingServerSync(storeId, deps, now = Date.now()) {
  if (pacificHour(now) < PC_SYNC_START_HOUR) return { skipped: 'before 3 AM' };
  const s = encodeURIComponent(storeId);
  const rows = await loadCandidateRows(deps, s);
  const picked = nextBatch(rows, now);
  const out = { checked: 0, applied: 0, unchanged: 0, review: 0, noPrice: 0, coverPrice: 0, failed: 0, left: 0, candidates: rows.length, picked: picked.length };
  // Where the run got to, saved as it goes (a run cut off still shows it).
  const progress = async stage => { try { await deps.progress?.({ stage, ...out }); } catch (_) {} };
  await progress('picked');
  if (!picked.length) return out;
  // The whole record only for this hour's batch (the update writes it back).
  const full = new Map();
  for (let i = 0; i < picked.length; i += 40) {
    const ids = picked.slice(i, i + 40).map(x => encodeURIComponent(x.row.id)).join(',');
    const { data } = await deps.db(`inventory_items?store_id=eq.${s}&status=eq.in_stock&id=in.(${ids})&select=id,status,data`);
    for (const r of data || []) full.set(r.id, r);
  }
  const batch = picked.filter(x => full.has(x.row.id)).map(x => ({ row: full.get(x.row.id), kind: syncKind(full.get(x.row.id)) })).filter(x => x.kind);
  // The FOC order line of a received book with no price at all: its cover
  // price and whether it's a ratio variant (for the cover-price fallback).
  const skus = new Map();
  const skuIds = [...new Set(batch.filter(x => x.kind === 'comic' && !comicHasAnyPrice(x.row.data) && /^[0-9a-f-]{36}$/i.test(String(x.row.data?.focSkuId || ''))).map(x => x.row.data.focSkuId))];
  for (let i = 0; i < skuIds.length; i += 40) {
    try {
      const { data } = await deps.db(`comic_skus?store_id=eq.${s}&id=in.(${skuIds.slice(i, i + 40).join(',')})&select=id,msrp_cents,is_incentive`);
      for (const r of data || []) skus.set(String(r.id), r);
    } catch (_) {}
  }
  await progress('loaded ' + batch.length);

  // 20 at a time, each group saved before the next is looked up, so a run
  // cut short (Cloudflare's time limit on a scheduled run) keeps what it
  // finished -- before, nothing was saved until all 80 were looked up, and
  // the same 80 were picked again every hour. No new group starts after
  // the time budget.
  const queue = [], settled = new Set();
  let soldBudget = deps.soldBudget ?? SOLD_LOOKUPS_PER_RUN;
  let deepBudget = deps.deepBudget ?? DEEP_SEARCHES_PER_RUN;
  const deadline = Date.now() + (deps.budgetMs ?? 8 * 60 * 1000);
  for (let g = 0; g < batch.length; g += CHUNK) {
    if (g > 0 && Date.now() >= deadline) { out.stoppedEarly = true; break; }
    const group = batch.slice(g, g + CHUNK);
    await progress('looking up ' + (g + 1) + '-' + (g + group.length));
    // Comics with no link: barcode first, then series + issue + cover.
    const found = new Map();
    const missWhy = new Map();
    const deepDone = new Set();
    const lookups = group.filter(x => !pricechartingIdOf(x.kind, x.row.data) && (comicFullUpc(x.row.data) || comicTitleHint(x.row.data)));
    for (let i = 0; i < lookups.length; i += LOOKUPS_PER_CALL) {
      const part = lookups.slice(i, i + LOOKUPS_PER_CALL);
      let got = {};
      try { got = await deps.comicLookup(part.map(x => ({ key: x.row.id, upc: comicFullUpc(x.row.data), ...(comicTitleHint(x.row.data) || {}), ...(deepSearchDue(x.row.data, now) && deepBudget-- > 0 ? { deep: true } : {}) }))) || {}; } catch (_) {}
      for (const x of part) {
        if (got[x.row.id]?.deep) deepDone.add(x.row.id);
        if (got[x.row.id]?.ok && got[x.row.id].product?.productId) found.set(x.row.id, { product: got[x.row.id].product, viaTitle: got[x.row.id].via === 'title' || got[x.row.id].via === 'barcode-check', checkCover: got[x.row.id].via === 'barcode-check' });
        else if (got[x.row.id]?.error) missWhy.set(x.row.id, String(got[x.row.id].error).slice(0, 400));
      }
    }
    // Linked ones: their saved product.
    const ids = [...new Set(group.map(x => pricechartingIdOf(x.kind, x.row.data)).filter(Boolean))];
    const byId = new Map();
    // A lookup that failed (PriceCharting paused, timed out, down) is not
    // "no price": the item is left unchecked so the next run tries it again.
    // 2026-10-31: 66 of the first 80 were marked checked-with-no-price after
    // the provider paused, and wouldn't have been retried until tomorrow.
    const lookupFailed = new Map();
    for (let i = 0; i < ids.length; i += IDS_PER_CALL) {
      const part = ids.slice(i, i + IDS_PER_CALL);
      let got = null;
      try { got = await deps.products(part); } catch (e) { got = null; }
      if (!got || typeof got !== 'object') { for (const id of part) lookupFailed.set(id, 'no answer'); continue; }
      for (const id of part) {
        const r = got[id];
        if (r?.ok && r.product) byId.set(id, r.product);
        // Only a passing problem is retried; PriceCharting saying the product
        // doesn't exist is a real "no price" (checked, so it can't crowd out
        // the rest every hour).
        else if (TRANSIENT_LOOKUP.test(String(r?.error || 'no answer'))) lookupFailed.set(id, String(r?.error || 'no answer').slice(0, 120));
      }
    }
    await progress('saving ' + (g + 1) + '-' + (g + group.length));
    const groupFailedAll = ids.length > 0 && ids.every(id => lookupFailed.has(id));
    for (const { row, kind } of group) {
      const id = pricechartingIdOf(kind, row.data);
      if (id && lookupFailed.has(id)) {
        out.lookupFailed = (out.lookupFailed || 0) + 1;
        out.lookupError ||= lookupFailed.get(id);
        continue;
      }
      const hit = id ? { product: byId.get(id) || null, viaTitle: false } : (found.get(row.id) || { product: null, viaTitle: false });
      let plan;
      try {
        // One odd item can't stop the rest.
        plan = planRow(row, kind, hit.product, { viaTitle: hit.viaTitle, checkCover: !!hit.checkCover, now, sku: skus.get(String(row.data?.focSkuId || '')) || null });
        if (plan.rejected) out.rejected = (out.rejected || 0) + 1;
        // No PriceCharting price for a comic that has one of its own: eBay's sold listings, a few a run.
        if (plan.kind === 'no-price' && kind === 'comic' && deps.soldComps && soldBudget > 0 && comicHasAnyPrice(row.data) && soldDue(row.data, now)) {
          soldBudget--; out.soldLookups = (out.soldLookups || 0) + 1;
          let comps = []; try { comps = (await deps.soldComps(comicSoldQuery(row.data))) || []; } catch (_) {}
          const sold = soldPriceFromComps(row.data, comps);
          const cover = comicCoverPrice(row.data, skus.get(String(row.data?.focSkuId || '')) || null);
          plan = planSold({ ...row, data: plan.data }, sold, { now, cover });
          if (plan.kind !== 'no-price') out.soldPriced = (out.soldPriced || 0) + 1;
        }
        plan = markPriceReview(plan, now);
        // (2026-12-01: "We need comics to link to PriceCharting better") Why a comic found no PriceCharting match is
        // kept on it -- "PriceCharting lists X #25 but no single cover matched: ..." -- and cleared once it matches.
        if (kind === 'comic' && !id) plan = { ...plan, data: withMatchMiss(plan.data, hit.product ? '' : missWhy.get(row.id) || '', now, deepDone.has(row.id) ? now : Date.parse(row.data?.priceMatchMiss?.deepAt || '') || 0) };
        const res = await deps.db(`inventory_items?id=eq.${encodeURIComponent(row.id)}&store_id=eq.${s}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ data: plan.data, updated_at: new Date(now).toISOString() }) });
        if (res?.response && !res.response.ok) throw new Error('save failed');
      } catch (e) { out.failed++; (out.errors ||= []).length < 5 && out.errors.push(row.id + ': ' + String(e.message || e).slice(0, 120)); continue; }
      out.checked++;
      if (plan.kind !== 'review') settled.add(row.id); // off the review list
      // What changed, by name, for the morning email (scripts/morning-health.mjs); a few per run.
      if (plan.kind === 'applied') { out.applied++; (out.appliedItems ||= []).length < 25 && out.appliedItems.push({ name: String(row.data?.name || row.id).slice(0, 80), from: marketOf(row.data || {}), to: marketOf(plan.data || {}) }); }
      else if (plan.kind === 'unchanged') out.unchanged++;
      else if (plan.kind === 'review') { out.review++; queue.push(plan.proposal); }
      else if (plan.kind === 'cover') out.coverPrice++;
      else {
        out.noPrice++;
        if (plan.needsPrice) { out.needsPrice = (out.needsPrice || 0) + 1; (out.needsPriceItems ||= []).length < 10 && out.needsPriceItems.push(String(row.data?.name || row.id).slice(0, 80)); }
      }
    }
    // PriceCharting answered nothing for a whole group (paused or down):
    // stop here; the next run picks up the same items.
    if (groupFailedAll) { out.stoppedEarly = true; out.stopReason = 'PriceCharting unavailable: ' + (out.lookupError || ''); break; }
  }
  if (queue.length || settled.size) {
    const key = 'price-sync-review:' + storeId;
    const existing = (await deps.kvGet(key)) || [];
    const merged = new Map(existing.map(p => [p.itemId, p]));
    for (const id of settled) merged.delete(id); // applied, unchanged or thrown out: off the review list
    for (const p of queue) merged.set(p.itemId, p);
    await deps.kvPut(key, [...merged.values()].slice(-500));
  }
  out.left = Math.max(0, nextBatch(rows, now, 100000).length - out.checked);
  return out;
}
export { TRANSIENT_LOOKUP };
export function soldDue(d = {}, now = Date.now()) { const at = Date.parse(d.soldCompsCheckedAt || ''); return !Number.isFinite(at) || now - at >= SOLD_RECHECK_DAYS * 86400000; }
