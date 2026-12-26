// Store ask: "If I open our software and scan the actual barcode on the
// comic with our scanner, can it pull up that book and all its variants?"
// Comics are saved under the full 17-digit code (12-digit series UPC + 5-digit
// add-on: issue, cover, printing). A scan used to compare only the 12 digits,
// so no comic ever matched. Now: same series + same issue = that book's
// covers and printings, the scanned cover first; a scan with no add-on shows
// every issue of the series. A USB scanner gun works from anywhere on the
// dashboard (fast digits + Enter while no text box has the cursor).
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
const { normalizeBarcode } = (await import('../scripts/barcode-lookup.js')).default;
const grab = name => {
  const start = app.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name + ' must exist');
  let depth = 0, i = app.indexOf('{', start);
  for (; i < app.length; i++) { if (app[i] === '{') depth++; else if (app[i] === '}' && --depth === 0) break; }
  return app.slice(start, i + 1);
};

const all = [
  { id:'x1b', name:'MIDNIGHT X-MEN #1 COVER B', upc:'75960621668000121', status:'in_stock' },
  { id:'x1c', name:'MIDNIGHT X-MEN #1 COVER C', upc:'75960621668000131', status:'in_stock' },
  { id:'x1a2', name:'MIDNIGHT X-MEN #1 2ND PRINTING', upc:'75960621668000112', status:'in_stock' },
  { id:'x1sold', name:'MIDNIGHT X-MEN #1 COVER D', upc:'75960621668000141', status:'sold' },
  { id:'x2a', name:'MIDNIGHT X-MEN #2 COVER A', upc:'75960621668000211', status:'in_stock' },
  { id:'other', name:'Some other comic #1', upc:'75960621559100111', status:'in_stock' },
  { id:'box', name:'Booster Box', upc:'6942600405783', status:'in_stock' },
];
const find = new Function('all', grab('inventoryItemsForBarcode') + '\nreturn inventoryItemsForBarcode;')(all);
const ids = code => find(normalizeBarcode(code)).map(i => i.id);

// Full scan of Cover C: Cover C first, then the other covers/printings of #1.
assert.deepEqual(ids('75960621668000131'), ['x1c', 'x1a2', 'x1b'], 'scanned cover first, then the rest of that issue');
assert.ok(!ids('75960621668000131').includes('x2a'), 'another issue of the series is not that book');
assert.ok(!ids('75960621668000131').includes('x1sold'), 'sold copies never show');
assert.ok(!ids('75960621668000131').includes('other'));

// Scanning a cover that is not in stock still shows the in-stock covers of the issue.
assert.deepEqual(ids('75960621668000141'), ['x1a2', 'x1b', 'x1c']);

// A gun that skips the 5-digit add-on: every issue of the series.
assert.deepEqual(ids('759606216680'), ['x1a2', 'x1b', 'x1c', 'x2a']);

// Non-comic barcodes behave as before.
assert.deepEqual(ids('6942600405783'), ['box']);
assert.deepEqual(ids('111'), []);

// The scan screen shows the sections.
assert.match(grab('renderBarcodeInventoryHits'), /THIS COVER/);
assert.match(grab('renderBarcodeInventoryHits'), /OTHER COVERS &amp; PRINTINGS OF THIS ISSUE/);
assert.match(grab('renderBarcodeInventoryHits'), /EVERY ISSUE OF THIS SERIES IN STOCK/);
assert.match(app, /renderBarcodeInventoryHits\(inventoryHits,n\)/);

// USB scanner gun burst: fast digits + Enter. Human typing is too slow.
const burst = new Function(grab('usbScanBurstToCode') + '\nreturn usbScanBurstToCode;')();
const keys = (code, gap) => [...code].map((d, k) => ({ d, t: 1000 + k * gap }));
assert.equal(burst(keys('75960621668000131', 8)), '75960621668000131');
assert.equal(burst(keys('759606216680', 15)), '759606216680');
assert.equal(burst(keys('75960621668000131', 150)), '', 'normal typing is not a scan');
assert.equal(burst(keys('1234', 5)), '', 'too short to be a barcode');
assert.match(app, /typing\(e\.target\)\)return;/, 'never steals keys from a text box');
assert.match(app, /openBarcodeScanner\(\{camera:false\}\)/, 'a gun scan opens the lookup without the camera');
assert.match(app, /if\(opts&&opts\.camera===false\)return;/);

console.log('comic scan variants: ok');

// ── Scan to cart / scan to find / scan into show ──
// The printed comic barcode said "No in-stock item matches" there while
// Research found it: those only took an exact label match. Now a comic
// barcode opens a cover picker (scanned cover first) and the store taps the
// cover in hand, since some covers share a barcode.
{
  const handler = grab('handleCartScanValue');
  assert.match(handler, /const covers=cartScanComicCovers\(lookupValue\);/);
  assert.match(handler, /renderCartScanCoverPicker\(covers,lookupValue\); return;/);
  assert.match(handler, /cartScanUseItem\(item\);/, 'labels and QR codes still add straight to the cart');
  const use = grab('cartScanUseItem');
  assert.match(use, /jumpToInventoryItem\(item\)/);
  assert.match(use, /window\.WB\.entryAdd\(item\.id\)/);
  assert.match(use, /dashAddToCart\(item\.id\);/);
  assert.match(grab('renderCartScanCoverPicker'), /CHECK THE COVER/);
  assert.match(grab('renderCartScanCoverPicker'), /onclick="cartScanPickCover\(/, 'inline onclick must not use all (that is document.all there)');
  assert.ok(!/onclick="[^"]*\ball\.find/.test(grab('renderCartScanCoverPicker')));
  assert.match(fs.readFileSync('dashboard.html', 'utf8'), /<div id="cart-scan-picker"><\/div>/);

  const make = mode => new Function('all', 'window', 'inventoryItemIsSellable', 'cartScanMode', 'inventoryAvailableQuantity',
    grab('inventoryItemsForBarcode') + grab('cartScanComicCovers') + grab('cartScanCoverInStock') + '\nreturn cartScanComicCovers;')(all, { ArsCaBarcode: { normalizeBarcode } }, i => i.status !== 'sold', mode, i => (i.status === 'sold' ? 0 : 1));
  const covers = make('cart');
  // Store ask: a sold-out cover still comes up -- after the ones in stock, faded, OUT OF STOCK.
  assert.deepEqual(covers('75960621668000131').map(i => i.id), ['x1c', 'x1a2', 'x1b', 'x1sold'], 'scanned cover first, sold-out last');
  assert.deepEqual(covers('75960621668000141').map(i => i.id), ['x1sold', 'x1a2', 'x1b', 'x1c'], 'the scanned cover first even when sold out');
  assert.deepEqual(covers('759606216680').map(i => i.id), ['x1a2', 'x1b', 'x1c', 'x2a', 'x1sold'], 'main barcode only: every issue');
  assert.match(grab('renderCartScanCoverPicker'), /OUT OF STOCK/);
  assert.match(grab('renderCartScanCoverPicker'), /opacity:\.42/);
  assert.match(grab('renderCartScanCoverPicker'), /fd\$\(inventoryListPrice\(i\)\)/, 'every cover shows its price');
  assert.match(grab('cartScanPickCover'), /cartScanMode!=='find'&&!cartScanCoverInStock\(item\)/, 'a cart or show cannot take a sold-out cover; Find still jumps to it');
  assert.deepEqual(covers('6942600405783'), [], 'not a comic: no picker');
  assert.deepEqual(covers('WO-SKU-123'), []);
}
console.log('scan to cart cover check: ok');
