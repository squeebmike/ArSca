import fs from 'node:fs';
import assert from 'node:assert/strict';

// Store ask: "For ebay listings. The comics should ship size Gemini boxes.
// Make the ebay listing default to that. Then in the listing itself say
// presale. Not [just the] title. Also the listings should say board bagged
// and shipped in gemini mailer."

const worker = fs.readFileSync('cloudflare-worker-full.js', 'utf8');
const dashboard = fs.readFileSync('dashboard.html', 'utf8');

const grab = (src, sig) => { const s = src.indexOf(sig); assert.ok(s >= 0, 'missing ' + sig); return src.slice(s, src.indexOf('\n}\n', s) + 2); };
const line = (src, sig) => { const s = src.indexOf(sig); assert.ok(s >= 0, 'missing ' + sig); return src.slice(s, src.indexOf('\n', s) + 1); };

const helpers = new Function([
  line(worker, 'const COMIC_GEMINI_MAILER ='), line(worker, 'const COMIC_SINGLE_PACKED_LB ='), line(worker, 'const COMIC_SHIPPING_NOTE ='), line(worker, 'const COMIC_PRESALE_NO_CANCEL ='),
  grab(worker, 'function truncateHtmlSafely('), grab(worker, 'function comicPresaleNotice('),
  line(worker, 'const COMIC_PRESALE_BAR_RE ='), grab(worker, 'function stripCutPresaleBarTail('), grab(worker, 'function shortenHtmlToFit('), grab(worker, 'function withComicListingNotices('), grab(worker, 'function ebayOnSaleLabel('),
  grab(worker, 'function isComicEbayListing('), grab(worker, 'function applyComicListingDefaults('),
  'return { COMIC_GEMINI_MAILER, withComicListingNotices, applyComicListingDefaults };',
].join('\n'))();
const { COMIC_GEMINI_MAILER, withComicListingNotices, applyComicListingDefaults } = helpers;

// ── Package: the Gemini Comic Flash Mailer's outside size ──
assert.equal(COMIC_GEMINI_MAILER.dimLength, 12.75);
assert.equal(COMIC_GEMINI_MAILER.dimWidth, 7.75);
assert.equal(COMIC_GEMINI_MAILER.dimHeight, 1.25);
{
  const comic = applyComicListingDefaults({ categoryId:'259104', title:'Saga #1', description:'Great book.' });
  assert.deepEqual([comic.dimLength, comic.dimWidth, comic.dimHeight, comic.dimUnit], [12.75, 7.75, 1.25, 'INCH'], 'a comic listing with no size set gets the Gemini mailer size');
  assert.deepEqual([comic.weightValue, comic.weightUnit], [0.5, 'POUND'], 'and 8 oz packed (store call)');
  assert.match(comic.description, /Bagged & boarded and shipped in a Gemini mailer\.$/, 'and says how it ships');
  const custom = applyComicListingDefaults({ isComic:true, dimLength:13, dimWidth:9, dimHeight:2, description:'x' });
  assert.equal(custom.dimLength, 13, 'a size the store set on the listing form is kept');
  const card = applyComicListingDefaults({ categoryId:'261328', description:'Card.' });
  assert.equal(card.dimLength, undefined, 'non-comic listings are untouched');
  assert.equal(card.description, 'Card.');
}

