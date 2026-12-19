// Store ask (2026-12-19): eBay comic descriptions should look better, carry search terms, keep the shipping
// section whole, and multi-cover titles should name the covers and ratios people search for.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const foc = fs.readFileSync(new URL('../scripts/foc-dashboard.js', import.meta.url), 'utf8');
const wk = fs.readFileSync(new URL('../cloudflare-worker-full.js', import.meta.url), 'utf8');
const grab = (src, n) => { const st = src.indexOf('function ' + n + '('); assert.ok(st >= 0, n); let d = 0, i = src.indexOf('{', st); for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}' && --d === 0) break; } return src.slice(st, i + 1); };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const F = new Function('esc', 'COMIC_GEMINI_LINE', ['focEbayBookName', 'focEbayList', 'focEbayIntro', 'focEbayCoverLetters', 'focEbayRatios', 'focEbaySeoLine', 'focGroupSeoTitle', 'focEbayShippingLine'].map(n => grab(foc, n)).join('\n') + ';return {focEbayBookName,focEbayIntro,focEbaySeoLine,focGroupSeoTitle,focEbayShippingLine};')(esc, 'Bagged & boarded and shipped in a Gemini mailer.');

const covers = [{ variantLabel: 'Cvr A Chris Matthews', coverArtist: 'Chris Matthews' }, { variantLabel: 'Cvr E 1:50 Jacob Phillips Virgin', coverArtist: 'Jacob Phillips' }, { variantLabel: 'Cvr B Jacob Phillips' }, { variantLabel: 'Cvr D 1:25 Chris Matthews' }];
assert.equal(F.focEbayBookName('LOCKIDGE', '1'), 'LOCKIDGE #1');
assert.equal(F.focEbayBookName('MIDNIGHT SPIDER-MAN #4', '4'), 'MIDNIGHT SPIDER-MAN #4');
const title = F.focGroupSeoTitle('LOCKIDGE #1 Image - PRESALE', { releaseDate: 'February 10, 2027', covers });
assert.equal(title, 'LOCKIDGE #1 Image 2027 Cover A B D E 1:25 1:50 Variant - PRESALE');
assert.ok(F.focGroupSeoTitle('A'.repeat(75) + ' - PRESALE', { covers }).length <= 80);
assert.match(F.focGroupSeoTitle('X'.repeat(70), { covers }), / - PRESALE$/);
const seo = F.focEbaySeoLine({ bookName: 'LOCKIDGE #1', publisher: 'Image', releaseDate: 'February 10, 2027', covers, writer: 'Jordan Thomas' });
assert.match(seo, /Image Comics/); assert.match(seo, /LOCKIDGE 2027/); assert.match(seo, /Cover A B D E variants/); assert.match(seo, /1:25 ratio variant, 1:50 ratio variant/);
assert.doesNotMatch(seo, /first print/i, 'never claims a printing it does not know');
const ship = F.focEbayShippingLine(true);
assert.match(ship, /Gemini mailer/); assert.doesNotMatch(ship, /Release Date/);
// Both review modals fill the template's {bookName} and {seoLine}.
assert.equal((foc.match(/bookName:(single|group)Book,intro:focEbayIntro\([^\n]*?\),seoLine:focEbaySeoLine\(/g) || []).length, 2);
assert.match(foc, /preview\.title=focGroupSeoTitle\(preview\.title/);

// Worker: template line breaks don't eat eBay's 4000 characters; the fallback shipping line is a styled box;
// the extra plain cover list is skipped when the template already lists every cover.
const notices = new Function(wk.match(/const COMIC_SHIPPING_NOTE = [^\n]*/)[0] + '\n' + wk.match(/const COMIC_PRESALE_NO_CANCEL = [^\n]*/)[0] + '\n' + wk.match(/const COMIC_PRESALE_BAR_RE = [^\n]*/)[0] + '\n'
  + grab(wk, 'comicPresaleNotice') + '\n' + wk.slice(wk.indexOf('function stripCutPresaleBarTail('), wk.indexOf('function ebayOnSaleLabel(')) + '\n'
  + wk.slice(wk.indexOf('function truncateHtmlSafely('), wk.indexOf('function toEbayHtmlDescription(')) + ';return withComicListingNotices;')();
const out = notices('<div>\n  <div>A</div>\n  <div>B <b>x</b> <i>y</i></div>\n</div>', { presale: true, onSaleLabel: 'February 10, 2027' });
assert.match(out, /^<div><div>A<\/div><div>B <b>x<\/b> <i>y<\/i><\/div><\/div>/, 'newlines between tags go; spaces between words stay');
assert.match(out, /background:#171717[^>]*><b style="color:#c391ff">SHIPPING<\/b> &#10003; Bagged &amp; boarded/);
assert.match(wk, /const coversAlreadyListed = [^\n]*CHOOSE YOUR COVER/);
assert.match(wk, /const coversListPart = coversAlreadyListed \? '' :/);

// Store ask (2026-12-19): no "Search terms:" box -- the search words go into an opening paragraph instead.
const intro = F.focEbayIntro({ bookName: 'ABSOLUTE BATMAN #27', publisher: 'DC Comics', releaseDate: 'February 10, 2027', writer: 'Scott Snyder', artist: 'Nick Dragotta',
  covers: [{ variantLabel: 'Cvr A Nick Dragotta', coverArtist: 'Nick Dragotta' }, { variantLabel: 'Cvr B Dike Ruan Card Stock', coverArtist: 'Dike Ruan' }, { variantLabel: 'Cvr F 1:25 Al Gofa Card Stock', coverArtist: 'Al Gofa' }] });
assert.equal(intro, 'ABSOLUTE BATMAN #27 (DC Comics, 2027) -- brand-new, unread comic book. Pick from the Cover A, B and F variants, including the 1:25 ratio variant, with cover art by Nick Dragotta, Dike Ruan and Al Gofa. Written by Scott Snyder, art by Nick Dragotta. Comic book presale -- ships on release day.');
assert.equal(F.focEbayIntro({}), '', 'no book, no paragraph (the template line drops out)');
assert.equal((foc.match(/intro:focEbayIntro\(\{bookName:(single|group)Book,/g) || []).length, 2, 'both review screens fill {intro}');
assert.match(wk, /\.replace\(\/\\s\*Comic book presale -- ships on release day\\\.\/g, ''\)/, 'the in-stock switch takes the presale sentence out');
console.log('foc-ebay-description-seo ok');
