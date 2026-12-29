// ADD COMICS + CONNECT TO PRICECHARTING (store, 2026-12-26): "easy to find and
// add books ... easy to find and connect to pricecharting, especially for non
// new release books"; 1 book up to a whole collection; cost left blank.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const C = createRequire(import.meta.url)('../scripts/comic-add-core.js');

// Searching: series, issue, and a year that picks the volume.
assert.deepEqual(C.parseSearch('batman 25'), { series:'batman', issue:'25', year:'', raw:'batman 25' });
assert.deepEqual(C.parseSearch('Batman #25 1987'), { series:'Batman', issue:'25', year:'1987', raw:'Batman #25 1987' });
assert.equal(C.parseSearch('2000 AD 100').series, '2000 AD', 'a number in the title stays in the title');
assert.equal(C.parseSearch('ultimate spider-man 1.5').issue, '1.5');
assert.deepEqual(C.searchQueries(C.parseSearch('Batman #25 1987')), ['Batman #25 (1987)', 'Batman #25', 'Batman 25']);
assert.ok(C.isBarcode('76194134174314541') && C.isBarcode('761941341743') && !C.isBarcode('batman 25'));

// PriceCharting's names, and volumes.
assert.deepEqual(C.parsePcName('X-Orcists [1:25 Bradshaw] #1 (2026)'), { series:'X-Orcists', cover:'1:25 Bradshaw', issue:'1', year:'2026', extra:'' });
assert.deepEqual(C.parsePcName('Batman #25 (1987)'), { series:'Batman', cover:'', issue:'25', year:'1987', extra:'' });
const P = (id, name, series, price) => ({ productId:String(id), productName:name, consoleName:'Comic Books ' + series, comicPrices:{ ungraded:price } });
const found = [P(1, 'Batman #25 (1987)', 'Batman', 8.5), P(2, 'Batman [Fabok] #25 (2017)', 'Batman', 14), P(3, 'Batman #25 (2017)', 'Batman', 6), P(4, 'Batman #24 (2017)', 'Batman', 5),
  P(5, 'Batman #25 (1944)', 'Batman', 4200), { ...P(6, 'Batman 25', 'X', 1), consoleName:'Nintendo 64' }, P(3, 'Batman #25 (2017)', 'Batman', 6)];
const groups = C.groupProducts(found, { series:'batman', issue:'25' });
assert.deepEqual(groups.map(g => g.label), ['Batman (2017)', 'Batman (1987)', 'Batman (1944)'], 'one group per volume, newest first; other issues and non-comics left out; no repeats');
assert.deepEqual(groups[0].items.map(i => i.productId), ['3', '2'], 'the regular cover first');
assert.deepEqual(C.groupProducts(found, { series:'batman', issue:'25', year:'1987' })[0].label, 'Batman (1987)', 'a year (typed or remembered) puts that volume first');

// The stack: tap again or scan again = another copy; one line per cover and condition.
let st = C.addToStack([], groups[0].items[0]).stack;
st = C.addToStack(st, groups[0].items[0], { barcode:'75960608936502511' }).stack;
st = C.addToStack(st, groups[1].items[0]).stack;
assert.deepEqual(st.map(l => [l.productId, l.qty, l.cost, l.price]), [['1', 1, '', 8.5], ['3', 2, '', 6]], 'no cost unless typed; price from the guide');
assert.equal(st[1].barcode, '75960608936502511');
st = C.updateLine(st, st[0].key, { condition:'VF' });
st = C.updateLine(st, st[1].key, { qty:0, cost:'1.25' });
assert.deepEqual(st.map(l => [l.condition, l.qty, l.cost]), [['VF', 1, ''], ['NM', 1, 1.25]]);
assert.deepEqual(C.stackTotals(st), { lines:2, books:2, value:14.5 });
const big = Array.from({ length:300 }, (_, n) => P(1000 + n, 'Spawn #' + (n + 1) + ' (1992)', 'Spawn', 2)).reduce((s, p) => C.addToStack(s, p).stack, []);
assert.equal(C.stackTotals(big).books, 300, 'a whole collection fits');