// ── Description notices ──
{
  const presale = withComicListingNotices('Story text.', { presale:true, onSaleLabel:'November 5, 2026' });
  assert.match(presale, /\n\nPRESALE -- This comic has not been released yet[^\n]*$/, 'a presale says PRESALE in the listing body, not only the title -- at the bottom (store ask)');
  assert.match(presale, /Expected on-sale\/ship date: November 5, 2026\./, 'with the ship date eBay\'s presale policy asks for');
  assert.match(presale, /^Story text\.\n\nBagged & boarded and shipped in a Gemini mailer\.\n\nPRESALE/);
  const already = withComicListingNotices('PRESALE! Ships Nov 5.\n\nBagged and boarded, shipped in a Gemini mailer.', { presale:true, onSaleLabel:'November 5, 2026' });
  // (2026-11-17) Only the no-cancellations line is added to a description that already says PRESALE -- and only once.
  assert.equal(already, 'PRESALE! Ships Nov 5.\n\nBagged and boarded, shipped in a Gemini mailer.\n\nPresale copies are ordered from the distributor for you at FOC. ABSOLUTELY NO CANCELLATIONS. If we secure the book for you, it\'s your book. Happy bidding!', 'nothing else is added twice');
  assert.equal(withComicListingNotices(already, { presale:true, onSaleLabel:'November 5, 2026' }), already, 'running it again adds nothing');
  assert.doesNotMatch(withComicListingNotices('In stock.', {}), /PRESALE/, 'an in-stock comic is never called a presale');
  const html = withComicListingNotices('<h2>Saga #1</h2><p>Story.</p>', { presale:true, onSaleLabel:'November 5, 2026' });
  assert.match(html, /<div style="[^"]*background:#ffd166[^"]*">PRESALE -- [^<]*<\/div>$/, 'an HTML template gets the notice as a PRESALE bar at the bottom');
  assert.match(html, /<b style=\"color:#c391ff\">SHIPPING<\/b> &#10003; Bagged &amp; boarded and shipped in a Gemini mailer\.<\/div><div style/, 'the fallback shipping line is a styled box, not a bare line');
  const long = withComicListingNotices('word '.repeat(1200), { presale:true, onSaleLabel:'November 5, 2026' });
  assert.ok(long.length <= 4000, 'stays inside eBay\'s 4000-character limit');
  assert.match(long, /PRESALE -- [^\n]*$/); assert.match(long, /Gemini mailer\.\n\nPRESALE/, 'both notices survive a long description');
}

// ── Placement: in the store template's FAST, SECURE SHIPPING section ──
{
  const template = '<div>THE MANA POCKET</div><div style="background:#171717;color:#fff"><div style="color:#c391ff;font-weight:900">FAST, SECURE SHIPPING</div>\nWe pack every comic to arrive protected. For presale comics, orders ship once…</div><div>Questions before ordering?</div>';
  const out = withComicListingNotices(template, { presale:true, onSaleLabel:'December 2, 2026' });
  assert.match(out, /FAST, SECURE SHIPPING<\/div>\s*Bagged &amp; boarded and shipped in a Gemini mailer\.\s+We pack every comic/, 'the Gemini line goes in the shipping section, not at the bottom');
  assert.doesNotMatch(out, /Questions before ordering\?<\/div><p>Bagged/, 'and not again at the bottom');
  assert.match(out, /Questions before ordering\?<\/div><div style="[^"]*background:#ffd166[^"]*">PRESALE -- [^<]*<\/div>$/, 'the PRESALE bar goes at the very bottom, and the lower-case "presale comics" sentence alone doesn\'t stop it');
  const rerun = out.replace(/<div style="max-width:760px;margin:[^"]*background:#ffd166;[^"]*">[^<]*<\/div>/g, '');
  assert.ok(!/ffd166/.test(rerun), 'the refresh route\'s pattern takes an earlier bar off before placing it again');
}

// ── Already-live presales can be brought up to date ──
{
  const start = worker.indexOf("if (url.pathname === '/foc/ebay/refresh-presale-descriptions') {");
  assert.ok(start >= 0, 'missing the live-listing description refresh route');
  const route = worker.slice(start, worker.indexOf("if (url.pathname === '/foc/ebay/convert-to-instock') {", start));
  assert.match(route, /requireStoreUser\(request, env, storeId, \['owner','admin'\]\)/, 'owner/admin only');
  assert.match(route, /const current = String\(offer\.listingDescription \|\| item\.product\?\.description \|\| ''\);/, 'reads the description eBay actually has');
  assert.match(route, /const withoutOldBar = current\.replace\(oldBottomNote, ''\)\.replace\(\/<div style="max-width:760px;margin:\[\^"\]\*background:#ffd166;\[\^"\]\*">\[\^<\]\*<\\\/div>\/g, ''\);\s*\n\s*const next = withComicListingNotices\(withoutOldBar, \{ presale: true, onSaleLabel: ebayOnSaleLabel\(d\.onSaleDate\) \}\);/,
    'drops the old bottom-of-page Gemini line and an earlier top PRESALE bar, then adds the bar at the bottom and the shipping-section line');
  assert.match(route, /const itemBody = \{ \.\.\.item \};/, 'the inventory item goes back exactly as eBay had it, apart from the description and package');
  assert.match(route, /for \(const k of OFFER_FIELDS\) if \(offer\[k\] !== undefined\) offerBody\[k\] = offer\[k\];/, 'the offer keeps every editable field it had');
  assert.match(route, /if \(d\.ebayApiSystem === 'trading' \|\| !d\.ebaySku \|\| !d\.ebayOfferId\) \{ result\.skippedMultiCover\+\+; continue; \}/, 'multi-cover listings are reported, not changed');
  const oldBottomNote = new Function('return ' + route.match(/const oldBottomNote = (\/.*\/);/)[1])();
  assert.equal('<p>Body</p><p>Bagged &amp; boarded and shipped in a Gemini mailer.</p>'.replace(oldBottomNote, ''), '<p>Body</p>', 'the old bottom copy is removed before the line is placed again');
  const foc = fs.readFileSync('scripts/foc-dashboard.js', 'utf8');
  assert.match(foc, /onclick="refreshFocPresaleEbayDescriptions\(\)"[^>]*>UPDATE LIVE PRESALE DESCRIPTIONS<\/button>/, 'the FOC eBay toolbar has the button');
  assert.match(foc, /window\.refreshFocPresaleEbayDescriptions=refreshFocPresaleEbayDescriptions;/);
}

// ── Incentive covers default to listing 1 ──
{
  const foc = fs.readFileSync('scripts/foc-dashboard.js', 'utf8');
  const fn = foc.slice(foc.indexOf('function focDefaultEbayQty('), foc.indexOf('\n', foc.indexOf('function focDefaultEbayQty(')));
  // Ratio covers follow the store's rule (1 of a 1:100, 2 of a 1:50, 4 of a 1:25).
  const helpers = foc.slice(foc.indexOf('function focRatioOf('), foc.indexOf('function focDefaultEbayQty('));
  const focDefaultEbayQty = new Function('allFocSkus', helpers + fn + '\nreturn focDefaultEbayQty;')(() => [{ id:'inc', isIncentive:true }, { id:'reg', isIncentive:false }, { id:'r25', isIncentive:true, ratioThreshold:25 }]);
  assert.equal(focDefaultEbayQty('r25'), 4, 'a 1:25 defaults to 4');
  assert.equal(focDefaultEbayQty('inc'), 1, 'an incentive cover defaults to 1');
  assert.equal(focDefaultEbayQty('reg'), 10, 'a regular cover stays at 10');
  assert.match(foc, /<label>QUANTITY<input id="foc-eb-qty" class="tsi" type="number" min="1" max="200" value="'\+focDefaultEbayQty\(skuId\)\+'"><\/label>/, 'single-cover review uses it');
  assert.match(foc, /data-eb-cover-qty="'\+esc\(c\.skuId\)\+'" type="number" min="1" max="200" value="'\+focDefaultEbayQty\(c\.skuId\)\+'"/, 'multi-cover review uses it per cover');
}

// ── Wiring ──
assert.match(worker, /async function createAndPublishEbayListing\(b, ebayToken, env, storeId\) \{\s*\n\s*b = applyComicListingDefaults\(b\);/, 'every single listing goes through the comic defaults');
assert.match(worker, /async function createAndPublishEbayVariationListingTrading\(b, ebayToken, env, storeId\) \{\s*\n\s*b = applyComicListingDefaults\(b\);/, 'multi-cover listings too');
assert.match(worker, /<ShippingPackageDetails>\$\{dimsXml\}\$\{weightXml\}<\/ShippingPackageDetails>/, 'multi-cover listings send the package size, not only the weight');
assert.match(worker, /const description = withComicListingNotices\(\(typeof body\.description === 'string' && body\.description\.trim\(\)\) \? body\.description\.trim\(\)\.substring\(0, 20000\) : defaults\.description, \{ presale: true, onSaleLabel: defaults\.onSaleLabel \}\);/,
  'a FOC presale\'s custom description template can\'t drop the presale notice');
assert.match(worker, /\? \{ weightValue: \(priceCents >= 2000 \? 1\.5 : 0\.625\) \+ COMIC_GEMINI_MAILER\.emptyWeightLb, weightUnit: 'POUND' \}\n        : \{ weightValue: COMIC_SINGLE_PACKED_LB, weightUnit: 'POUND' \};/, 'FOC presale weights: trades and hardcovers plus the mailer, a single issue 8 oz packed');
assert.match(dashboard, /const dimLengthVal = \(liveOk && live\.item\?\.dimLength\) \|\| \(pkg \? pkg\.length : \(isComic \? 12\.75 : isSealed \? 8 : 6\.5\)\);/, 'the listing form defaults a comic to the Gemini size');
assert.match(dashboard, /const pkg = shipChart && !isComic \?/, 'comics never take another package');
assert.match(dashboard, /const weightVal = \(liveOk && live\.item\?\.weightValue\) \|\| \(pkg \? Math\.round\(pkg\.weightOz \/ 16 \* 1000\) \/ 1000 : \(isComic \? 0\.5 : isSealed \? 1 : 0\.1\)\);/, 'and 8 oz');
assert.match(dashboard, /isComic:computeEbayListingFields\(item\)\.isComic,/, 'the form tells the Worker it is a comic');
assert.match(dashboard, /'Bagged & boarded and shipped in a Gemini mailer to prevent bending or creasing\. In-stock comics ship within 1 business day with tracking\.'/, 'the comic shipping line says bagged & boarded and Gemini mailer');

console.log('eBay comic Gemini mailer checks passed');