// Joining inventory: same PriceCharting product, raw, same condition. A sold-out one comes back.
const items = [
  { id:'a', pricechartingProductId:'3', status:'in_stock', qty:2, condition:'NM', cost:2 },
  { id:'b', pricechartingProductId:'2', status:'sold', qty:0, condition:'NM', soldAt:'2026-11-01' },
  { id:'c', pricechartingProductId:'1', status:'in_stock', qty:1, condition:'NM', grader:'CGC' },
  { id:'d', pricechartingProductId:'5', status:'in_stock', qty:1, condition:'NM', source:'foc_presale' },
];
const line = c => ({ productId:c, condition:'NM', qty:2, cost:'', price:0, market:6 });
assert.equal(C.findInventoryMatch(line('3'), items).item.id, 'a');
assert.deepEqual(C.findInventoryMatch(line('2'), items), { item:items[1], revive:true });
assert.equal(C.findInventoryMatch(line('1'), items), null, 'a graded copy never takes a raw one');
assert.equal(C.findInventoryMatch(line('5'), items), null, 'nor a presale placeholder');
assert.equal(C.findInventoryMatch({ ...line('3'), condition:'VF' }, items), null);
const join = C.joinPatch({ item:items[0], revive:false }, { ...line('3'), cost:4, barcode:'75960608936502511' }, '2026-12-26T00:00:00Z');
assert.equal(join.qty, 4); assert.equal(join.cost, 3, 'average cost when a cost was typed'); assert.equal(join.upc, '75960608936502511');
const back = C.joinPatch({ item:items[1], revive:true }, line('2'));
assert.deepEqual([back.qty, back.status, back.lifecycle, 'cost' in back], [2, 'in_stock', 'in_stock', false], 'sold out: back in stock, cost left alone');
const made = C.newItemFromLine({ ...C.addToStack([], groups[1].items[0], { barcode:'75960608936502511' }).line, qty:3 });
assert.equal(made.name, 'Batman (1987) #25', 'the year in the name, so volumes never look alike');
assert.equal(made.pricechartingProductId, '1'); assert.equal(made.market, 8.5); assert.equal(made.upc, '75960608936502511');
assert.ok(!('cost' in made), 'cost blank'); assert.ok(!('priceOverride' in made), 'price follows the guide');
assert.equal(C.newItemFromLine({ ...C.addToStack([], groups[1].items[0]).line, price:12 }).priceOverride, 12, 'a price changed here is locked');

// Connect queue.
const inv = [
  { id:'n1', category:'Comic', status:'in_stock', name:'NIGHTWING #145 CVR D DAN MORA HOLIDAY CARD STOCK VAR -- Cvr D Dan Mora Holiday Card Stock', price:5 },
  { id:'n2', category:'Comic', status:'in_stock', name:'Children of the Atom #5', year:'2021' },
  { id:'n3', category:'Comic', status:'in_stock', name:'Linked #1', pricechartingProductId:'9' },
  { id:'n4', category:'Comic', status:'in_stock', name:'Presale #1', source:'foc_presale' },
  { id:'n5', category:'Comic', status:'sold', name:'Sold #1' },
  { id:'n6', category:'Comic', status:'in_stock', name:'Slab #1', grader:'CGC' },
];
assert.deepEqual(C.unlinkedComics(inv).map(i => i.id), ['n1', 'n2']);
assert.deepEqual(C.comicIdentity(inv[0]), { series:'NIGHTWING', issue:'145', year:'', cover:'CVR D DAN MORA HOLIDAY CARD STOCK VAR Cvr D Dan Mora Holiday Card Stock' });
const nw = [P(11, 'Nightwing [Mora] #145 (2026)', 'Nightwing', 9), P(12, 'Nightwing #145 (2026)', 'Nightwing', 5), P(13, 'Nightwing [Campbell] #145 (2026)', 'Nightwing', 7), P(14, 'Nightwing #146 (2026)', 'Nightwing', 5)];
const ranked = C.rankCandidates(C.comicIdentity(inv[0]), nw);
assert.deepEqual(ranked.map(r => r.product.productId), ['11', '12', '13'], 'the Mora cover first; another issue never');
assert.equal(C.clearCut(ranked), true);
const atom = C.rankCandidates(C.comicIdentity(inv[1]), [P(21, 'Children of the Atom [Variant] #5 (2021)', 'Children of the Atom', 4), P(22, 'Children of the Atom #5 (2021)', 'Children of the Atom', 3)]);
assert.equal(atom[0].product.productId, '22', 'a plain copy is the plain cover, not "[Variant]"');
assert.equal(C.clearCut([{ score:80 }, { score:75 }]), false, 'two close: no best match');
assert.deepEqual(C.rankCandidates({ series:'Batman', issue:'25', year:'', cover:'' }, [P(31, 'Batman Beyond #25 (2018)', 'Batman Beyond', 3)]).length, 1);
assert.equal(C.rankCandidates({ series:'Spawn', issue:'25', year:'', cover:'' }, [P(32, 'Batman #25 (2017)', 'Batman', 3)]).length, 0, 'another series is no match');
assert.deepEqual(C.linkPatch(nw[0], 'T'), { pricechartingProductId:'11', pricechartingProductName:'Nightwing [Mora] #145 (2026)', providerUrl:'', pricechartingComicPrices:{ ungraded:9 }, market:9, marketPrice:9, lastPriceUpdate:'T', marketPriceSource:'PriceCharting raw guide' });

// Wired into the dashboard.
const html = fs.readFileSync('dashboard.html', 'utf8'), ui = fs.readFileSync('scripts/comic-add.js', 'utf8'), app = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
assert.match(html, /onclick="openComicAdd\('add'\)"[^>]*>📚 ADD COMICS</);
assert.match(html, /onclick="openComicAdd\('connect'\)"[^>]*>🔗 CONNECT COMICS</);
assert.match(html, /<script src="scripts\/comic-add-core\.js\?v=[^"]+" defer><\/script>\s*<script src="scripts\/comic-add\.js\?v=[^"]+" defer><\/script>/);
assert.match(ui, /'\/pricing\/pricecharting\/comic-sweep'/); assert.match(ui, /'\/pricing\/pricecharting\/comics\/by-upc'/);
assert.match(ui, /await saveInventoryEdit\(match\.item, C\.joinPatch\(match, l\)\)/); assert.match(ui, /await createInventoryRecord\(C\.newItemFromLine\(l\), \{\}\)/);
assert.match(ui, /localStorage|writeJson\(STACK_KEY/, 'the stack survives a reload');
assert.match(ui, /barcodeLinkPutShared\(/, 'a picked barcode is remembered on every device');
assert.match(ui, /confirm\('Connect ' \+ list\.length/, 'connecting the best matches asks first');
assert.doesNotMatch(ui + fs.readFileSync('scripts/comic-add-core.js', 'utf8'), /Math\.random/);
assert.match(app, /!\(pcId && comicInventoryPricechartingId\(existing\) && comicInventoryPricechartingId\(existing\) !== pcId\)/, 'two PriceCharting products never merge');
console.log('add comics ok');

// PriceCharting links: a pasted product page is recognized; anything else is not.
assert.equal(C.pricechartingPageUrl(' https://www.pricecharting.com/game/comic-books-spotlight-comics/spotlight-comics-1 '), 'https://www.pricecharting.com/game/comic-books-spotlight-comics/spotlight-comics-1');
assert.equal(C.pricechartingPageUrl('https://www.pricecharting.com/search-products?q=x'), '');
assert.equal(C.pricechartingPageUrl('https://evil.example/game/x'), '');
assert.equal(C.pricechartingSearchUrl(' 247 Comics  Presents 1 '), 'https://www.pricecharting.com/search-products?type=prices&q=247%20Comics%20Presents%201');
{
  const ui2 = fs.readFileSync('scripts/comic-add.js', 'utf8');
  assert.match(ui2, /resolve-url\?url=/, 'a pasted PriceCharting link is looked up by the Worker');
  assert.match(ui2, /coverHtml\(product, 'width:64px;height:96px'\)/, 'every Connect match shows its cover to compare');
  assert.match(ui2, /comicAdd\.pasteOne\(/, 'Connect rows take a pasted PriceCharting link');
  console.log('Comic add: PriceCharting links, covers on matches and pasted links passed');
}
{
  const app = fs.readFileSync('scripts/dashboard-app.js', 'utf8'), page = fs.readFileSync('dashboard.html', 'utf8');
  assert.match(page, /<div id="edit-pricecharting-preview"><\/div>/, 'item edit shows the linked PriceCharting product');
  assert.match(app, /OPEN ON PRICECHARTING ↗/);
  assert.match(app, /if\(id\) loadInventoryPcPreview\(id\);/, 'a saved link shows when the item opens');
  assert.match(app, /A full product page link names one exact comic: open it, don't search\./);
  console.log('Item edit: linked PriceCharting cover + link, exact pasted page passed');
}
{
  // Photo lookup: what the cover says -> search text + which cover to outline.
  assert.equal(C.photoSearchText({ series:'Amazing Spider-Man', issue:'300', year:'1988' }), 'Amazing Spider-Man 300 1988');
  assert.equal(C.photoSearchText({ series:'Batman', issue:'25', year:'May' }), 'Batman 25');
  const k = C.photoCoverHint({ cover:'Cover K 1:25 Ratio Daniel Warren Johnson' });
  assert.equal(k.letter, 'K');
  assert.ok(C.coverMatchesHint('Cover K - 1:25 Ratio Daniel Warren Johnson Var', k));
  assert.ok(!C.coverMatchesHint('Cover A', k));
  assert.ok(C.coverMatchesHint('Cover B 1:25 Ratio', C.photoCoverHint({ cover:'1:25' })));
  assert.ok(!C.coverMatchesHint('Cover A', C.photoCoverHint({ cover:'' })), 'a plain cover outlines nothing');
  const ui3 = fs.readFileSync('scripts/comic-add.js', 'utf8'), worker = fs.readFileSync('cloudflare-worker-full.js', 'utf8');
  assert.match(ui3, /post\('\/identify\/comic', \{ image \}\)/);
  assert.match(ui3, /const code = C\.combinePhotoBarcode\(bars, c\?\.barcode\);[\s\S]{0,200}return scanned\(code\);/, 'a readable barcode wins over the title');
  assert.match(ui3, /Promise\.all\(\[shrink\(file\), barsInPhoto\(file\)\]\)/, 'the phone decodes the bars in the photo too');
  // Bars give the 12-digit UPC, Claude's printed digits give the add-on.
  assert.equal(C.combinePhotoBarcode('761941311250', '76194131125000111'), '76194131125000111');
  assert.equal(C.combinePhotoBarcode('761941311250', '76194131125800111'), '76194131125000111', 'the decoded bars win for the first 12');
  assert.equal(C.combinePhotoBarcode('0761941311250', '00111'), '76194131125000111', 'EAN-13 with a leading 0 is the UPC');
  assert.equal(C.combinePhotoBarcode('76194131125000111', ''), '76194131125000111');
  assert.equal(C.combinePhotoBarcode('761941311250', '7619413'), '', 'no add-on, no full code');
  assert.equal(C.combinePhotoBarcode('', '76194131125000111'), '76194131125000111', 'printed digits alone still work');
  assert.equal(C.combinePhotoBarcode('', '1234'), '');
  assert.match(worker, /if \(url\.pathname === '\/identify\/comic'\) \{[\s\S]{0,400}requireStoreUser[\s\S]{0,300}consignorLookupAuth[\s\S]{0,900}enforceUsageLimit\(env, `identify-comic:/, 'photo reading needs a store (or consignor) login and is rate limited');
  assert.match(worker, /never guess a title you cannot read and never estimate a price/);
  console.log('Comic photo lookup: search text, cover outline, barcode first, login + rate limit passed');
}
